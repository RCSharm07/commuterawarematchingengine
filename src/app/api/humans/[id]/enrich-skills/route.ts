/**
 * POST /api/humans/[id]/enrich-skills
 * Returns keyword suggestions for the human's current skills.
 *
 * PATCH /api/humans/[id]/enrich-skills
 * Applies accepted keywords to the human's skill array.
 */
import type { NextRequest } from 'next/server';
import { db } from '@/lib/firebase/config';
import { verifyAuthToken } from '@/lib/firebase/auth';
import { enrichSkills, applyEnrichedKeywords } from '@/lib/came/keywordEnrichment';

interface RouteParams {
  params: Promise<{ id: string }>;
}

const MAX_KEYWORD_LENGTH = 80;
const MAX_KEYWORDS_PER_REQUEST = 20;
const RATE_LIMIT_COLLECTION = 'enrichmentRateLimit';
const MAX_ENRICHMENTS_PER_DAY = 5;

/** Check if user has exceeded daily enrichment limit */
async function checkRateLimit(userId: string): Promise<boolean> {
  const doc = await db.collection(RATE_LIMIT_COLLECTION).doc(userId).get();
  if (!doc.exists) return true;

  const data = doc.data();
  const lastReset = data?.lastReset?.toDate?.() ?? new Date(0);
  const now = new Date();
  const hoursSinceReset = (now.getTime() - lastReset.getTime()) / (1000 * 60 * 60);

  if (hoursSinceReset >= 24) return true;
  return (data?.count ?? 0) < MAX_ENRICHMENTS_PER_DAY;
}

/** Increment the rate limit counter */
async function incrementRateLimit(userId: string): Promise<void> {
  const doc = await db.collection(RATE_LIMIT_COLLECTION).doc(userId).get();
  const data = doc.data();
  const lastReset = data?.lastReset?.toDate?.() ?? new Date(0);
  const now = new Date();
  const hoursSinceReset = (now.getTime() - lastReset.getTime()) / (1000 * 60 * 60);

  if (!doc.exists || hoursSinceReset >= 24) {
    await db.collection(RATE_LIMIT_COLLECTION).doc(userId).set({
      count: 1,
      lastReset: now,
    });
  } else {
    await db.collection(RATE_LIMIT_COLLECTION).doc(userId).update({
      count: (data?.count ?? 0) + 1,
    });
  }
}

/** POST — get keyword suggestions for the human's skills */
export async function POST(req: NextRequest, ctx: RouteParams) {
  const uid = await verifyAuthToken(req);
  if (!uid) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await ctx.params;
  if (uid !== id) {
    return Response.json({ error: 'Forbidden' }, { status: 403 });
  }

  // Rate limit check
  const allowed = await checkRateLimit(id);
  if (!allowed) {
    return Response.json(
      { error: `Rate limit exceeded. Maximum ${MAX_ENRICHMENTS_PER_DAY} enrichment requests per 24 hours.` },
      { status: 429 }
    );
  }

  // Fetch current profile
  const doc = await db.collection('humans').doc(id).get();
  if (!doc.exists) {
    return Response.json({ error: 'Human not found' }, { status: 404 });
  }

  const data = doc.data();
  const skills: string[] = data?.skills ?? [];

  if (skills.length === 0) {
    return Response.json({
      error: 'No skills on profile. Add at least one skill first.',
    }, { status: 400 });
  }

  await incrementRateLimit(id);
  const result = await enrichSkills(db, skills);

  return Response.json({
    suggestions: result.skills,
    ...(result.error ? { warning: result.error } : {}),
  });
}

/** PATCH — apply accepted keywords to the profile */
export async function PATCH(req: NextRequest, ctx: RouteParams) {
  const uid = await verifyAuthToken(req);
  if (!uid) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await ctx.params;
  if (uid !== id) {
    return Response.json({ error: 'Forbidden' }, { status: 403 });
  }

  let body: { acceptedKeywords?: unknown };
  try {
    body = (await req.json()) as { acceptedKeywords?: unknown };
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const keywords = body.acceptedKeywords;

  if (
    !Array.isArray(keywords) ||
    keywords.length === 0 ||
    keywords.length > MAX_KEYWORDS_PER_REQUEST ||
    !keywords.every(
      (k): k is string =>
        typeof k === 'string' &&
        k.trim().length > 0 &&
        k.length <= MAX_KEYWORD_LENGTH
    )
  ) {
    return Response.json(
      { error: `acceptedKeywords must be 1–${MAX_KEYWORDS_PER_REQUEST} non-empty strings, each ≤ ${MAX_KEYWORD_LENGTH} chars` },
      { status: 400 }
    );
  }

  const doc = await db.collection('humans').doc(id).get();
  if (!doc.exists) {
    return Response.json({ error: 'Human not found' }, { status: 404 });
  }

  const currentSkills: string[] = doc.data()?.skills ?? [];

  try {
    const updatedSkills = await applyEnrichedKeywords(
      db, id, currentSkills, keywords
    );
    return Response.json({ success: true, skills: updatedSkills });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return Response.json({ error: `Failed to update skills: ${message}` }, { status: 500 });
  }
}
