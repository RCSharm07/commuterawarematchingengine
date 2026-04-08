/**
 * Unit tests for conversationMonitor
 * TDD: Written FIRST — these should fail until implementation exists
 */
import {
  checkConversationReply,
  interpretReply,
} from '@/lib/came/conversationMonitor';

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------

const mockGetConversation = jest.fn();

const mockMcp = {
  get_conversation: (params: Record<string, unknown>) =>
    mockGetConversation(params),
};

beforeEach(() => {
  jest.clearAllMocks();
});

// ---------------------------------------------------------------------------
// checkConversationReply
// ---------------------------------------------------------------------------

describe('checkConversationReply — no human message', () => {
  it('returns no_reply when messages array is empty', async () => {
    mockGetConversation.mockResolvedValueOnce({ messages: [] });

    const result = await checkConversationReply('conv-1', mockMcp);

    expect(result).toEqual({ status: 'no_reply' });
  });

  it('returns no_reply when messages contain only agent messages', async () => {
    mockGetConversation.mockResolvedValueOnce({
      messages: [
        { role: 'agent', content: 'Hi, are you available?' },
        { role: 'system', content: 'Message delivered' },
      ],
    });

    const result = await checkConversationReply('conv-2', mockMcp);

    expect(result).toEqual({ status: 'no_reply' });
  });
});

describe('checkConversationReply — human replied', () => {
  it('returns replied with the human message content when human has responded', async () => {
    mockGetConversation.mockResolvedValueOnce({
      messages: [
        { role: 'agent', content: 'Hi, are you available?' },
        { role: 'human', content: 'Yes I can do this' },
      ],
    });

    const result = await checkConversationReply('conv-3', mockMcp);

    expect(result).toEqual({ status: 'replied', humanMessage: 'Yes I can do this' });
  });

  it('calls get_conversation with the correct conversationId', async () => {
    mockGetConversation.mockResolvedValueOnce({
      messages: [{ role: 'human', content: 'Sure' }],
    });

    await checkConversationReply('conv-abc', mockMcp);

    expect(mockGetConversation).toHaveBeenCalledWith({ conversationId: 'conv-abc' });
  });
});

describe('checkConversationReply — MCP error', () => {
  it('returns error when MCP call throws', async () => {
    mockGetConversation.mockRejectedValueOnce(new Error('Network error'));

    const result = await checkConversationReply('conv-err', mockMcp);

    expect(result).toEqual({ status: 'error' });
  });

  it('returns error when MCP call rejects with non-Error value', async () => {
    mockGetConversation.mockRejectedValueOnce('unexpected failure');

    const result = await checkConversationReply('conv-err2', mockMcp);

    expect(result).toEqual({ status: 'error' });
  });
});

// ---------------------------------------------------------------------------
// interpretReply
// ---------------------------------------------------------------------------

describe('interpretReply — accepted', () => {
  it('"Yes I can do this" → accepted', () => {
    expect(interpretReply('Yes I can do this')).toBe('accepted');
  });

  it('"Sure, when do you need me?" → accepted', () => {
    expect(interpretReply('Sure, when do you need me?')).toBe('accepted');
  });

  it('"I am available" → accepted', () => {
    expect(interpretReply('I am available')).toBe('accepted');
  });

  it('"Sounds good" → accepted', () => {
    expect(interpretReply('Sounds good')).toBe('accepted');
  });

  it('"Yeah that works" → accepted', () => {
    expect(interpretReply('Yeah that works')).toBe('accepted');
  });

  it('"ok" → accepted', () => {
    expect(interpretReply('ok')).toBe('accepted');
  });

  it('"I\'m in" → accepted', () => {
    expect(interpretReply("I'm in")).toBe('accepted');
  });

  it('"Absolutely" → accepted', () => {
    expect(interpretReply('Absolutely')).toBe('accepted');
  });
});

describe('interpretReply — declined', () => {
  it('"No sorry" → declined', () => {
    expect(interpretReply('No sorry')).toBe('declined');
  });

  it('"I can\'t make it" → declined', () => {
    expect(interpretReply("I can't make it")).toBe('declined');
  });

  it('"Not available" → declined', () => {
    expect(interpretReply('Not available')).toBe('declined');
  });

  it('"Sorry, I cannot do this" → declined', () => {
    expect(interpretReply('Sorry, I cannot do this')).toBe('declined');
  });

  it('"I\'ll pass" → declined', () => {
    expect(interpretReply("I'll pass")).toBe('declined');
  });

  it('"nah" → declined', () => {
    expect(interpretReply('nah')).toBe('declined');
  });
});

describe('interpretReply — unclear', () => {
  it('"What time?" → unclear', () => {
    expect(interpretReply('What time?')).toBe('unclear');
  });

  it('"How much?" → unclear', () => {
    expect(interpretReply('How much?')).toBe('unclear');
  });

  it('"Tell me more about the job" → unclear', () => {
    expect(interpretReply('Tell me more about the job')).toBe('unclear');
  });

  it('empty string → unclear', () => {
    expect(interpretReply('')).toBe('unclear');
  });
});
