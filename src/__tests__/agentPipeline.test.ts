import {
  executeHireAction,
  runPipeline,
  type McpTools,
  type ActionResult,
  type PipelineInput,
} from '@/lib/came/agentPipeline';
import { determineStrategy, type HireAction, type HireCandidate } from '@/lib/came/agentHire';
import type { Bounty, HumanSearchResult } from '@/lib/came/types';
import type { CommuterVerification } from '@/lib/came/commuterVerification';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const autoHireAction: HireAction = {
  type: 'auto_hire',
  humanId: 'h1',
  humanName: 'Jack',
  commuteMinutes: 25,
  verificationTier: 'verified',
  score: 55,
  tool: 'rent_human',
  toolParams: { humanId: 'h1', taskTitle: 'Test', taskDescription: 'Test desc', price: 120 },
};

const conversationAction: HireAction = {
  type: 'conversation_first',
  humanId: 'h2',
  humanName: 'Jill',
  commuteMinutes: 30,
  verificationTier: 'established',
  score: 35,
  tool: 'start_conversation',
  toolParams: {
    humanId: 'h2',
    agentType: 'clawdbot',
    agentName: 'CAME Agent',
    subject: 'Task near you',
    message: 'Hi Jill, task available',
    messageType: 'task_request',
  },
};

const notifyAction: HireAction = {
  type: 'notify_only',
  humanId: 'h3',
  humanName: 'Bob',
  commuteMinutes: 45,
  verificationTier: 'new',
  score: 15,
  tool: 'email_notification',
  toolParams: { to: 'bob@test.com', bountyId: 'b1', commuteMinutes: 45 },
};

function makeMcp(overrides: Partial<McpTools> = {}): McpTools {
  return {
    rent_human: jest.fn().mockResolvedValue({ bountyId: 'bounty-123', checkoutUrl: 'https://pay.example.com/bounty-123' }),
    start_conversation: jest.fn().mockResolvedValue({ conversationId: 'conv-456' }),
    create_personal_bounty: jest.fn().mockResolvedValue({ bountyId: 'pb-789' }),
    send_message: jest.fn().mockResolvedValue({ messageId: 'msg-001' }),
    create_bounty: jest.fn().mockResolvedValue({ bountyId: 'cb-002' }),
    ...overrides,
  };
}

function makeVerification(score: number, tier: 'verified' | 'established' | 'new' = 'new'): CommuterVerification {
  return { tier, score, label: tier, badges: [], commuteConfidence: 'high' };
}

function makeHuman(id: string, name: string): HumanSearchResult {
  return {
    id, name,
    skills: ['carpentry'],
    city: 'Dallas', state: 'TX', country: 'US',
    hourlyRate: 50,
    email: `${id}@test.com`,
    maxCommuteMinutes: 60,
    transportMode: 'car',
    isAvailableNow: true,
    tasksCompleted: 5,
    lastLoginAt: new Date(),
    commuteFrom: 'Dallas',
    commuteFromState: 'TX',
    commuteMinutes: 25,
  };
}

function makeCandidate(id: string, name: string, score: number, tier: 'verified' | 'established' | 'new' = 'new'): HireCandidate {
  const verification = makeVerification(score, tier);
  return {
    human: makeHuman(id, name),
    verification,
    strategy: determineStrategy(verification),
  };
}

const pipelineInput: PipelineInput = {
  skill: 'carpentry',
  city: 'Arlington',
  state: 'TX',
  country: 'US',
  budget: 200,
  title: 'Build a deck',
  description: 'Build a 10x10 cedar deck',
};

