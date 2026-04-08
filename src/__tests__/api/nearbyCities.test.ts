/**
 * Unit tests for GET /api/nearby-cities
 * TDD: Written FIRST — these should fail until implementation exists
 *
 * @jest-environment node
 */
import { NextRequest } from 'next/server';
import { GET } from '@/app/api/nearby-cities/route';

// --- Mock getNearbyCities ---
const mockGetNearbyCities = jest.fn();

jest.mock('@/lib/came/getNearbyCities', () => ({
  getNearbyCities: (...args: unknown[]) => mockGetNearbyCities(...args),
}));

beforeEach(() => {
  jest.clearAllMocks();
});

function buildRequest(params: Record<string, string>): NextRequest {
  const url = new URL('http://localhost/api/nearby-cities');
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, v);
  }
  return new NextRequest(url.toString());
}

// ---------------------------------------------------------------------------
// Happy path
// ---------------------------------------------------------------------------
describe('GET /api/nearby-cities', () => {
  it('returns nearby cities for valid query params', async () => {
    const nearby = [
      { city: 'Dublin', state: 'CA', country: 'US', minutes: 15 },
    ];
    mockGetNearbyCities.mockResolvedValueOnce(nearby);

    const req = buildRequest({ city: 'San Ramon', state: 'CA', country: 'US' });
    const res = await GET(req);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body).toEqual({
      city: 'San Ramon',
      state: 'CA',
      country: 'US',
      nearby,
    });
    expect(mockGetNearbyCities).toHaveBeenCalledWith('San Ramon', 'CA', 'US');
  });

  it('returns empty nearby array for unknown city (200, not 404)', async () => {
    mockGetNearbyCities.mockResolvedValueOnce([]);

    const req = buildRequest({ city: 'Nowhere', state: 'XX', country: 'US' });
    const res = await GET(req);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.nearby).toEqual([]);
  });

  it('uses empty string for state when not provided', async () => {
    mockGetNearbyCities.mockResolvedValueOnce([]);

    const req = buildRequest({ city: 'Toronto', country: 'CA' });
    const res = await GET(req);

    expect(res.status).toBe(200);
    expect(mockGetNearbyCities).toHaveBeenCalledWith('Toronto', '', 'CA');
  });
});

// ---------------------------------------------------------------------------
// Validation — required params
// ---------------------------------------------------------------------------
describe('GET /api/nearby-cities — validation', () => {
  it('returns 400 when city is missing', async () => {
    const req = buildRequest({ country: 'US' });
    const res = await GET(req);

    expect(res.status).toBe(400);
  });

  it('returns 400 when country is missing', async () => {
    const req = buildRequest({ city: 'San Ramon' });
    const res = await GET(req);

    expect(res.status).toBe(400);
  });

  it('returns 400 when both city and country are missing', async () => {
    const req = buildRequest({});
    const res = await GET(req);

    expect(res.status).toBe(400);
  });
});
