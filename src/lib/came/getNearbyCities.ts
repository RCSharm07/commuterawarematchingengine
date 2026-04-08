/**
 * CAME — Nearby Cities Lookup
 *
 * Fetches nearby cities from the Firestore `nearbyCities` collection.
 * Results are cached in-memory for the lifetime of the process since
 * this data does not change at runtime.
 */
import { db, COLLECTIONS } from '@/lib/firebase/config';
import { normalizeCityKey } from '@/lib/came/types';
import type { NearbyCityEntry } from '@/lib/came/types';

// Module-level cache — no TTL needed, data is static
const cache = new Map<string, NearbyCityEntry[]>();

/**
 * Returns nearby cities for the given location sorted by commute time
 * ascending. Returns an empty array if the city is not in the lookup table
 * or if any error occurs.
 */
export async function getNearbyCities(
  city: string,
  state: string,
  country: string
): Promise<NearbyCityEntry[]> {
  const key = normalizeCityKey(city, state, country);

  if (cache.has(key)) {
    return cache.get(key)!;
  }

  try {
    const snap = await db
      .collection(COLLECTIONS.nearbyCities)
      .doc(key)
      .get();

    if (!snap.exists) {
      cache.set(key, []);
      return [];
    }

    const data = snap.data();
    const nearby: NearbyCityEntry[] = (data?.nearby ?? []).slice().sort(
      (a: NearbyCityEntry, b: NearbyCityEntry) => a.minutes - b.minutes
    );

    cache.set(key, nearby);
    return nearby;
  } catch (err) {
    console.error('[getNearbyCities] Firestore error for key:', key, err);
    return [];
  }
}

/** Clears the in-memory cache. Intended for use in tests. */
export function clearCache(): void {
  cache.clear();
}
