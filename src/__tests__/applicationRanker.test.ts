import {
  rankAndProcessApplications,
  identifyOverwhelmedBounties,
  type RankingResult,
} from '@/lib/came/applicationRanker';
import { scoreApplications } from '@/lib/came/applicationScorer';
import { autoAcceptTopCandidate, shouldAutoAccept } from '@/lib/came/autoAccept';

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------

jest.mock('@/lib/came/applicationScorer');
jest.mock('@/lib/came/autoAccept');

const mockScoreApplications = scoreApplications as jest.MockedFunction<typeof scoreApplications>;
const mockAutoAcceptTopCandidate = autoAcceptTopCandidate as jest.MockedFunction<typeof autoAcceptTopCandidate>;
const mockShouldAutoAccept = shouldAutoAccept as jest.MockedFunction<typeof shouldAutoAccept>;

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const bountyContext = {
  skill: 'plumbing',
  title: 'Fix kitchen sink',
  description: 'Leaking pipe under the kitchen sink needs repair.',
  city: 'Toronto',
  country: 'CA',
  budget: 120,
};

const mockScoredApp1 = {
  application: { applicationId: 'app1', humanId: 'h1', status: 'pending' as const, coverLetter: 'I can do this', proposedPrice: 50 },
  humanProfile: { humanId: 'h1', name: 'Alice Smith', skills: ['plumbing'] },
  bountyFit: { fitScore: 80, fitLevel: 'strong', reasoning: 'Good skill match', matchedSignals: [] },
  commuterScore: 65,
  commuterTier: 'verified',
  hireStrategy: 'auto_hire',
  compositeScore: 74,
  rank: 1,
};

const mockScoredApp2 = {
  application: { applicationId: 'app2', humanId: 'h2', status: 'pending' as const, coverLetter: 'Expert here', proposedPrice: 40 },
  humanProfile: { humanId: 'h2', name: 'Bob Jones', skills: ['general'] },
  bountyFit: { fitScore: 40, fitLevel: 'moderate', reasoning: 'Partial match', matchedSignals: [] },
  commuterScore: 30,
  commuterTier: 'new',
  hireStrategy: 'notify_only',
  compositeScore: 36,
  rank: 2,
};

const mockMcp = {
  get_bounty_applications: jest.fn(),
  get_human: jest.fn(),
  accept_application: jest.fn(),
};

const applicationsPayload = {
  success: true,
  applications: [
    { id: 'app1', humanId: 'h1', status: 'pending', coverLetter: 'I can do this', proposedPrice: 50 },
    { id: 'app2', humanId: 'h2', status: 'pending', coverLetter: 'Expert here', proposedPrice: 40 },
  ],
};

// ---------------------------------------------------------------------------
// identifyOverwhelmedBounties
// ---------------------------------------------------------------------------

describe('identifyOverwhelmedBounties', () => {
  const bounties = [
    { id: 'b1', title: 'Plumber needed', applicationCount: 25, status: 'open', spotsFilled: 0, spotsAvailable: 1 },
    { id: 'b2', title: 'Dog walker', applicationCount: 12, status: 'open', spotsFilled: 0, spotsAvailable: 2 },
    { id: 'b3', title: 'Cook for party', applicationCount: 5, status: 'open', spotsFilled: 0, spotsAvailable: 1 },
    { id: 'b4', title: 'Closed gig', applicationCount: 30, status: 'closed', spotsFilled: 1, spotsAvailable: 1 },
    { id: 'b5', title: 'Full already', applicationCount: 15, status: 'open', spotsFilled: 2, spotsAvailable: 2 },
    { id: 'b6', title: 'Exactly threshold', applicationCount: 10, status: 'open', spotsFilled: 0, spotsAvailable: 1 },
  ];

  it('returns bounties with 10 or more applications that are open and have open spots', () => {
    const result = identifyOverwhelmedBounties(bounties);
    const ids = result.map(b => b.id);
    expect(ids).toContain('b1');
    expect(ids).toContain('b2');
    expect(ids).toContain('b6');
  });

  it('excludes non-open bounties', () => {
    const result = identifyOverwhelmedBounties(bounties);
    const ids = result.map(b => b.id);
    expect(ids).not.toContain('b4');
  });

  it('excludes fully filled bounties', () => {
    const result = identifyOverwhelmedBounties(bounties);
    const ids = result.map(b => b.id);
    expect(ids).not.toContain('b5');
  });

  it('sorts by applicationCount descending (most overwhelmed first)', () => {
    const result = identifyOverwhelmedBounties(bounties);
    for (let i = 1; i < result.length; i++) {
      expect(result[i - 1].applicationCount).toBeGreaterThanOrEqual(result[i].applicationCount);
    }
    expect(result[0].id).toBe('b1');
  });

  it('returns empty array when all bounties are under the threshold', () => {
    const underThreshold = [
      { id: 'x1', title: 'Quick job', applicationCount: 3, status: 'open', spotsFilled: 0, spotsAvailable: 1 },
      { id: 'x2', title: 'Small task', applicationCount: 9, status: 'open', spotsFilled: 0, spotsAvailable: 1 },
    ];
    const result = identifyOverwhelmedBounties(underThreshold);
    expect(result).toEqual([]);
  });

  it('excludes bounties below threshold but keeps exactly-at-threshold ones', () => {
    const result = identifyOverwhelmedBounties(bounties);
    const ids = result.map(b => b.id);
    expect(ids).not.toContain('b3'); // applicationCount: 5
    expect(ids).toContain('b6');     // applicationCount: 10 — exactly at threshold
  });
});

