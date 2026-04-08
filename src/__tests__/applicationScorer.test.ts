import {
  computeCompositeScore,
  scoreApplications,
  type ApplicationData,
} from '@/lib/came/applicationScorer';
import { assessBountyFit } from '@/lib/came/bountyFitAssessor';
import { extractSignals, verifyCommuter } from '@/lib/came/commuterVerification';
import { determineStrategy } from '@/lib/came/agentHire';

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------

jest.mock('@/lib/came/bountyFitAssessor');
jest.mock('@/lib/came/commuterVerification');
jest.mock('@/lib/came/agentHire');

const mockAssessBountyFit = assessBountyFit as jest.MockedFunction<typeof assessBountyFit>;
const mockExtractSignals = extractSignals as jest.MockedFunction<typeof extractSignals>;
const mockVerifyCommuter = verifyCommuter as jest.MockedFunction<typeof verifyCommuter>;
const mockDetermineStrategy = determineStrategy as jest.MockedFunction<typeof determineStrategy>;

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const bountyContext = {
  skill: 'babysitting',
  title: 'Babysitter needed',
  description: 'Need an experienced babysitter for two toddlers on weekends.',
  city: 'Austin',
  country: 'US',
  budget: 80,
};

const applicationA: ApplicationData = {
  applicationId: 'app-1',
  humanId: 'human-1',
  coverLetter: 'I have 5 years of babysitting experience.',
  proposedPrice: 75,
  status: 'pending',
};

const applicationB: ApplicationData = {
  applicationId: 'app-2',
  humanId: 'human-2',
  coverLetter: 'I love working with kids!',
  proposedPrice: 80,
  status: 'pending',
};

const humanProfileA: Record<string, unknown> = {
  humanId: 'human-1',
  skills: ['babysitting', 'childcare'],
  bio: 'Professional babysitter with 5 years of experience.',
  headline: 'Experienced childcare specialist',
  isProfileComplete: true,
  isVerified: true,
  phoneVerified: true,
  totalBookings: 8,
  reviewCount: 6,
  rating: 4.7,
  profileViews: 120,
  accountAgeDays: 200,
  maxCommuteMinutes: 45,
};

const humanProfileB: Record<string, unknown> = {
  humanId: 'human-2',
  skills: ['cooking'],
  bio: 'Home cook, enjoy weekends.',
  headline: 'Weekend cook',
  isProfileComplete: false,
  isVerified: false,
  phoneVerified: false,
  totalBookings: 0,
  reviewCount: 0,
  rating: 0,
  profileViews: 5,
  accountAgeDays: 10,
  maxCommuteMinutes: 30,
};

const mockSignalsA = {
  isVerified: true,
  phoneVerified: true,
  isProfileComplete: true,
  hasAvailability: true,
  hasPhotos: true,
  hasSocialLinks: false,
  totalBookings: 8,
  reviewCount: 6,
  rating: 4.7,
  profileViews: 120,
  accountAgeDays: 200,
  commuteMinutes: 20,
  maxCommuteMinutes: 45,
};

const mockSignalsB = {
  isVerified: false,
  phoneVerified: false,
  isProfileComplete: false,
  hasAvailability: false,
  hasPhotos: false,
  hasSocialLinks: false,
  totalBookings: 0,
  reviewCount: 0,
  rating: 0,
  profileViews: 5,
  accountAgeDays: 10,
  commuteMinutes: 25,
  maxCommuteMinutes: 30,
};

const mockBountyFitHigh = {
  fitScore: 80,
  fitLevel: 'strong' as const,
  reasoning: 'Score 80/100 — a strong fit.',
  matchedSignals: [{ signal: 'Direct skill overlap', weight: 35, matched: true }],
};

const mockBountyFitLow = {
  fitScore: 20,
  fitLevel: 'weak' as const,
  reasoning: 'Score 20/100 — a weak fit.',
  matchedSignals: [{ signal: 'Direct skill overlap', weight: 0, matched: false }],
};

const mockVerificationHigh = {
  tier: 'verified' as const,
  score: 70,
  label: 'Verified Commuter',
  badges: ['Verified', 'Experienced'],
  commuteConfidence: 'high' as const,
};

const mockVerificationLow = {
  tier: 'new' as const,
  score: 10,
  label: 'New on RentAHuman',
  badges: [],
  commuteConfidence: 'low' as const,
};

// ---------------------------------------------------------------------------
// computeCompositeScore — unit tests
// ---------------------------------------------------------------------------

describe('computeCompositeScore', () => {
  it('applies 60/40 weighting correctly', () => {
    // 80 * 0.6 + 60 * 0.4 = 48 + 24 = 72
    expect(computeCompositeScore(80, 60)).toBe(72);
  });

  it('returns 100 for perfect scores', () => {
    expect(computeCompositeScore(100, 100)).toBe(100);
  });

  it('returns 0 for zero scores', () => {
    expect(computeCompositeScore(0, 0)).toBe(0);
  });

  it('rounds fractional results', () => {
    // 50 * 0.6 + 50 * 0.4 = 30 + 20 = 50 (exact, no rounding needed)
    expect(computeCompositeScore(50, 50)).toBe(50);
    // 33 * 0.6 + 33 * 0.4 = 19.8 + 13.2 = 33 (exact)
    expect(computeCompositeScore(33, 33)).toBe(33);
    // 10 * 0.6 + 5 * 0.4 = 6 + 2 = 8
    expect(computeCompositeScore(10, 5)).toBe(8);
  });
});

