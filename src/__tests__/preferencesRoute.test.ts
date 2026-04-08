/**
 * Unit tests for PATCH /api/humans/[id]/preferences
 * TDD: Written FIRST — tests define the contract before implementation
 *
 * @jest-environment node
 */

import { NextRequest } from 'next/server';
import { COMMUTE_OPTIONS, TRANSPORT_MODES } from '@/lib/came/types';

// Mock auth — returns the requested user ID (set per test via mockAuthUid)
let mockAuthUid: string | null = 'default-user';
jest.mock('@/lib/firebase/auth', () => ({
  verifyAuthToken: jest.fn().mockImplementation(() => Promise.resolve(mockAuthUid)),
}));

// Mock the Firestore helpers
jest.mock('@/lib/came/profileFields', () => ({
  updateCommutePreferences: jest.fn().mockResolvedValue(undefined),
  updateAvailability: jest.fn().mockResolvedValue(undefined),
}));

// Mock firebase-admin/firestore so the config module doesn't blow up
jest.mock('firebase-admin/firestore', () => ({
  getFirestore: jest.fn(),
  FieldValue: { increment: jest.fn((n: number) => ({ __increment: n })) },
}));

// Mock the firebase config so initializeApp is never called
jest.mock('@/lib/firebase/config', () => ({
  db: {},
  COLLECTIONS: { humans: 'humans', bounties: 'bounties', nearbyCities: 'nearbyCities' },
}));

import { PATCH } from '@/app/api/humans/[id]/preferences/route';
import {
  updateCommutePreferences,
  updateAvailability,
} from '@/lib/came/profileFields';

const mockUpdateCommute = updateCommutePreferences as jest.Mock;
const mockUpdateAvail = updateAvailability as jest.Mock;

