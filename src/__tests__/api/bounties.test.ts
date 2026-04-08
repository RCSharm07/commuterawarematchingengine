/**
 * Unit tests for POST /api/bounties
 * TDD: Written FIRST — these should fail until implementation exists
 *
 * @jest-environment node
 */
import { NextRequest } from 'next/server';

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------

// Firestore mock
const mockAdd = jest.fn();
const mockCollection = jest.fn().mockReturnValue({ add: mockAdd });

jest.mock('@/lib/firebase/config', () => ({
  db: {
    collection: (...args: unknown[]) => mockCollection(...args),
  },
  COLLECTIONS: {
    bounties: 'bounties',
  },
}));

// Auth mock — return 'user-abc' by default
jest.mock('@/lib/firebase/auth', () => ({
  verifyAuthToken: jest.fn().mockResolvedValue('user-abc'),
}));

// notifyNearbyHumans mock
const mockNotifyNearbyHumans = jest.fn();
jest.mock('@/lib/came/notifyNearbyHumans', () => ({
  notifyNearbyHumans: (...args: unknown[]) => mockNotifyNearbyHumans(...args),
}));

import { POST } from '@/app/api/bounties/route';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const validPayload = {
  title: 'Need a plumber',
  description: 'Fix leaky faucet',
  skill: 'plumbing',
  city: 'Austin',
  state: 'TX',
  country: 'US',
  budget: 200,
  spotsAvailable: 1,
};

function makeRequest(body: unknown): NextRequest {
  return new NextRequest('http://localhost/api/bounties', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  jest.clearAllMocks();

  mockAdd.mockResolvedValue({ id: 'new-bounty-id' });
  mockNotifyNearbyHumans.mockResolvedValue({ notified: 2, skipped: 0 });
});

afterEach(() => {
  // Flush any pending fire-and-forget promises to avoid open handles
  return new Promise((r) => setImmediate(r));
});

// ---------------------------------------------------------------------------
// Bounty creation
// ---------------------------------------------------------------------------
describe('POST /api/bounties — creation', () => {
  it('creates a bounty and returns 201 with the created bounty', async () => {
    const req = makeRequest(validPayload);

    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(201);
    expect(data.bounty).toBeDefined();
    expect(data.bounty.id).toBe('new-bounty-id');
    expect(data.bounty.title).toBe('Need a plumber');
    expect(data.bounty.skill).toBe('plumbing');
    expect(data.bounty.status).toBe('open');
  });

  it('saves the bounty to Firestore', async () => {
    const req = makeRequest(validPayload);

    await POST(req);

    expect(mockCollection).toHaveBeenCalledWith('bounties');
    expect(mockAdd).toHaveBeenCalledTimes(1);

    const savedDoc = mockAdd.mock.calls[0][0];
    expect(savedDoc.title).toBe('Need a plumber');
    expect(savedDoc.skill).toBe('plumbing');
    expect(savedDoc.status).toBe('open');
  });
});

// ---------------------------------------------------------------------------
// Notification triggering
// ---------------------------------------------------------------------------
describe('POST /api/bounties — notification trigger', () => {
  it('triggers notifyNearbyHumans after creating the bounty', async () => {
    const req = makeRequest(validPayload);

    await POST(req);

    // Give fire-and-forget a tick to start
    await new Promise((r) => setImmediate(r));

    expect(mockNotifyNearbyHumans).toHaveBeenCalledTimes(1);
    expect(mockNotifyNearbyHumans.mock.calls[0][0]).toMatchObject({
      id: 'new-bounty-id',
      title: 'Need a plumber',
    });
  });

  it('does not block the response on notification sending', async () => {
    jest.useFakeTimers();

    // Make notification take a long time (fire-and-forget)
    mockNotifyNearbyHumans.mockImplementation(
      () => new Promise((r) => setTimeout(r, 5000))
    );

    const req = makeRequest(validPayload);
    const response = await POST(req);

    // Response should be returned immediately, before the timer fires
    expect(response.status).toBe(201);

    // Clean up pending timers so Jest can exit cleanly
    jest.runAllTimers();
    jest.useRealTimers();
  });
});

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------
describe('POST /api/bounties — validation', () => {
  it('returns 400 when title is missing', async () => {
    const { title: _, ...noTitle } = validPayload;
    const response = await POST(makeRequest(noTitle));

    expect(response.status).toBe(400);
    const data = await response.json();
    expect(data.error).toBeDefined();
  });

  it('returns 400 when skill is missing', async () => {
    const { skill: _, ...noSkill } = validPayload;
    const response = await POST(makeRequest(noSkill));

    expect(response.status).toBe(400);
  });

  it('returns 400 when city is missing', async () => {
    const { city: _, ...noCity } = validPayload;
    const response = await POST(makeRequest(noCity));

    expect(response.status).toBe(400);
  });

  it('returns 400 when budget is not a positive number', async () => {
    const response = await POST(makeRequest({ ...validPayload, budget: -50 }));
    expect(response.status).toBe(400);
  });

  it('returns 500 when Firestore throws', async () => {
    mockAdd.mockRejectedValueOnce(new Error('Firestore error'));

    const response = await POST(makeRequest(validPayload));

    expect(response.status).toBe(500);
  });
});