// ---------------------------------------------------------------------------
// scoreApplications — integration tests
// ---------------------------------------------------------------------------

describe('scoreApplications', () => {
  let mockGetHuman: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();

    mockGetHuman = jest.fn(({ humanId }: { humanId: string }) => {
      if (humanId === 'human-1') return Promise.resolve(humanProfileA);
      if (humanId === 'human-2') return Promise.resolve(humanProfileB);
      return Promise.reject(new Error(`Unknown humanId: ${humanId}`));
    });

    mockExtractSignals
      .mockImplementation((_human: Record<string, unknown>, _commute: number, _max: number) => mockSignalsA);

    mockVerifyCommuter
      .mockImplementation((signals) => {
        if (signals === mockSignalsA) return mockVerificationHigh;
        return mockVerificationLow;
      });

    mockAssessBountyFit
      .mockImplementation((_bounty, human) => {
        if ((human.skills as string[])?.includes('babysitting')) return mockBountyFitHigh;
        return mockBountyFitLow;
      });

    mockDetermineStrategy.mockReturnValue('auto_hire');
  });

  it('returns scored and ranked applications', async () => {
    const mcp = { get_human: mockGetHuman };
    const results = await scoreApplications([applicationA, applicationB], bountyContext, mcp);

    expect(results).toHaveLength(2);
    for (const result of results) {
      expect(result).toHaveProperty('application');
      expect(result).toHaveProperty('humanProfile');
      expect(result).toHaveProperty('bountyFit');
      expect(result).toHaveProperty('commuterScore');
      expect(result).toHaveProperty('commuterTier');
      expect(result).toHaveProperty('hireStrategy');
      expect(result).toHaveProperty('compositeScore');
      expect(result).toHaveProperty('rank');
    }
  });

  it('rank 1 has the highest composite score', async () => {
    // Set up different scores for A vs B
    mockExtractSignals
      .mockImplementation((_human, _commute, _max) => {
        return _human === humanProfileA ? mockSignalsA : mockSignalsB;
      });

    mockVerifyCommuter
      .mockImplementation((signals) => {
        const isHighSignal = signals.isVerified === true;
        return isHighSignal ? mockVerificationHigh : mockVerificationLow;
      });

    mockAssessBountyFit
      .mockImplementation((_bounty, human) => {
        const skills = human.skills as string[];
        return skills?.includes('babysitting') ? mockBountyFitHigh : mockBountyFitLow;
      });

    const mcp = { get_human: mockGetHuman };
    const results = await scoreApplications([applicationA, applicationB], bountyContext, mcp);

    const rank1 = results.find(r => r.rank === 1)!;
    const rank2 = results.find(r => r.rank === 2)!;

    expect(rank1.compositeScore).toBeGreaterThanOrEqual(rank2.compositeScore);
  });

  it('includes bountyFit with fitScore, fitLevel, reasoning, matchedSignals', async () => {
    mockAssessBountyFit.mockReturnValue(mockBountyFitHigh);
    const mcp = { get_human: mockGetHuman };
    const results = await scoreApplications([applicationA], bountyContext, mcp);

    expect(results[0].bountyFit.fitScore).toBe(80);
    expect(results[0].bountyFit.fitLevel).toBe('strong');
    expect(results[0].bountyFit.reasoning).toBeTruthy();
    expect(Array.isArray(results[0].bountyFit.matchedSignals)).toBe(true);
  });

  it('includes commuterScore and commuterTier from verifyCommuter', async () => {
    mockVerifyCommuter.mockReturnValue(mockVerificationHigh);
    const mcp = { get_human: mockGetHuman };
    const results = await scoreApplications([applicationA], bountyContext, mcp);

    expect(results[0].commuterScore).toBe(70);
    expect(results[0].commuterTier).toBe('verified');
  });

  it('includes hireStrategy from determineStrategy', async () => {
    mockDetermineStrategy.mockReturnValue('conversation_first');
    const mcp = { get_human: mockGetHuman };
    const results = await scoreApplications([applicationA], bountyContext, mcp);

    expect(results[0].hireStrategy).toBe('conversation_first');
    expect(mockDetermineStrategy).toHaveBeenCalled();
  });

  it('handles get_human failure gracefully with score 0 and ranks last', async () => {
    const failingGetHuman = jest.fn(({ humanId }: { humanId: string }) => {
      if (humanId === 'human-1') return Promise.resolve(humanProfileA);
      return Promise.reject(new Error('Network error'));
    });

    const mcp = { get_human: failingGetHuman };
    const results = await scoreApplications([applicationA, applicationB], bountyContext, mcp);

    expect(results).toHaveLength(2);

    const failedApp = results.find(r => r.application.humanId === 'human-2')!;
    expect(failedApp.compositeScore).toBe(0);
    expect(failedApp.rank).toBe(2); // last rank
  });

  it('returns empty array for empty applications input', async () => {
    const mcp = { get_human: mockGetHuman };
    const results = await scoreApplications([], bountyContext, mcp);

    expect(results).toEqual([]);
  });

  it('single application gets rank 1', async () => {
    const mcp = { get_human: mockGetHuman };
    const results = await scoreApplications([applicationA], bountyContext, mcp);

    expect(results).toHaveLength(1);
    expect(results[0].rank).toBe(1);
  });
});
