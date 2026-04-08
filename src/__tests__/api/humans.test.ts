/**
 * Unit tests for GET /api/humans route handler
 * TDD: Written FIRST — these should fail until implementation exists
 *
 * @jest-environment node
 */

// ---------------------------------------------------------------------------
// searchHumans mock
// ---------------------------------------------------------------------------
const mockSearchHumans = jest.fn();
jest.mock('@/lib/came/expandSearch', () => ({
  searchHumans: (...args: unknown[]) => mockSearchHumans(...args),
}));

import { GET } from '@/app/api/humans/route';
import type { HumanSearchResponse } from '@/lib/came/types';

const MOCK_RESPONSE: HumanSearchResponse = {
  results: [],
  total: 0,
  expanded: false,
  searchedCity: 'Austin',
};

function buildRequest(query: Record<string, string>): Request {
  const url = new URL('http://localhost/api/humans');
  for (const [key, value] of Object.entries(query)) {
    url.searchParams.set(key, value);
  }
  return new Request(url.toString());
}

beforeEach(() => {
  jest.clearAllMocks();
  mockSearchHumans.mockResolvedValue(MOCK_RESPONSE);
});

// ---------------------------------------------------------------------------
// 1. Required param validation
// ---------------------------------------------------------------------------
describe('GET /api/humans — validation', () => {
  it('returns 400 when skill is missing', async () => {
    const req = buildRequest({ city: 'Austin', country: 'US' });
    const res = await GET(req);
    expect(res.status).toBe(400);
  });

  it('returns 400 when city is missing', async () => {
    const req = buildRequest({ skill: 'plumbing', country: 'US' });
    const res = await GET(req);
    expect(res.status).toBe(400);
  });

  it('returns 400 when country is missing', async () => {
    const req = buildRequest({ skill: 'plumbing', city: 'Austin' });
    const res = await GET(req);
    expect(res.status).toBe(400);
  });

  it('returns 400 JSON with error field when required params missing', async () => {
    const req = buildRequest({ city: 'Austin', country: 'US' });
    const res = await GET(req);
    const body = await res.json();
    expect(body).toHaveProperty('error');
  });
});

// ---------------------------------------------------------------------------
// 2. Response envelope
// ---------------------------------------------------------------------------
describe('GET /api/humans — response envelope', () => {
  it('returns 200 with HumanSearchResponse shape', async () => {
    const req = buildRequest({ skill: 'plumbing', city: 'Austin', country: 'US' });
    const res = await GET(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveProperty('results');
    expect(body).toHaveProperty('total');
    expect(body).toHaveProperty('expanded');
    expect(body).toHaveProperty('searchedCity');
  });
});

// ---------------------------------------------------------------------------
// 3. Params passed through to searchHumans
// ---------------------------------------------------------------------------
describe('GET /api/humans — param forwarding', () => {
  it('passes skill, city, country to searchHumans', async () => {
    const req = buildRequest({ skill: 'plumbing', city: 'Austin', country: 'US' });
    await GET(req);
    expect(mockSearchHumans).toHaveBeenCalledWith(
      expect.objectContaining({ skill: 'plumbing', city: 'Austin', country: 'US' })
    );
  });

  it('passes optional state param to searchHumans', async () => {
    const req = buildRequest({ skill: 'plumbing', city: 'Austin', country: 'US', state: 'TX' });
    await GET(req);
    expect(mockSearchHumans).toHaveBeenCalledWith(
      expect.objectContaining({ state: 'TX' })
    );
  });

  it('passes numeric minRate and maxRate to searchHumans', async () => {
    const req = buildRequest({
      skill: 'plumbing', city: 'Austin', country: 'US',
      minRate: '20', maxRate: '80',
    });
    await GET(req);
    expect(mockSearchHumans).toHaveBeenCalledWith(
      expect.objectContaining({ minRate: 20, maxRate: 80 })
    );
  });

  it('passes numeric limit and offset to searchHumans', async () => {
    const req = buildRequest({
      skill: 'plumbing', city: 'Austin', country: 'US',
      limit: '10', offset: '20',
    });
    await GET(req);
    expect(mockSearchHumans).toHaveBeenCalledWith(
      expect.objectContaining({ limit: 10, offset: 20 })
    );
  });
});

// ---------------------------------------------------------------------------
// 4. Error handling
// ---------------------------------------------------------------------------
describe('GET /api/humans — error handling', () => {
  it('returns 500 when searchHumans throws', async () => {
    mockSearchHumans.mockRejectedValueOnce(new Error('DB exploded'));
    const req = buildRequest({ skill: 'plumbing', city: 'Austin', country: 'US' });
    const res = await GET(req);
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body).toHaveProperty('error');
  });
});
