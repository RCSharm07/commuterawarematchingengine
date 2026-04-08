/**
 * CAME — Proximity Ranker
 *
 * For in-person tasks, geographic proximity MUST outweigh skill specificity.
 * A generalist in Fremont (20 min away) who can walk a dog beats an expert
 * dog walker in Lima, Ohio (2000 miles away).
 *
 * Proximity tiers:
 *   same_city     → 100 pts (perfect)
 *   nearby (<30m)  → 80 pts
 *   regional (<60m) → 60 pts
 *   same_state     → 30 pts
 *   same_country   → 10 pts
 *   cross_country  → 0 pts (excluded for in-person)
 */

// Known nearby city groups — same data as nearbyCities but flattened for lookup
const NEARBY_CITY_GROUPS: Record<string, string[]> = {
  'san francisco': ['daly city', 'south san francisco', 'oakland', 'berkeley', 'san mateo', 'redwood city', 'palo alto', 'san leandro', 'hayward', 'fremont', 'san jose', 'richmond'],
  'san ramon': ['danville', 'dublin', 'pleasanton', 'walnut creek', 'fremont', 'livermore', 'hayward', 'oakland', 'san jose'],
  'fremont': ['newark', 'union city', 'milpitas', 'san ramon', 'hayward', 'san jose', 'pleasanton', 'dublin', 'oakland'],
  'oakland': ['berkeley', 'san francisco', 'alameda', 'san leandro', 'richmond', 'hayward', 'fremont', 'walnut creek'],
  'los angeles': ['sherman oaks', 'burbank', 'glendale', 'pasadena', 'santa monica', 'culver city', 'inglewood', 'long beach', 'torrance', 'hollywood'],
  'sherman oaks': ['los angeles', 'burbank', 'encino', 'van nuys', 'studio city', 'north hollywood', 'glendale'],
  'arlington': ['grand prairie', 'mansfield', 'fort worth', 'irving', 'dallas', 'denton', 'plano', 'mckinney'],
  'dallas': ['arlington', 'fort worth', 'irving', 'plano', 'garland', 'mesquite', 'grand prairie', 'denton', 'mckinney'],
  'kansas city': ['independence', 'overland park', 'olathe', "lee's summit", 'lawrence', 'st. joseph', 'topeka'],
  'topeka': ['lawrence', 'manhattan', 'kansas city', 'overland park', 'olathe'],
  'miami': ['miami beach', 'hialeah', 'coral gables', 'doral', 'fort lauderdale', 'hollywood', 'pembroke pines'],
  'new york': ['brooklyn', 'queens', 'bronx', 'staten island', 'jersey city', 'newark', 'hoboken', 'yonkers'],
  'chicago': ['evanston', 'oak park', 'cicero', 'skokie', 'naperville', 'aurora', 'joliet'],
  'seattle': ['bellevue', 'tacoma', 'redmond', 'kirkland', 'everett', 'renton', 'kent'],
  'boston': ['cambridge', 'somerville', 'brookline', 'quincy', 'newton', 'medford'],
  'houston': ['pasadena', 'sugar land', 'katy', 'pearland', 'the woodlands', 'baytown'],
  'denver': ['aurora', 'lakewood', 'boulder', 'thornton', 'westminster', 'arvada'],
  'atlanta': ['decatur', 'marietta', 'sandy springs', 'roswell', 'alpharetta', 'smyrna'],
};

export type ProximityTier = 'same_city' | 'nearby' | 'regional' | 'same_state' | 'same_country' | 'cross_country';

export interface ProximityScore {
  tier: ProximityTier;
  score: number;       // 0-100
  label: string;
}

/**
 * Score geographic proximity between a human's location and the search city.
 */
export function scoreProximity(
  humanCity: string,
  humanState: string,
  humanCountry: string,
  searchCity: string,
  searchState: string,
  searchCountry: string
): ProximityScore {
  const hCity = humanCity.toLowerCase().trim();
  const sCity = searchCity.toLowerCase().trim();
  const hState = humanState.toLowerCase().trim();
  const sState = searchState.toLowerCase().trim();
  const hCountry = humanCountry.toUpperCase().trim();
  const sCountry = searchCountry.toUpperCase().trim();

  // Different country = excluded for in-person
  if (hCountry !== sCountry) {
    return { tier: 'cross_country', score: 0, label: 'Different country' };
  }

  // Same city
  if (hCity === sCity) {
    return { tier: 'same_city', score: 100, label: 'Same city' };
  }

  // Check nearby cities list
  const nearbyCities = NEARBY_CITY_GROUPS[sCity] ?? [];
  if (nearbyCities.includes(hCity)) {
    return { tier: 'nearby', score: 80, label: `Near ${searchCity}` };
  }

  // Check reverse — is the search city in the human's nearby list?
  const humanNearbyCities = NEARBY_CITY_GROUPS[hCity] ?? [];
  if (humanNearbyCities.includes(sCity)) {
    return { tier: 'nearby', score: 80, label: `Near ${searchCity}` };
  }

  // Same state
  if (hState && sState && hState === sState) {
    return { tier: 'same_state', score: 30, label: `Same state (${humanState})` };
  }

  // Same country, different state
  return { tier: 'same_country', score: 10, label: `${humanCity}, ${humanState}` };
}

/**
 * Compute a proximity-weighted composite score with ADAPTIVE weighting.
 *
 * Proximity amplifies fit — it doesn't replace it.
 * The proximity weight scales with how relevant the human is:
 *
 *   fit >= 50 (strong):   proximity weight = 0.50  (full boost)
 *   fit >= 20 (partial):  proximity weight = 0.40  (strong boost)
 *   fit > 0  (minimal):   proximity weight = 0.25  (moderate boost)
 *   fit == 0 (none):      proximity weight = 0.05  (barely matters)
 *
 * Remaining weight goes to fit (0.40) and commuter (variable).
 *
 * Results:
 *   Fremont + errands (prox=80, fit=30):  80*0.40 + 30*0.40 + 10*0.20 = 46
 *   Dublin + general  (prox=80, fit=25):  80*0.40 + 25*0.40 + 8*0.20  = 43.6
 *   Lima OH + dog walk (prox=10, fit=70): 10*0.50 + 70*0.40 + 50*0.10 = 38
 *   Fremont + coder   (prox=80, fit=0):  80*0.05 + 0*0.40  + 5*0.55  = 6.75
 *
 * Nearby + any relevant capability > distant specialist > nearby + zero relevance
 */
export function computeProximityWeightedScore(
  proximityScore: number,
  bountyFitScore: number,
  commuterScore: number
): number {
  // Adaptive proximity weight based on fit relevance
  const proximityWeight =
    bountyFitScore >= 50 ? 0.50 :
    bountyFitScore >= 20 ? 0.40 :
    bountyFitScore > 0  ? 0.25 :
    0.05;

  const fitWeight = 0.40;
  const commuterWeight = 1.0 - proximityWeight - fitWeight;

  return Math.round(
    proximityScore * proximityWeight +
    bountyFitScore * fitWeight +
    commuterScore * Math.max(commuterWeight, 0.05)
  );
}

/**
 * Get the list of nearby cities for a given city.
 * Used by the search API to prioritize local capability matches.
 */
export function getNearbyCityNames(city: string): string[] {
  return NEARBY_CITY_GROUPS[city.toLowerCase().trim()] ?? [];
}
