/**
 * Unit tests for searchHumans — CAME expanded search logic
 * TDD: Written FIRST — these should fail until implementation exists
 */
import { searchHumans } from '@/lib/came/expandSearch';
import type { HumanSearchParams, HumanProfile } from '@/lib/came/types';

// ---------------------------------------------------------------------------
// Firestore mock
// ---------------------------------------------------------------------------
const mockGet = jest.fn();
const mockWhere = jest.fn();
const mockCollection = jest.fn();

// mockWhere chains: .where().where().where().get()
const mockQuery = {
  where: mockWhere,
  get: mockGet,
};
mockWhere.mockReturnValue(mockQuery);
mockCollection.mockReturnValue(mockQuery);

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

// ---------------------------------------------------------------------------
// getNearbyCities mock
// ---------------------------------------------------------------------------
const mockGetNearbyCities = jest.fn();
jest.mock('@/lib/came/getNearbyCities', () => ({
  getNearbyCities: (...args: unknown[]) => mockGetNearbyCities(...args),
}));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const now = new Date();
const recentLogin = new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000); // 5 days ago
const ghostLogin = new Date(now.getTime() - 45 * 24 * 60 * 60 * 1000); // 45 days ago

function makeProfile(overrides: Partial<HumanProfile> = {}): HumanProfile {
  return {
    id: 'h1',
    name: 'Alice',
    skills: ['plumbing'],
    city: 'Austin',
    state: 'TX',
    country: 'US',
    hourlyRate: 50,
    email: 'alice@example.com',
    maxCommuteMinutes: 60,
    transportMode: 'car',
    isAvailableNow: false,
    tasksCompleted: 0,
    lastLoginAt: recentLogin,
    ...overrides,
  };
}

function makeFirestoreDoc(profile: HumanProfile) {
  return {
    id: profile.id,
    data: () => ({
      ...profile,
      lastLoginAt: { toDate: () => profile.lastLoginAt },
    }),
  };
}

function makeSnapshot(profiles: HumanProfile[]) {
  return { docs: profiles.map(makeFirestoreDoc) };
}

const BASE_PARAMS: HumanSearchParams = {
  skill: 'plumbing',
  city: 'Austin',
  state: 'TX',
  country: 'US',
};

beforeEach(() => {
  jest.clearAllMocks();
  mockGetNearbyCities.mockResolvedValue([]);
});

