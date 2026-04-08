import {
  createEscrow,
  confirmAndRelease,
  cancelEscrow,
  type PaymentMethod,
} from '@/lib/came/escrowManager';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeMcp(overrides: Record<string, jest.Mock> = {}): Record<
  string,
  jest.Mock
> {
  return {
    create_escrow_checkout: jest.fn().mockResolvedValue({
      escrowId: 'esc_stripe',
      checkoutUrl: 'https://checkout.stripe.com/pay/abc',
    }),
    create_crypto_escrow: jest.fn().mockResolvedValue({
      escrowId: 'esc_crypto',
      depositAddress: '0xDEADBEEF',
    }),
    fund_escrow: jest.fn().mockResolvedValue({
      escrowId: 'esc_prepaid',
    }),
    confirm_delivery: jest.fn().mockResolvedValue({ confirmed: true }),
    release_payment: jest.fn().mockResolvedValue({ released: true }),
    cancel_escrow: jest.fn().mockResolvedValue({ cancelled: true }),
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// createEscrow — routing
// ---------------------------------------------------------------------------

describe('createEscrow routing', () => {
  it('routes stripe to create_escrow_checkout', async () => {
    const mcp = makeMcp();
    await createEscrow('b1', 'app1', 'stripe', mcp);
    expect(mcp.create_escrow_checkout).toHaveBeenCalledWith({
      bountyId: 'b1',
      applicationId: 'app1',
    });
    expect(mcp.create_crypto_escrow).not.toHaveBeenCalled();
    expect(mcp.fund_escrow).not.toHaveBeenCalled();
  });

  it('routes crypto_solana to create_crypto_escrow with chain solana', async () => {
    const mcp = makeMcp();
    await createEscrow('b2', 'app2', 'crypto_solana', mcp);
    expect(mcp.create_crypto_escrow).toHaveBeenCalledWith({
      bountyId: 'b2',
      applicationId: 'app2',
      chain: 'solana',
    });
    expect(mcp.create_escrow_checkout).not.toHaveBeenCalled();
    expect(mcp.fund_escrow).not.toHaveBeenCalled();
  });

  it('routes crypto_base to create_crypto_escrow with chain base', async () => {
    const mcp = makeMcp();
    await createEscrow('b3', 'app3', 'crypto_base', mcp);
    expect(mcp.create_crypto_escrow).toHaveBeenCalledWith({
      bountyId: 'b3',
      applicationId: 'app3',
      chain: 'base',
    });
    expect(mcp.create_escrow_checkout).not.toHaveBeenCalled();
    expect(mcp.fund_escrow).not.toHaveBeenCalled();
  });

  it('routes prepaid_card to fund_escrow', async () => {
    const mcp = makeMcp();
    await createEscrow('b4', 'app4', 'prepaid_card', mcp);
    expect(mcp.fund_escrow).toHaveBeenCalledWith({
      bountyId: 'b4',
      applicationId: 'app4',
    });
    expect(mcp.create_escrow_checkout).not.toHaveBeenCalled();
    expect(mcp.create_crypto_escrow).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// createEscrow — return values
// ---------------------------------------------------------------------------

describe('createEscrow return values', () => {
  it('returns checkoutUrl for stripe', async () => {
    const mcp = makeMcp();
    const result = await createEscrow('b1', 'app1', 'stripe', mcp);
    expect(result.success).toBe(true);
    expect(result.escrowId).toBe('esc_stripe');
    expect(result.checkoutUrl).toBe('https://checkout.stripe.com/pay/abc');
    expect(result.depositAddress).toBeUndefined();
  });

  it('returns depositAddress for crypto_solana', async () => {
    const mcp = makeMcp();
    const result = await createEscrow('b2', 'app2', 'crypto_solana', mcp);
    expect(result.success).toBe(true);
    expect(result.escrowId).toBe('esc_crypto');
    expect(result.depositAddress).toBe('0xDEADBEEF');
    expect(result.checkoutUrl).toBeUndefined();
  });

  it('returns depositAddress for crypto_base', async () => {
    const mcp = makeMcp();
    const result = await createEscrow('b3', 'app3', 'crypto_base', mcp);
    expect(result.success).toBe(true);
    expect(result.escrowId).toBe('esc_crypto');
    expect(result.depositAddress).toBe('0xDEADBEEF');
    expect(result.checkoutUrl).toBeUndefined();
  });

  it('returns failure on MCP error without throwing', async () => {
    const mcp = makeMcp({
      create_escrow_checkout: jest.fn().mockRejectedValue(new Error('network error')),
    });
    const result = await createEscrow('b1', 'app1', 'stripe', mcp);
    expect(result.success).toBe(false);
    expect(result.error).toMatch(/network error/i);
    expect(result.escrowId).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// confirmAndRelease
// ---------------------------------------------------------------------------

describe('confirmAndRelease', () => {
  it('calls confirm_delivery then release_payment in order', async () => {
    const callOrder: string[] = [];
    const mcp = makeMcp({
      confirm_delivery: jest.fn().mockImplementation(async () => {
        callOrder.push('confirm_delivery');
        return { confirmed: true };
      }),
      release_payment: jest.fn().mockImplementation(async () => {
        callOrder.push('release_payment');
        return { released: true };
      }),
    });

    const result = await confirmAndRelease('esc_123', mcp);
    expect(result.success).toBe(true);
    expect(mcp.confirm_delivery).toHaveBeenCalledWith({ escrowId: 'esc_123' });
    expect(mcp.release_payment).toHaveBeenCalledWith({ escrowId: 'esc_123' });
    expect(callOrder).toEqual(['confirm_delivery', 'release_payment']);
  });

  it('does NOT call release_payment if confirm_delivery fails', async () => {
    const mcp = makeMcp({
      confirm_delivery: jest.fn().mockRejectedValue(new Error('delivery not confirmed')),
    });

    const result = await confirmAndRelease('esc_456', mcp);
    expect(result.success).toBe(false);
    expect(result.error).toMatch(/delivery not confirmed/i);
    expect(mcp.release_payment).not.toHaveBeenCalled();
  });

  it('returns failure without throwing when release_payment fails', async () => {
    const mcp = makeMcp({
      release_payment: jest.fn().mockRejectedValue(new Error('payment gateway down')),
    });

    const result = await confirmAndRelease('esc_789', mcp);
    expect(result.success).toBe(false);
    expect(result.error).toMatch(/payment gateway down/i);
  });
});

// ---------------------------------------------------------------------------
// cancelEscrow
// ---------------------------------------------------------------------------

describe('cancelEscrow', () => {
  it('calls cancel_escrow with the escrowId', async () => {
    const mcp = makeMcp();
    const result = await cancelEscrow('esc_abc', mcp);
    expect(result.success).toBe(true);
    expect(mcp.cancel_escrow).toHaveBeenCalledWith({ escrowId: 'esc_abc' });
  });

  it('returns failure without throwing when cancel_escrow fails', async () => {
    const mcp = makeMcp({
      cancel_escrow: jest.fn().mockRejectedValue(new Error('already released')),
    });

    const result = await cancelEscrow('esc_def', mcp);
    expect(result.success).toBe(false);
    expect(result.error).toMatch(/already released/i);
  });
});
