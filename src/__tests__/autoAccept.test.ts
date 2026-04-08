import {
  shouldAutoAccept,
  autoAcceptTopCandidate,
  DEFAULT_THRESHOLDS,
  AutoAcceptCandidate,
} from '@/lib/came/autoAccept';

const perfectCandidate: AutoAcceptCandidate = {
  applicationId: 'app-001',
  bountyId: 'bounty-xyz',
  humanId: 'human-42',
  humanName: 'Aisha Bekova',
  bountyFitScore: 85,
  commuterScore: 65,
  compositeScore: 75,
  hireStrategy: 'direct',
};

const borderlineCandidate: AutoAcceptCandidate = {
  ...perfectCandidate,
  bountyFitScore: 70,
  commuterScore: 50,
};

const lowFitCandidate: AutoAcceptCandidate = {
  ...perfectCandidate,
  bountyFitScore: 60,
  commuterScore: 80,
};

const lowCommuterCandidate: AutoAcceptCandidate = {
  ...perfectCandidate,
  bountyFitScore: 90,
  commuterScore: 40,
};

const mockMcp = {
  accept_application: jest.fn().mockResolvedValue({ success: true, applicationId: 'app-001' }),
};

beforeEach(() => {
  jest.clearAllMocks();
});

describe('shouldAutoAccept', () => {
  it('returns accept=true when both scores are above thresholds', () => {
    const result = shouldAutoAccept(perfectCandidate);
    expect(result.accept).toBe(true);
  });

  it('returns accept=false when bountyFit is below threshold', () => {
    const result = shouldAutoAccept(lowFitCandidate);
    expect(result.accept).toBe(false);
  });

  it('returns accept=false when commuterScore is below threshold', () => {
    const result = shouldAutoAccept(lowCommuterCandidate);
    expect(result.accept).toBe(false);
  });

  it('accepts at exact threshold values (boundary)', () => {
    const result = shouldAutoAccept(borderlineCandidate);
    expect(result.accept).toBe(true);
  });

  it('uses custom thresholds when provided', () => {
    const strictThresholds = { minBountyFit: 90, minCommuterScore: 70 };
    const passesDefault = shouldAutoAccept(perfectCandidate);
    const failsStrict = shouldAutoAccept(perfectCandidate, strictThresholds);

    expect(passesDefault.accept).toBe(true);
    expect(failsStrict.accept).toBe(false);
  });

  it('returns a non-empty reason string when accept=true', () => {
    const result = shouldAutoAccept(perfectCandidate);
    expect(result.reason).toBeTruthy();
    expect(result.reason.length).toBeGreaterThan(10);
  });

  it('returns a non-empty reason string when accept=false due to low bountyFit', () => {
    const result = shouldAutoAccept(lowFitCandidate);
    expect(result.reason).toBeTruthy();
    expect(result.reason).toContain(`${lowFitCandidate.bountyFitScore}`);
  });

  it('returns a non-empty reason string when accept=false due to low commuterScore', () => {
    const result = shouldAutoAccept(lowCommuterCandidate);
    expect(result.reason).toBeTruthy();
    expect(result.reason).toContain(`${lowCommuterCandidate.commuterScore}`);
  });
});

describe('autoAcceptTopCandidate', () => {
  it('calls accept_application when candidate passes thresholds', async () => {
    await autoAcceptTopCandidate(perfectCandidate, mockMcp);
    expect(mockMcp.accept_application).toHaveBeenCalledTimes(1);
  });

  it('passes bountyId and applicationId to accept_application', async () => {
    await autoAcceptTopCandidate(perfectCandidate, mockMcp);
    expect(mockMcp.accept_application).toHaveBeenCalledWith(
      expect.objectContaining({
        bountyId: perfectCandidate.bountyId,
        applicationId: perfectCandidate.applicationId,
      })
    );
  });

  it('includes a response message containing the human name', async () => {
    await autoAcceptTopCandidate(perfectCandidate, mockMcp);
    const callArgs = mockMcp.accept_application.mock.calls[0][0] as Record<string, unknown>;
    expect(typeof callArgs.response).toBe('string');
    expect(callArgs.response as string).toContain(perfectCandidate.humanName);
  });

  it('does NOT call accept_application when candidate does not pass thresholds', async () => {
    await autoAcceptTopCandidate(lowFitCandidate, mockMcp);
    expect(mockMcp.accept_application).not.toHaveBeenCalled();
  });

  it('returns accepted=true with mcpResult on success', async () => {
    const result = await autoAcceptTopCandidate(perfectCandidate, mockMcp);
    expect(result.accepted).toBe(true);
    expect(result.mcpResult).toBeDefined();
    expect(result.error).toBeUndefined();
  });

  it('returns accepted=false with reason when below thresholds', async () => {
    const result = await autoAcceptTopCandidate(lowCommuterCandidate, mockMcp);
    expect(result.accepted).toBe(false);
    expect(result.reason).toBeTruthy();
    expect(result.candidate).toEqual(lowCommuterCandidate);
  });

  it('returns error string (no throw) when MCP call fails', async () => {
    const failingMcp = {
      accept_application: jest.fn().mockRejectedValue(new Error('Network timeout')),
    };

    const result = await autoAcceptTopCandidate(perfectCandidate, failingMcp);
    expect(result.accepted).toBe(false);
    expect(result.error).toBe('Network timeout');
  });

  it('handles non-Error thrown values gracefully', async () => {
    const failingMcp = {
      accept_application: jest.fn().mockRejectedValue('string error'),
    };

    const result = await autoAcceptTopCandidate(perfectCandidate, failingMcp);
    expect(result.accepted).toBe(false);
    expect(result.error).toBe('string error');
  });

  it('uses default thresholds when none are provided', async () => {
    // borderlineCandidate is exactly at the default thresholds (70/50), should pass
    const result = await autoAcceptTopCandidate(borderlineCandidate, mockMcp);
    expect(result.accepted).toBe(true);
    expect(mockMcp.accept_application).toHaveBeenCalledTimes(1);
  });

  it('respects custom thresholds when provided', async () => {
    const highThresholds = { minBountyFit: 95, minCommuterScore: 80 };
    const result = await autoAcceptTopCandidate(perfectCandidate, mockMcp, highThresholds);
    expect(result.accepted).toBe(false);
    expect(mockMcp.accept_application).not.toHaveBeenCalled();
  });
});

describe('DEFAULT_THRESHOLDS', () => {
  it('has minBountyFit of 70', () => {
    expect(DEFAULT_THRESHOLDS.minBountyFit).toBe(70);
  });

  it('has minCommuterScore of 50', () => {
    expect(DEFAULT_THRESHOLDS.minCommuterScore).toBe(50);
  });
});
