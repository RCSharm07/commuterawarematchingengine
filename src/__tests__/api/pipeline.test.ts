/**
 * Unit tests for POST /api/came/pipeline and GET /api/came/pipeline/[id]
 * TDD: Written FIRST — these should fail until implementation exists
 *
 * @jest-environment node
 */

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------

const mockGetPipeline = jest.fn();
const mockSetPipeline = jest.fn();
const mockUpdatePipeline = jest.fn();

jest.mock('@/lib/came/pipelineStore', () => ({
  getPipeline: (...args: unknown[]) => mockGetPipeline(...args),
  setPipeline: (...args: unknown[]) => mockSetPipeline(...args),
  updatePipeline: (...args: unknown[]) => mockUpdatePipeline(...args),
}));

// Mock global fetch so internal search API call doesn't hit real network
const mockFetch = jest.fn();
global.fetch = mockFetch as unknown as typeof fetch;

import { NextRequest } from 'next/server';
import { POST } from '@/app/api/came/pipeline/route';
import { GET } from '@/app/api/came/pipeline/[id]/route';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function buildPostRequest(body: Record<string, unknown>): NextRequest {
  return new NextRequest('http://localhost/api/came/pipeline', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function buildGetRequest(id: string): NextRequest {
  return new NextRequest(`http://localhost/api/came/pipeline/${id}`);
}

const VALID_BODY = {
  skill: 'plumbing',
  city: 'Austin',
  state: 'TX',
  country: 'US',
  budget: 100,
  title: 'Fix leaky faucet',
  description: 'Need a plumber to fix a leaky faucet',
};

const MOCK_SEARCH_RESPONSE = {
  local: [],
  localCount: 0,
  nearby: [],
  nearbyCount: 0,
  capability: [],
  capabilityCount: 0,
  expanded: false,
  capabilityMatched: false,
  feasibility: null,
  skill: 'plumbing',
  city: 'Austin',
  country: 'US',
};

beforeEach(() => {
  jest.clearAllMocks();
  mockFetch.mockResolvedValue({
    ok: true,
    json: () => Promise.resolve(MOCK_SEARCH_RESPONSE),
  });
  mockGetPipeline.mockReturnValue(undefined);
});

// ---------------------------------------------------------------------------
// 1. POST validation — missing required fields
// ---------------------------------------------------------------------------
describe('POST /api/came/pipeline — validation', () => {
  it('returns 400 when skill is missing', async () => {
    const { skill: _s, ...body } = VALID_BODY;
    const req = buildPostRequest(body);
    const res = await POST(req);
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data).toHaveProperty('error');
  });

  it('returns 400 when city is missing', async () => {
    const { city: _c, ...body } = VALID_BODY;
    const req = buildPostRequest(body);
    const res = await POST(req);
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data).toHaveProperty('error');
  });

  it('returns 400 when budget is missing', async () => {
    const { budget: _b, ...body } = VALID_BODY;
    const req = buildPostRequest(body);
    const res = await POST(req);
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data).toHaveProperty('error');
  });

  it('returns 400 when title is missing', async () => {
    const { title: _t, ...body } = VALID_BODY;
    const req = buildPostRequest(body);
    const res = await POST(req);
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data).toHaveProperty('error');
  });

  it('returns 400 when description is missing', async () => {
    const { description: _d, ...body } = VALID_BODY;
    const req = buildPostRequest(body);
    const res = await POST(req);
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data).toHaveProperty('error');
  });

  it('returns 400 when budget is not a positive number', async () => {
    const req = buildPostRequest({ ...VALID_BODY, budget: -50 });
    const res = await POST(req);
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data).toHaveProperty('error');
  });

  it('returns 400 when budget is zero', async () => {
    const req = buildPostRequest({ ...VALID_BODY, budget: 0 });
    const res = await POST(req);
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data).toHaveProperty('error');
  });
});

// ---------------------------------------------------------------------------
// 2. POST success — returns pipelineId and initial stage
// ---------------------------------------------------------------------------
describe('POST /api/came/pipeline — success', () => {
  it('returns 200 with pipelineId and stage "searching"', async () => {
    const req = buildPostRequest(VALID_BODY);
    const res = await POST(req);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data).toHaveProperty('pipelineId');
    expect(data.stage).toBe('searching');
  });

  it('pipelineId starts with "pipe_"', async () => {
    const req = buildPostRequest(VALID_BODY);
    const res = await POST(req);
    const data = await res.json();
    expect(data.pipelineId).toMatch(/^pipe_/);
  });

  it('returns skill, city, country in response', async () => {
    const req = buildPostRequest(VALID_BODY);
    const res = await POST(req);
    const data = await res.json();
    expect(data.skill).toBe(VALID_BODY.skill);
    expect(data.city).toBe(VALID_BODY.city);
    expect(data.country).toBe(VALID_BODY.country);
  });

  it('stores initial pipeline state in the store', async () => {
    const req = buildPostRequest(VALID_BODY);
    await POST(req);
    expect(mockSetPipeline).toHaveBeenCalledWith(
      expect.objectContaining({
        stage: 'searching',
        skill: VALID_BODY.skill,
        city: VALID_BODY.city,
      })
    );
  });
});

// ---------------------------------------------------------------------------
// 3. GET /api/came/pipeline/[id] — not found
// ---------------------------------------------------------------------------
describe('GET /api/came/pipeline/[id] — not found', () => {
  it('returns 404 for unknown pipeline ID', async () => {
    mockGetPipeline.mockReturnValue(undefined);
    const req = buildGetRequest('pipe_unknown_99999');
    const res = await GET(req, { params: Promise.resolve({ id: 'pipe_unknown_99999' }) });
    expect(res.status).toBe(404);
    const data = await res.json();
    expect(data).toHaveProperty('error');
  });
});

// ---------------------------------------------------------------------------
// 4. GET /api/came/pipeline/[id] — found
// ---------------------------------------------------------------------------
describe('GET /api/came/pipeline/[id] — found', () => {
  const mockState = {
    id: 'pipe_1234567890',
    stage: 'complete',
    skill: 'plumbing',
    city: 'Austin',
    country: 'US',
    candidates: 3,
    actions: [{ type: 'conversation_first', humanName: 'Alice' }],
    feasibility: null,
    events: ['searching', 'verifying', 'planning', 'complete'],
    createdAt: '2026-04-03T00:00:00.000Z',
  };

  it('returns 200 with pipeline state for known ID', async () => {
    mockGetPipeline.mockReturnValue(mockState);
    const req = buildGetRequest('pipe_1234567890');
    const res = await GET(req, { params: Promise.resolve({ id: 'pipe_1234567890' }) });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.id).toBe('pipe_1234567890');
    expect(data.stage).toBe('complete');
  });

  it('returns all pipeline fields', async () => {
    mockGetPipeline.mockReturnValue(mockState);
    const req = buildGetRequest('pipe_1234567890');
    const res = await GET(req, { params: Promise.resolve({ id: 'pipe_1234567890' }) });
    const data = await res.json();
    expect(data).toMatchObject({
      id: 'pipe_1234567890',
      stage: 'complete',
      skill: 'plumbing',
      city: 'Austin',
      country: 'US',
      candidates: 3,
    });
  });

  it('passes the pipeline id to getPipeline', async () => {
    mockGetPipeline.mockReturnValue(mockState);
    const req = buildGetRequest('pipe_1234567890');
    await GET(req, { params: Promise.resolve({ id: 'pipe_1234567890' }) });
    expect(mockGetPipeline).toHaveBeenCalledWith('pipe_1234567890');
  });
});
