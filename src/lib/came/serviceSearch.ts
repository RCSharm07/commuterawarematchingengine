/**
 * Services Integration for CAME
 *
 * Provides helpers to search the RentAHuman services marketplace
 * (20,892 listings across 12 categories) alongside human search results.
 *
 * Exports:
 * - ServiceResult            — normalised service record
 * - mapSkillToServiceCategory — maps a skill/task query to service categories
 * - searchServices            — queries browse_services MCP and returns ServiceResult[]
 * - mergeWithHumanResults     — decides whether to surface services alongside humans
 */

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ServiceResult {
  serviceId: string;
  title: string;
  description: string;
  price: number;
  priceType: string;
  category: string;
  estimatedMinutes?: number;
  humanId: string;
  humanName: string;
  humanCity: string;
  humanState: string;
  humanCountry: string;
  humanRate: number;
  isVerified: boolean;
  rating: number;
  reviewCount: number;
  profileUrl: string;
}

// ---------------------------------------------------------------------------
// Category mapping
// ---------------------------------------------------------------------------

const CATEGORY_RULES: Array<{ keywords: string[]; categories: string[] }> = [
  { keywords: ['delivery', 'errands', 'pickup', 'shopping'], categories: ['delivery-errands'] },
  { keywords: ['photography', 'video', 'filming'], categories: ['video-photo'] },
  { keywords: ['design', 'art', 'creative'], categories: ['design-art'] },
  { keywords: ['writing', 'content', 'blog'], categories: ['writing-content'] },
  { keywords: ['coding', 'development', 'software'], categories: ['tech-dev'] },
  { keywords: ['research', 'investigation'], categories: ['research'] },
  { keywords: ['meeting', 'attendance', 'representation'], categories: ['personal-services'] },
  {
    keywords: ['babysitting', 'companionship', 'company'],
    categories: ['companionship', 'personal-services'],
  },
  { keywords: ['verification', 'inspection'], categories: ['verification'] },
];

/**
 * Maps a skill/task query to relevant service categories.
 * Returns the first match found; defaults to ['other', 'personal-services'].
 */
export function mapSkillToServiceCategory(skill: string): string[] {
  const lower = skill.toLowerCase();
  for (const rule of CATEGORY_RULES) {
    if (rule.keywords.some((kw) => lower.includes(kw))) {
      return rule.categories;
    }
  }
  return ['other', 'personal-services'];
}

// ---------------------------------------------------------------------------
// Raw response shape (internal)
// ---------------------------------------------------------------------------

interface RawServiceEntry {
  service: {
    id: string;
    title: string;
    description: string;
    price: number;
    priceType: string;
    category: string;
    estimatedMinutes?: number;
    isActive: boolean;
  };
  human: {
    id: string;
    name: string;
    profileUrl: string;
    isVerified: boolean;
    rating: number;
    reviewCount: number;
    location: { city: string; state: string; country: string };
    hourlyRate: number;
  };
}

interface RawBrowseResponse {
  success: boolean;
  services?: RawServiceEntry[];
}

// ---------------------------------------------------------------------------
// Mapping helper
// ---------------------------------------------------------------------------

function mapEntry(entry: RawServiceEntry): ServiceResult {
  return {
    serviceId: entry.service.id,
    title: entry.service.title,
    description: entry.service.description,
    price: entry.service.price,
    priceType: entry.service.priceType,
    category: entry.service.category,
    estimatedMinutes: entry.service.estimatedMinutes,
    humanId: entry.human.id,
    humanName: entry.human.name,
    humanCity: entry.human.location.city,
    humanState: entry.human.location.state,
    humanCountry: entry.human.location.country,
    humanRate: entry.human.hourlyRate,
    isVerified: entry.human.isVerified,
    rating: entry.human.rating,
    reviewCount: entry.human.reviewCount,
    profileUrl: entry.human.profileUrl,
  };
}

// ---------------------------------------------------------------------------
// searchServices
// ---------------------------------------------------------------------------

/**
 * Searches the services marketplace for a given skill/task.
 *
 * Strategy:
 * 1. Map skill to up to 2 categories via mapSkillToServiceCategory.
 * 2. Call browse_services once per category (limit 5 each).
 * 3. Also call browse_services without a category filter (limit 5).
 * 4. Deduplicate by serviceId.
 * 5. Sort by rating desc, then reviewCount desc.
 *
 * Returns an empty array on any MCP error (never throws).
 */
export async function searchServices(
  skill: string,
  mcp: { browse_services: (params: Record<string, unknown>) => Promise<Record<string, unknown>> },
): Promise<ServiceResult[]> {
  try {
    const categories = mapSkillToServiceCategory(skill).slice(0, 2);

    const calls: Promise<Record<string, unknown>>[] = [
      ...categories.map((category) =>
        mcp.browse_services({ search: skill, category, limit: 5 }),
      ),
      mcp.browse_services({ search: skill, limit: 5 }),
    ];

    const responses = await Promise.allSettled(calls);

    const seen = new Set<string>();
    const results: ServiceResult[] = [];

    for (const res of responses) {
      if (res.status !== 'fulfilled') continue;
      const raw = res.value as RawBrowseResponse;
      if (!raw.success || !Array.isArray(raw.services)) continue;

      for (const entry of raw.services) {
        if (seen.has(entry.service.id)) continue;
        seen.add(entry.service.id);
        results.push(mapEntry(entry));
      }
    }

    return results.sort((a, b) => {
      if (b.rating !== a.rating) return b.rating - a.rating;
      return b.reviewCount - a.reviewCount;
    });
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------------------
// mergeWithHumanResults
// ---------------------------------------------------------------------------

/**
 * Decides whether to display service results alongside human results.
 */
export function mergeWithHumanResults(
  services: ServiceResult[],
  humanCount: number,
): { showServices: boolean; reason: string } {
  if (humanCount === 0 && services.length > 0) {
    return {
      showServices: true,
      reason: 'No humans found, but matching services available',
    };
  }
  if (humanCount < 3 && services.length > 0) {
    return {
      showServices: true,
      reason: 'Few humans found, also showing matching services',
    };
  }
  return {
    showServices: false,
    reason: 'Sufficient human results',
  };
}
