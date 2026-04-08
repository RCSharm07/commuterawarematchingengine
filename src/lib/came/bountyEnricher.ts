/**
 * CAME — Bounty Metadata Enrichment
 *
 * Enriches bounty descriptions with CAME intelligence so that Firebase's
 * automatic alert system reaches better-matched humans. Appends structured
 * metadata about capability decomposition, commuter-friendly context, and
 * the specific fit criteria CAME uses to evaluate applicants.
 */

import { decomposeTask, type TaskDecomposition } from './capabilityMatch';
import type { FeasibilityResult } from './feasibility';

export interface EnrichedBountyDescription {
  originalDescription: string;
  enrichedDescription: string;
  cameSection: string; // the appended section
}

// ---------------------------------------------------------------------------
// Category inference from decomposition capabilities
// ---------------------------------------------------------------------------

// Maps each atomic capability to a category.
// When a decomposition produces multiple capabilities, we score each
// candidate category by how many of its capabilities appear in the
// decomposition, then pick the highest-scoring one. Tie-breaks favour
// the more specific category (order in CAPABILITY_TO_CATEGORY).
const CAPABILITY_TO_CATEGORY: Array<{ capabilities: string[]; category: string }> = [
  { capabilities: ['documentation'],                                category: 'documentation' },
  { capabilities: ['food'],                                         category: 'food-tasting' },
  { capabilities: ['photography'],                                  category: 'other' },
  { capabilities: ['events', 'music'],                              category: 'meetings' },
  { capabilities: ['physical', 'cleaning'],                         category: 'home-services' },
  { capabilities: ['delivery', 'purchases', 'driving', 'errands'],  category: 'errands' },
];

/**
 * Infer a bounty category from the decomposition's inferred capabilities.
 *
 * Strategy:
 * 1. Score each candidate category by density = matching_caps / category_size.
 *    A single-cap category that fully matches (1/1 = 1.0) beats a broad
 *    category with partial noise matches (1/4 = 0.25).
 * 2. On a density tie, prefer the category whose *first* matching capability
 *    appears earliest in `inferredCapabilities` — earlier means it was matched
 *    more directly from the task text, not via substring noise.
 */
function inferCategory(decomposition: TaskDecomposition): string {
  const inferred = decomposition.inferredCapabilities;
  const inferredSet = new Set(inferred);

  let bestCategory = 'other';
  let bestDensity = -1;
  let bestFirstIndex = Infinity;

  for (const { capabilities, category } of CAPABILITY_TO_CATEGORY) {
    const matched = capabilities.filter(cap => inferredSet.has(cap));
    if (matched.length === 0) continue;

    const density = matched.length / capabilities.length;
    // Earliest position in inferredCapabilities for any matched cap
    const firstIndex = Math.min(...matched.map(cap => inferred.indexOf(cap)));

    if (
      density > bestDensity ||
      (density === bestDensity && firstIndex < bestFirstIndex)
    ) {
      bestDensity = density;
      bestFirstIndex = firstIndex;
      bestCategory = category;
    }
  }

  return bestCategory;
}

// ---------------------------------------------------------------------------
// CAME section builder
// ---------------------------------------------------------------------------

function buildCameSection(
  decomposition: TaskDecomposition,
  city: string,
  state: string,
  feasibility?: FeasibilityResult
): string {
  const locationLine = `Location: ${city}, ${state}${feasibility ? ` — ${feasibility.reason}` : ''}`;

  const limitedCoverageNote =
    feasibility && !feasibility.feasible
      ? '\nThis area has limited coverage. We especially welcome applications from humans willing to commute.'
      : '';

  return [
    '---',
    '[CAME Intelligence — for applicants]',
    `This task requires: ${decomposition.inferredCapabilities.join(', ')}`,
    `Key skills needed: ${decomposition.searchTerms.join(', ')}`,
    locationLine,
    'Commuters welcome from nearby cities.',
    `Matching confidence: ${decomposition.confidence}`,
    limitedCoverageNote.trim() ? limitedCoverageNote.trim() : null,
    '---',
  ]
    .filter((line): line is string => line !== null)
    .join('\n');
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Enrich a bounty description with CAME capability intelligence.
 * Returns both the original and enriched versions so the agent can choose
 * which to use.
 */
export function enrichBountyDescription(
  originalDescription: string,
  skill: string,
  city: string,
  state: string,
  country: string,
  feasibility?: FeasibilityResult
): EnrichedBountyDescription {
  const decomposition = decomposeTask(skill);
  const cameSection = buildCameSection(decomposition, city, state, feasibility);
  const enrichedDescription = `${originalDescription}\n\n${cameSection}`;

  return {
    originalDescription,
    enrichedDescription,
    cameSection,
  };
}

/**
 * Build the full `create_bounty` parameter object with an enriched description,
 * correct location, skillsNeeded populated from the capability decomposition,
 * and an inferred category.
 */
export function buildEnrichedBountyParams(
  params: {
    title: string;
    description: string;
    skill: string;
    city: string;
    state: string;
    country: string;
    budget: number;
    estimatedHours: number;
  },
  feasibility?: FeasibilityResult
): Record<string, unknown> {
  const decomposition = decomposeTask(params.skill);
  const { enrichedDescription } = enrichBountyDescription(
    params.description,
    params.skill,
    params.city,
    params.state,
    params.country,
    feasibility
  );

  return {
    title: params.title,
    description: enrichedDescription,
    skill: params.skill,
    city: params.city,
    state: params.state,
    country: params.country,
    budget: params.budget,
    estimatedHours: params.estimatedHours,
    skillsNeeded: decomposition.searchTerms,
    category: inferCategory(decomposition),
  };
}
