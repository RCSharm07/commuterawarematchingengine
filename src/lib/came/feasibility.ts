/**
 * CAME — Feasibility Assessment
 *
 * Determines whether a search + city combination is feasible for
 * commuter matching. Handles international searches, sparse regions,
 * and geographically impossible bounties.
 */

export interface FeasibilityResult {
  feasible: boolean;
  reason: string;
  suggestion?: string;
  searchStrategy: 'local' | 'same_country' | 'same_region' | 'global' | 'remote_only';
}

/**
 * Known country codes → full names for display
 */
const COUNTRY_NAMES: Record<string, string> = {
  US: 'United States', KZ: 'Kazakhstan', AU: 'Australia',
  IN: 'India', GB: 'United Kingdom', CA: 'Canada',
  JP: 'Japan', DE: 'Germany', FR: 'France', BR: 'Brazil',
  MX: 'Mexico', CL: 'Chile', PE: 'Peru', PK: 'Pakistan',
  CH: 'Switzerland', NZ: 'New Zealand', SG: 'Singapore',
};

/**
 * Well-known international cities → country code.
 * Used when user types just "Almaty" without specifying country.
 */
const KNOWN_CITIES: Record<string, string> = {
  'almaty': 'KZ', 'astana': 'KZ', 'nur-sultan': 'KZ',
  'sydney': 'AU', 'melbourne': 'AU', 'brisbane': 'AU', 'perth': 'AU',
  'mumbai': 'IN', 'delhi': 'IN', 'new delhi': 'IN', 'bangalore': 'IN',
  'hyderabad': 'IN', 'chennai': 'IN', 'kolkata': 'IN', 'pune': 'IN',
  'london': 'GB', 'manchester': 'GB', 'birmingham': 'GB', 'edinburgh': 'GB',
  'toronto': 'CA', 'vancouver': 'CA', 'montreal': 'CA', 'calgary': 'CA',
  'tokyo': 'JP', 'osaka': 'JP', 'kyoto': 'JP',
  'berlin': 'DE', 'munich': 'DE', 'hamburg': 'DE', 'frankfurt': 'DE',
  'paris': 'FR', 'lyon': 'FR', 'marseille': 'FR',
  'sao paulo': 'BR', 'rio de janeiro': 'BR',
  'mexico city': 'MX', 'guadalajara': 'MX', 'monterrey': 'MX',
  'santiago': 'CL', 'lima': 'PE', 'bogota': 'CO', 'buenos aires': 'AR',
  'karachi': 'PK', 'lahore': 'PK', 'islamabad': 'PK',
  'zurich': 'CH', 'geneva': 'CH', 'bern': 'CH',
  'singapore': 'SG', 'auckland': 'NZ', 'wellington': 'NZ',
  'seoul': 'KR', 'beijing': 'CN', 'shanghai': 'CN', 'shenzhen': 'CN',
  'dubai': 'AE', 'abu dhabi': 'AE', 'riyadh': 'SA',
  'cairo': 'EG', 'lagos': 'NG', 'nairobi': 'KE', 'cape town': 'ZA',
  'bangkok': 'TH', 'jakarta': 'ID', 'manila': 'PH', 'ho chi minh': 'VN',
  'amsterdam': 'NL', 'stockholm': 'SE', 'oslo': 'NO', 'copenhagen': 'DK',
  'lisbon': 'PT', 'madrid': 'ES', 'barcelona': 'ES', 'rome': 'IT', 'milan': 'IT',
  'warsaw': 'PL', 'prague': 'CZ', 'vienna': 'AT', 'budapest': 'HU',
  'istanbul': 'TR', 'tel aviv': 'IL', 'jerusalem': 'IL',
  'moscow': 'RU', 'saint petersburg': 'RU', 'st petersburg': 'RU',
  'novosibirsk': 'RU', 'yekaterinburg': 'RU',
  'kyiv': 'UA', 'kiev': 'UA', 'odesa': 'UA',
  'tbilisi': 'GE', 'yerevan': 'AM', 'baku': 'AZ',
  'tashkent': 'UZ', 'bishkek': 'KG', 'dushanbe': 'TJ',
  'minsk': 'BY', 'riga': 'LV', 'vilnius': 'LT', 'tallinn': 'EE',
  'bucharest': 'RO', 'sofia': 'BG', 'belgrade': 'RS', 'zagreb': 'HR',
  'athens': 'GR', 'helsinki': 'FI', 'dublin': 'IE',
  'doha': 'QA', 'muscat': 'OM', 'kuwait city': 'KW', 'manama': 'BH',
  'hanoi': 'VN', 'kuala lumpur': 'MY', 'phnom penh': 'KH',
  'colombo': 'LK', 'dhaka': 'BD', 'kathmandu': 'NP',
  'addis ababa': 'ET', 'accra': 'GH', 'dar es salaam': 'TZ',
  'casablanca': 'MA', 'tunis': 'TN', 'algiers': 'DZ',
  'havana': 'CU', 'panama city': 'PA', 'san jose': 'CR',
  'quito': 'EC', 'caracas': 'VE', 'montevideo': 'UY', 'asuncion': 'PY',
};

/**
 * Common city abbreviations and aliases → full city name.
 * Solves: "sf" → "San Francisco", "nyc" → "New York", "la" → "Los Angeles"
 */
