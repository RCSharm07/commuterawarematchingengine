import {
  analyzeBounty,
  findCandidatesForBounty,
  buildContactMessage,
  BountyMatchCandidate,
  ReverseMatchResult,
} from '@/lib/came/reverseMatcher';

// ---------------------------------------------------------------------------
// Test fixtures
// ---------------------------------------------------------------------------

const openBountyZeroApps = {
  id: 'b-001',
  title: 'Dog walker needed in Fremont',
  description: 'Need someone to walk my 2 dogs every morning in Fremont CA',
  skillsNeeded: ['dog walking'],
  category: 'pets',
  location: { city: 'Fremont', state: 'CA', country: 'US', isRemoteAllowed: false },
  applicationCount: 0,
  status: 'open',
};

const openBountyEnoughApps = {
  ...openBountyZeroApps,
  id: 'b-002',
  applicationCount: 3,
};

const closedBounty = {
  ...openBountyZeroApps,
  id: 'b-003',
  status: 'closed',
};

const bountyNoSkills = {
  id: 'b-004',
  title: 'Furniture delivery and assembly in San Ramon',
  description: 'Need help delivering and assembling a bookshelf',
  skillsNeeded: [] as string[],
  category: 'moving',
  location: { city: 'San Ramon', state: 'CA', country: 'US', isRemoteAllowed: false },
  applicationCount: 1,
  status: 'open',
};

// Mock humans returned by search_humans MCP
const mockHumans = [
  {
    id: 'h-001',
    name: 'Alice Tan',
    city: 'Fremont',
    state: 'CA',
    country: 'US',
    skills: ['dog walking', 'pet care'],
    bio: 'Professional dog walker with 3 years of experience caring for all breeds.',
    headline: 'Dog walker and pet sitter',
    isProfileComplete: true,
    isVerified: true,
  },
  {
    id: 'h-002',
    name: 'Bob Kim',
    city: 'San Ramon',
    state: 'CA',
    country: 'US',
    skills: ['dog walking', 'errands'],
    bio: 'I love animals and enjoy walking dogs in my free time.',
    headline: 'Dog walker available weekends',
    isProfileComplete: true,
    isVerified: false,
  },
  {
    id: 'h-003',
    name: 'Carol Singh',
    city: 'Sacramento',
    state: 'CA',
    country: 'US',
    skills: ['cooking', 'cleaning'],
    bio: 'Home services specialist.',
    headline: 'Cooking and cleaning professional',
    isProfileComplete: false,
    isVerified: false,
  },
  {
    id: 'h-004',
    name: 'Dan Reyes',
    city: 'Fremont',
    state: 'CA',
    country: 'US',
    skills: ['dog walking', 'pet grooming'],
    bio: 'Certified pet groomer and dog walker. Available daily.',
    headline: 'Pet groomer and walker',
    isProfileComplete: true,
    isVerified: true,
  },
  {
    id: 'h-005',
    name: 'Eva Chen',
    city: 'Dublin',
    state: 'CA',
    country: 'US',
    skills: ['dog walking'],
    bio: 'Dog lover available for walks.',
    headline: 'Dog walker',
    isProfileComplete: false,
    isVerified: false,
  },
];

function makeMcp(humans = mockHumans) {
  return {
    search_humans: jest.fn().mockResolvedValue({ humans }),
  };
}

// ---------------------------------------------------------------------------
// analyzeBounty tests
// ---------------------------------------------------------------------------

describe('analyzeBounty', () => {
  it('returns needsMatching=true for bounty with 0 applications', () => {
    const result = analyzeBounty(openBountyZeroApps);
    expect(result.needsMatching).toBe(true);
  });

  it('returns needsMatching=false for bounty with 3+ applications', () => {
    const result = analyzeBounty(openBountyEnoughApps);
    expect(result.needsMatching).toBe(false);
    expect(result.reason).toMatch(/enough/i);
  });

  it('returns needsMatching=false for non-open bounty', () => {
    const result = analyzeBounty(closedBounty);
    expect(result.needsMatching).toBe(false);
    expect(result.reason).toMatch(/not open/i);
  });

  it('extracts skill from skillsNeeded[0] when available', () => {
    const result = analyzeBounty(openBountyZeroApps);
    expect(result.searchSkill).toBe('dog walking');
  });

  it('decomposes title when skillsNeeded is empty', () => {
    const result = analyzeBounty(bountyNoSkills);
    expect(result.needsMatching).toBe(true);
    expect(result.searchSkill).toBeTruthy();
    expect(result.searchSkill.length).toBeGreaterThan(0);
  });

  it('extracts city and country from location', () => {
    const result = analyzeBounty(openBountyZeroApps);
    expect(result.searchCity).toBe('Fremont');
    expect(result.searchCountry).toBe('US');
  });

  it('defaults to remote-friendly search when no city provided', () => {
    const remoteBounty = {
      ...openBountyZeroApps,
      location: { isRemoteAllowed: true },
    };
    const result = analyzeBounty(remoteBounty);
    expect(result.needsMatching).toBe(true);
    expect(result.searchCity).toBe('');
  });
});

// ---------------------------------------------------------------------------
// findCandidatesForBounty tests
// ---------------------------------------------------------------------------