// ---------------------------------------------------------------------------
// rankAndProcessApplications
// ---------------------------------------------------------------------------

describe('rankAndProcessApplications', () => {
  beforeEach(() => {
    jest.clearAllMocks();

    mockMcp.get_bounty_applications.mockResolvedValue(applicationsPayload);
    mockMcp.get_human.mockResolvedValue({ humanId: 'h1', name: 'Alice Smith', skills: ['plumbing'] });
    mockScoreApplications.mockResolvedValue([mockScoredApp1, mockScoredApp2]);
    mockAutoAcceptTopCandidate.mockResolvedValue({
      accepted: true,
      candidate: {
        applicationId: 'app1',
        bountyId: 'bounty-1',
        humanId: 'h1',
        humanName: 'Alice Smith',
        bountyFitScore: 80,
        commuterScore: 65,
        compositeScore: 74,
        hireStrategy: 'auto_hire',
      },
      reason: 'Strong fit (80) + verified commuter (65) — auto-accepting',
    });
    mockShouldAutoAccept.mockReturnValue({ accept: true, reason: 'Strong fit' });
  });

  it('returns ranked applications', async () => {
    const result = await rankAndProcessApplications('bounty-1', bountyContext, mockMcp);
    expect(result.ranked).toHaveLength(2);
    expect(result.ranked[0].rank).toBe(1);
    expect(result.ranked[1].rank).toBe(2);
  });

  it('identifies top candidate as rank 1', async () => {
    const result = await rankAndProcessApplications('bounty-1', bountyContext, mockMcp);
    expect(result.topCandidate).not.toBeNull();
    expect(result.topCandidate?.rank).toBe(1);
    expect(result.topCandidate?.application.applicationId).toBe('app1');
  });

  it('auto-accepts when eligible and autoAcceptEnabled is true', async () => {
    const result = await rankAndProcessApplications('bounty-1', bountyContext, mockMcp, { autoAcceptEnabled: true });
    expect(mockAutoAcceptTopCandidate).toHaveBeenCalledTimes(1);
    expect(result.autoAcceptEligible).toBe(true);
    expect(result.autoAcceptResult?.accepted).toBe(true);
  });

  it('does NOT auto-accept when autoAcceptEnabled is false', async () => {
    const result = await rankAndProcessApplications('bounty-1', bountyContext, mockMcp, { autoAcceptEnabled: false });
    expect(mockAutoAcceptTopCandidate).not.toHaveBeenCalled();
    expect(result.autoAcceptResult).toBeUndefined();
  });

  it('handles empty applications gracefully', async () => {
    mockMcp.get_bounty_applications.mockResolvedValue({ success: true, applications: [] });
    mockScoreApplications.mockResolvedValue([]);

    const result = await rankAndProcessApplications('bounty-empty', bountyContext, mockMcp);
    expect(result.totalApplications).toBe(0);
    expect(result.ranked).toEqual([]);
    expect(result.topCandidate).toBeNull();
    expect(result.autoAcceptEligible).toBe(false);
  });

  it('generates a summary string with key details', async () => {
    const result = await rankAndProcessApplications('bounty-1', bountyContext, mockMcp);
    expect(typeof result.summary).toBe('string');
    expect(result.summary.length).toBeGreaterThan(0);
    expect(result.summary).toContain('2'); // totalApplications
  });

  it('includes bountyId and totalApplications in the result', async () => {
    const result = await rankAndProcessApplications('bounty-1', bountyContext, mockMcp);
    expect(result.bountyId).toBe('bounty-1');
    expect(result.totalApplications).toBe(2);
  });

  it('sets autoAcceptEligible to false when top candidate does not meet thresholds', async () => {
    mockShouldAutoAccept.mockReturnValue({ accept: false, reason: 'Commuter score 30 below threshold 50' });

    const result = await rankAndProcessApplications('bounty-1', bountyContext, mockMcp);
    expect(result.autoAcceptEligible).toBe(false);
  });

  it('auto-accepts by default when options are omitted', async () => {
    const result = await rankAndProcessApplications('bounty-1', bountyContext, mockMcp);
    // Default is autoAcceptEnabled: true — should attempt auto-accept when eligible
    expect(mockAutoAcceptTopCandidate).toHaveBeenCalledTimes(1);
  });
});
