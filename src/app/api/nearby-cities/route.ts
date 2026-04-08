/**
 * GET /api/nearby-cities?city=San+Ramon&state=CA&country=US
 *
 * Returns nearby cities for the given location sorted by commute time.
 * Returns an empty nearby array (200) when the city is not found.
 * Returns 400 when required params (city, country) are missing.
 */
import { NextRequest, NextResponse } from 'next/server';
import { getNearbyCities } from '@/lib/came/getNearbyCities';

export async function GET(req: NextRequest): Promise<NextResponse> {
  const { searchParams } = req.nextUrl;

  const city = searchParams.get('city');
  const country = searchParams.get('country');
  const state = searchParams.get('state') ?? '';

  if (!city || !country) {
    return NextResponse.json(
      { error: 'Query params "city" and "country" are required.' },
      { status: 400 }
    );
  }

  const nearby = await getNearbyCities(city, state, country);

  return NextResponse.json({ city, state, country, nearby }, { status: 200 });
}
