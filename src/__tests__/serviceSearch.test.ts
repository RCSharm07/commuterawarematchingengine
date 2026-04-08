/**
 * Tests for serviceSearch module — Services Integration
 *
 * TDD: All tests written before implementation.
 */

import {
  mapSkillToServiceCategory,
  searchServices,
  mergeWithHumanResults,
  type ServiceResult,
} from '@/lib/came/serviceSearch';

// ---------------------------------------------------------------------------
// Mock helpers
// ---------------------------------------------------------------------------

function makeMockService(overrides: Partial<{
  id: string;
  title: string;
  description: string;
  price: number;
  priceType: string;
  category: string;
  estimatedMinutes: number;
  humanId: string;
  humanName: string;
  city: string;
  state: string;
  country: string;
  hourlyRate: number;
  isVerified: boolean;
  rating: number;
  reviewCount: number;
  profileUrl: string;
}> = {}) {
  const o = {
    id: 's1',
    title: 'Delivery',
    description: 'Fast delivery',
    price: 30,
    priceType: 'fixed',
    category: 'delivery-errands',
    estimatedMinutes: 60,
    humanId: 'h1',
    humanName: 'Emily',
    city: 'Topeka',
    state: 'KS',
    country: 'US',
    hourlyRate: 30,
    isVerified: true,
    rating: 4.5,
    reviewCount: 3,
    profileUrl: 'https://rentahuman.com/humans/h1',
    ...overrides,
  };

  return {
    success: true,
    services: [
      {
        service: {
          id: o.id,
          title: o.title,
          description: o.description,
          price: o.price,
          priceType: o.priceType,
          category: o.category,
          estimatedMinutes: o.estimatedMinutes,
          isActive: true,
        },
        human: {
          id: o.humanId,
          name: o.humanName,
          profileUrl: o.profileUrl,
          isVerified: o.isVerified,
          rating: o.rating,
          reviewCount: o.reviewCount,
          location: { city: o.city, state: o.state, country: o.country },
          hourlyRate: o.hourlyRate,
        },
      },
    ],
  };
}

// ---------------------------------------------------------------------------
// mapSkillToServiceCategory
// ---------------------------------------------------------------------------

describe('mapSkillToServiceCategory', () => {
  it('maps "delivery" to delivery-errands', () => {
    expect(mapSkillToServiceCategory('delivery')).toEqual(['delivery-errands']);
  });

  it('maps "photography" to video-photo', () => {
    expect(mapSkillToServiceCategory('photography')).toEqual(['video-photo']);
  });

  it('maps "babysitting" to companionship and personal-services', () => {
    expect(mapSkillToServiceCategory('babysitting')).toEqual([
      'companionship',
      'personal-services',
    ]);
  });

  it('maps an unknown skill to other and personal-services', () => {
    expect(mapSkillToServiceCategory('xyzzy-unknown-skill')).toEqual([
      'other',
      'personal-services',
    ]);
  });
});

// ---------------------------------------------------------------------------
// searchServices
// ---------------------------------------------------------------------------

describe('searchServices', () => {
  it('calls browse_services with the category and search term', async () => {
    const browseSpy = jest.fn().mockResolvedValue(makeMockService());
    await searchServices('delivery', { browse_services: browseSpy });

    // Should have been called with the mapped category at least once
    expect(browseSpy).toHaveBeenCalledWith(
      expect.objectContaining({ search: 'delivery', category: 'delivery-errands' }),
    );
  });

  it('deduplicates results by serviceId', async () => {
    // Return the same service for every call
    const browseSpy = jest.fn().mockResolvedValue(makeMockService({ id: 's1' }));
    const results = await searchServices('delivery', { browse_services: browseSpy });

    const ids = results.map((r) => r.serviceId);
    expect(ids).toEqual([...new Set(ids)]);
  });

  it('maps raw response to ServiceResult type', async () => {
    const browseSpy = jest.fn().mockResolvedValue(makeMockService());
    const results = await searchServices('delivery', { browse_services: browseSpy });

    expect(results.length).toBeGreaterThan(0);
    const r: ServiceResult = results[0];
    expect(r.serviceId).toBe('s1');
    expect(r.title).toBe('Delivery');
    expect(r.description).toBe('Fast delivery');
    expect(r.price).toBe(30);
    expect(r.priceType).toBe('fixed');
    expect(r.category).toBe('delivery-errands');
    expect(r.estimatedMinutes).toBe(60);
    expect(r.humanId).toBe('h1');
    expect(r.humanName).toBe('Emily');
    expect(r.humanCity).toBe('Topeka');
    expect(r.humanState).toBe('KS');
    expect(r.humanCountry).toBe('US');
    expect(r.humanRate).toBe(30);
    expect(r.isVerified).toBe(true);
    expect(r.rating).toBe(4.5);
    expect(r.reviewCount).toBe(3);
    expect(r.profileUrl).toBe('https://rentahuman.com/humans/h1');
  });

  it('returns an empty array when browse_services throws (no throw)', async () => {
    const browseSpy = jest.fn().mockRejectedValue(new Error('MCP failure'));
    const results = await searchServices('delivery', { browse_services: browseSpy });
    expect(results).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// mergeWithHumanResults
// ---------------------------------------------------------------------------

describe('mergeWithHumanResults', () => {
  const dummyService: ServiceResult = {
    serviceId: 's1',
    title: 'Delivery',
    description: 'Fast delivery',
    price: 30,
    priceType: 'fixed',
    category: 'delivery-errands',
    estimatedMinutes: 60,
    humanId: 'h1',
    humanName: 'Emily',
    humanCity: 'Topeka',
    humanState: 'KS',
    humanCountry: 'US',
    humanRate: 30,
    isVerified: true,
    rating: 4.5,
    reviewCount: 3,
    profileUrl: 'https://rentahuman.com/humans/h1',
  };

  it('shows services when 0 humans found', () => {
    const result = mergeWithHumanResults([dummyService], 0);
    expect(result.showServices).toBe(true);
    expect(result.reason).toMatch(/No humans found/i);
  });

  it('shows services when fewer than 3 humans found', () => {
    const result = mergeWithHumanResults([dummyService], 2);
    expect(result.showServices).toBe(true);
    expect(result.reason).toMatch(/Few humans found/i);
  });

  it('hides services when 3 or more humans found', () => {
    const result = mergeWithHumanResults([dummyService], 3);
    expect(result.showServices).toBe(false);
    expect(result.reason).toMatch(/Sufficient human results/i);
  });
});
