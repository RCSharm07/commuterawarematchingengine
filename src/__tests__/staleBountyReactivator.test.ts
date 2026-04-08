import {
  identifyStaleBounties,
  buildReactivationPlan,
  generateReactivationReport,
  type StaleBounty,
} from '@/lib/came/staleBountyReactivator';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function daysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString();
}

function yesterday(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return d.toISOString();
}

const baseBounty = {
  id: 'b1',
  title: 'Apartment Vacuuming in SF',
  description: 'Need someone to vacuum my apartment in SF',
  skillsNeeded: ['cleaning'],
  status: 'open' as const,
  location: { city: 'San Francisco', state: 'CA', country: 'US' },
  applicationCount: 0,
  createdAt: daysAgo(6),
  deadline: yesterday(),
};

// ---------------------------------------------------------------------------
// identifyStaleBounties
// ---------------------------------------------------------------------------

describe('identifyStaleBounties', () => {
  it('identifies critical bounties (0 apps, deadline passed)', () => {
    const results = identifyStaleBounties([baseBounty]);
    expect(results).toHaveLength(1);
    expect(results[0].staleness).toBe('critical');
    expect(results[0].applicationCount).toBe(0);
  });

  it('identifies critical bounties (0 apps, 5+ days, no deadline)', () => {
    const bounty = { ...baseBounty, createdAt: daysAgo(6), deadline: undefined };
    const results = identifyStaleBounties([bounty]);
    expect(results).toHaveLength(1);
    expect(results[0].staleness).toBe('critical');
  });

  it('identifies stale bounties (0 apps, 2+ days, no deadline)', () => {
    const bounty = {
      ...baseBounty,
      id: 'b2',
      title: 'Check restaurant line in NYC',
      createdAt: daysAgo(3),
      deadline: undefined,
      location: { city: 'New York', state: 'NY', country: 'US' },
    };
    const results = identifyStaleBounties([bounty]);
    expect(results).toHaveLength(1);
    expect(results[0].staleness).toBe('stale');
  });

  it('identifies aging bounties (<3 apps, 3+ days)', () => {
    const bounty = {
      ...baseBounty,
      id: 'b3',
      title: 'Japanese cigarettes delivery',
      applicationCount: 2,
      createdAt: daysAgo(4),
      deadline: undefined,
    };
    const results = identifyStaleBounties([bounty]);
    expect(results).toHaveLength(1);
    expect(results[0].staleness).toBe('aging');
  });

  it('excludes non-open bounties', () => {
    const closed = { ...baseBounty, status: 'closed' as const };
    const filled = { ...baseBounty, id: 'b4', status: 'filled' as const };
    expect(identifyStaleBounties([closed, filled])).toHaveLength(0);
  });

  it('excludes healthy bounties (3+ apps)', () => {
    const healthy = { ...baseBounty, applicationCount: 5, createdAt: daysAgo(1) };
    expect(identifyStaleBounties([healthy])).toHaveLength(0);
  });

  it('sorts critical first, then stale, then aging', () => {
    const critical = { ...baseBounty, id: 'c1', applicationCount: 0, createdAt: daysAgo(6) };
    const stale = {
      ...baseBounty,
      id: 's1',
      applicationCount: 0,
      createdAt: daysAgo(3),
      deadline: undefined,
    };
    const aging = {
      ...baseBounty,
      id: 'a1',
      applicationCount: 2,
      createdAt: daysAgo(4),
      deadline: undefined,
    };
    const results = identifyStaleBounties([aging, stale, critical]);
    expect(results[0].staleness).toBe('critical');
    expect(results[1].staleness).toBe('stale');
    expect(results[2].staleness).toBe('aging');
  });

  it('correctly calculates daysSinceCreation', () => {
    const bounty = { ...baseBounty, createdAt: daysAgo(4), deadline: undefined };
    const results = identifyStaleBounties([bounty]);
    expect(results[0].daysSinceCreation).toBe(4);
  });

  it('maps location fields onto StaleBounty', () => {
    const results = identifyStaleBounties([baseBounty]);
    expect(results[0].city).toBe('San Francisco');
    expect(results[0].state).toBe('CA');
    expect(results[0].country).toBe('US');
  });
});

// ---------------------------------------------------------------------------
// buildReactivationPlan
// ---------------------------------------------------------------------------

const staleCritical: StaleBounty = {
  id: 'b1',
  title: 'Apartment Vacuuming in SF',
  description: 'Vacuum my apartment',
  skillsNeeded: ['cleaning'],
  city: 'San Francisco',
  state: 'CA',
  country: 'US',
  applicationCount: 0,
  daysSinceCreation: 6,
  staleness: 'critical',
  reason: '0 applications and deadline has passed',
};

