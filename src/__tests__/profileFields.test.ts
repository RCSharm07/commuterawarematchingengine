/**
 * Unit tests for CAME profile field Firestore helpers
 * TDD: Written FIRST — these should fail until implementation exists
 */
import {
  updateCommutePreferences,
  updateAvailability,
  incrementTasksCompleted,
  updateLastLogin,
} from '@/lib/came/profileFields';
import type { CommuteMinutes, TransportMode } from '@/lib/came/types';

// --- Firestore mock ---
const mockUpdate = jest.fn().mockResolvedValue(undefined);
const mockDoc = jest.fn().mockReturnValue({ update: mockUpdate });
const mockCollection = jest.fn().mockReturnValue({ doc: mockDoc });
const mockDb = { collection: mockCollection } as unknown as Parameters<
  typeof updateCommutePreferences
>[0];

beforeEach(() => {
  jest.clearAllMocks();
});

// ---------------------------------------------------------------------------
// updateCommutePreferences
// ---------------------------------------------------------------------------
describe('updateCommutePreferences', () => {
  it('writes maxCommuteMinutes and transportMode to the humans doc', async () => {
    await updateCommutePreferences(mockDb, 'human-1', 60, 'car');

    expect(mockCollection).toHaveBeenCalledWith('humans');
    expect(mockDoc).toHaveBeenCalledWith('human-1');
    expect(mockUpdate).toHaveBeenCalledWith({
      maxCommuteMinutes: 60,
      transportMode: 'car',
    });
  });

  it('accepts null for both fields', async () => {
    await updateCommutePreferences(mockDb, 'human-2', null, null);

    expect(mockUpdate).toHaveBeenCalledWith({
      maxCommuteMinutes: null,
      transportMode: null,
    });
  });

  it('accepts all valid CommuteMinutes values', async () => {
    const values: CommuteMinutes[] = [30, 60, 90, 120, null];
    for (const v of values) {
      jest.clearAllMocks();
      await updateCommutePreferences(mockDb, 'h', v, null);
      expect(mockUpdate).toHaveBeenCalledWith({
        maxCommuteMinutes: v,
        transportMode: null,
      });
    }
  });

  it('accepts all valid TransportMode values', async () => {
    const modes: TransportMode[] = ['car', 'transit', 'bike', 'walk', 'rideshare'];
    for (const m of modes) {
      jest.clearAllMocks();
      await updateCommutePreferences(mockDb, 'h', null, m);
      expect(mockUpdate).toHaveBeenCalledWith({
        maxCommuteMinutes: null,
        transportMode: m,
      });
    }
  });
});

// ---------------------------------------------------------------------------
// updateAvailability
// ---------------------------------------------------------------------------
describe('updateAvailability', () => {
  it('sets isAvailableNow to true', async () => {
    await updateAvailability(mockDb, 'human-1', true);

    expect(mockCollection).toHaveBeenCalledWith('humans');
    expect(mockDoc).toHaveBeenCalledWith('human-1');
    expect(mockUpdate).toHaveBeenCalledWith({ isAvailableNow: true });
  });

  it('sets isAvailableNow to false', async () => {
    await updateAvailability(mockDb, 'human-1', false);
    expect(mockUpdate).toHaveBeenCalledWith({ isAvailableNow: false });
  });
});

// ---------------------------------------------------------------------------
// incrementTasksCompleted
// ---------------------------------------------------------------------------
describe('incrementTasksCompleted', () => {
  it('calls update with FieldValue.increment(1)', async () => {
    await incrementTasksCompleted(mockDb, 'human-1');

    expect(mockCollection).toHaveBeenCalledWith('humans');
    expect(mockDoc).toHaveBeenCalledWith('human-1');
    // The value passed should be a Firestore FieldValue increment sentinel
    const updateArg = mockUpdate.mock.calls[0][0];
    expect(updateArg).toHaveProperty('tasksCompleted');
    // FieldValue objects aren't plain numbers — verify it is NOT a literal number
    expect(typeof updateArg.tasksCompleted).not.toBe('number');
  });
});

// ---------------------------------------------------------------------------
// updateLastLogin
// ---------------------------------------------------------------------------
describe('updateLastLogin', () => {
  it('calls update with a Date for lastLoginAt', async () => {
    const before = Date.now();
    await updateLastLogin(mockDb, 'human-1');
    const after = Date.now();

    expect(mockCollection).toHaveBeenCalledWith('humans');
    expect(mockDoc).toHaveBeenCalledWith('human-1');

    const updateArg = mockUpdate.mock.calls[0][0];
    expect(updateArg).toHaveProperty('lastLoginAt');
    const ts = updateArg.lastLoginAt;
    expect(ts instanceof Date).toBe(true);
    expect(ts.getTime()).toBeGreaterThanOrEqual(before);
    expect(ts.getTime()).toBeLessThanOrEqual(after);
  });
});