const bounty: Bounty = {
  id: 'b1',
  title: 'Build a deck',
  description: 'Build a 10x10 cedar deck',
  skill: 'carpentry',
  city: 'Arlington',
  state: 'TX',
  country: 'US',
  budget: 200,
  spotsAvailable: 1,
  status: 'open',
  creatorId: 'u1',
  createdAt: new Date(),
};

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('executeHireAction', () => {
  it('1. calls rent_human for auto_hire and returns bountyId', async () => {
    const mcp = makeMcp();
    const result = await executeHireAction(autoHireAction, mcp);

    expect(mcp.rent_human).toHaveBeenCalledWith(autoHireAction.toolParams);
    expect(result.success).toBe(true);
    expect(result.bountyId).toBe('bounty-123');
    expect(result.action).toBe(autoHireAction);
  });

  it('2. calls start_conversation for conversation_first and returns conversationId', async () => {
    const mcp = makeMcp();
    const result = await executeHireAction(conversationAction, mcp);

    expect(mcp.start_conversation).toHaveBeenCalledWith(conversationAction.toolParams);
    expect(result.success).toBe(true);
    expect(result.conversationId).toBe('conv-456');
    expect(result.action).toBe(conversationAction);
  });

  it('3. calls start_conversation (task_request) for notify_only and returns conversationId', async () => {
    const mcp = makeMcp();
    const result = await executeHireAction(notifyAction, mcp);

    expect(mcp.start_conversation).toHaveBeenCalled();
    expect(result.success).toBe(true);
    expect(result.conversationId).toBe('conv-456');
    expect(result.action).toBe(notifyAction);
  });

  it('4. includes human name in notify_only message', async () => {
    const mcp = makeMcp();
    await executeHireAction(notifyAction, mcp);

    const callParams = (mcp.start_conversation as jest.Mock).mock.calls[0][0] as Record<string, unknown>;
    expect(typeof callParams.message).toBe('string');
    expect(callParams.message as string).toContain('Bob');
    expect(callParams.messageType).toBe('task_request');
  });

  it('5. returns failure without throwing on MCP error', async () => {
    const mcp = makeMcp({
      rent_human: jest.fn().mockRejectedValue(new Error('Network timeout')),
    });

    let result: ActionResult;
    await expect(async () => {
      result = await executeHireAction(autoHireAction, mcp);
    }).not.toThrow();

    result = await executeHireAction(autoHireAction, mcp);
    expect(result.success).toBe(false);
    expect(result.error).toContain('Network timeout');
  });

  it('6. returns correct action in result for tracing', async () => {
    const mcp = makeMcp();
    const result = await executeHireAction(conversationAction, mcp);

    expect(result.action).toBe(conversationAction);
    expect(result.action.type).toBe('conversation_first');
    expect(result.action.humanId).toBe('h2');
  });
});

describe('runPipeline', () => {
  it('7. executes all actions from hire plan', async () => {
    const mcp = makeMcp();
    const candidates = [
      makeCandidate('h1', 'Alice', 60, 'verified'),
      makeCandidate('h2', 'Bob', 35, 'established'),
      makeCandidate('h3', 'Carol', 10, 'new'),
    ];

    const result = await runPipeline(pipelineInput, candidates, mcp, bounty);

    expect(result.actions).toHaveLength(3);
    // rent_human or start_conversation should have been called
    const totalCalls =
      (mcp.rent_human as jest.Mock).mock.calls.length +
      (mcp.start_conversation as jest.Mock).mock.calls.length;
    expect(totalCalls).toBe(3);
  });

  it('8. returns count of candidates and summary string', async () => {
    const mcp = makeMcp();
    const candidates = [
      makeCandidate('h1', 'Alice', 60, 'verified'),
      makeCandidate('h2', 'Bob', 35, 'established'),
    ];

    const result = await runPipeline(pipelineInput, candidates, mcp, bounty);

    expect(result.candidates).toBe(2);
    expect(typeof result.strategy).toBe('string');
    expect(result.strategy.length).toBeGreaterThan(0);
  });

  it('9. handles partial failures — pipeline continues when some actions fail', async () => {
    let callCount = 0;
    const mcp = makeMcp({
      rent_human: jest.fn().mockImplementation(() => {
        callCount++;
        return Promise.reject(new Error('Payment failed'));
      }),
      start_conversation: jest.fn().mockResolvedValue({ conversationId: 'conv-ok' }),
    });

    const candidates = [
      makeCandidate('h1', 'Alice', 60, 'verified'),   // auto_hire → will fail
      makeCandidate('h2', 'Bob', 35, 'established'),  // conversation_first → will succeed
    ];

    const result = await runPipeline(pipelineInput, candidates, mcp, bounty);

    expect(result.actions).toHaveLength(2);
    const failures = result.actions.filter(a => !a.success);
    const successes = result.actions.filter(a => a.success);
    expect(failures.length).toBeGreaterThanOrEqual(1);
    expect(successes.length).toBeGreaterThanOrEqual(1);
  });

  it('10. returns empty results for empty candidates list', async () => {
    const mcp = makeMcp();
    const result = await runPipeline(pipelineInput, [], mcp, bounty);

    expect(result.candidates).toBe(0);
    expect(result.actions).toHaveLength(0);
    expect(result.strategy).toBe('');
  });
});