/** Build a synthetic PATCH request */
function buildRequest(body: unknown): NextRequest {
  return new NextRequest('http://localhost/api/humans/h1/preferences', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

/** Route context shape matching the handler's RouteParams interface */
function buildCtx(id: string): { params: Promise<{ id: string }> } {
  mockAuthUid = id; // Sync auth mock with the target user
  return { params: Promise.resolve({ id }) };
}

beforeEach(() => {
  jest.clearAllMocks();
});

// ---------------------------------------------------------------------------
// Happy path — commute preferences
// ---------------------------------------------------------------------------
describe('PATCH /api/humans/[id]/preferences — commute fields', () => {
  it('updates maxCommuteMinutes and transportMode when provided', async () => {
    const req = buildRequest({ maxCommuteMinutes: 60, transportMode: 'car' });
    const res = await PATCH(req, buildCtx('human-1'));

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(mockUpdateCommute).toHaveBeenCalledWith(
      expect.anything(), // db
      'human-1',
      60,
      'car'
    );
  });

  it('accepts null for both commute fields', async () => {
    const req = buildRequest({ maxCommuteMinutes: null, transportMode: null });
    const res = await PATCH(req, buildCtx('human-2'));

    expect(res.status).toBe(200);
    expect(mockUpdateCommute).toHaveBeenCalledWith(
      expect.anything(),
      'human-2',
      null,
      null
    );
  });

  it('accepts all valid CommuteMinutes values', async () => {
    const validValues = COMMUTE_OPTIONS.map((o) => o.value);
    for (const v of validValues) {
      jest.clearAllMocks();
      const req = buildRequest({ maxCommuteMinutes: v, transportMode: 'bike' });
      const res = await PATCH(req, buildCtx('h'));
      expect(res.status).toBe(200);
    }
  });

  it('accepts all valid TransportMode values', async () => {
    for (const mode of TRANSPORT_MODES) {
      jest.clearAllMocks();
      const req = buildRequest({ maxCommuteMinutes: null, transportMode: mode });
      const res = await PATCH(req, buildCtx('h'));
      expect(res.status).toBe(200);
    }
  });
});

// ---------------------------------------------------------------------------
// Happy path — availability
// ---------------------------------------------------------------------------
describe('PATCH /api/humans/[id]/preferences — availability', () => {
  it('updates isAvailableNow when provided', async () => {
    const req = buildRequest({ isAvailableNow: true });
    const res = await PATCH(req, buildCtx('human-3'));

    expect(res.status).toBe(200);
    expect(mockUpdateAvail).toHaveBeenCalledWith(
      expect.anything(),
      'human-3',
      true
    );
  });

  it('sets isAvailableNow to false', async () => {
    const req = buildRequest({ isAvailableNow: false });
    const res = await PATCH(req, buildCtx('human-4'));

    expect(res.status).toBe(200);
    expect(mockUpdateAvail).toHaveBeenCalledWith(expect.anything(), 'human-4', false);
  });
});

// ---------------------------------------------------------------------------
// Happy path — combined update
// ---------------------------------------------------------------------------
describe('PATCH /api/humans/[id]/preferences — combined fields', () => {
  it('calls both helpers when all three fields provided', async () => {
    const req = buildRequest({
      maxCommuteMinutes: 30,
      transportMode: 'transit',
      isAvailableNow: true,
    });
    const res = await PATCH(req, buildCtx('human-5'));

    expect(res.status).toBe(200);
    expect(mockUpdateCommute).toHaveBeenCalledTimes(1);
    expect(mockUpdateAvail).toHaveBeenCalledTimes(1);
  });

  it('only calls commute helper when commute fields alone are provided', async () => {
    const req = buildRequest({ maxCommuteMinutes: 90, transportMode: 'walk' });
    const res = await PATCH(req, buildCtx('h'));

    expect(res.status).toBe(200);
    expect(mockUpdateCommute).toHaveBeenCalledTimes(1);
    expect(mockUpdateAvail).not.toHaveBeenCalled();
  });

  it('only calls availability helper when isAvailableNow alone is provided', async () => {
    const req = buildRequest({ isAvailableNow: false });
    const res = await PATCH(req, buildCtx('h'));

    expect(res.status).toBe(200);
    expect(mockUpdateCommute).not.toHaveBeenCalled();
    expect(mockUpdateAvail).toHaveBeenCalledTimes(1);
  });
});

// ---------------------------------------------------------------------------
// Validation errors
// ---------------------------------------------------------------------------
describe('PATCH /api/humans/[id]/preferences — validation', () => {
  it('returns 400 for an invalid maxCommuteMinutes value', async () => {
    const req = buildRequest({ maxCommuteMinutes: 45, transportMode: null });
    const res = await PATCH(req, buildCtx('h'));

    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toMatch(/maxCommuteMinutes/i);
  });

  it('returns 400 for an invalid transportMode value', async () => {
    const req = buildRequest({ maxCommuteMinutes: null, transportMode: 'jetpack' });
    const res = await PATCH(req, buildCtx('h'));

    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toMatch(/transportMode/i);
  });

  it('returns 400 when isAvailableNow is not a boolean', async () => {
    const req = buildRequest({ isAvailableNow: 'yes' });
    const res = await PATCH(req, buildCtx('h'));

    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toMatch(/isAvailableNow/i);
  });

  it('returns 400 when body is empty (nothing to update)', async () => {
    const req = buildRequest({});
    const res = await PATCH(req, buildCtx('h'));

    expect(res.status).toBe(400);
  });

  it('returns 400 when body has only unknown fields', async () => {
    const req = buildRequest({ unknownField: 'value' });
    const res = await PATCH(req, buildCtx('h'));

    expect(res.status).toBe(400);
  });
});

// ---------------------------------------------------------------------------
// Error handling
// ---------------------------------------------------------------------------
describe('PATCH /api/humans/[id]/preferences — error handling', () => {
  it('returns 500 when Firestore throws', async () => {
    mockUpdateCommute.mockRejectedValueOnce(new Error('Firestore unavailable'));

    const req = buildRequest({ maxCommuteMinutes: 60, transportMode: 'car' });
    const res = await PATCH(req, buildCtx('h'));

    expect(res.status).toBe(500);
    const json = await res.json();
    expect(json.error).toBeDefined();
  });
});
