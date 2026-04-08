// CAME — Application Scorer
// Enriches and ranks bounty applications by bounty-fit + commuter verification scores.

import { assessBountyFit, type BountyContext, type BountyFitResult } from './bountyFitAssessor';
import { extractSignals, verifyCommuter, type CommuterVerification } from './commuterVerification';
import { determineStrategy, type HireStrategy } from './agentHire';

// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------

export interface ApplicationData {
  applicationId: string;
  humanId: string;
  coverLetter?: string;
  proposedPrice?: number;
  status: 'pending' | 'accepted' | 'rejected' | 'withdrawn';
}

export interface ScoredApplication {
  application: ApplicationData;
  humanProfile: Record<string, unknown>;
  bountyFit: {
    fitScore: number;
    fitLevel: string;
    reasoning: string;
    matchedSignals: Array<{ signal: string; weight: number }>;
  };
  commuterScore: number;
  commuterTier: string;
  hireStrategy: string;
  compositeScore: number;
  rank: number;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Compute a weighted composite score: 60% bounty fit + 40% commuter score.
 */
export function computeCompositeScore(bountyFitScore: number, commuterScore: number): number {
  return Math.round(bountyFitScore * 0.6 + commuterScore * 0.4);
}

function extractHumanContext(profile: Record<string, unknown>) {
  const skills = (profile.skills as string[] | undefined) ?? [];
  const bio = (profile.bio as string | undefined) ?? '';
  const headline = (profile.headline as string | undefined) ?? '';
  const isProfileComplete = (profile.isProfileComplete as boolean | undefined) ?? false;
  const isVerified = (profile.isVerified as boolean | undefined) ?? false;
  const capabilityMatchPercentage = profile.capabilityMatchPercentage as number | undefined;

  return { skills, bio, headline, isProfileComplete, isVerified, capabilityMatchPercentage };
}

function buildZeroScoredApplication(
  application: ApplicationData,
  rank: number
): ScoredApplication {
  return {
    application,
    humanProfile: {},
    bountyFit: {
      fitScore: 0,
      fitLevel: 'weak',
      reasoning: 'Profile unavailable.',
      matchedSignals: [],
    },
    commuterScore: 0,
    commuterTier: 'new',
    hireStrategy: 'notify_only',
    compositeScore: 0,
    rank,
  };
}

// ---------------------------------------------------------------------------
// Main scorer
// ---------------------------------------------------------------------------

/**
 * Score and rank all applications for a bounty.
 *
 * For each application:
 *  1. Fetch the human profile via mcp.get_human
 *  2. Assess bounty fit (skills, bio, trust signals)
 *  3. Compute commuter verification score
 *  4. Determine hire strategy
 *  5. Compute composite score (60% fit + 40% commuter)
 *
 * Applications are sorted by compositeScore descending and assigned 1-indexed ranks.
 * If get_human fails for an application it receives compositeScore=0 and ranks last.
 */
export async function scoreApplications(
  applications: ApplicationData[],
  bountyContext: BountyContext,
  mcp: { get_human: (params: { humanId: string }) => Promise<Record<string, unknown>> }
): Promise<ScoredApplication[]> {
  if (applications.length === 0) return [];

  type IntermediateResult =
    | { kind: 'scored'; application: ApplicationData; profile: Record<string, unknown>; bountyFit: BountyFitResult; verification: CommuterVerification; hireStrategy: HireStrategy; compositeScore: number }
    | { kind: 'failed'; application: ApplicationData };

  const intermediates: IntermediateResult[] = await Promise.all(
    applications.map(async (application): Promise<IntermediateResult> => {
      try {
        const profile = await mcp.get_human({ humanId: application.humanId });

        const humanContext = extractHumanContext(profile);
        const bountyFit = assessBountyFit(bountyContext, humanContext);

        // Extract commuter signals — use 0 for commute minutes since we don't
        // have distance data in applications; the raw profile has maxCommuteMinutes.
        const maxCommuteMinutes = (profile.maxCommuteMinutes as number | undefined) ?? 60;
        const signals = extractSignals(profile, 0, maxCommuteMinutes);
        const verification = verifyCommuter(signals);

        const hireStrategy = determineStrategy(verification, bountyFit);
        const compositeScore = computeCompositeScore(bountyFit.fitScore, verification.score);

        return { kind: 'scored', application, profile, bountyFit, verification, hireStrategy, compositeScore };
      } catch {
        return { kind: 'failed', application };
      }
    })
  );

  // Sort: scored applications first by compositeScore desc, failed last
  const sorted = [...intermediates].sort((a, b) => {
    if (a.kind === 'failed' && b.kind === 'failed') return 0;
    if (a.kind === 'failed') return 1;
    if (b.kind === 'failed') return -1;
    return b.compositeScore - a.compositeScore;
  });

  return sorted.map((result, index): ScoredApplication => {
    const rank = index + 1;

    if (result.kind === 'failed') {
      return buildZeroScoredApplication(result.application, rank);
    }

    const { application, profile, bountyFit, verification, hireStrategy, compositeScore } = result;

    return {
      application,
      humanProfile: profile,
      bountyFit: {
        fitScore: bountyFit.fitScore,
        fitLevel: bountyFit.fitLevel,
        reasoning: bountyFit.reasoning,
        matchedSignals: bountyFit.matchedSignals.map(s => ({ signal: s.signal, weight: s.weight })),
      },
      commuterScore: verification.score,
      commuterTier: verification.tier,
      hireStrategy,
      compositeScore,
      rank,
    };
  });
}
