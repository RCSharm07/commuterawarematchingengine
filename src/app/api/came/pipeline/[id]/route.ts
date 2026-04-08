/**
 * GET /api/came/pipeline/[id] — Poll pipeline status
 *
 * Returns the current state of a pipeline by ID.
 * Returns 404 if the pipeline ID is not found.
 */
import { NextRequest, NextResponse } from 'next/server';
import { getPipeline } from '@/lib/came/pipelineStore';

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  const { id } = await params;
  const state = getPipeline(id);

  if (!state) {
    return NextResponse.json({ error: `Pipeline ${id} not found` }, { status: 404 });
  }

  return NextResponse.json(state);
}
