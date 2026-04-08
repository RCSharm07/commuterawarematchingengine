/**
 * CAME — Expanded Search Logic
 *
 * Searches for humans matching a skill in the requested city first.
 * If no results are found, expands search to nearby cities using
 * commute-aware filtering.
 */
import { db, COLLECTIONS } from '@/lib/firebase/config';
import { GHOST_THRESHOLD_DAYS } from '@/lib/came/types';
import type {
  HumanProfile,
  HumanSearchParams,
  HumanSearchResponse,
  HumanSearchResult,
  NearbyCityEntry,
} from '@/lib/came/types';
import { getNearbyCities } from '@/lib/came/getNearbyCities';

// ---------------------------------------------------------------------------
// Pure helper functions
// ---------------------------------------------------------------------------

function isActiveHuman(profile: HumanProfile): boolean {
  if (profile.lastLoginAt === null) return false;
  const thresholdMs = GHOST_THRESHOLD_DAYS * 24 * 60 * 60 * 1000;
  return Date.now() - profile.lastLoginAt.getTime() <= thresholdMs;
}

function sortLocalResults(a: HumanProfile, b: HumanProfile): number {
  if (a.isAvailableNow !== b.isAvailableNow) {
    return a.isAvailableNow ? -1 : 1;
  }
  return b.tasksCompleted - a.tasksCompleted;
}

function sortExpandedResults(a: HumanSearchResult, b: HumanSearchResult): number {
  const commuteDiff = (a.commuteMinutes ?? 0) - (b.commuteMinutes ?? 0);
  if (commuteDiff !== 0) return commuteDiff;
  if (a.isAvailableNow !== b.isAvailableNow) {
    return a.isAvailableNow ? -1 : 1;
  }
  return b.tasksCompleted - a.tasksCompleted;
}

function applyRateFilter(
  profile: HumanProfile,
  minRate?: number,
  maxRate?: number
): boolean {
  if (minRate !== undefined && profile.hourlyRate < minRate) return false;
  if (maxRate !== undefined && profile.hourlyRate > maxRate) return false;
  return true;
}

function driveTimeToCity(
  humanCity: string,
  humanState: string,
  humanCountry: string,
  nearbyEntries: NearbyCityEntry[]
): number | null {
  const entry = nearbyEntries.find(
    (e) =>
      e.city.toLowerCase() === humanCity.toLowerCase() &&
      e.state.toLowerCase() === humanState.toLowerCase() &&
      e.country.toLowerCase() === humanCountry.toLowerCase()
  );
  return entry ? entry.minutes : null;
}

function canCommute(profile: HumanProfile, driveMinutes: number): boolean {
  if (profile.maxCommuteMinutes === null) return false;
  return profile.maxCommuteMinutes >= driveMinutes;
}

function docToProfile(doc: FirebaseFirestore.QueryDocumentSnapshot): HumanProfile {
  const data = doc.data();
  return {
    id: doc.id,
    name: data.name,
    skills: data.skills,
    city: data.city,
    state: data.state,
    country: data.country,
    hourlyRate: data.hourlyRate,
    wallet: data.wallet,
    email: data.email,
    maxCommuteMinutes: data.maxCommuteMinutes,
    transportMode: data.transportMode,
    isAvailableNow: data.isAvailableNow,
    tasksCompleted: data.tasksCompleted,
    lastLoginAt: data.lastLoginAt ? data.lastLoginAt.toDate() : null,
  };
}

function paginate<T>(items: T[], limit?: number, offset?: number): T[] {
  const start = offset ?? 0;
  const end = limit !== undefined ? start + limit : undefined;
  return items.slice(start, end);
}

// ---------------------------------------------------------------------------
// Local city query
// ---------------------------------------------------------------------------

async function queryLocalCity(
  params: HumanSearchParams
): Promise<HumanProfile[]> {
  const { skill, city, country, minRate, maxRate } = params;

  const thirtyDaysAgo = new Date(
    Date.now() - GHOST_THRESHOLD_DAYS * 24 * 60 * 60 * 1000
  );

  const snap = await db
    .collection(COLLECTIONS.humans)
    .where('skills', 'array-contains', skill)
    .where('city', '==', city)
    .where('country', '==', country)
    .where('lastLoginAt', '>', thirtyDaysAgo)
    .get();

  const profiles = snap.docs.map(docToProfile);

  return profiles
    .filter(isActiveHuman)
    .filter((p) => applyRateFilter(p, minRate, maxRate));
}

// ---------------------------------------------------------------------------
// Nearby city query
// ---------------------------------------------------------------------------

async function queryNearbyCities(
  params: HumanSearchParams,
  nearbyEntries: NearbyCityEntry[]
): Promise<HumanSearchResult[]> {
  if (nearbyEntries.length === 0) return [];

  const { skill, country, minRate, maxRate } = params;

  // Firestore 'in' supports up to 30 values
  const cityNames = nearbyEntries.slice(0, 30).map((e) => e.city);

  const snap = await db
    .collection(COLLECTIONS.humans)
    .where('skills', 'array-contains', skill)
    .where('city', 'in', cityNames)
    .where('country', '==', country)
    .get();

  const profiles = snap.docs.map(docToProfile);

  const results: HumanSearchResult[] = [];

  for (const profile of profiles) {
    if (!isActiveHuman(profile)) continue;

    const driveMinutes = driveTimeToCity(
      profile.city, profile.state, profile.country, nearbyEntries
    );
    if (driveMinutes === null) continue;
    if (!canCommute(profile, driveMinutes)) continue;
    if (!applyRateFilter(profile, minRate, maxRate)) continue;

    results.push({
      ...profile,
      commuteFrom: profile.city,
      commuteFromState: profile.state,
      commuteMinutes: driveMinutes,
    });
  }

  return results;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export async function searchHumans(
  params: HumanSearchParams
): Promise<HumanSearchResponse> {
  const { city, state, country, limit, offset } = params;

  try {
    const localProfiles = await queryLocalCity(params);

    if (localProfiles.length > 0) {
      const sorted = localProfiles.slice().sort(sortLocalResults);
      const total = sorted.length;
      const results = paginate(sorted, limit, offset) as HumanSearchResult[];

      return { results, total, expanded: false, searchedCity: city };
    }

    // Expand to nearby cities
    const nearbyEntries = await getNearbyCities(city, state ?? '', country);
    const expandedResults = await queryNearbyCities(params, nearbyEntries);

    expandedResults.sort(sortExpandedResults);
    const total = expandedResults.length;
    const results = paginate(expandedResults, limit, offset);

    return { results, total, expanded: true, searchedCity: city };
  } catch (err) {
    throw new Error(
      `searchHumans failed: ${err instanceof Error ? err.message : String(err)}`
    );
  }
}
