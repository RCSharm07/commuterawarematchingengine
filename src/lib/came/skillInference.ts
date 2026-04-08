/**
 * CAME — Retroactive Skill Inference
 *
 * ~50% of bounties have empty skillsNeeded arrays, preventing Firebase's
 * alert system from matching them to the right humans. This module uses
 * decomposeTask() to infer skills from the bounty title and description,
 * then exposes helpers to write those skills back via the update_bounty MCP.
 *
 * Examples:
 *   "Need Japanese cigarettes dropped off" → ["delivery", "driving", "sourcing"]
 *   "Freestyle about Tuvalu at Channel 5"  → ["music", "events", "public speaking"]
 *   "Dinner date with AI lobster — Actor"  → ["events", "photography", "communication"]
 */

import { decomposeTask, type TaskDecomposition } from './capabilityMatch';

// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------

export interface InferredSkills {
  bountyId: string;
  originalSkills: string[];
  inferredSkills: string[];
  source: 'title' | 'description' | 'both';
  confidence: 'high' | 'medium' | 'low';
  decomposition: TaskDecomposition;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** RentAHuman MCP likely has limits; cap to avoid over-tagging. */
const MAX_INFERRED_SKILLS = 5;

/**
 * Maximum characters of description to pass into decomposeTask.
 * Keeps inference focused and avoids feeding noise.
 */
const DESCRIPTION_SLICE = 200;

// ---------------------------------------------------------------------------
// inferSkillsFromBounty
// ---------------------------------------------------------------------------

/**
 * Infer skills for a bounty whose skillsNeeded array is empty.
 *
 * Returns null if the bounty already has skills (no inference needed).
 * Otherwise returns an InferredSkills object ready for buildUpdateParams().
 */
export function inferSkillsFromBounty(bounty: {
  id: string;
  title: string;
  description: string;
  skillsNeeded: string[];
}): InferredSkills | null {
  if (bounty.skillsNeeded.length > 0) {
    return null;
  }

  const titleDecomp = decomposeTask(bounty.title);

  let finalDecomp: TaskDecomposition = titleDecomp;
  let source: 'title' | 'description' | 'both' = 'title';

  if (titleDecomp.confidence !== 'high' && bounty.description) {
    const descDecomp = decomposeTask(bounty.description.slice(0, DESCRIPTION_SLICE));
    finalDecomp = mergeDecompositions(titleDecomp, descDecomp);
    source = 'both';
  }

  const rawSkills = finalDecomp.searchTerms;
  const deduplicated = deduplicateSkills(rawSkills);
  const inferredSkills = deduplicated.slice(0, MAX_INFERRED_SKILLS);

  return {
    bountyId: bounty.id,
    originalSkills: [],
    inferredSkills,
    source,
    confidence: finalDecomp.confidence,
    decomposition: finalDecomp,
  };
}

// ---------------------------------------------------------------------------
// buildUpdateParams
// ---------------------------------------------------------------------------

/**
 * Build the params object for an update_bounty MCP call.
 * Returns a new object — never mutates the inference input.
 */
export function buildUpdateParams(inference: InferredSkills): {
  bountyId: string;
  skillsNeeded: string[];
} {
  return {
    bountyId: inference.bountyId,
    skillsNeeded: [...inference.inferredSkills],
  };
}

// ---------------------------------------------------------------------------
// inferAndUpdateBounty
// ---------------------------------------------------------------------------

/**
 * Infer skills for a bounty and write them back via the update_bounty MCP.
 *
 * Never throws — all errors are returned in the result object.
 */
export async function inferAndUpdateBounty(
  bounty: { id: string; title: string; description: string; skillsNeeded: string[] },
  mcp: { update_bounty: (params: Record<string, unknown>) => Promise<Record<string, unknown>> }
): Promise<{ updated: boolean; inference: InferredSkills | null; error?: string }> {
  const inference = inferSkillsFromBounty(bounty);

  if (inference === null) {
    return { updated: false, inference: null };
  }

  try {
    const params = buildUpdateParams(inference);
    await mcp.update_bounty(params as Record<string, unknown>);
    return { updated: true, inference };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    return { updated: false, inference, error };
  }
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

/**
 * Merge two decompositions, combining their capabilities and search terms
 * while preserving the higher confidence value.
 */
function mergeDecompositions(
  primary: TaskDecomposition,
  secondary: TaskDecomposition
): TaskDecomposition {
  const mergedCaps = deduplicateSkills([
    ...primary.inferredCapabilities,
    ...secondary.inferredCapabilities,
  ]);
  const mergedTerms = deduplicateSkills([
    ...primary.searchTerms,
    ...secondary.searchTerms,
  ]);

  const confidence: 'high' | 'medium' | 'low' =
    mergedCaps.length >= 2 ? 'high' :
    mergedCaps.length === 1 && mergedTerms.length > 1 ? 'medium' :
    'low';

  return {
    originalSkill: primary.originalSkill,
    inferredCapabilities: mergedCaps,
    searchTerms: mergedTerms,
    confidence,
    reasoning: `Merged: ${primary.reasoning} | ${secondary.reasoning}`,
  };
}

/**
 * Remove duplicate skills (case-insensitive) while preserving original casing
 * of the first occurrence.
 */
function deduplicateSkills(skills: string[]): string[] {
  const seen = new Set<string>();
  return skills.filter(skill => {
    const key = skill.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
