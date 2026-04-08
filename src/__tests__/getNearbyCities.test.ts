/**
 * Unit tests for getNearbyCities utility
 * TDD: Written FIRST — these should fail until implementation exists
 */
import { getNearbyCities, clearCache } from '@/lib/came/getNearbyCities';

// --- Firestore mock ---
const mockGet = jest.fn();
const mockDoc = jest.fn().mockReturnValue({ get: mockGet });
const mockCollection = jest.fn().mockReturnValue({ doc: mockDoc });

jest.mock('@/lib/firebase/config', () => ({
  db: {
    collection: (...args: unknown[]) => mockCollection(...args),
  },
  COLLECTIONS: {
    nearbyCities: 'nearbyCities',
  },
}));

beforeEach(() => {
  jest.clearAllMocks();
  clearCache();
});

// ---------------------------------------------------------------------------
// Unknown city
// ---------------------------------------------------------------------------
describe('getNearbyCities — unknown city', () => {
  it('returns empty array when city is not in Firestore', async () => {
    mockGet.mockResolvedValueOnce({ exists: false, data: () => undefined });

    const result = await getNearbyCities('Unknown City', 'XX', 'US');

    expect(result).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// Sorted results
// ---------------------------------------------------------------------------
describe('getNearbyCities — sorted results', () => {
  it('returns nearby cities sorted by minutes ascending', async () => {
    const unsorted = [
      { city: 'Oakland', state: 'CA', country: 'US', minutes: 40 },
      { city: 'Danville', state: 'CA', country: 'US', minutes: 10 },
      { city: 'Dublin', state: 'CA', country: 'US', minutes: 15 },
    ];

    mockGet.mockResolvedValueOnce({
      exists: true,
      data: () => ({
        city: 'San Ramon',
        state: 'CA',
        country: 'US',
        nearby: unsorted,
      }),
    });

    const result = await getNearbyCities('San Ramon', 'CA', 'US');

    expect(result).toEqual([
      { city: 'Danville', state: 'CA', country: 'US', minutes: 10 },
      { city: 'Dublin', state: 'CA', country: 'US', minutes: 15 },
      { city: 'Oakland', state: 'CA', country: 'US', minutes: 40 },
    ]);
  });
});

// ---------------------------------------------------------------------------
// In-memory cache
// ---------------------------------------------------------------------------
describe('getNearbyCities — caching', () => {
  it('returns cached result on second call without hitting Firestore again', async () => {
    const nearby = [
      { city: 'Dublin', state: 'CA', country: 'US', minutes: 15 },
    ];

    mockGet.mockResolvedValueOnce({
      exists: true,
      data: () => ({ city: 'San Ramon', state: 'CA', country: 'US', nearby }),
    });

    const first = await getNearbyCities('San Ramon', 'CA', 'US');
    const second = await getNearbyCities('San Ramon', 'CA', 'US');

    expect(mockGet).toHaveBeenCalledTimes(1);
    expect(first).toEqual(second);
  });

  it('clearCache forces a fresh Firestore query on next call', async () => {
    const nearby = [
      { city: 'Dublin', state: 'CA', country: 'US', minutes: 15 },
    ];

    mockGet
      .mockResolvedValueOnce({
        exists: true,
        data: () => ({ city: 'San Ramon', state: 'CA', country: 'US', nearby }),
      })
      .mockResolvedValueOnce({
        exists: true,
        data: () => ({ city: 'San Ramon', state: 'CA', country: 'US', nearby }),
      });

    await getNearbyCities('San Ramon', 'CA', 'US');
    clearCache();
    await getNearbyCities('San Ramon', 'CA', 'US');

    expect(mockGet).toHaveBeenCalledTimes(2);
  });
});

// ---------------------------------------------------------------------------
// Error handling
// ---------------------------------------------------------------------------
describe('getNearbyCities — error handling', () => {
  it('returns empty array when Firestore throws', async () => {
    mockGet.mockRejectedValueOnce(new Error('Firestore unavailable'));

    const result = await getNearbyCities('San Ramon', 'CA', 'US');

    expect(result).toEqual([]);
  });
});
