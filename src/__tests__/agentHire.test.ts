import {
  determineStrategy,
  buildHirePlan,
  type HireCandidate,
} from '@/lib/came/agentHire';
import type { Bounty, HumanSearchResult } from '@/lib/came/types';
import type { CommuterVerification } from '@/lib/came/commuterVerification';

const bounty: Bounty = {
  id: 'b1', title: 'Interior design in Arlington',
  description: 'Stage a 2BR apartment', skill: 'interior design',
  city: 'Arlington', state: 'TX', country: 'US',
  budget: 120, spotsAvailable: 1, status: 'open',
  creatorId: 'u1', createdAt: new Date(),
};

function makeCandidate(
  id: string, name: string, score: number, commute: number,
  tier: 'verified' | 'established' | 'new' = 'new'
): HireCandidate {
  const verification: CommuterVerification = {
    tier, score, label: tier, badges: [], commuteConfidence: 'high',
  };
  const human: HumanSearchResult = {
    id, name, skills: ['interior design'], city: 'Dallas', state: 'TX',
    country: 'US', hourlyRate: 50, email: `${id}@test.com`,
    maxCommuteMinutes: 60, transportMode: 'car',
    isAvailableNow: true, tasksCompleted: 0, lastLoginAt: new Date(),
    commuteFrom: 'Dallas', commuteFromState: 'TX', commuteMinutes: commute,
  };
  return { human, verification, strategy: determineStrategy(verification) };
}

describe('determineStrategy', () => {
  it('returns auto_hire for score >= 50', () => {
    expect(determineStrategy({ tier: 'verified', score: 50, label: '', badges: [], commuteConfidence: 'high' }))
      .toBe('auto_hire');
    expect(determineStrategy({ tier: 'verified', score: 80, label: '', badges: [], commuteConfidence: 'high' }))
      .toBe('auto_hire');
  });

  it('returns conversation_first for score 25-49', () => {
    expect(determineStrategy({ tier: 'established', score: 25, label: '', badges: [], commuteConfidence: 'medium' }))
      .toBe('conversation_first');
    expect(determineStrategy({ tier: 'established', score: 49, label: '', badges: [], commuteConfidence: 'medium' }))
      .toBe('conversation_first');
  });

  it('returns notify_only for score < 25', () => {
    expect(determineStrategy({ tier: 'new', score: 0, label: '', badges: [], commuteConfidence: 'low' }))
      .toBe('notify_only');
    expect(determineStrategy({ tier: 'new', score: 24, label: '', badges: [], commuteConfidence: 'low' }))
      .toBe('notify_only');
  });
});

