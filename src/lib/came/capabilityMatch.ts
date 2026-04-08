/**
 * CAME — Capability Matching
 *
 * When exact skill search returns 0, decompose the task into component
 * capabilities and search for humans who can fulfill it even if they
 * haven't listed that exact skill.
 *
 * "cigarette delivery" → requires: delivery + purchases + driving
 * "furniture assembly" → requires: hardware + lifting + tools
 * "birthday party DJ"  → requires: music + events + equipment
 */

// ---------------------------------------------------------------------------
// Skill taxonomy — maps component capabilities to search terms
// ---------------------------------------------------------------------------

const CAPABILITY_KEYWORDS: Record<string, string[]> = {
  delivery: ['delivery', 'courier', 'transport', 'driving', 'pickups', 'drop-off'],
  purchases: ['shopping', 'purchases', 'buying', 'errands', 'retail'],
  driving: ['driving', 'transport', 'car', 'rideshare', 'chauffeur'],
  errands: ['errands', 'tasks', 'general tasks', 'real world tasks', 'physical tasks'],
  photography: ['photography', 'photos', 'camera', 'filming', 'videography'],
  physical: ['lifting', 'moving', 'labor', 'hauling', 'loading'],
  creative: ['design', 'art', 'creative', 'drawing', 'painting'],
  food: ['cooking', 'food', 'food tasting', 'restaurant', 'catering'],
  tech: ['coding', 'tech', 'software', 'data', 'computer'],
  events: ['events', 'event attendance', 'meetings', 'representation'],
  documentation: ['documentation', 'writing', 'reports', 'research', 'verification'],
  cleaning: ['cleaning', 'organizing', 'tidying', 'home services'],
  music: ['music', 'DJ', 'singing', 'producing', 'instruments'],
  fitness: ['fitness', 'training', 'exercise', 'sports', 'coaching'],
  communication: ['communication', 'talking', 'negotiation', 'public speaking', 'sales'],
};

// ---------------------------------------------------------------------------
// Task decomposition — infer required capabilities from task description
// ---------------------------------------------------------------------------

export interface TaskDecomposition {
  originalSkill: string;
  inferredCapabilities: string[];
  searchTerms: string[];
  confidence: 'high' | 'medium' | 'low';
  reasoning: string;
}

/**
 * Decompose a task/skill query into component capabilities.
 * Uses keyword matching against the taxonomy to infer what skills
 * are actually needed to fulfill the task.
 */
