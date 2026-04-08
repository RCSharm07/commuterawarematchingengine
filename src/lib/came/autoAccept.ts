// CAME — Auto-Accept for Perfect Matches
// Auto-accepts the top applicant when bounty-fit >= 70 and commuter score >= 50.

export interface AutoAcceptThresholds {
  minBountyFit: number;    // default 70
  minCommuterScore: number; // default 50
}

export const DEFAULT_THRESHOLDS: AutoAcceptThresholds = {
  minBountyFit: 70,
  minCommuterScore: 50,
};

export interface AutoAcceptCandidate {
  applicationId: string;
  bountyId: string;
  humanId: string;
  humanName: string;
  bountyFitScore: number;
  commuterScore: number;
  compositeScore: number;
  hireStrategy: string;
}

export interface AutoAcceptResult {
  accepted: boolean;
  candidate: AutoAcceptCandidate;
  reason: string;
  mcpResult?: Record<string, unknown>;
  error?: string;
}

export function shouldAutoAccept(
  candidate: AutoAcceptCandidate,
  thresholds?: AutoAcceptThresholds
): { accept: boolean; reason: string } {
  const t = thresholds ?? DEFAULT_THRESHOLDS;

  if (candidate.bountyFitScore >= t.minBountyFit && candidate.commuterScore >= t.minCommuterScore) {
    return {
      accept: true,
      reason: `Strong fit (${candidate.bountyFitScore}) + verified commuter (${candidate.commuterScore}) — auto-accepting`,
    };
  }

  if (candidate.bountyFitScore < t.minBountyFit) {
    return {
      accept: false,
      reason: `Bounty fit ${candidate.bountyFitScore} below threshold ${t.minBountyFit}`,
    };
  }

  return {
    accept: false,
    reason: `Commuter score ${candidate.commuterScore} below threshold ${t.minCommuterScore}`,
  };
}

export async function autoAcceptTopCandidate(
  candidate: AutoAcceptCandidate,
  mcp: { accept_application: (params: Record<string, unknown>) => Promise<Record<string, unknown>> },
  thresholds?: AutoAcceptThresholds
): Promise<AutoAcceptResult> {
  const decision = shouldAutoAccept(candidate, thresholds);

  if (!decision.accept) {
    return { accepted: false, candidate, reason: decision.reason };
  }

  try {
    const result = await mcp.accept_application({
      bountyId: candidate.bountyId,
      applicationId: candidate.applicationId,
      response: `Hi ${candidate.humanName}, you've been selected for this task based on your strong profile match. Looking forward to working with you!`,
    });
    return { accepted: true, candidate, reason: decision.reason, mcpResult: result };
  } catch (err) {
    return {
      accepted: false,
      candidate,
      reason: decision.reason,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
