/**
 * CAME — Commuter Verification
 *
 * Computes a reliability score for commuter humans using signals
 * available from the RentAHuman API. Displayed as trust badges
 * on profile cards to help bounty creators assess commuter quality.
 */

export interface CommuterSignals {
  isVerified: boolean;         // paid verification ($9.99/mo subscription)
  phoneVerified: boolean;      // phone number confirmed
  isProfileComplete: boolean;  // has bio, avatar, skills filled out
  hasAvailability: boolean;    // set weekly availability schedule (not all empty)
  hasPhotos: boolean;          // uploaded profile/portfolio photos
  hasSocialLinks: boolean;     // linked social accounts (twitter, instagram, etc.)
  totalBookings: number;       // completed bookings
  reviewCount: number;         // number of reviews received
  rating: number;              // average rating (0-5)
  profileViews: number;        // how many times profile was viewed
  accountAgeDays: number;      // days since account creation
  commuteMinutes: number;      // distance to bounty city
  maxCommuteMinutes: number;   // declared max willingness
}

export type CommuterTier = 'verified' | 'established' | 'new';

export interface CommuterVerification {
  tier: CommuterTier;
  score: number;              // 0-100
  label: string;              // human-readable label
  badges: string[];           // earned trust badges
  commuteConfidence: 'high' | 'medium' | 'low';
}

const WEIGHTS = {
  isVerified: 20,
  phoneVerified: 10,
  isProfileComplete: 10,
  hasAvailability: 10,
  hasPhotos: 5,
  hasSocialLinks: 5,
  bookings: 15,               // scaled by count
  reviews: 15,                // scaled by count + rating
  accountAge: 5,              // older = more trusted
  commuteRatio: 5,            // how much slack they have vs. actual commute
} as const;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function computeScore(signals: CommuterSignals): number {
  let score = 0;

  if (signals.isVerified) score += WEIGHTS.isVerified;
  if (signals.phoneVerified) score += WEIGHTS.phoneVerified;
  if (signals.isProfileComplete) score += WEIGHTS.isProfileComplete;
  if (signals.hasAvailability) score += WEIGHTS.hasAvailability;
  if (signals.hasPhotos) score += WEIGHTS.hasPhotos;
  if (signals.hasSocialLinks) score += WEIGHTS.hasSocialLinks;

  // Bookings: 1 = 5pts, 3 = 10pts, 5+ = 15pts
  const bookingScore = clamp(signals.totalBookings * 3, 0, WEIGHTS.bookings);
  score += bookingScore;

  // Reviews: count * 3 + rating bonus
  const reviewScore = clamp(
    signals.reviewCount * 3 + (signals.rating >= 4 ? 5 : 0),
    0,
    WEIGHTS.reviews
  );
  score += reviewScore;

  // Account age: 30d = 2pts, 90d = 4pts, 180d+ = 5pts
  const ageScore =
    signals.accountAgeDays >= 180 ? 5 :
    signals.accountAgeDays >= 90 ? 4 :
    signals.accountAgeDays >= 30 ? 2 : 0;
  score += ageScore;

  // Commute ratio: how much buffer they have (max - actual) / max
  if (signals.maxCommuteMinutes > 0) {
    const ratio = (signals.maxCommuteMinutes - signals.commuteMinutes) / signals.maxCommuteMinutes;
    score += Math.round(clamp(ratio, 0, 1) * WEIGHTS.commuteRatio);
  }

  return clamp(score, 0, 100);
}

function deriveBadges(signals: CommuterSignals): string[] {
  const badges: string[] = [];

  if (signals.isVerified) badges.push('Verified');
  if (signals.phoneVerified) badges.push('Phone Confirmed');
  if (signals.hasAvailability) badges.push('Schedule Set');
  if (signals.totalBookings >= 3) badges.push('Experienced');
  if (signals.totalBookings >= 10) badges.push('Top Performer');
  if (signals.rating >= 4.5 && signals.reviewCount >= 3) badges.push('Highly Rated');
  if (signals.hasSocialLinks) badges.push('Social Linked');
  if (signals.accountAgeDays >= 90) badges.push('Established');

  return badges;
}

function deriveCommuteConfidence(signals: CommuterSignals): 'high' | 'medium' | 'low' {
  const ratio = signals.maxCommuteMinutes > 0
    ? signals.commuteMinutes / signals.maxCommuteMinutes
    : 1;

  // Well within range + has transport signal
  if (ratio <= 0.5) return 'high';
  // Within range but closer to limit
  if (ratio <= 0.8) return 'medium';
  // Near or at their max
  return 'low';
}

function deriveTier(score: number): CommuterTier {
  if (score >= 50) return 'verified';
  if (score >= 25) return 'established';
  return 'new';
}

function tierLabel(tier: CommuterTier): string {
  switch (tier) {
    case 'verified': return 'Verified Commuter';
    case 'established': return 'Established';
    case 'new': return 'New on RentAHuman';
  }
}

/**
 * Compute commuter verification from available RentAHuman profile signals.
 */
export function verifyCommuter(signals: CommuterSignals): CommuterVerification {
  const score = computeScore(signals);
  const tier = deriveTier(score);

  return {
    tier,
    score,
    label: tierLabel(tier),
    badges: deriveBadges(signals),
    commuteConfidence: deriveCommuteConfidence(signals),
  };
}

/**
 * Extract CommuterSignals from a raw RentAHuman API human profile response.
 */
export function extractSignals(
  human: Record<string, unknown>,
  commuteMinutes: number,
  maxCommuteMinutes: number
): CommuterSignals {
  const availability = human.availability as Record<string, unknown[]> | undefined;
  const hasAvailability = availability
    ? Object.values(availability).some(slots => Array.isArray(slots) && slots.length > 0)
    : false;

  const socialLinks = human.socialLinks as Record<string, string> | undefined;
  const hasSocialLinks = socialLinks
    ? Object.values(socialLinks).some(v => typeof v === 'string' && v.length > 0)
    : false;

  const photos = human.photoUrls as string[] | undefined;
  const createdAt = human.createdAt as string | undefined;
  const accountAgeDays = createdAt
    ? Math.floor((Date.now() - new Date(createdAt).getTime()) / (1000 * 60 * 60 * 24))
    : 0;

  return {
    isVerified: (human.isVerified as boolean) ?? false,
    phoneVerified: (human.phoneVerified as boolean) ?? false,
    isProfileComplete: (human.isProfileComplete as boolean) ?? false,
    hasAvailability,
    hasPhotos: Array.isArray(photos) && photos.length > 0,
    hasSocialLinks,
    totalBookings: (human.totalBookings as number) ?? 0,
    reviewCount: (human.reviewCount as number) ?? 0,
    rating: (human.rating as number) ?? 0,
    profileViews: (human.profileViews as number) ?? 0,
    accountAgeDays,
    commuteMinutes,
    maxCommuteMinutes,
  };
}
