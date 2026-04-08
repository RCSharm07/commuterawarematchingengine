/**
 * GET /api/humans
 *
 * Searches for humans matching a skill in a city.
 * Falls back to nearby cities when local results are empty (CAME expansion).
 *
 * Query params:
 *   skill    (required) — skill to search for
 *   city     (required) — city name
 *   country  (required) — ISO country code
 *   state    (optional) — state/province
 *   minRate  (optional) — minimum hourly rate filter
 *   maxRate  (optional) — maximum hourly rate filter
 *   limit    (optional) — max results to return
 *   offset   (optional) — number of results to skip
 */
import { NextResponse } from 'next/server';
import { searchHumans } from '@/lib/came/expandSearch';
import type { HumanSearchParams } from '@/lib/came/types';

function parseOptionalInt(value: string | null): number | undefined {
  if (value === null) return undefined;
  const n = parseInt(value, 10);
  return isNaN(n) ? undefined : n;
}

function parseOptionalFloat(value: string | null): number | undefined {
  if (value === null) return undefined;
  const n = parseFloat(value);
  return isNaN(n) ? undefined : n;
}

export async function GET(request: Request): Promise<Response> {
  const { searchParams } = new URL(request.url);

  const skill = searchParams.get('skill');
  const city = searchParams.get('city');
  const country = searchParams.get('country');

  if (!skill || !city || !country) {
    return NextResponse.json(
      { error: 'Missing required query params: skill, city, country' },
      { status: 400 }
    );
  }

  const params: HumanSearchParams = {
    skill,
    city,
    country,
    state: searchParams.get('state') ?? undefined,
    minRate: parseOptionalFloat(searchParams.get('minRate')),
    maxRate: parseOptionalFloat(searchParams.get('maxRate')),
    limit: parseOptionalInt(searchParams.get('limit')),
    offset: parseOptionalInt(searchParams.get('offset')),
  };

  try {
    const response = await searchHumans(params);
    return NextResponse.json(response);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Internal server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
