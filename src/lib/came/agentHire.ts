/**
 * CAME v2 — Agent-Driven Commuter Hiring
 *
 * Orchestrates the autonomous hiring pipeline:
 * - Verified Commuter (50+) → rent_human directly (auto-hire)
 * - Established (25-49) → start_conversation first, then personal bounty
 * - New (<25) → notification only, let them apply to the bounty
 */

import type { Bounty, HumanSearchResult } from './types';
import type { CommuterVerification } from './commuterVerification';
import type { BountyFitResult } from './bountyFitAssessor';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type HireStrategy = 'auto_hire' | 'conversation_first' | 'notify_only';

export interface HireCandidate {
  human: HumanSearchResult;
  verification: CommuterVerification;
  strategy: HireStrategy;
}

export interface HireAction {
  type: HireStrategy;
  humanId: string;
  humanName: string;
  commuteMinutes: number;
  verificationTier: string;
  score: number;
  /** MCP tool to call */
  tool: string;
  /** Parameters for the MCP tool call */
  toolParams: Record<string, unknown>;
}

export interface HirePlan {
  bounty: Bounty;
  candidates: HireCandidate[];
  actions: HireAction[];
  summary: string;
}

// ---------------------------------------------------------------------------
// Strategy routing
// ---------------------------------------------------------------------------

export function determineStrategy(
  verification: CommuterVerification,
  bountyFit?: BountyFitResult
): HireStrategy {
  // If bounty fit is weak (<30), always notify_only — don't hire unfit humans
  if (bountyFit && bountyFit.fitScore < 30) return 'notify_only';

  // If commuter score is low, notify only
  if (verification.score < 25) return 'notify_only';

  // High commuter + strong fit → auto-hire
  if (verification.score >= 50 && (!bountyFit || bountyFit.fitScore >= 70)) return 'auto_hire';

  // Everything else → conversation first (confirm before committing)
  return 'conversation_first';
}

// ---------------------------------------------------------------------------
// Action builders
// ---------------------------------------------------------------------------

function buildAutoHireAction(
  human: HumanSearchResult,
  bounty: Bounty,
  verification: CommuterVerification
): HireAction {
  return {
    type: 'auto_hire',
    humanId: human.id,
    humanName: human.name,
    commuteMinutes: human.commuteMinutes ?? 0,
    verificationTier: verification.tier,
    score: verification.score,
    tool: 'rent_human',
    toolParams: {
      humanId: human.id,
      taskTitle: bounty.title,
      taskDescription: `${bounty.description}\n\nCommute: ~${human.commuteMinutes} min from ${human.commuteFrom}, ${human.commuteFromState} to ${bounty.city}, ${bounty.state}.`,
      price: bounty.budget,
      estimatedHours: 3,
    },
  };
}

function buildConversationAction(
  human: HumanSearchResult,
  bounty: Bounty,
  verification: CommuterVerification
): HireAction {
  const message = [
    `Hi ${human.name}, there's a ${bounty.skill} bounty in ${bounty.city}, ${bounty.state}`,
    `— about ~${human.commuteMinutes} min from you in ${human.commuteFrom}.`,
    `$${bounty.budget} fixed. Are you available to take this on?`,
  ].join(' ');

  return {
    type: 'conversation_first',
    humanId: human.id,
    humanName: human.name,
    commuteMinutes: human.commuteMinutes ?? 0,
    verificationTier: verification.tier,
    score: verification.score,
    tool: 'start_conversation',
    toolParams: {
      humanId: human.id,
      agentType: 'clawdbot',
      agentName: 'CAME Agent',
      subject: `${bounty.skill} bounty near you — $${bounty.budget}`,
      message,
      messageType: 'task_request',
      metadata: {
        taskTitle: bounty.title,
        taskDescription: bounty.description,
        offeredAmount: bounty.budget,
        estimatedHours: 3,
      },
    },
  };
}

function buildNotifyAction(
  human: HumanSearchResult,
  bounty: Bounty,
  verification: CommuterVerification
): HireAction {
  return {
    type: 'notify_only',
    humanId: human.id,
    humanName: human.name,
    commuteMinutes: human.commuteMinutes ?? 0,
    verificationTier: verification.tier,
    score: verification.score,
    tool: 'email_notification',
    toolParams: {
      to: human.email,
      bountyId: bounty.id,
      commuteMinutes: human.commuteMinutes,
    },
  };
}

// ---------------------------------------------------------------------------
// Plan builder
// ---------------------------------------------------------------------------

/**
 * Given a bounty and a list of commuter candidates with verification data,
 * produce a hire plan with prioritized actions.
 *
 * Rules:
 * - Only the top candidate (by score then distance) gets auto-hired
 * - Next 2 candidates get conversation-first outreach
 * - Remaining candidates get notification only
 */
export function buildHirePlan(
  bounty: Bounty,
  candidates: HireCandidate[]
): HirePlan {
  const sorted = [...candidates].sort((a, b) => {
    // Primary: higher verification score first
    if (b.verification.score !== a.verification.score) {
      return b.verification.score - a.verification.score;
    }
    // Secondary: shorter commute first
    return (a.human.commuteMinutes ?? 0) - (b.human.commuteMinutes ?? 0);
  });

  const actions: HireAction[] = sorted.map((candidate, index) => {
    const { human, verification, strategy } = candidate;

    // Top candidate: use their natural strategy (auto or conversation)
    if (index === 0 && strategy === 'auto_hire') {
      return buildAutoHireAction(human, bounty, verification);
    }

    // Positions 1-2: conversation-first for anyone with score >= 25
    if (index < 3 && (strategy === 'auto_hire' || strategy === 'conversation_first')) {
      return buildConversationAction(human, bounty, verification);
    }

    // Rest: notify only
    return buildNotifyAction(human, bounty, verification);
  });

  const autoCount = actions.filter(a => a.type === 'auto_hire').length;
  const convoCount = actions.filter(a => a.type === 'conversation_first').length;
  const notifyCount = actions.filter(a => a.type === 'notify_only').length;

  const parts: string[] = [];
  if (autoCount > 0) parts.push(`${autoCount} auto-hire`);
  if (convoCount > 0) parts.push(`${convoCount} conversation-first`);
  if (notifyCount > 0) parts.push(`${notifyCount} notify-only`);

  return {
    bounty,
    candidates: sorted,
    actions,
    summary: `${sorted.length} candidates: ${parts.join(', ')}`,
  };
}
