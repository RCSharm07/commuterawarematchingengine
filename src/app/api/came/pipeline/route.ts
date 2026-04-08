/**
 * POST /api/came/pipeline — Trigger a new CAME hiring pipeline
 *
 * Accepts a job spec, fires a search in the background, and returns
 * immediately with a pipelineId that the client can poll via GET.
 *
 * @jest-environment node
 */
import { NextRequest, NextResponse } from 'next/server';
import { getPipeline, setPipeline, updatePipeline } from '@/lib/came/pipelineStore';
import type { PipelineState } from '@/lib/came/pipelineStore';

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

interface PipelineBody {
  skill: string;
  city: string;
  state?: string;
  country?: string;
  budget: number;
  title: string;
  description: string;
}

function validate(body: Partial<PipelineBody>): string | null {
  if (!body.skill) return 'skill is required';
  if (!body.city) return 'city is required';
  if (body.budget === undefined || body.budget === null) return 'budget is required';
  if (typeof body.budget !== 'number' || body.budget <= 0) return 'budget must be a positive number';
  if (!body.title) return 'title is required';
  if (!body.description) return 'description is required';
  return null;
}

// ---------------------------------------------------------------------------
// Background async processor
// ---------------------------------------------------------------------------

async function processSearchAsync(
  pipelineId: string,
  body: PipelineBody,
  origin: string
): Promise<void> {
  try {
    const params = new URLSearchParams({
      skill: body.skill,
      city: body.city,
      country: body.country ?? 'US',
      ...(body.state ? { state: body.state } : {}),
    });

    const searchRes = await fetch(`${origin}/api/came/search?${params.toString()}`);
    const searchData = searchRes.ok ? await searchRes.json() : null;

    // Count candidates across all tiers
    const localCount: number = searchData?.localCount ?? 0;
    const nearbyCount: number = searchData?.nearbyCount ?? 0;
    const capabilityCount: number = searchData?.capabilityCount ?? 0;
    const totalCandidates = localCount + nearbyCount + capabilityCount;

    updatePipeline(pipelineId, { stage: 'verifying', events: buildEvents(pipelineId, 'verifying') });
    updatePipeline(pipelineId, { stage: 'planning', events: buildEvents(pipelineId, 'planning') });

    // Build lightweight action summaries from search result humans
    const allHumans: Array<Record<string, unknown>> = [
      ...((searchData?.local ?? []) as Record<string, unknown>[]),
      ...((searchData?.nearby ?? []) as Record<string, unknown>[]),
      ...((searchData?.capability ?? []) as Record<string, unknown>[]),
    ];

    const actions = allHumans.slice(0, 10).map((h) => ({
      type: 'conversation_first' as const,
      humanName: (h.name as string | undefined) ?? 'Unknown',
    }));

    updatePipeline(pipelineId, {
      stage: 'complete',
      candidates: totalCandidates,
      actions,
      feasibility: searchData?.feasibility ?? null,
      events: buildEvents(pipelineId, 'complete'),
    });
  } catch {
    updatePipeline(pipelineId, { stage: 'error' });
  }
}

function buildEvents(id: string, newStage: string): string[] {
  const existing = getPipeline(id);
  const current = existing?.events ?? [];
  return [...current, newStage];
}

// ---------------------------------------------------------------------------
// Route handler
// ---------------------------------------------------------------------------

export async function POST(req: NextRequest): Promise<NextResponse> {
  let body: Partial<PipelineBody>;
  try {
    body = (await req.json()) as Partial<PipelineBody>;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const validationError = validate(body);
  if (validationError) {
    return NextResponse.json({ error: validationError }, { status: 400 });
  }

  const validBody = body as PipelineBody;
  const country = validBody.country ?? 'US';
  const pipelineId = `pipe_${Date.now()}`;

  const initialState: PipelineState = {
    id: pipelineId,
    stage: 'searching',
    skill: validBody.skill,
    city: validBody.city,
    country,
    candidates: 0,
    actions: [],
    feasibility: null,
    events: ['searching'],
    createdAt: new Date().toISOString(),
  };

  setPipeline(initialState);

  // Determine origin for internal API call
  const origin = req.nextUrl.origin;

  // Fire-and-forget: process results asynchronously
  void processSearchAsync(pipelineId, { ...validBody, country }, origin);

  return NextResponse.json({
    pipelineId,
    stage: 'searching',
    skill: validBody.skill,
    city: validBody.city,
    country,
  });
}
