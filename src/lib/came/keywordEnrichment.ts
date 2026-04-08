/**
 * CAME — Profile Keyword Enrichment
 *
 * Suggests related keywords for a human's skills to improve search matching.
 * Uses Claude Haiku for inference with Firestore caching per normalized skill.
 * Falls back to static CAPABILITY_KEYWORDS taxonomy when LLM is unavailable.
 */

import Anthropic from '@anthropic-ai/sdk';
import type { Firestore } from 'firebase-admin/firestore';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface KeywordSuggestion {
  original: string;
  suggestions: string[];
  source: 'llm' | 'cache' | 'static';
}

export interface EnrichmentResult {
  skills: KeywordSuggestion[];
  error?: string;
}

// ---------------------------------------------------------------------------
// Static fallback taxonomy (subset of CAPABILITY_KEYWORDS + extensions)
// ---------------------------------------------------------------------------

const STATIC_TAXONOMY: Record<string, string[]> = {
  photography: ['videography', 'portrait', 'headshots', 'event photography', 'editing'],
  videography: ['photography', 'filming', 'video editing', 'content creation', 'camera'],
  delivery: ['courier', 'transport', 'driving', 'pickups', 'logistics'],
  driving: ['transport', 'delivery', 'chauffeur', 'rideshare', 'car'],
  cleaning: ['organizing', 'tidying', 'home services', 'housekeeping', 'janitorial'],
  cooking: ['catering', 'food prep', 'meal prep', 'baking', 'food tasting'],
  design: ['graphic design', 'art', 'creative', 'illustration', 'branding'],
  coding: ['software', 'web development', 'programming', 'tech', 'data'],
  music: ['DJ', 'singing', 'instruments', 'producing', 'audio'],
  fitness: ['personal training', 'coaching', 'sports', 'yoga', 'exercise'],
  writing: ['content creation', 'copywriting', 'editing', 'blogging', 'research'],
  events: ['event planning', 'coordination', 'setup', 'hosting', 'promotion'],
  moving: ['hauling', 'lifting', 'labor', 'furniture assembly', 'loading'],
  shopping: ['errands', 'personal shopping', 'purchasing', 'sourcing', 'retail'],
  tutoring: ['teaching', 'mentoring', 'coaching', 'education', 'training'],
  painting: ['art', 'murals', 'house painting', 'decorating', 'illustration'],
  gardening: ['landscaping', 'lawn care', 'planting', 'yard work', 'outdoor'],
  plumbing: ['home repair', 'handyman', 'maintenance', 'installation', 'fixtures'],
  electrical: ['wiring', 'installation', 'handyman', 'home repair', 'lighting'],
  carpentry: ['woodworking', 'furniture', 'construction', 'handyman', 'building'],
};

// ---------------------------------------------------------------------------
// Firestore cache helpers
// ---------------------------------------------------------------------------

const CACHE_COLLECTION = 'skillKeywordCache';

function normalizeSkill(skill: string): string {
  return skill.toLowerCase().trim().replace(/\s+/g, '-');
}

async function getCachedSuggestions(
  db: Firestore,
  skill: string
): Promise<string[] | null> {
  const doc = await db.collection(CACHE_COLLECTION).doc(normalizeSkill(skill)).get();
  if (!doc.exists) return null;
  const data = doc.data();
  return data?.suggestions ?? null;
}

async function cacheSuggestions(
  db: Firestore,
  skill: string,
  suggestions: string[]
): Promise<void> {
  await db.collection(CACHE_COLLECTION).doc(normalizeSkill(skill)).set({
    skill: skill.toLowerCase().trim(),
    suggestions,
    createdAt: new Date(),
  });
}

// ---------------------------------------------------------------------------
// Input sanitization
// ---------------------------------------------------------------------------

const MAX_SKILL_LENGTH = 60;

