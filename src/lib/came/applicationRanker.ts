// CAME — Application Ranking Engine
// Fetches, scores, and ranks all applications for a bounty.
// Optionally auto-accepts the top candidate when thresholds are met.

import { scoreApplications, type ApplicationData, type ScoredApplication } from './applicationScorer';
import { shouldAutoAccept, autoAcceptTopCandidate, type AutoAcceptCandidate } from './autoAccept';

// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------

export interface RankingResult {
  bountyId: string;
  totalApplications: number;
  ranked: ScoredApplication[];
  topCandidate: ScoredApplication | null;
  autoAcceptEligible: boolean;
  autoAcceptResult?: { accepted: boolean; reason: string };
  summary: string;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function toAutoAcceptCandidate(bountyId: string, scored: ScoredApplication): AutoAcceptCandidate {
  const humanName =
    (scored.humanProfile.name as string | undefined) ??
    (scored.humanProfile.humanName as string | undefined) ??
    'Applicant';

  return {
    applicationId: scored.application.applicationId,
    bountyId,
    humanId: scored.application.humanId,
    humanName,
    bountyFitScore: scored.bountyFit.fitScore,
    commuterScore: scored.commuterScore,
    compositeScore: scored.compositeScore,
    hireStrategy: scored.hireStrategy,
  };
}

function buildSummary(
  bountyId: string,
  total: number,
  topCandidate: ScoredApplication | null,
  autoAcceptEligible: boolean,
  autoAcceptResult: { accepted: boolean; reason: string } | undefined
): string {
  if (total === 0) {
    return `Bounty ${bountyId}: no pending applications found.`;
  }

  const topLine = topCandidate
    ? `Top candidate scored ${topCandidate.compositeScore}/100 (fit: ${topCandidate.bountyFit.fitScore}, commuter: ${topCandidate.commuterScore}).`
    : 'No top candidate identified.';

  let autoLine = '';
  if (!autoAcceptEligible) {
    autoLine = ' Auto-accept: not eligible.';
  } else if (autoAcceptResult?.accepted) {
    autoLine = ' Auto-accept: accepted.';
  } else if (autoAcceptResult) {
    autoLine = ` Auto-accept: skipped — ${autoAcceptResult.reason}.`;
  }

  return `Bounty ${bountyId}: ranked ${total} application${total === 1 ? '' : 's'}. ${topLine}${autoLine}`;
}

// ---------------------------------------------------------------------------
// Main ranking function
// ---------------------------------------------------------------------------

/**
 * Fetch all pending applications for a bounty, score and rank them,
 * then optionally auto-accept the top candidate if thresholds are met.
 */
export async function rankAndProcessApplications(
  bountyId: string,
  bountyContext: { skill: string; title: string; description: string; city: string; country: string; budget: number },
  mcp: {
    get_bounty_applications: (params: Record<string, unknown>) => Promise<Record<string, unknown>>;
    get_human: (params: { humanId: string }) => Promise<Record<string, unknown>>;
    accept_application: (params: Record<string, unknown>) => Promise<Record<string, unknown>>;
  },
  options?: { autoAcceptEnabled?: boolean }
): Promise<RankingResult> {
  const autoAcceptEnabled = options?.autoAcceptEnabled ?? true;

  // 1. Fetch pending applications
  const response = await mcp.get_bounty_applications({ bountyId, status: 'pending' });
  const rawApplications = (response.applications as Array<Record<string, unknown>> | undefined) ?? [];

  // 2. Map to ApplicationData
  const applications: ApplicationData[] = rawApplications.map(app => ({
    applicationId: (app.id as string | undefined) ?? (app.applicationId as string),
    humanId: app.humanId as string,
    coverLetter: app.coverLetter as string | undefined,
    proposedPrice: app.proposedPrice as number | undefined,
    status: (app.status as ApplicationData['status']) ?? 'pending',
  }));

  // 3. Score and rank
  const ranked = await scoreApplications(applications, bountyContext, mcp);

  // 4. Identify top candidate (rank 1)
  const topCandidate = ranked.find(r => r.rank === 1) ?? null;

  // 5. Determine auto-accept eligibility
  let autoAcceptEligible = false;
  let autoAcceptResult: { accepted: boolean; reason: string } | undefined;

  if (topCandidate !== null) {
    const candidate = toAutoAcceptCandidate(bountyId, topCandidate);
    const eligibility = shouldAutoAccept(candidate);
    autoAcceptEligible = eligibility.accept;

    if (autoAcceptEnabled && autoAcceptEligible) {
      const result = await autoAcceptTopCandidate(candidate, mcp);
      autoAcceptResult = { accepted: result.accepted, reason: result.reason };
    }
  }

  const summary = buildSummary(bountyId, ranked.length, topCandidate, autoAcceptEligible, autoAcceptResult);

  return {
    bountyId,
    totalApplications: ranked.length,
    ranked,
    topCandidate,
    autoAcceptEligible,
    autoAcceptResult,
    summary,
  };
}

// ---------------------------------------------------------------------------
// Overwhelmed bounty detector
// ---------------------------------------------------------------------------

/**
 * Identify bounties with 10+ pending applications that still have open spots.
 * Returns the list sorted by applicationCount descending (most overwhelmed first).
 */
export function identifyOverwhelmedBounties(
  bounties: Array<{
    id: string;
    title: string;
    applicationCount: number;
    status: string;
    spotsFilled: number;
    spotsAvailable: number;
  }>
): Array<{ id: string; title: string; applicationCount: number }> {
  return bounties
    .filter(b => b.status === 'open' && b.applicationCount >= 10 && b.spotsFilled < b.spotsAvailable)
    .sort((a, b) => b.applicationCount - a.applicationCount)
    .map(({ id, title, applicationCount }) => ({ id, title, applicationCount }));
}