// ---------------------------------------------------------------------------
// 1. Exact city match
// ---------------------------------------------------------------------------
describe('searchHumans — exact city match', () => {
  it('returns local results with expanded=false when city has matches', async () => {
    const profile = makeProfile({ isAvailableNow: true });
    mockGet.mockResolvedValueOnce(makeSnapshot([profile]));

    const result = await searchHumans(BASE_PARAMS);

    expect(result.expanded).toBe(false);
    expect(result.searchedCity).toBe('Austin');
    expect(result.results).toHaveLength(1);
    expect(result.results[0].id).toBe('h1');
  });

  it('does not call getNearbyCities when local results exist', async () => {
    const profile = makeProfile();
    mockGet.mockResolvedValueOnce(makeSnapshot([profile]));

    await searchHumans(BASE_PARAMS);

    expect(mockGetNearbyCities).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// 2. Ghost filter
// ---------------------------------------------------------------------------
describe('searchHumans — ghost filtering', () => {
  it('filters out humans whose lastLoginAt is older than 30 days', async () => {
    const ghost = makeProfile({ id: 'ghost', lastLoginAt: ghostLogin });
    const active = makeProfile({ id: 'active', lastLoginAt: recentLogin });
    mockGet.mockResolvedValueOnce(makeSnapshot([ghost, active]));

    const result = await searchHumans(BASE_PARAMS);

    expect(result.results.map((r) => r.id)).toEqual(['active']);
  });

  it('filters out humans with null lastLoginAt', async () => {
    const noLogin = makeProfile({ id: 'nologin', lastLoginAt: null });
    mockGet.mockResolvedValueOnce(makeSnapshot([noLogin]));

    const result = await searchHumans(BASE_PARAMS);

    expect(result.results).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// 3. Sort: isAvailableNow first, then tasksCompleted desc
// ---------------------------------------------------------------------------
describe('searchHumans — local sort order', () => {
  it('places isAvailableNow=true humans first', async () => {
    const unavailable = makeProfile({ id: 'unavail', isAvailableNow: false, tasksCompleted: 100 });
    const available = makeProfile({ id: 'avail', isAvailableNow: true, tasksCompleted: 1 });
    mockGet.mockResolvedValueOnce(makeSnapshot([unavailable, available]));

    const result = await searchHumans(BASE_PARAMS);

    expect(result.results[0].id).toBe('avail');
    expect(result.results[1].id).toBe('unavail');
  });

  it('sorts by tasksCompleted descending among same availability', async () => {
    const low = makeProfile({ id: 'low', isAvailableNow: false, tasksCompleted: 5 });
    const high = makeProfile({ id: 'high', isAvailableNow: false, tasksCompleted: 50 });
    mockGet.mockResolvedValueOnce(makeSnapshot([low, high]));

    const result = await searchHumans(BASE_PARAMS);

    expect(result.results[0].id).toBe('high');
    expect(result.results[1].id).toBe('low');
  });
});

// ---------------------------------------------------------------------------
// 4. Nearby city expansion
// ---------------------------------------------------------------------------
describe('searchHumans — nearby city expansion', () => {
  it('calls getNearbyCities and returns expanded=true when local is empty', async () => {
    mockGet
      .mockResolvedValueOnce(makeSnapshot([])) // local query
      .mockResolvedValueOnce(makeSnapshot([])); // nearby query

    mockGetNearbyCities.mockResolvedValueOnce([
      { city: 'San Marcos', state: 'TX', country: 'US', minutes: 30 },
    ]);

    const result = await searchHumans(BASE_PARAMS);

    expect(mockGetNearbyCities).toHaveBeenCalledWith('Austin', 'TX', 'US');
    expect(result.expanded).toBe(true);
  });

  it('returns expanded=true with empty results when no nearby matches either', async () => {
    mockGet
      .mockResolvedValueOnce(makeSnapshot([]))
      .mockResolvedValueOnce(makeSnapshot([]));

    mockGetNearbyCities.mockResolvedValueOnce([
      { city: 'San Marcos', state: 'TX', country: 'US', minutes: 30 },
    ]);

    const result = await searchHumans(BASE_PARAMS);

    expect(result.expanded).toBe(true);
    expect(result.results).toHaveLength(0);
  });

  it('returns expanded=true with empty results when getNearbyCities returns nothing', async () => {
    mockGet.mockResolvedValueOnce(makeSnapshot([]));
    mockGetNearbyCities.mockResolvedValueOnce([]);

    const result = await searchHumans(BASE_PARAMS);

    expect(result.expanded).toBe(true);
    expect(result.results).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// 5. maxCommuteMinutes filter
// ---------------------------------------------------------------------------
describe('searchHumans — commute filter on expanded results', () => {
  it('excludes humans whose maxCommuteMinutes < drive time to bounty city', async () => {
    const shortCommuter = makeProfile({
      id: 'short',
      city: 'San Marcos',
      maxCommuteMinutes: 30,
    });
    mockGet
      .mockResolvedValueOnce(makeSnapshot([]))
      .mockResolvedValueOnce(makeSnapshot([shortCommuter]));

    mockGetNearbyCities.mockResolvedValueOnce([
      { city: 'San Marcos', state: 'TX', country: 'US', minutes: 40 }, // 40 min drive
    ]);

    const result = await searchHumans(BASE_PARAMS);

    expect(result.results).toHaveLength(0);
  });

  it('includes humans whose maxCommuteMinutes >= drive time', async () => {
    const longCommuter = makeProfile({
      id: 'long',
      city: 'San Marcos',
      maxCommuteMinutes: 60,
    });
    mockGet
      .mockResolvedValueOnce(makeSnapshot([]))
      .mockResolvedValueOnce(makeSnapshot([longCommuter]));

    mockGetNearbyCities.mockResolvedValueOnce([
      { city: 'San Marcos', state: 'TX', country: 'US', minutes: 40 },
    ]);

    const result = await searchHumans(BASE_PARAMS);

    expect(result.results).toHaveLength(1);
    expect(result.results[0].id).toBe('long');
  });

  it('excludes humans with null maxCommuteMinutes from expanded results', async () => {
    const noCommute = makeProfile({
      id: 'nocommute',
      city: 'San Marcos',
      maxCommuteMinutes: null,
    });
    mockGet
      .mockResolvedValueOnce(makeSnapshot([]))
      .mockResolvedValueOnce(makeSnapshot([noCommute]));

    mockGetNearbyCities.mockResolvedValueOnce([
      { city: 'San Marcos', state: 'TX', country: 'US', minutes: 20 },
    ]);

    const result = await searchHumans(BASE_PARAMS);

    expect(result.results).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// 6. commuteFrom and commuteMinutes attached to expanded results
// ---------------------------------------------------------------------------
describe('searchHumans — commute metadata on expanded results', () => {
  it('attaches commuteFrom and commuteMinutes to each expanded result', async () => {
    const human = makeProfile({ id: 'h2', city: 'San Marcos', maxCommuteMinutes: 60 });
    mockGet
      .mockResolvedValueOnce(makeSnapshot([]))
      .mockResolvedValueOnce(makeSnapshot([human]));

    mockGetNearbyCities.mockResolvedValueOnce([
      { city: 'San Marcos', state: 'TX', country: 'US', minutes: 35 },
    ]);

    const result = await searchHumans(BASE_PARAMS);

    expect(result.results[0].commuteFrom).toBe('San Marcos');
    expect(result.results[0].commuteMinutes).toBe(35);
  });
});

// ---------------------------------------------------------------------------
// 7. Sort expanded results by commuteMinutes ascending
// ---------------------------------------------------------------------------
describe('searchHumans — expanded sort order', () => {
  it('sorts expanded results by commuteMinutes ascending', async () => {
    const near = makeProfile({ id: 'near', city: 'Buda', maxCommuteMinutes: 60 });
    const far = makeProfile({ id: 'far', city: 'San Marcos', maxCommuteMinutes: 60 });

    mockGet
      .mockResolvedValueOnce(makeSnapshot([]))
      .mockResolvedValueOnce(makeSnapshot([far, near]));

    mockGetNearbyCities.mockResolvedValueOnce([
      { city: 'Buda', state: 'TX', country: 'US', minutes: 15 },
      { city: 'San Marcos', state: 'TX', country: 'US', minutes: 35 },
    ]);

    const result = await searchHumans(BASE_PARAMS);

    expect(result.results[0].id).toBe('near');
    expect(result.results[1].id).toBe('far');
  });
});

// ---------------------------------------------------------------------------
// 8. Rate filter on expanded results
// ---------------------------------------------------------------------------
describe('searchHumans — rate filter', () => {
  it('excludes expanded results whose hourlyRate > maxRate', async () => {
    const expensive = makeProfile({ id: 'exp', city: 'San Marcos', hourlyRate: 100, maxCommuteMinutes: 60 });
    const cheap = makeProfile({ id: 'cheap', city: 'San Marcos', hourlyRate: 40, maxCommuteMinutes: 60 });

    mockGet
      .mockResolvedValueOnce(makeSnapshot([]))
      .mockResolvedValueOnce(makeSnapshot([expensive, cheap]));

    mockGetNearbyCities.mockResolvedValueOnce([
      { city: 'San Marcos', state: 'TX', country: 'US', minutes: 30 },
    ]);

    const result = await searchHumans({ ...BASE_PARAMS, maxRate: 50 });

    expect(result.results.map((r) => r.id)).toEqual(['cheap']);
  });

  it('includes all expanded results when maxRate is not specified', async () => {
    const expensive = makeProfile({ id: 'exp', city: 'San Marcos', hourlyRate: 200, maxCommuteMinutes: 60 });

    mockGet
      .mockResolvedValueOnce(makeSnapshot([]))
      .mockResolvedValueOnce(makeSnapshot([expensive]));

    mockGetNearbyCities.mockResolvedValueOnce([
      { city: 'San Marcos', state: 'TX', country: 'US', minutes: 30 },
    ]);

    const result = await searchHumans(BASE_PARAMS);

    expect(result.results).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------
// 9. limit and offset
// ---------------------------------------------------------------------------
describe('searchHumans — pagination', () => {
  it('applies limit to local results', async () => {
    const profiles = [
      makeProfile({ id: 'h1', tasksCompleted: 10 }),
      makeProfile({ id: 'h2', tasksCompleted: 5 }),
      makeProfile({ id: 'h3', tasksCompleted: 1 }),
    ];
    mockGet.mockResolvedValueOnce(makeSnapshot(profiles));

    const result = await searchHumans({ ...BASE_PARAMS, limit: 2 });

    expect(result.results).toHaveLength(2);
    expect(result.total).toBe(3);
  });

  it('applies offset to local results', async () => {
    const profiles = [
      makeProfile({ id: 'h1', tasksCompleted: 10 }),
      makeProfile({ id: 'h2', tasksCompleted: 5 }),
      makeProfile({ id: 'h3', tasksCompleted: 1 }),
    ];
    mockGet.mockResolvedValueOnce(makeSnapshot(profiles));

    const result = await searchHumans({ ...BASE_PARAMS, offset: 1, limit: 10 });

    expect(result.results).toHaveLength(2);
    expect(result.results[0].id).toBe('h2');
  });
});

// ---------------------------------------------------------------------------
// 10. total reflects pre-pagination count
// ---------------------------------------------------------------------------
describe('searchHumans — total count', () => {
  it('returns total as count before pagination', async () => {
    const profiles = [
      makeProfile({ id: 'h1' }),
      makeProfile({ id: 'h2' }),
      makeProfile({ id: 'h3' }),
    ];
    mockGet.mockResolvedValueOnce(makeSnapshot(profiles));

    const result = await searchHumans({ ...BASE_PARAMS, limit: 1 });

    expect(result.total).toBe(3);
    expect(result.results).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------
// 11. Expanded sort tie-breaking (same commuteMinutes)
// ---------------------------------------------------------------------------
describe('searchHumans — expanded sort tie-breaking', () => {
  it('sorts by isAvailableNow when commuteMinutes are equal', async () => {
    const unavail = makeProfile({
      id: 'unavail', city: 'San Marcos', maxCommuteMinutes: 60,
      isAvailableNow: false, tasksCompleted: 100,
    });
    const avail = makeProfile({
      id: 'avail', city: 'San Marcos', maxCommuteMinutes: 60,
      isAvailableNow: true, tasksCompleted: 1,
    });

    mockGet
      .mockResolvedValueOnce(makeSnapshot([]))
      .mockResolvedValueOnce(makeSnapshot([unavail, avail]));

    mockGetNearbyCities.mockResolvedValueOnce([
      { city: 'San Marcos', state: 'TX', country: 'US', minutes: 30 },
    ]);

    const result = await searchHumans(BASE_PARAMS);

    expect(result.results[0].id).toBe('avail');
    expect(result.results[1].id).toBe('unavail');
  });

  it('sorts by tasksCompleted desc when commuteMinutes and availability are equal', async () => {
    const low = makeProfile({
      id: 'low', city: 'San Marcos', maxCommuteMinutes: 60,
      isAvailableNow: false, tasksCompleted: 5,
    });
    const high = makeProfile({
      id: 'high', city: 'San Marcos', maxCommuteMinutes: 60,
      isAvailableNow: false, tasksCompleted: 50,
    });

    mockGet
      .mockResolvedValueOnce(makeSnapshot([]))
      .mockResolvedValueOnce(makeSnapshot([low, high]));

    mockGetNearbyCities.mockResolvedValueOnce([
      { city: 'San Marcos', state: 'TX', country: 'US', minutes: 30 },
    ]);

    const result = await searchHumans(BASE_PARAMS);

    expect(result.results[0].id).toBe('high');
    expect(result.results[1].id).toBe('low');
  });
});

// ---------------------------------------------------------------------------
// 12. Error propagation
// ---------------------------------------------------------------------------
describe('searchHumans — error propagation', () => {
  it('throws wrapped error when Firestore query fails', async () => {
    mockGet.mockRejectedValueOnce(new Error('connection refused'));

    await expect(searchHumans(BASE_PARAMS)).rejects.toThrow('searchHumans failed');
  });
});
