/**
 * CAME v2 — Pipeline Orchestrator
 *
 * Wires together the hiring pipeline building blocks and executes
 * hire actions via MCP tool calls.
 *
 * Functions:
 * - executeHireAction: executes a single HireAction via the appropriate MCP tool
 * - runPipeline: orchestrates full candidate-to-action pipeline
 */

import type { HireAction, HireCandidate } from './agentHire';
import { buildHirePlan } from './agentHire';
import type { Bounty } from './types';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface McpTools {
  rent_human: (params: Record<string, unknown>) => Promise<Record<string, unknown>>;
  start_conversation: (params: Record<string, unknown>) => Promise<Record<string, unknown>>;
  create_personal_bounty: (params: Record<string, unknown>) => Promise<Record<string, unknown>>;
  send_message: (params: Record<string, unknown>) => Promise<Record<string, unknown>>;
  create_bounty: (params: Record<string, unknown>) => Promise<Record<string, unknown>>;
}

export interface ActionResult {
  success: boolean;
  action: HireAction;
  bountyId?: string;
  conversationId?: string;
  checkoutUrl?: string;
  error?: string;
}

export interface PipelineInput {
  skill: string;
  city: string;
  state: string;
  country: string;
  budget: number;
  title: string;
  description: string;
}

export interface PipelineResult {
  candidates: number;
  actions: ActionResult[];
  /** Summary like "2 conversation_first, 1 notify_only" */
  strategy: string;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function buildNotifyParams(action: HireAction): Record<string, unknown> {
  return {
    humanId: action.humanId,
    agentType: 'clawdbot',
    agentName: 'CAME Agent',
    subject: 'Task opportunity near you',
    message: `Hi ${action.humanName}, a task was posted ~${action.commuteMinutes} min from you. Check the bounties page for details.`,
    messageType: 'task_request',
  };
}

// ---------------------------------------------------------------------------
// executeHireAction
// ---------------------------------------------------------------------------

/**
 * Executes a single HireAction by calling the appropriate MCP tool.
 *
 * - auto_hire       → rent_human
 * - conversation_first → start_conversation
 * - notify_only     → start_conversation with task_request message
 *
 * Never throws — errors are captured and returned as { success: false }.
 */
export async function executeHireAction(
  action: HireAction,
  mcp: McpTools
): Promise<ActionResult> {
  try {
    if (action.type === 'auto_hire') {
      const response = await mcp.rent_human(action.toolParams);
      return {
        success: true,
        action,
        bountyId: response.bountyId as string | undefined,
        checkoutUrl: response.checkoutUrl as string | undefined,
      };
    }

    if (action.type === 'conversation_first') {
      const response = await mcp.start_conversation(action.toolParams);
      return {
        success: true,
        action,
        conversationId: response.conversationId as string | undefined,
      };
    }

    // notify_only — use conversation channel (not email)
    const notifyParams = buildNotifyParams(action);
    const response = await mcp.start_conversation(notifyParams);
    return {
      success: true,
      action,
      conversationId: response.conversationId as string | undefined,
    };
  } catch (err) {
    return {
      success: false,
      action,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

// ---------------------------------------------------------------------------
// runPipeline
// ---------------------------------------------------------------------------

/**
 * Orchestrates the full pipeline for a set of pre-found candidates.
 *
 * 1. Builds a prioritised hire plan via buildHirePlan
 * 2. Executes each action via executeHireAction
 * 3. Returns a results summary
 *
 * Partial failures do not abort the pipeline.
 */
export async function runPipeline(
  input: PipelineInput,
  candidates: HireCandidate[],
  mcp: McpTools,
  bounty: Bounty
): Promise<PipelineResult> {
  if (candidates.length === 0) {
    return { candidates: 0, actions: [], strategy: '' };
  }

  const plan = buildHirePlan(bounty, candidates);

  const actions = await Promise.all(
    plan.actions.map(action => executeHireAction(action, mcp))
  );

  // Build strategy summary from results
  const typeCounts: Record<string, number> = {};
  for (const result of actions) {
    const key = result.action.type;
    typeCounts[key] = (typeCounts[key] ?? 0) + 1;
  }

  const strategyParts: string[] = [];
  if (typeCounts['auto_hire']) strategyParts.push(`${typeCounts['auto_hire']} auto_hire`);
  if (typeCounts['conversation_first']) strategyParts.push(`${typeCounts['conversation_first']} conversation_first`);
  if (typeCounts['notify_only']) strategyParts.push(`${typeCounts['notify_only']} notify_only`);

  return {
    candidates: candidates.length,
    actions,
    strategy: strategyParts.join(', '),
  };
}
