/**
 * Unit tests for emailSender utility
 * TDD: Written FIRST — these should fail until implementation exists
 */
import { sendBountyNotification } from '@/lib/came/emailSender';
import type { Bounty } from '@/lib/came/types';

// --- Resend mock ---
const mockSend = jest.fn();

jest.mock('resend', () => ({
  Resend: jest.fn().mockImplementation(() => ({
    emails: { send: mockSend },
  })),
}));

const ORIGINAL_ENV = process.env;

const bounty: Bounty = {
  id: 'bounty-123',
  title: 'Fix my plumbing',
  description: 'Leaky pipe under sink',
  skill: 'plumbing',
  city: 'Austin',
  state: 'TX',
  country: 'US',
  budget: 150,
  spotsAvailable: 1,
  status: 'open',
  creatorId: 'user-abc',
  createdAt: new Date('2026-04-01T00:00:00Z'),
};

beforeEach(() => {
  jest.clearAllMocks();
  process.env = { ...ORIGINAL_ENV, RESEND_API_KEY: 'test-key' };
  mockSend.mockResolvedValue({ data: { id: 'email-id-1' }, error: null });
});

afterAll(() => {
  process.env = ORIGINAL_ENV;
});

// ---------------------------------------------------------------------------
// Happy path
// ---------------------------------------------------------------------------
describe('sendBountyNotification — happy path', () => {
  it('sends email with correct from, to, subject, and html body', async () => {
    const result = await sendBountyNotification('human@example.com', bounty, 25);

    expect(result).toBe(true);
    expect(mockSend).toHaveBeenCalledTimes(1);

    const call = mockSend.mock.calls[0][0];
    expect(call.from).toBe('bounties@rentahuman.ai');
    expect(call.to).toBe('human@example.com');
    expect(call.subject).toContain(bounty.title);
    expect(call.html).toBeDefined();
  });

  it('includes bounty title and city in the subject line', async () => {
    await sendBountyNotification('human@example.com', bounty, 25);

    const { subject } = mockSend.mock.calls[0][0];
    expect(subject).toContain('Fix my plumbing');
    expect(subject).toBe(`Bounty near you: ${bounty.title}`);
  });

  it('includes skill, city, and commute time in the email body', async () => {
    await sendBountyNotification('human@example.com', bounty, 42);

    const { html } = mockSend.mock.calls[0][0];
    expect(html).toContain('plumbing');
    expect(html).toContain('Austin');
    expect(html).toContain('42');
  });

  it('includes a link to the bounty page in the body', async () => {
    await sendBountyNotification('human@example.com', bounty, 25);

    const { html } = mockSend.mock.calls[0][0];
    expect(html).toContain('https://rentahuman.ai/bounties/bounty-123');
  });
});

// ---------------------------------------------------------------------------
// Failure handling
// ---------------------------------------------------------------------------
describe('sendBountyNotification — failure handling', () => {
  it('returns false when Resend API throws, without rethrowing', async () => {
    mockSend.mockRejectedValueOnce(new Error('Network error'));

    const result = await sendBountyNotification('human@example.com', bounty, 25);

    expect(result).toBe(false);
  });

  it('returns false when Resend returns an error response', async () => {
    mockSend.mockResolvedValueOnce({
      data: null,
      error: { message: 'Invalid API key', name: 'validation_error' },
    });

    const result = await sendBountyNotification('human@example.com', bounty, 25);

    expect(result).toBe(false);
  });

  it('handles missing RESEND_API_KEY gracefully and returns false', async () => {
    delete process.env.RESEND_API_KEY;

    // Re-import after env change requires clearing module registry
    jest.resetModules();
    jest.mock('resend', () => ({
      Resend: jest.fn().mockImplementation(() => ({
        emails: { send: mockSend },
      })),
    }));

    const { sendBountyNotification: freshFn } = await import(
      '@/lib/came/emailSender'
    );

    mockSend.mockRejectedValueOnce(new Error('Missing API key'));

    const result = await freshFn('human@example.com', bounty, 25);
    expect(result).toBe(false);
  });
});