const staleNoSkills: StaleBounty = {
  ...staleCritical,
  id: 'b2',
  title: 'food delivery errand',
  skillsNeeded: [],
  staleness: 'stale',
  reason: '0 applications for 3 days',
};

describe('buildReactivationPlan', () => {
  it('uses skillsNeeded as search terms when available', () => {
    const plan = buildReactivationPlan(staleCritical);
    expect(plan.searchTerms).toContain('cleaning');
  });

  it('uses decomposeTask when skillsNeeded is empty', () => {
    const plan = buildReactivationPlan(staleNoSkills);
    // decomposeTask('food delivery errand') → delivery + food + errands terms
    expect(plan.searchTerms.length).toBeGreaterThan(0);
  });

  it('always sets expandedSearch to true', () => {
    expect(buildReactivationPlan(staleCritical).expandedSearch).toBe(true);
    expect(buildReactivationPlan(staleNoSkills).expandedSearch).toBe(true);
  });

  it('includes standard actions for all stale bounties', () => {
    const plan = buildReactivationPlan(staleCritical);
    expect(plan.actions).toContain('Search nearby cities with capability matching');
    expect(plan.actions).toContain('Contact top 3 candidates via conversation');
  });

  it('adds price increase suggestion for critical bounties', () => {
    const plan = buildReactivationPlan(staleCritical);
    expect(plan.actions).toContain(
      'Consider updating bounty description or increasing price'
    );
  });

  it('does not add price suggestion for non-critical bounties', () => {
    const aging: StaleBounty = { ...staleCritical, staleness: 'aging', applicationCount: 2 };
    const plan = buildReactivationPlan(aging);
    expect(plan.actions).not.toContain(
      'Consider updating bounty description or increasing price'
    );
  });

  it('estimates candidates based on search terms count * 3', () => {
    const plan = buildReactivationPlan(staleCritical); // 1 skill
    expect(plan.estimatedCandidates).toBe(1 * 3);
  });

  it('attaches the original bounty to the plan', () => {
    const plan = buildReactivationPlan(staleCritical);
    expect(plan.bounty).toBe(staleCritical);
  });
});

// ---------------------------------------------------------------------------
// generateReactivationReport
// ---------------------------------------------------------------------------

const criticalBounty: StaleBounty = {
  ...staleCritical,
  reason: '0 applications and deadline has passed',
};

const staleBounty: StaleBounty = {
  id: 's1',
  title: 'Check restaurant line in NYC',
  description: 'Stand in line',
  skillsNeeded: [],
  city: 'New York',
  state: 'NY',
  country: 'US',
  applicationCount: 0,
  daysSinceCreation: 7,
  staleness: 'stale',
  reason: '0 applications for 7 days',
};

const agingBounty: StaleBounty = {
  id: 'a1',
  title: 'Japanese cigarettes delivery',
  description: 'Deliver Japanese cigarettes',
  skillsNeeded: ['delivery'],
  city: 'Los Angeles',
  state: 'CA',
  country: 'US',
  applicationCount: 6,
  daysSinceCreation: 2,
  staleness: 'aging',
  reason: 'fewer than 3 applications after 3+ days',
};

describe('generateReactivationReport', () => {
  it('returns empty message when no stale bounties', () => {
    const report = generateReactivationReport([]);
    expect(report).toContain('No stale bounties');
  });

  it('includes report header', () => {
    const report = generateReactivationReport([criticalBounty]);
    expect(report).toContain('CAME Stale Bounty Report');
  });

  it('includes count of bounties needing attention', () => {
    const report = generateReactivationReport([criticalBounty, staleBounty, agingBounty]);
    expect(report).toContain('3 bounties need attention');
  });

  it('includes CRITICAL section for critical bounties', () => {
    const report = generateReactivationReport([criticalBounty]);
    expect(report).toContain('CRITICAL');
    expect(report).toContain('Apartment Vacuuming in SF');
  });

  it('includes STALE section for stale bounties', () => {
    const report = generateReactivationReport([staleBounty]);
    expect(report).toContain('STALE');
    expect(report).toContain('Check restaurant line in NYC');
  });

  it('includes AGING section for aging bounties', () => {
    const report = generateReactivationReport([agingBounty]);
    expect(report).toContain('AGING');
    expect(report).toContain('Japanese cigarettes delivery');
  });

  it('includes all staleness levels when all present', () => {
    const report = generateReactivationReport([criticalBounty, staleBounty, agingBounty]);
    expect(report).toContain('CRITICAL');
    expect(report).toContain('STALE');
    expect(report).toContain('AGING');
  });

  it('shows app count and days for each bounty', () => {
    const report = generateReactivationReport([criticalBounty]);
    expect(report).toContain('0 apps');
    expect(report).toContain('6 days');
  });
});
