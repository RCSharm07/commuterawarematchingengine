/**
 * Unit tests for notifyNearbyHumans
 * TDD: Written FIRST — these should fail until implementation exists
 */
import { notifyNearbyHumans } from '@/lib/came/notifyNearbyHumans';
import type { Bounty, HumanProfile, NearbyCityEntry } from '@/lib/came/types';

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------

// Firestore mock infrastructure
const mockWhere = jest.fn();
const mockGet = jest.fn();
const mockQuery = { where: mockWhere, get: mockGet };

mockWhere.mockReturnValue(mockQuery);

const mockCollection = jest.fn().mockReturnValue({
  where: mockWhere,
});

jest.mock('@/lib/firebase/config', () => ({
  db: {
    collection: (...args: unknown[]) => mockCollection(...args),
  },
  COLLECTIONS: {
    humans: 'humans',
    bounties: 'bounties',
    nearbyCities: 'nearbyCities',
  },
}));

// getNearbyCities mock
const mockGetNearbyCities = jest.fn();
jest.mock('@/lib/came/getNearbyCities', () => ({
  getNearbyCities: (...args: unknown[]) => mockGetNearbyCities(...args),
}));

// sendBountyNotification mock
const mockSendBountyNotification = jest.fn();
jest.mock('@/lib/came/emailSender', () => ({
  sendBountyNotification: (...args: unknown[]) =>
    mockSendBountyNotification(...args),
}));

// ---------------------------------------------------------------------------
// Test fixtures
// ---------------------------------------------------------------------------

const bounty: Bounty = {
  id: 'bounty-xyz',
  title: 'Need an electrician',
  description: 'Install new outlets',
  skill: 'electrical',
  city: 'Denver',
  state: 'CO',
  country: 'US',
  budget: 300,
  spotsAvailable: 2,
  status: 'open',
  creatorId: 'creator-1',
  createdAt: new Date('2026-04-01T00:00:00Z'),
};

function makeHuman(overrides: Partial<HumanProfile> = {}): HumanProfile {
  return {
    id: 'human-1',
    name: 'Alice',
    skills: ['electrical'],
    city: 'Boulder',
    state: 'CO',
    country: 'US',
    hourlyRate: 50,
    email: 'alice@example.com',
    maxCommuteMinutes: 60,
    transportMode: 'car',
    isAvailableNow: true,
    tasksCompleted: 10,
    lastLoginAt: new Date(), // active
    ...overrides,
  };
}

const nearbyBoulder: NearbyCityEntry = {
  city: 'Boulder',
  state: 'CO',
  country: 'US',
  minutes: 35,
};

const nearbyFort: NearbyCityEntry = {
  city: 'Fort Collins',
  state: 'CO',
  country: 'US',
  minutes: 65,
};

// Helper to build a Firestore snapshot-like object
function makeSnapshot(humans: HumanProfile[]) {
  return {
    empty: humans.length === 0,
    docs: humans.map((h) => ({ data: () => h, id: h.id })),
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockSendBountyNotification.mockResolvedValue(true);
  mockGetNearbyCities.mockResolvedValue([nearbyBoulder, nearbyFort]);
});

