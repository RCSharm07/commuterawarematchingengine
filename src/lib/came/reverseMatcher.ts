/**
 * CAME — Reverse Bounty Matcher
 *
 * Flips the discovery model: instead of humans browsing bounties,
 * CAME scans open bounties with few/no applications and proactively
 * identifies and contacts the best-fit humans for each.
 */

import { decomposeTask } from '@/lib/came/capabilityMatch';
import { assessBountyFit, BountyContext, HumanContext } from '@/lib/came/bountyFitAssessor';
import { scoreProximity, computeProximityWeightedScore } from '@/lib/came/proximityRanker';

// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------

export interface BountyMatchCandidate {
  bountyId: string;
  bountyTitle: string;
  humanId: string;
  humanName: string;
  humanCity: string;
  humanState: string;
  proximityScore: number;
  bountyFitScore: number;
  compositeScore: number;
  reasoning: string;
  action: 'contact' | 'skip';
}

export interface ReverseMatchResult {
  bountyId: string;
  bountyTitle: string;
  bountyCity: string;
  candidatesFound: number;
  candidatesContacted: number;
  candidates: BountyMatchCandidate[];
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

const MIN_APPLICATIONS_THRESHOLD = 3;
const MIN_CONTACT_SCORE = 25;
const MAX_CONTACT_CANDIDATES = 3;

interface BountyInput {
  id: string;
  title: string;
  description: string;
  skillsNeeded: string[];
  category: string;
  location: {
    city?: string;
    state?: string;
    country?: string;
    isRemoteAllowed?: boolean;
  };
  applicationCount: number;
  status: string;
}

interface AnalyzeBountyResult {
  needsMatching: boolean;
  reason: string;
  searchSkill: string;
  searchCity: string;
  searchCountry: string;
}

// ---------------------------------------------------------------------------
// Function 1: analyzeBounty
// ---------------------------------------------------------------------------

export function analyzeBounty(bounty: BountyInput): AnalyzeBountyResult {
  if (bounty.status !== 'open') {
    return {
      needsMatching: false,
      reason: 'Bounty is not open',
      searchSkill: '',
      searchCity: '',
      searchCountry: '',
    };
  }

  if (bounty.applicationCount >= MIN_APPLICATIONS_THRESHOLD) {
    return {
      needsMatching: false,
      reason: `Bounty already has enough applications (${bounty.applicationCount})`,
      searchSkill: '',
      searchCity: '',
      searchCountry: '',
    };
  }

  // Determine search skill
  let searchSkill: string;
  if (bounty.skillsNeeded.length > 0) {
    searchSkill = bounty.skillsNeeded[0];
  } else {
    const decomposition = decomposeTask(`${bounty.title} ${bounty.description}`);
    searchSkill = decomposition.searchTerms[0] ?? decomposition.inferredCapabilities[0] ?? bounty.category;
  }

  const searchCity = bounty.location.city ?? '';
  const searchCountry = bounty.location.country ?? '';

  return {
    needsMatching: true,
    reason: 'Bounty is open with fewer than 3 applications',
    searchSkill,
    searchCity,
    searchCountry,
  };
}

// ---------------------------------------------------------------------------
// Function 2: findCandidatesForBounty
// ---------------------------------------------------------------------------

interface SearchHumanResult {
  id: string;
  name: string;
  city?: string;
  state?: string;
  country?: string;
  skills?: string[];
  bio?: string;
  headline?: string;
  isProfileComplete?: boolean;
  isVerified?: boolean;
}

interface FindCandidatesBountyInput {
  id: string;
  title: string;
  description: string;
  skillsNeeded: string[];
  location: {
    city?: string;
    state?: string;
    country?: string;
    isRemoteAllowed?: boolean;
  };
}

interface McpClient {
  search_humans: (params: Record<string, unknown>) => Promise<Record<string, unknown>>;
}

export async function findCandidatesForBounty(
  bounty: FindCandidatesBountyInput & { applicationCount: number; status: string; category?: string },
  mcp: McpClient
): Promise<BountyMatchCandidate[]> {
  const analysis = analyzeBounty({
    ...bounty,
    category: bounty.category ?? '',
  });

  if (!analysis.needsMatching) {
    return [];
  }

  // Build list of search terms to try
  const searchTerms: string[] = [];

  if (bounty.skillsNeeded.length > 0) {
    searchTerms.push(...bounty.skillsNeeded);
  } else {
    const decomposition = decomposeTask(`${bounty.title} ${bounty.description}`);
    searchTerms.push(...decomposition.searchTerms);
  }

  // De-duplicate while preserving order
  const uniqueTerms = [...new Set(searchTerms)];

  // Collect humans from all searches, de-duplicating by id
  const humanMap = new Map<string, SearchHumanResult>();

  for (const term of uniqueTerms) {
    const searchParams: Record<string, unknown> = { skill: term };
    if (analysis.searchCity) searchParams.city = analysis.searchCity;
    if (analysis.searchCountry) searchParams.country = analysis.searchCountry;

    const response = await mcp.search_humans(searchParams);
    const humans = (response.humans as SearchHumanResult[]) ?? [];
    for (const human of humans) {
      if (!humanMap.has(human.id)) {
        humanMap.set(human.id, human);
      }
    }
  }

  if (humanMap.size === 0) {
    return [];
  }

  // Score each human
  const bountyContext: BountyContext = {
    skill: analysis.searchSkill,
    title: bounty.title,
    description: bounty.description,
    city: bounty.location.city ?? '',
    country: bounty.location.country ?? '',
    budget: 0,
  };

  const scored: BountyMatchCandidate[] = [];

  for (const human of humanMap.values()) {
    const humanContext: HumanContext = {
      skills: human.skills ?? [],
      bio: human.bio ?? '',
      headline: human.headline ?? '',
      isProfileComplete: human.isProfileComplete ?? false,
      isVerified: human.isVerified ?? false,
    };

    const proximity = scoreProximity(
      human.city ?? '',
      human.state ?? '',
      human.country ?? '',
      bounty.location.city ?? '',
      bounty.location.state ?? '',
      bounty.location.country ?? ''
    );

    const fitResult = assessBountyFit(bountyContext, humanContext);

    // Use commuter score of 0 — we don't have commuter data at this stage
    const compositeScore = computeProximityWeightedScore(
      proximity.score,
      fitResult.fitScore,
      0
    );

    scored.push({
      bountyId: bounty.id,
      bountyTitle: bounty.title,
      humanId: human.id,
      humanName: human.name,
      humanCity: human.city ?? '',
      humanState: human.state ?? '',
      proximityScore: proximity.score,
      bountyFitScore: fitResult.fitScore,
      compositeScore,
      reasoning: fitResult.reasoning,
      action: 'skip', // assigned below
    });
  }

  // Sort by compositeScore descending
  scored.sort((a, b) => b.compositeScore - a.compositeScore);

  // Mark top 3 with compositeScore >= MIN_CONTACT_SCORE as 'contact'
  let contactCount = 0;
  for (const candidate of scored) {
    if (contactCount < MAX_CONTACT_CANDIDATES && candidate.compositeScore >= MIN_CONTACT_SCORE) {
      candidate.action = 'contact';
      contactCount++;
    } else {
      candidate.action = 'skip';
    }
  }

  return scored;
}

// ---------------------------------------------------------------------------
// Function 3: buildContactMessage
// ---------------------------------------------------------------------------

export function buildContactMessage(
  bounty: { title: string; description: string; city?: string; price?: number },
  candidateName: string
): string {
  const locationPart = bounty.city ? ` in ${bounty.city}` : '';
  const pricePart = bounty.price !== undefined ? ` for $${bounty.price}` : '';

  return `Hi ${candidateName}, a task was posted that matches your skills: '${bounty.title}'${locationPart}${pricePart}. Based on your profile, you'd be a great fit. Check it out on RentAHuman!`;
}
