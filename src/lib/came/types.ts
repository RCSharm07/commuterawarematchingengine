// CAME (Commute-Aware Matching) — Shared Types

/** Dropdown values for maxCommuteMinutes */
export const COMMUTE_OPTIONS = [
  { label: 'Just my city', value: null },
  { label: 'Up to 30 min', value: 30 },
  { label: 'Up to 1 hour', value: 60 },
  { label: 'Up to 1.5 hours', value: 90 },
  { label: 'Anywhere in my region', value: 120 },
] as const;

/** Dropdown values for transportMode */
export const TRANSPORT_MODES = [
  'car',
  'transit',
  'bike',
  'walk',
  'rideshare',
] as const;

export type TransportMode = (typeof TRANSPORT_MODES)[number];

export type CommuteMinutes = 30 | 60 | 90 | 120 | null;

/** Human profile document in Firestore */
export interface HumanProfile {
  id: string;
  name: string;
  skills: string[];
  city: string;
  state: string;
  country: string;
  hourlyRate: number;
  wallet?: string;
  email: string;

  // CAME fields
  maxCommuteMinutes: CommuteMinutes;
  transportMode: TransportMode | null;
  isAvailableNow: boolean;
  tasksCompleted: number;
  lastLoginAt: Date | null;
}

/** A nearby city entry with drive time */
export interface NearbyCityEntry {
  city: string;
  state: string;
  country: string;
  minutes: number;
}

/** Document in the nearbyCities Firestore collection */
export interface NearbyCitiesDocument {
  city: string;
  state: string;
  country: string;
  nearby: NearbyCityEntry[];
}

/** Human search result — extends profile with optional commute context */
export interface HumanSearchResult extends HumanProfile {
  commuteFrom?: string;
  commuteFromState?: string;
  commuteMinutes?: number;
  commuterVerification?: {
    tier: 'verified' | 'established' | 'new';
    score: number;
    label: string;
    badges: string[];
    commuteConfidence: 'high' | 'medium' | 'low';
  };
}

/** Search query parameters */
export interface HumanSearchParams {
  skill: string;
  city: string;
  state?: string;
  country: string;
  minRate?: number;
  maxRate?: number;
  limit?: number;
  offset?: number;
}

/** Search response envelope */
export interface HumanSearchResponse {
  results: HumanSearchResult[];
  total: number;
  expanded: boolean; // true if results came from nearby city expansion
  searchedCity: string;
}

/** Bounty document in Firestore */
export interface Bounty {
  id: string;
  title: string;
  description: string;
  skill: string;
  city: string;
  state: string;
  country: string;
  budget: number;
  spotsAvailable: number;
  status: 'open' | 'in_progress' | 'completed' | 'cancelled';
  creatorId: string;
  createdAt: Date;
}

/** Max emails per bounty notification */
export const MAX_NOTIFICATION_EMAILS = 10;

/** Days of inactivity before a human is hidden from search */
export const GHOST_THRESHOLD_DAYS = 30;

/** Normalize a city identifier for Firestore document keys */
export function normalizeCityKey(
  city: string,
  state: string,
  country: string
): string {
  return `${city}-${state}-${country}`
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-]/g, '');
}