const CITY_ALIASES: Record<string, string> = {
  'sf': 'San Francisco', 'san fran': 'San Francisco', 'frisco': 'San Francisco',
  'nyc': 'New York', 'new york city': 'New York', 'manhattan': 'New York',
  'la': 'Los Angeles', 'los angeles': 'Los Angeles',
  'chi': 'Chicago', 'chi-town': 'Chicago',
  'dc': 'Washington', 'washington dc': 'Washington',
  'philly': 'Philadelphia', 'atl': 'Atlanta',
  'bos': 'Boston', 'det': 'Detroit', 'hou': 'Houston',
  'dfw': 'Dallas', 'sea': 'Seattle', 'pdx': 'Portland',
  'den': 'Denver', 'phx': 'Phoenix', 'stl': 'St. Louis',
  'nola': 'New Orleans', 'vegas': 'Las Vegas', 'lv': 'Las Vegas',
  'sd': 'San Diego', 'sj': 'San Jose', 'oak': 'Oakland',
  'sac': 'Sacramento', 'tb': 'Tampa Bay', 'mia': 'Miami',
  'kc': 'Kansas City', 'msp': 'Minneapolis', 'clt': 'Charlotte',
  'rdu': 'Raleigh', 'pgh': 'Pittsburgh', 'cle': 'Cleveland',
  'cin': 'Cincinnati', 'indy': 'Indianapolis', 'slc': 'Salt Lake City',
};

/**
 * Resolve city aliases to full city names.
 * "sf" → "San Francisco", "nyc" → "New York", etc.
 */
export function resolveCityAlias(input: string): string {
  const normalized = input.toLowerCase().trim();
  return CITY_ALIASES[normalized] ?? input;
}

/**
 * Detect if a city string includes country context (e.g., "Almaty, Kazakhstan")
 * and extract it. Also checks known international cities by name alone.
 * Also resolves city aliases ("sf" → "San Francisco").
 * Returns the parsed country code if found.
 */
export function parseLocationInput(cityInput: string): {
  city: string;
  inferredCountry?: string;
} {
  // Resolve aliases first
  const resolved = resolveCityAlias(cityInput);
  const parts = resolved.split(',').map(s => s.trim());

  // Single word — check known cities
  if (parts.length === 1) {
    const known = KNOWN_CITIES[parts[0].toLowerCase()];
    if (known) return { city: parts[0], inferredCountry: known };
    return { city: parts[0] };
  }

  const lastPart = parts[parts.length - 1].toLowerCase();

  // Check against country names and codes
  for (const [code, name] of Object.entries(COUNTRY_NAMES)) {
    if (lastPart === name.toLowerCase() || lastPart === code.toLowerCase()) {
      return { city: parts.slice(0, -1).join(', '), inferredCountry: code };
    }
  }

  // Common aliases
  const aliases: Record<string, string> = {
    'usa': 'US', 'united states': 'US', 'america': 'US',
    'uk': 'GB', 'england': 'GB', 'britain': 'GB',
    'india': 'IN', 'australia': 'AU', 'canada': 'CA',
    'japan': 'JP', 'germany': 'DE', 'france': 'FR',
    'brazil': 'BR', 'mexico': 'MX', 'chile': 'CL',
    'peru': 'PE', 'pakistan': 'PK', 'switzerland': 'CH',
    'kazakhstan': 'KZ', 'singapore': 'SG',
    'new zealand': 'NZ',
  };

  if (aliases[lastPart]) {
    return { city: parts.slice(0, -1).join(', '), inferredCountry: aliases[lastPart] };
  }

  // Might be a state (e.g., "Arlington, TX") — return as-is
  return { city: cityInput };
}

/**
 * Assess feasibility of a search in a given location.
 * Determines the right search strategy based on geography.
 */
export function assessFeasibility(
  city: string,
  country: string,
  localCount: number,
  countryCount: number
): FeasibilityResult {
  const countryName = COUNTRY_NAMES[country] ?? country;

  // Local results exist — fully feasible
  if (localCount > 0) {
    return {
      feasible: true,
      reason: `${localCount} humans found in ${city}`,
      searchStrategy: 'local',
    };
  }

  // No local but same country has humans — commuter expansion feasible
  if (countryCount > 0) {
    return {
      feasible: true,
      reason: `No humans in ${city}, but ${countryCount} found in ${countryName}`,
      suggestion: `Showing humans from other cities in ${countryName} who may be able to commute or travel`,
      searchStrategy: 'same_country',
    };
  }

  // No humans in this country at all — suggest remote or post bounty
  return {
    feasible: false,
    reason: `No rentable humans found in ${countryName}`,
    suggestion: `RentAHuman has limited coverage in ${countryName}. You can post a bounty to attract new humans, or allow remote completion if the task permits.`,
    searchStrategy: 'remote_only',
  };
}

/**
 * Check if two locations are in the same country — cross-country
 * commuter matches should never be shown without explicit acknowledgment.
 */
export function isSameCountry(
  humanCountry: string,
  searchCountry: string
): boolean {
  return humanCountry.toUpperCase() === searchCountry.toUpperCase();
}

/**
 * Calculate a feasibility score for showing a human in results.
 * Returns 0 if the human should be excluded.
 */
export function commuterFeasibilityScore(
  humanCity: string,
  humanCountry: string,
  searchCity: string,
  searchCountry: string
): number {
  // Different country = infeasible for in-person tasks
  if (!isSameCountry(humanCountry, searchCountry)) return 0;

  // Same city = perfect
  if (humanCity.toLowerCase() === searchCity.toLowerCase()) return 100;

  // Same country, different city = possible commuter
  return 50;
}
