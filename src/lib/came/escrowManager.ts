/**
 * CAME — Escrow Manager
 *
 * Manages the full escrow lifecycle for hires made via `rent_human` or
 * `create_personal_bounty`. Routes payment creation to the correct MCP tool
 * based on the chosen payment method, then handles confirmation, release, and
 * cancellation.
 *
 * All public functions:
 * - Never throw — errors are returned as `{ success: false, error }`.
 * - Accept a typed `mcp` map so callers can inject real or mock tools.
 */

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type PaymentMethod = 'stripe' | 'crypto_solana' | 'crypto_base' | 'prepaid_card';

export interface EscrowResult {
  success: boolean;
  escrowId?: string;
  checkoutUrl?: string;
  depositAddress?: string;
  error?: string;
}

type McpFn = (params: Record<string, unknown>) => Promise<Record<string, unknown>>;
type McpMap = Record<string, McpFn>;

// ---------------------------------------------------------------------------
// createEscrow
// ---------------------------------------------------------------------------

/**
 * Creates an escrow for a bounty application using the specified payment method.
 *
 * Routes:
 * - stripe       → create_escrow_checkout  → returns checkoutUrl
 * - crypto_solana → create_crypto_escrow (chain: solana) → returns depositAddress
 * - crypto_base  → create_crypto_escrow (chain: base)   → returns depositAddress
 * - prepaid_card → fund_escrow             → returns escrowId only
 */
export async function createEscrow(
  bountyId: string,
  applicationId: string,
  method: PaymentMethod,
  mcp: McpMap,
): Promise<EscrowResult> {
  try {
    if (method === 'stripe') {
      const res = await mcp.create_escrow_checkout({ bountyId, applicationId });
      return {
        success: true,
        escrowId: res.escrowId as string | undefined,
        checkoutUrl: res.checkoutUrl as string | undefined,
      };
    }

    if (method === 'crypto_solana' || method === 'crypto_base') {
      const chain = method === 'crypto_solana' ? 'solana' : 'base';
      const res = await mcp.create_crypto_escrow({ bountyId, applicationId, chain });
      return {
        success: true,
        escrowId: res.escrowId as string | undefined,
        depositAddress: res.depositAddress as string | undefined,
      };
    }

    // prepaid_card
    const res = await mcp.fund_escrow({ bountyId, applicationId });
    return {
      success: true,
      escrowId: res.escrowId as string | undefined,
    };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

// ---------------------------------------------------------------------------
// confirmAndRelease
// ---------------------------------------------------------------------------

/**
 * Confirms delivery and then releases payment.
 *
 * If `confirm_delivery` fails, `release_payment` is NOT called.
 */
export async function confirmAndRelease(
  escrowId: string,
  mcp: McpMap,
): Promise<{ success: boolean; error?: string }> {
  try {
    await mcp.confirm_delivery({ escrowId });
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }

  try {
    await mcp.release_payment({ escrowId });
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

// ---------------------------------------------------------------------------
// cancelEscrow
// ---------------------------------------------------------------------------

/**
 * Cancels an escrow and returns any held funds to the buyer.
 */
export async function cancelEscrow(
  escrowId: string,
  mcp: McpMap,
): Promise<{ success: boolean; error?: string }> {
  try {
    await mcp.cancel_escrow({ escrowId });
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
