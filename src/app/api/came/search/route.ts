/**
 * CAME Live Search — Proximity-First Unified Search
 *
 * ALL tiers run in parallel and results are MERGED, not short-circuited.
 * Nearby generalist always beats distant specialist.
 *
 * Search layers (all run, results merged):
 *   A: Exact skill + exact city
 *   B: Exact skill + each nearby city
 *   C: Capability match + exact city
 *   D: Capability match + each nearby city
 *   E: Exact skill + country-wide (fills remaining slots)
 *   F: Capability match + country-wide (fills remaining slots)
 *
 * Results are deduplicated, then sorted by proximity-weighted composite
 * on the frontend (50% proximity + 35% bountyFit + 15% commuterVerification).
 *
 * GET /api/came/search?skill=dog+walking&city=San+Ramon&country=US
 */
import { NextRequest, NextResponse } from 'next/server';
import { decomposeTask } from '@/lib/came/capabilityMatch';
import { parseLocationInput, assessFeasibility, isSameCountry, resolveCityAlias } from '@/lib/came/feasibility';
import { getNearbyCityNames } from '@/lib/came/proximityRanker';

const RENTAHUMAN_API = 'https://rentahuman.ai/api';

async function searchRentAHuman(params: Record<string, string>) {
  const qs = new URLSearchParams(params).toString();
  const res = await fetch(`${RENTAHUMAN_API}/humans?${qs}`);
  const data = await res.json();
  return data.humans ?? [];
}

function filterByCountry(humans: Record<string, unknown>[], country: string) {
  return humans.filter((h) => {
    const loc = h.location as Record<string, string> | undefined;
    if (!loc?.country) return false;
    return isSameCountry(loc.country, country);
  });
}

function filterByState(humans: Record<string, unknown>[], state: string) {
  if (!state) return humans;
  return humans.filter((h) => {
    const loc = h.location as Record<string, string> | undefined;
    if (!loc?.state) return true;
    return loc.state.toLowerCase().includes(state.toLowerCase());
  });
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  const { searchParams } = req.nextUrl;
  const skill = searchParams.get('skill');
  const rawCity = searchParams.get('city');
  const state = searchParams.get('state') ?? '';
  let country = searchParams.get('country') ?? 'US';

  if (!skill || !rawCity) {
    return NextResponse.json({ error: 'skill and city are required' }, { status: 400 });
  }

  const parsed = parseLocationInput(rawCity);
  const city = parsed.city;
  if (parsed.inferredCountry) {
    country = parsed.inferredCountry;
  }

  const nearbyCities = getNearbyCityNames(city);
  const decomposition = decomposeTask(skill);
  const seen = new Set<string>();
  const allResults: Record<string, unknown>[] = [];

  function collect(humans: Record<string, unknown>[]) {
    for (const h of filterByCountry(humans, country)) {
      const id = h.id as string;
      if (!seen.has(id)) {
        seen.add(id);
        allResults.push(h);
      }
    }
  }

  try {
    // ---------------------------------------------------------------
    // Layer A: Exact skill + exact city (highest priority)
    // ---------------------------------------------------------------
    const localExact = await searchRentAHuman({ skill, city, country, limit: '10' });
    collect(filterByState(localExact, state));

    // ---------------------------------------------------------------
    // Layer B: Exact skill + each nearby city
    // ---------------------------------------------------------------
    for (const nearbyCity of nearbyCities.slice(0, 6)) {
      const r = await searchRentAHuman({ skill, city: nearbyCity, country, limit: '3' });
      collect(r);
    }

    // ---------------------------------------------------------------
    // Layer C: Capability match + exact city
    // ---------------------------------------------------------------
    for (const term of decomposition.searchTerms.slice(0, 3)) {
      const r = await searchRentAHuman({ skill: term, city, country, limit: '5' });
      collect(filterByState(r, state));
    }

    // ---------------------------------------------------------------
    // Layer D: Capability match + each nearby city
    // ---------------------------------------------------------------
    for (const term of decomposition.searchTerms.slice(0, 2)) {
      for (const nearbyCity of nearbyCities.slice(0, 4)) {
        if (allResults.length >= 15) break;
        const r = await searchRentAHuman({ skill: term, city: nearbyCity, country, limit: '3' });
        collect(r);
      }
      if (allResults.length >= 15) break;
    }

    // ---------------------------------------------------------------
    // Layer E+F: Country-wide fallback — ONLY when local+nearby found NOTHING
    // ---------------------------------------------------------------
    if (allResults.length === 0) {
      // Exact skill country-wide
      const countryExact = await searchRentAHuman({ skill, country, limit: '10' });
      collect(countryExact);

      // Capability match country-wide
      if (allResults.length < 5) {
        for (const term of decomposition.searchTerms.slice(0, 2)) {
          const r = await searchRentAHuman({ skill: term, country, limit: '5' });
          collect(r);
          if (allResults.length >= 10) break;
        }
      }
    }

    // ---------------------------------------------------------------
    // Classify results by source
    // ---------------------------------------------------------------
    const localCount = localExact.filter((h: Record<string, unknown>) => {
      const id = h.id as string;
      return seen.has(id);
    }).length;

    const hasNearby = allResults.length > localCount;
    const feasibility = assessFeasibility(city, country, localCount, allResults.length);

    return NextResponse.json({
      // All results in one merged array — frontend sorts by proximity-weighted score
      local: allResults.slice(0, 20),
      localCount,
      nearby: [],
      nearbyCount: 0,
      capability: [],
      capabilityCount: 0,
      expanded: hasNearby,
      capabilityMatched: decomposition.searchTerms.length > 0,
      decomposition: {
        originalSkill: decomposition.originalSkill,
        inferredCapabilities: decomposition.inferredCapabilities,
        searchTerms: decomposition.searchTerms,
        confidence: decomposition.confidence,
        reasoning: decomposition.reasoning,
      },
      feasibility,
      skill, city, state, country, nearbyCities,
    });
  } catch (err) {
    console.error('[CAME search]', err);
    return NextResponse.json({ error: 'Search failed' }, { status: 500 });
  }
}