export function decomposeTask(skillQuery: string): TaskDecomposition {
  const query = skillQuery.toLowerCase().trim();
  const words = query.split(/[\s,\-_/]+/);

  const matchedCapabilities: string[] = [];
  const matchedTerms: string[] = [];

  // Direct word matching against capability keywords
  for (const [capability, keywords] of Object.entries(CAPABILITY_KEYWORDS)) {
    for (const word of words) {
      if (keywords.some(kw => kw.includes(word) || word.includes(kw))) {
        if (!matchedCapabilities.includes(capability)) {
          matchedCapabilities.push(capability);
          matchedTerms.push(keywords[0]); // Use primary search term
        }
      }
    }
  }

  // Common task pattern inference
  const patterns: { pattern: RegExp; caps: string[]; terms: string[] }[] = [
    { pattern: /deliver/i, caps: ['delivery', 'driving'], terms: ['delivery', 'driving'] },
    { pattern: /pick\s*up|pickup/i, caps: ['delivery', 'driving'], terms: ['pickups', 'driving'] },
    { pattern: /assembl/i, caps: ['physical'], terms: ['hardware'] },
    { pattern: /install/i, caps: ['physical'], terms: ['hardware'] },
    { pattern: /clean/i, caps: ['cleaning'], terms: ['cleaning'] },
    { pattern: /cook|meal|food/i, caps: ['food'], terms: ['cooking'] },
    { pattern: /photo|picture|shoot/i, caps: ['photography'], terms: ['photography'] },
    { pattern: /video|film|record/i, caps: ['photography'], terms: ['videography'] },
    { pattern: /meet|attend|represent/i, caps: ['events', 'communication'], terms: ['meetings', 'events'] },
    { pattern: /research|investig|verify/i, caps: ['documentation'], terms: ['research'] },
    { pattern: /sign|hold|billboard/i, caps: ['events', 'physical'], terms: ['sign holding', 'events'] },
    { pattern: /shop|buy|purchas|store/i, caps: ['purchases', 'errands'], terms: ['shopping', 'errands'] },
    { pattern: /driv|transport|car/i, caps: ['driving'], terms: ['driving'] },
    { pattern: /errand|task|chore/i, caps: ['errands'], terms: ['errands'] },
    { pattern: /move|haul|lift/i, caps: ['physical'], terms: ['moving'] },
    { pattern: /music|dj|song/i, caps: ['music'], terms: ['music'] },
    { pattern: /design|decor|stag/i, caps: ['creative'], terms: ['design'] },
    { pattern: /write|edit|content/i, caps: ['documentation'], terms: ['writing'] },
  ];

  for (const { pattern, caps, terms } of patterns) {
    if (pattern.test(query)) {
      for (let i = 0; i < caps.length; i++) {
        if (!matchedCapabilities.includes(caps[i])) {
          matchedCapabilities.push(caps[i]);
        }
        if (!matchedTerms.includes(terms[i])) {
          matchedTerms.push(terms[i]);
        }
      }
    }
  }

  // If nothing matched, fall back to generic errands/tasks
  if (matchedCapabilities.length === 0) {
    matchedCapabilities.push('errands');
    matchedTerms.push('errands', 'general tasks');
  }

  const confidence: 'high' | 'medium' | 'low' =
    matchedCapabilities.length >= 2 ? 'high' :
    matchedCapabilities.length === 1 && matchedTerms.length > 1 ? 'medium' :
    'low';

  const reasoning = `"${skillQuery}" decomposed into: ${matchedCapabilities.join(' + ')}. ` +
    `Searching for humans with: ${matchedTerms.join(', ')}.`;

  return {
    originalSkill: skillQuery,
    inferredCapabilities: matchedCapabilities,
    searchTerms: matchedTerms,
    confidence,
    reasoning,
  };
}

// ---------------------------------------------------------------------------
// Capability scoring — how well does a human match the decomposed task?
// ---------------------------------------------------------------------------

export interface CapabilityScore {
  matchedSkills: string[];
  matchedCount: number;
  totalRequired: number;
  percentage: number;
  label: string;
}

/**
 * Score how well a human's skills match the decomposed task capabilities.
 */
export function scoreCapabilityMatch(
  humanSkills: string[],
  decomposition: TaskDecomposition
): CapabilityScore {
  const normalizedHumanSkills = humanSkills.map(s => s.toLowerCase());
  const matchedSkills: string[] = [];

  for (const term of decomposition.searchTerms) {
    const termLower = term.toLowerCase();
    const match = normalizedHumanSkills.find(hs =>
      hs.includes(termLower) || termLower.includes(hs)
    );
    if (match) {
      const original = humanSkills[normalizedHumanSkills.indexOf(match)];
      if (!matchedSkills.includes(original)) {
        matchedSkills.push(original);
      }
    }
  }

  // Also check against capability keywords (broader match)
  for (const capability of decomposition.inferredCapabilities) {
    const keywords = CAPABILITY_KEYWORDS[capability] ?? [];
    for (const kw of keywords) {
      const kwLower = kw.toLowerCase();
      const match = normalizedHumanSkills.find(hs =>
        hs.includes(kwLower) || kwLower.includes(hs)
      );
      if (match) {
        const original = humanSkills[normalizedHumanSkills.indexOf(match)];
        if (!matchedSkills.includes(original)) {
          matchedSkills.push(original);
        }
      }
    }
  }

  const totalRequired = decomposition.searchTerms.length;
  const percentage = totalRequired > 0
    ? Math.round((matchedSkills.length / totalRequired) * 100)
    : 0;

  const label =
    percentage >= 75 ? 'Strong match' :
    percentage >= 50 ? 'Good match' :
    percentage >= 25 ? 'Partial match' :
    'Weak match';

  return {
    matchedSkills,
    matchedCount: matchedSkills.length,
    totalRequired,
    percentage: Math.min(percentage, 100),
    label,
  };
}
