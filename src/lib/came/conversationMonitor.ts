/**
 * Conversation Monitor
 *
 * After CAME sends a start_conversation(messageType: task_request) to a human,
 * this module polls for replies and classifies the human's intent.
 */

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ConversationCheckResult {
  status: 'no_reply' | 'replied' | 'error';
  humanMessage?: string;
}

export type ReplyIntent = 'accepted' | 'declined' | 'unclear';

// ---------------------------------------------------------------------------
// Regex classifiers
// ---------------------------------------------------------------------------

const AFFIRMATIVE =
  /\b(yes|yeah|sure|ok|okay|sounds good|i can|available|i.?m in|let.?s do|absolutely|definitely|down|bet)\b/i;

const NEGATIVE =
  /\b(no|nah|can.?t|cannot|not available|unable|sorry|pass|decline|won.?t)\b/i;

// ---------------------------------------------------------------------------
// checkConversationReply
// ---------------------------------------------------------------------------

/**
 * Polls the rentahuman MCP for a conversation and checks whether a human has
 * responded. Returns `no_reply` if no human message exists yet, `replied` with
 * the message content if a human message is found, or `error` if the MCP call
 * fails.
 */
export async function checkConversationReply(
  conversationId: string,
  mcp: {
    get_conversation: (
      params: Record<string, unknown>
    ) => Promise<Record<string, unknown>>;
  }
): Promise<ConversationCheckResult> {
  try {
    const response = await mcp.get_conversation({ conversationId });

    const messages = response.messages as Array<{
      role: string;
      content: string;
    }> | undefined;

    if (!messages || messages.length === 0) {
      return { status: 'no_reply' };
    }

    const humanMessage = messages.find((m) => m.role === 'human');

    if (!humanMessage) {
      return { status: 'no_reply' };
    }

    return { status: 'replied', humanMessage: humanMessage.content };
  } catch {
    return { status: 'error' };
  }
}

// ---------------------------------------------------------------------------
// interpretReply
// ---------------------------------------------------------------------------

/**
 * Classifies a human's free-text reply as accepted, declined, or unclear using
 * regex pattern matching.
 */
export function interpretReply(message: string): ReplyIntent {
  // Check negative signals first so that phrases like "I can't" or
  // "not available" are not mis-classified as accepted because of a
  // substring match on "can" or "available".
  if (NEGATIVE.test(message)) return 'declined';
  if (AFFIRMATIVE.test(message)) return 'accepted';
  return 'unclear';
}
