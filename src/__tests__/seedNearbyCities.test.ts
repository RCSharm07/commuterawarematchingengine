/**
 * Unit tests for seed-nearby-cities script logic
 * TDD: Written FIRST — these should fail until implementation exists
 */
import {
  validateNearbyCitiesJson,
  buildSeedBatches,
} from '../../scripts/seed-nearby-cities';
import { normalizeCityKey } from '@/lib/came/types';

// --- Firestore batch mock ---
const mockSet = jest.fn();
const mockCommit = jest.fn().mockResolvedValue(undefined);
const mockBatch = jest.fn().mockReturnValue({ set: mockSet, commit: mockCommit });
const mockDoc = jest.fn().mockImplementation((id: string) => ({ id }));
const mockCollection = jest.fn().mockReturnValue({ doc: mockDoc });

const mockDb = {
  batch: mockBatch,
  collection: mockCollection,
} as unknown as Parameters<typeof buildSeedBatches>[0];

beforeEach(() => {
  jest.clearAllMocks();
});

// ---------------------------------------------------------------------------
// validateNearbyCitiesJson
// ---------------------------------------------------------------------------
describe('validateNearbyCitiesJson', () => {
  it('accepts a valid array of NearbyCitiesDocument', () => {
    const valid = [
      {
        city: 'San Ramon',
        state: 'CA',
        country: 'US',
        nearby: [{ city: 'Dublin', state: 'CA', country: 'US', minutes: 15 }],
      },
    ];
    expect(() => validateNearbyCitiesJson(valid)).not.toThrow();
  });

  it('rejects non-array input', () => {
    expect(() => validateNearbyCitiesJson({ city: 'foo' })).toThrow();
  });

  it('rejects document missing required fields', () => {
    const bad = [{ state: 'CA', country: 'US', nearby: [] }]; // missing city
    expect(() => validateNearbyCitiesJson(bad)).toThrow();
  });

  it('rejects document with non-array nearby field', () => {
    const bad = [
      { city: 'San Ramon', state: 'CA', country: 'US', nearby: 'not-an-array' },
    ];
    expect(() => validateNearbyCitiesJson(bad)).toThrow();
  });

  it('rejects nearby entry missing minutes', () => {
    const bad = [
      {
        city: 'San Ramon',
        state: 'CA',
        country: 'US',
        nearby: [{ city: 'Dublin', state: 'CA', country: 'US' }], // missing minutes
      },
    ];
    expect(() => validateNearbyCitiesJson(bad)).toThrow();
  });
});

// ---------------------------------------------------------------------------
// buildSeedBatches — document IDs use normalizeCityKey
// ---------------------------------------------------------------------------
describe('buildSeedBatches', () => {
  const docs = [
    {
      city: 'San Ramon',
      state: 'CA',
      country: 'US',
      nearby: [{ city: 'Dublin', state: 'CA', country: 'US', minutes: 15 }],
    },
    {
      city: 'Fremont',
      state: 'CA',
      country: 'US',
      nearby: [{ city: 'Newark', state: 'CA', country: 'US', minutes: 10 }],
    },
  ];

  it('uses normalizeCityKey as document ID for each entry', async () => {
    await buildSeedBatches(mockDb, docs);

    expect(mockCollection).toHaveBeenCalledWith('nearbyCities');
    expect(mockDoc).toHaveBeenCalledWith(
      normalizeCityKey('San Ramon', 'CA', 'US')
    );
    expect(mockDoc).toHaveBeenCalledWith(
      normalizeCityKey('Fremont', 'CA', 'US')
    );
  });

  it('uses batch writes (not individual sets)', async () => {
    await buildSeedBatches(mockDb, docs);

    expect(mockBatch).toHaveBeenCalled();
    expect(mockSet).toHaveBeenCalledTimes(docs.length);
  });

  it('uses set with merge:true for upsert semantics', async () => {
    await buildSeedBatches(mockDb, docs);

    const [, , options] = mockSet.mock.calls[0];
    expect(options).toEqual({ merge: true });
  });

  it('commits the batch', async () => {
    await buildSeedBatches(mockDb, docs);

    expect(mockCommit).toHaveBeenCalled();
  });

  it('is safe to call multiple times (upsert, no duplicates in batch)', async () => {
    await buildSeedBatches(mockDb, docs);
    jest.clearAllMocks();
    mockBatch.mockReturnValue({ set: mockSet, commit: mockCommit });
    mockCollection.mockReturnValue({ doc: mockDoc });

    await buildSeedBatches(mockDb, docs);

    // Each call should write exactly docs.length documents
    expect(mockSet).toHaveBeenCalledTimes(docs.length);
  });
});