// ---------------------------------------------------------------------------
// Local supply check
// ---------------------------------------------------------------------------
describe('notifyNearbyHumans — local supply check', () => {
  it('returns notified=0 and skipped=0 when local humans exist', async () => {
    // First query (local) returns humans; should short-circuit
    mockGet.mockResolvedValueOnce(makeSnapshot([makeHuman({ city: 'Denver' })]));

    const result = await notifyNearbyHumans(bounty);

    expect(result).toEqual({ notified: 0, skipped: 0 });
    expect(mockSendBountyNotification).not.toHaveBeenCalled();
    expect(mockGetNearbyCities).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// Nearby city expansion
// ---------------------------------------------------------------------------
describe('notifyNearbyHumans — nearby expansion', () => {
  it('queries nearby cities when no local matches exist', async () => {
    // Local query empty → then nearby query
    mockGet
      .mockResolvedValueOnce(makeSnapshot([]))     // local
      .mockResolvedValueOnce(makeSnapshot([makeHuman()])); // nearby

    await notifyNearbyHumans(bounty);

    expect(mockGetNearbyCities).toHaveBeenCalledWith(
      bounty.city,
      bounty.state,
      bounty.country
    );
  });

  it('returns notified=0 and skipped=0 when no nearby cities exist', async () => {
    mockGet.mockResolvedValueOnce(makeSnapshot([])); // local empty
    mockGetNearbyCities.mockResolvedValueOnce([]);    // no nearby cities

    const result = await notifyNearbyHumans(bounty);

    expect(result).toEqual({ notified: 0, skipped: 0 });
    expect(mockSendBountyNotification).not.toHaveBeenCalled();
  });

  it('returns notified=0 and skipped=0 when nearby cities have no matching humans', async () => {
    mockGet
      .mockResolvedValueOnce(makeSnapshot([]))  // local empty
      .mockResolvedValueOnce(makeSnapshot([])); // nearby empty

    const result = await notifyNearbyHumans(bounty);

    expect(result).toEqual({ notified: 0, skipped: 0 });
    expect(mockSendBountyNotification).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// Commute filter
// ---------------------------------------------------------------------------
describe('notifyNearbyHumans — commute filter', () => {
  it('filters out humans whose maxCommuteMinutes < driveTime to bounty city', async () => {
    // Boulder is 35 min away; this human only travels up to 30 min
    const tooFarHuman = makeHuman({ maxCommuteMinutes: 30 });

    mockGet
      .mockResolvedValueOnce(makeSnapshot([]))
      .mockResolvedValueOnce(makeSnapshot([tooFarHuman]));

    // nearbyBoulder has minutes: 35, human max is 30 → filtered out
    mockGetNearbyCities.mockResolvedValueOnce([nearbyBoulder]);

    const result = await notifyNearbyHumans(bounty);

    expect(result).toEqual({ notified: 0, skipped: 0 });
    expect(mockSendBountyNotification).not.toHaveBeenCalled();
  });

  it('includes humans whose maxCommuteMinutes >= driveTime to bounty city', async () => {
    const human = makeHuman({ maxCommuteMinutes: 60, city: 'Boulder' });

    mockGet
      .mockResolvedValueOnce(makeSnapshot([]))
      .mockResolvedValueOnce(makeSnapshot([human]));

    mockGetNearbyCities.mockResolvedValueOnce([nearbyBoulder]); // 35 min

    const result = await notifyNearbyHumans(bounty);

    expect(result.notified).toBe(1);
    expect(mockSendBountyNotification).toHaveBeenCalledWith(
      human.email,
      bounty,
      35
    );
  });
});

// ---------------------------------------------------------------------------
// Cap at MAX_NOTIFICATION_EMAILS
// ---------------------------------------------------------------------------
describe('notifyNearbyHumans — email cap', () => {
  it('caps notifications at MAX_NOTIFICATION_EMAILS (10)', async () => {
    const humans = Array.from({ length: 15 }, (_, i) =>
      makeHuman({ id: `human-${i}`, email: `human${i}@example.com`, city: 'Boulder' })
    );

    mockGet
      .mockResolvedValueOnce(makeSnapshot([]))
      .mockResolvedValueOnce(makeSnapshot(humans));

    mockGetNearbyCities.mockResolvedValueOnce([nearbyBoulder]); // 35 min, all have 60

    const result = await notifyNearbyHumans(bounty);

    expect(mockSendBountyNotification).toHaveBeenCalledTimes(10);
    expect(result.notified).toBe(10);
  });
});

// ---------------------------------------------------------------------------
// Sorting (closest first)
// ---------------------------------------------------------------------------
describe('notifyNearbyHumans — sort order', () => {
  it('emails humans sorted by commute time ascending (closest first)', async () => {
    const boulderHuman = makeHuman({
      id: 'boulder-human',
      email: 'boulder@example.com',
      city: 'Boulder',
      maxCommuteMinutes: 60,
    });
    const fortHuman = makeHuman({
      id: 'fort-human',
      email: 'fort@example.com',
      city: 'Fort Collins',
      maxCommuteMinutes: 120,
    });

    // Return them in REVERSE order to verify sorting happens
    mockGet
      .mockResolvedValueOnce(makeSnapshot([]))
      .mockResolvedValueOnce(makeSnapshot([fortHuman, boulderHuman]));

    // Boulder=35 min, Fort Collins=65 min
    mockGetNearbyCities.mockResolvedValueOnce([nearbyBoulder, nearbyFort]);

    await notifyNearbyHumans(bounty);

    const calls = mockSendBountyNotification.mock.calls;
    expect(calls[0][0]).toBe('boulder@example.com'); // 35 min first
    expect(calls[1][0]).toBe('fort@example.com');    // 65 min second
  });
});

// ---------------------------------------------------------------------------
// Failure counting
// ---------------------------------------------------------------------------
describe('notifyNearbyHumans — failure counting', () => {
  it('counts email send failures as skipped', async () => {
    const humans = [
      makeHuman({ id: 'h1', email: 'h1@example.com', city: 'Boulder' }),
      makeHuman({ id: 'h2', email: 'h2@example.com', city: 'Boulder' }),
      makeHuman({ id: 'h3', email: 'h3@example.com', city: 'Boulder' }),
    ];

    mockGet
      .mockResolvedValueOnce(makeSnapshot([]))
      .mockResolvedValueOnce(makeSnapshot(humans));

    mockGetNearbyCities.mockResolvedValueOnce([nearbyBoulder]);

    mockSendBountyNotification
      .mockResolvedValueOnce(true)   // h1 succeeds
      .mockResolvedValueOnce(false)  // h2 fails
      .mockResolvedValueOnce(true);  // h3 succeeds

    const result = await notifyNearbyHumans(bounty);

    expect(result).toEqual({ notified: 2, skipped: 1 });
  });
});

// ---------------------------------------------------------------------------
// Ghost account filter (lastLoginAt > 30 days)
// ---------------------------------------------------------------------------
describe('notifyNearbyHumans — ghost account filter', () => {
  it('filters ghost accounts server-side via Firestore query (lastLoginAt threshold)', async () => {
    // The Firestore query itself should filter ghosts; we verify the where clause
    // is called with lastLoginAt condition
    mockGet
      .mockResolvedValueOnce(makeSnapshot([]))
      .mockResolvedValueOnce(makeSnapshot([]));

    mockGetNearbyCities.mockResolvedValueOnce([nearbyBoulder]);

    await notifyNearbyHumans(bounty);

    // Verify that mockWhere was called with lastLoginAt condition at some point
    const whereCalls = mockWhere.mock.calls;
    const hasLoginAtFilter = whereCalls.some(
      (call) => call[0] === 'lastLoginAt' && call[1] === '>='
    );
    expect(hasLoginAtFilter).toBe(true);
  });
});