describe('findCandidatesForBounty', () => {
  it('returns candidates sorted by composite score descending', async () => {
    const mcp = makeMcp();
    const candidates = await findCandidatesForBounty(openBountyZeroApps, mcp);

    expect(candidates.length).toBeGreaterThan(0);
    for (let i = 0; i < candidates.length - 1; i++) {
      expect(candidates[i].compositeScore).toBeGreaterThanOrEqual(candidates[i + 1].compositeScore);
    }
  });

  it('marks top 3 candidates with compositeScore >= 25 as contact, rest as skip', async () => {
    const mcp = makeMcp();
    const candidates = await findCandidatesForBounty(openBountyZeroApps, mcp);

    const contactCandidates = candidates.filter(c => c.action === 'contact');
    const skipCandidates = candidates.filter(c => c.action === 'skip');

    expect(contactCandidates.length).toBeLessThanOrEqual(3);
    for (const c of contactCandidates) {
      expect(c.compositeScore).toBeGreaterThanOrEqual(25);
    }
    // Contact candidates come before skip candidates in sorted order
    const contactIndices = candidates
      .map((c, i) => ({ action: c.action, i }))
      .filter(x => x.action === 'contact')
      .map(x => x.i);
    const skipIndices = candidates
      .map((c, i) => ({ action: c.action, i }))
      .filter(x => x.action === 'skip')
      .map(x => x.i);
    if (contactIndices.length > 0 && skipIndices.length > 0) {
      expect(Math.max(...contactIndices)).toBeLessThan(Math.min(...skipIndices));
    }
  });

  it('skips bounties that do not need matching (3+ applications)', async () => {
    const mcp = makeMcp();
    const candidates = await findCandidatesForBounty(openBountyEnoughApps, mcp);

    expect(candidates).toEqual([]);
    expect(mcp.search_humans).not.toHaveBeenCalled();
  });

  it('handles empty search results gracefully', async () => {
    const mcp = makeMcp([]);
    const candidates = await findCandidatesForBounty(openBountyZeroApps, mcp);

    expect(candidates).toEqual([]);
  });

  it('decomposes title when skillsNeeded is empty and still searches', async () => {
    const mcp = makeMcp();
    const candidates = await findCandidatesForBounty(bountyNoSkills, mcp);

    expect(mcp.search_humans).toHaveBeenCalled();
    // Results may be empty or not depending on mock humans, but it should not throw
    expect(Array.isArray(candidates)).toBe(true);
  });

  it('populates bountyId, bountyTitle, humanId, humanName on each candidate', async () => {
    const mcp = makeMcp();
    const candidates = await findCandidatesForBounty(openBountyZeroApps, mcp);

    expect(candidates.length).toBeGreaterThan(0);
    for (const c of candidates) {
      expect(c.bountyId).toBe(openBountyZeroApps.id);
      expect(c.bountyTitle).toBe(openBountyZeroApps.title);
      expect(c.humanId).toBeTruthy();
      expect(c.humanName).toBeTruthy();
    }
  });

  it('assigns numeric scores to proximityScore, bountyFitScore, compositeScore', async () => {
    const mcp = makeMcp();
    const candidates = await findCandidatesForBounty(openBountyZeroApps, mcp);

    for (const c of candidates) {
      expect(typeof c.proximityScore).toBe('number');
      expect(typeof c.bountyFitScore).toBe('number');
      expect(typeof c.compositeScore).toBe('number');
    }
  });
});

// ---------------------------------------------------------------------------
// buildContactMessage tests
// ---------------------------------------------------------------------------

describe('buildContactMessage', () => {
  it('includes bounty title and candidate name', () => {
    const msg = buildContactMessage(
      { title: 'Dog Walker Needed', description: 'Walk 2 dogs daily', city: 'Fremont', price: 30 },
      'Alice'
    );

    expect(msg).toContain('Alice');
    expect(msg).toContain('Dog Walker Needed');
  });

  it('includes city when available', () => {
    const msg = buildContactMessage(
      { title: 'Grocery Run', description: 'Pick up groceries', city: 'San Ramon', price: 20 },
      'Bob'
    );

    expect(msg).toContain('San Ramon');
  });

  it('includes price when available', () => {
    const msg = buildContactMessage(
      { title: 'Furniture Assembly', description: 'Assemble a desk', city: 'Dublin', price: 50 },
      'Carol'
    );

    expect(msg).toContain('50');
  });

  it('handles missing city gracefully', () => {
    const msg = buildContactMessage(
      { title: 'Remote Task', description: 'Online work', price: 100 },
      'Dave'
    );

    expect(msg).toContain('Dave');
    expect(msg).toContain('Remote Task');
    expect(msg).toContain('100');
  });

  it('handles missing price gracefully', () => {
    const msg = buildContactMessage(
      { title: 'Errand Help', description: 'Run some errands', city: 'Oakland' },
      'Eve'
    );

    expect(msg).toContain('Eve');
    expect(msg).toContain('Errand Help');
    expect(msg).toContain('Oakland');
  });

  it('mentions RentAHuman platform', () => {
    const msg = buildContactMessage(
      { title: 'Test Task', description: 'test', city: 'Dallas', price: 40 },
      'Frank'
    );

    expect(msg).toMatch(/rentahuman/i);
  });
});
