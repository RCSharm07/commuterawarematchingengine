import {
  verifyCommuter,
  extractSignals,
  type CommuterSignals,
} from '@/lib/came/commuterVerification';

const baseSignals: CommuterSignals = {
  isVerified: false,
  phoneVerified: false,
  isProfileComplete: false,
  hasAvailability: false,
  hasPhotos: false,
  hasSocialLinks: false,
  totalBookings: 0,
  reviewCount: 0,
  rating: 0,
  profileViews: 0,
  accountAgeDays: 0,
  commuteMinutes: 30,
  maxCommuteMinutes: 60,
};

describe('verifyCommuter', () => {
  it('returns "new" tier for a blank profile', () => {
    const result = verifyCommuter(baseSignals);
    expect(result.tier).toBe('new');
    expect(result.label).toBe('New on RentAHuman');
    expect(result.score).toBeLessThan(25);
    expect(result.badges).toEqual([]);
  });

  it('returns "verified" tier for a strong profile', () => {
    const result = verifyCommuter({
      ...baseSignals,
      isVerified: true,
      phoneVerified: true,
      isProfileComplete: true,
      hasAvailability: true,
      hasPhotos: true,
      hasSocialLinks: true,
      totalBookings: 5,
      reviewCount: 3,
      rating: 4.8,
      accountAgeDays: 200,
    });
    expect(result.tier).toBe('verified');
    expect(result.label).toBe('Verified Commuter');
    expect(result.score).toBeGreaterThanOrEqual(50);
  });

  it('returns "established" tier for a moderate profile', () => {
    const result = verifyCommuter({
      ...baseSignals,
      isVerified: true,
      isProfileComplete: true,
      hasAvailability: true,
      accountAgeDays: 60,
    });
    expect(result.tier).toBe('established');
    expect(result.score).toBeGreaterThanOrEqual(25);
    expect(result.score).toBeLessThan(50);
  });

  // Badge tests
  it('grants Verified badge when isVerified is true', () => {
    const result = verifyCommuter({ ...baseSignals, isVerified: true });
    expect(result.badges).toContain('Verified');
  });

  it('grants Experienced badge at 3+ bookings', () => {
    const result = verifyCommuter({ ...baseSignals, totalBookings: 3 });
    expect(result.badges).toContain('Experienced');
  });

  it('grants Top Performer badge at 10+ bookings', () => {
    const result = verifyCommuter({ ...baseSignals, totalBookings: 10 });
    expect(result.badges).toContain('Top Performer');
  });

  it('grants Highly Rated badge for 4.5+ rating with 3+ reviews', () => {
    const result = verifyCommuter({ ...baseSignals, rating: 4.7, reviewCount: 3 });
    expect(result.badges).toContain('Highly Rated');
  });

  it('does NOT grant Highly Rated for high rating but few reviews', () => {
    const result = verifyCommuter({ ...baseSignals, rating: 5, reviewCount: 1 });
    expect(result.badges).not.toContain('Highly Rated');
  });

  it('grants Established badge at 90+ days', () => {
    const result = verifyCommuter({ ...baseSignals, accountAgeDays: 100 });
    expect(result.badges).toContain('Established');
  });

  // Commute confidence
  it('returns high commute confidence when well within range', () => {
    const result = verifyCommuter({
      ...baseSignals, commuteMinutes: 15, maxCommuteMinutes: 60,
    });
    expect(result.commuteConfidence).toBe('high');
  });

  it('returns medium commute confidence when moderately close', () => {
    const result = verifyCommuter({
      ...baseSignals, commuteMinutes: 40, maxCommuteMinutes: 60,
    });
    expect(result.commuteConfidence).toBe('medium');
  });

  it('returns low commute confidence when near the limit', () => {
    const result = verifyCommuter({
      ...baseSignals, commuteMinutes: 55, maxCommuteMinutes: 60,
    });
    expect(result.commuteConfidence).toBe('low');
  });

  it('clamps score to 0-100', () => {
    const maxed = verifyCommuter({
      isVerified: true, phoneVerified: true, isProfileComplete: true,
      hasAvailability: true, hasPhotos: true, hasSocialLinks: true,
      totalBookings: 100, reviewCount: 50, rating: 5, profileViews: 10000,
      accountAgeDays: 365, commuteMinutes: 10, maxCommuteMinutes: 120,
    });
    expect(maxed.score).toBeLessThanOrEqual(100);
    expect(maxed.score).toBeGreaterThanOrEqual(0);
  });
});

describe('extractSignals', () => {
  it('extracts signals from a raw RentAHuman API profile', () => {
    const raw = {
      isVerified: true,
      phoneVerified: false,
      isProfileComplete: true,
      availability: {
        monday: [{ start: '09:00', end: '17:00' }],
        tuesday: [], wednesday: [], thursday: [],
        friday: [], saturday: [], sunday: [],
      },
      photoUrls: ['https://example.com/photo.jpg'],
      socialLinks: { twitter: 'https://x.com/test' },
      totalBookings: 2,
      reviewCount: 1,
      rating: 4.0,
      profileViews: 50,
      createdAt: new Date(Date.now() - 100 * 24 * 60 * 60 * 1000).toISOString(),
    };

    const signals = extractSignals(raw, 20, 60);
    expect(signals.isVerified).toBe(true);
    expect(signals.phoneVerified).toBe(false);
    expect(signals.isProfileComplete).toBe(true);
    expect(signals.hasAvailability).toBe(true);
    expect(signals.hasPhotos).toBe(true);
    expect(signals.hasSocialLinks).toBe(true);
    expect(signals.totalBookings).toBe(2);
    expect(signals.accountAgeDays).toBeGreaterThanOrEqual(99);
    expect(signals.commuteMinutes).toBe(20);
    expect(signals.maxCommuteMinutes).toBe(60);
  });

  it('handles missing fields gracefully', () => {
    const signals = extractSignals({}, 30, 60);
    expect(signals.isVerified).toBe(false);
    expect(signals.hasAvailability).toBe(false);
    expect(signals.hasPhotos).toBe(false);
    expect(signals.totalBookings).toBe(0);
    expect(signals.accountAgeDays).toBe(0);
  });
});