/** Strip characters that could manipulate LLM prompt boundaries */
function sanitizeSkillForPrompt(skill: string): string {
  return skill
    .replace(/['"\\`${}]/g, '')
    .slice(0, MAX_SKILL_LENGTH)
    .trim();
}

// ---------------------------------------------------------------------------
// LLM enrichment (Claude Haiku)
// ---------------------------------------------------------------------------

function createClient(): Anthropic | null {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return null;
  return new Anthropic({ apiKey });
}

async function suggestViaLLM(
  client: Anthropic,
  skill: string
): Promise<string[]> {
  const sanitized = sanitizeSkillForPrompt(skill);
  if (sanitized.length === 0) return [];

  const response = await client.messages.create({
    model: 'claude-haiku-4-5-20251001',
    max_tokens: 200,
    messages: [
      {
        role: 'user',
        content: `You are a marketplace skill tagger. Given the skill "${sanitized}", suggest exactly 5 related keywords that a freelancer with this skill likely also has. These keywords should help them appear in more search results on a gig marketplace.

Return ONLY a JSON array of 5 strings, nothing else. Example: ["keyword1","keyword2","keyword3","keyword4","keyword5"]`,
      },
    ],
  });

  const text = response.content[0].type === 'text' ? response.content[0].text : '';
  const match = text.match(/\[[\s\S]*\]/);
  if (!match) return [];

  const parsed: unknown = JSON.parse(match[0]);
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter((item): item is string => typeof item === 'string')
    .map(s => s.slice(0, MAX_SKILL_LENGTH))
    .slice(0, 5);
}

// ---------------------------------------------------------------------------
// Static fallback
// ---------------------------------------------------------------------------

function suggestViaStatic(skill: string): string[] {
  const key = skill.toLowerCase().trim();

  // Exact match
  if (STATIC_TAXONOMY[key]) {
    return STATIC_TAXONOMY[key];
  }

  // Partial match — find first taxonomy entry that contains or is contained by the skill
  for (const [taxonomyKey, suggestions] of Object.entries(STATIC_TAXONOMY)) {
    if (key.includes(taxonomyKey) || taxonomyKey.includes(key)) {
      return suggestions;
    }
  }

  return [];
}

// ---------------------------------------------------------------------------
// Main enrichment function
// ---------------------------------------------------------------------------

/** Max skills to process per enrichment request */
const MAX_SKILLS_PER_REQUEST = 10;

/** Concurrency limit for parallel LLM calls */
const LLM_CONCURRENCY = 3;

/**
 * Suggest related keywords for an array of skills.
 * Strategy: Firestore cache → LLM (Haiku) → static taxonomy fallback.
 * Processes up to MAX_SKILLS_PER_REQUEST skills with bounded concurrency.
 */
export async function enrichSkills(
  db: Firestore,
  skills: string[]
): Promise<EnrichmentResult> {
  const client = createClient();
  const capped = skills.slice(0, MAX_SKILLS_PER_REQUEST);
  let error: string | undefined;

  // Process skills in batches of LLM_CONCURRENCY
  const results: KeywordSuggestion[] = [];

  for (let i = 0; i < capped.length; i += LLM_CONCURRENCY) {
    const batch = capped.slice(i, i + LLM_CONCURRENCY);
    const batchResults = await Promise.all(
      batch.map(async (skill): Promise<KeywordSuggestion> => {
        // 1. Check cache
        const cached = await getCachedSuggestions(db, skill);
        if (cached && cached.length > 0) {
          return { original: skill, suggestions: cached, source: 'cache' };
        }

        // 2. Try LLM
        if (client) {
          try {
            const llmSuggestions = await suggestViaLLM(client, skill);
            if (llmSuggestions.length > 0) {
              await cacheSuggestions(db, skill, llmSuggestions);
              return { original: skill, suggestions: llmSuggestions, source: 'llm' };
            }
          } catch (err) {
            error = err instanceof Error ? err.message : 'LLM call failed';
          }
        }

        // 3. Static fallback
        const staticSuggestions = suggestViaStatic(skill);
        if (staticSuggestions.length > 0) {
          await cacheSuggestions(db, skill, staticSuggestions);
        }
        return { original: skill, suggestions: staticSuggestions, source: 'static' };
      })
    );
    results.push(...batchResults);
  }

  return { skills: results, error };
}

/**
 * Apply accepted keywords to a human's skills array in Firestore.
 * Merges new keywords with existing skills (deduped, case-insensitive).
 */
export async function applyEnrichedKeywords(
  db: Firestore,
  humanId: string,
  currentSkills: string[],
  acceptedKeywords: string[]
): Promise<string[]> {
  const seen = new Set(currentSkills.map(s => s.toLowerCase()));
  const newSkills = [...currentSkills];

  for (const keyword of acceptedKeywords) {
    if (!seen.has(keyword.toLowerCase())) {
      seen.add(keyword.toLowerCase());
      newSkills.push(keyword);
    }
  }

  await db.collection('humans').doc(humanId).update({ skills: newSkills });
  return newSkills;
}