describe('buildHirePlan', () => {
  it('produces auto_hire action for verified commuter', () => {
    const candidates = [makeCandidate('h1', 'Jack', 55, 25, 'verified')];
    const plan = buildHirePlan(bounty, candidates);

    expect(plan.actions).toHaveLength(1);
    expect(plan.actions[0].type).toBe('auto_hire');
    expect(plan.actions[0].tool).toBe('rent_human');
    expect(plan.actions[0].toolParams.humanId).toBe('h1');
    expect(plan.actions[0].toolParams.price).toBe(120);
  });

  it('produces conversation_first action for established commuter', () => {
    const candidates = [makeCandidate('h2', 'Elena', 35, 20, 'established')];
    const plan = buildHirePlan(bounty, candidates);

    expect(plan.actions).toHaveLength(1);
    expect(plan.actions[0].type).toBe('conversation_first');
    expect(plan.actions[0].tool).toBe('start_conversation');
    expect(plan.actions[0].toolParams.messageType).toBe('task_request');
  });

  it('produces notify_only action for new users', () => {
    const candidates = [makeCandidate('h3', 'Wyatt', 7, 90, 'new')];
    const plan = buildHirePlan(bounty, candidates);

    expect(plan.actions).toHaveLength(1);
    expect(plan.actions[0].type).toBe('notify_only');
    expect(plan.actions[0].tool).toBe('email_notification');
  });

  it('sorts by score descending, then commute ascending', () => {
    const candidates = [
      makeCandidate('low', 'Low', 10, 30, 'new'),
      makeCandidate('high', 'High', 60, 25, 'verified'),
      makeCandidate('mid', 'Mid', 35, 20, 'established'),
    ];
    const plan = buildHirePlan(bounty, candidates);

    expect(plan.actions[0].humanName).toBe('High');
    expect(plan.actions[1].humanName).toBe('Mid');
    expect(plan.actions[2].humanName).toBe('Low');
  });

  it('only auto-hires the top candidate', () => {
    const candidates = [
      makeCandidate('h1', 'Best', 70, 15, 'verified'),
      makeCandidate('h2', 'Second', 55, 20, 'verified'),
    ];
    const plan = buildHirePlan(bounty, candidates);

    expect(plan.actions[0].type).toBe('auto_hire');
    expect(plan.actions[0].humanName).toBe('Best');
    // Second verified commuter gets conversation, not auto-hire
    expect(plan.actions[1].type).toBe('conversation_first');
  });

  it('includes commute info in auto_hire task description', () => {
    const candidates = [makeCandidate('h1', 'Jack', 55, 25, 'verified')];
    const plan = buildHirePlan(bounty, candidates);
    const desc = plan.actions[0].toolParams.taskDescription as string;

    expect(desc).toContain('~25 min');
    expect(desc).toContain('Dallas');
    expect(desc).toContain('Arlington');
  });

  it('includes bounty details in conversation message', () => {
    const candidates = [makeCandidate('h1', 'Elena', 35, 20, 'established')];
    const plan = buildHirePlan(bounty, candidates);
    const msg = plan.actions[0].toolParams.message as string;

    expect(msg).toContain('Elena');
    expect(msg).toContain('interior design');
    expect(msg).toContain('Arlington');
    expect(msg).toContain('$120');
    expect(msg).toContain('~20 min');
  });

  it('generates correct summary', () => {
    const candidates = [
      makeCandidate('h1', 'A', 60, 15, 'verified'),
      makeCandidate('h2', 'B', 35, 20, 'established'),
      makeCandidate('h3', 'C', 10, 90, 'new'),
    ];
    const plan = buildHirePlan(bounty, candidates);

    expect(plan.summary).toContain('3 candidates');
    expect(plan.summary).toContain('1 auto-hire');
    expect(plan.summary).toContain('1 conversation-first');
    expect(plan.summary).toContain('1 notify-only');
  });

  it('handles empty candidates', () => {
    const plan = buildHirePlan(bounty, []);
    expect(plan.actions).toHaveLength(0);
    expect(plan.summary).toContain('0 candidates');
  });

  it('breaks score ties by shorter commute', () => {
    const candidates = [
      makeCandidate('far', 'Far', 40, 45, 'established'),
      makeCandidate('close', 'Close', 40, 15, 'established'),
    ];
    const plan = buildHirePlan(bounty, candidates);

    expect(plan.actions[0].humanName).toBe('Close');
    expect(plan.actions[1].humanName).toBe('Far');
  });
});

describe('determineStrategy — bounty-fit integration', () => {
  it('downgrades auto_hire to conversation_first when bountyFit is partial', () => {
    const strategy = determineStrategy(
      { tier: 'verified', score: 55, label: '', badges: [], commuteConfidence: 'high' },
      { fitScore: 45, fitLevel: 'partial', matchedSignals: [], reasoning: '' }
    );
    expect(strategy).toBe('conversation_first');
  });

  it('keeps auto_hire when both commuter and bountyFit are strong', () => {
    const strategy = determineStrategy(
      { tier: 'verified', score: 60, label: '', badges: [], commuteConfidence: 'high' },
      { fitScore: 80, fitLevel: 'strong', matchedSignals: [], reasoning: '' }
    );
    expect(strategy).toBe('auto_hire');
  });

  it('forces notify_only when bountyFit is weak regardless of commuter score', () => {
    const strategy = determineStrategy(
      { tier: 'verified', score: 70, label: '', badges: [], commuteConfidence: 'high' },
      { fitScore: 15, fitLevel: 'weak', matchedSignals: [], reasoning: '' }
    );
    expect(strategy).toBe('notify_only');
  });

  it('keeps existing behavior when bountyFit is not provided', () => {
    expect(determineStrategy({ tier: 'verified', score: 55, label: '', badges: [], commuteConfidence: 'high' })).toBe('auto_hire');
    expect(determineStrategy({ tier: 'established', score: 35, label: '', badges: [], commuteConfidence: 'medium' })).toBe('conversation_first');
    expect(determineStrategy({ tier: 'new', score: 10, label: '', badges: [], commuteConfidence: 'low' })).toBe('notify_only');
  });
});
