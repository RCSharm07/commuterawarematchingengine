import {
  inferSkillsFromBounty,
  buildUpdateParams,
  inferAndUpdateBounty,
  type InferredSkills,
} from '@/lib/came/skillInference';

// ---------------------------------------------------------------------------
// inferSkillsFromBounty
// ---------------------------------------------------------------------------

describe('inferSkillsFromBounty', () => {
  it('returns null when skillsNeeded is non-empty', () => {
    const result = inferSkillsFromBounty({
      id: 'b1',
      title: 'Deliver cigarettes',
      description: 'Drop off Japanese cigarettes.',
      skillsNeeded: ['delivery'],
    });
    expect(result).toBeNull();
  });

  it('infers delivery skills from "cigarettes dropped off" title', () => {
    const result = inferSkillsFromBounty({
      id: 'b2',
      title: 'Need Japanese cigarettes dropped off',
      description: 'Please pick up Mevius cigarettes and deliver to my apartment.',
      skillsNeeded: [],
    });
    expect(result).not.toBeNull();
    const inferredLower = result!.inferredSkills.map(s => s.toLowerCase());
    const hasDelivery = inferredLower.some(s => s.includes('delivery') || s.includes('deliver') || s.includes('courier'));
    expect(hasDelivery).toBe(true);
  });

  it('infers performing skills from "freestyle" title', () => {
    const result = inferSkillsFromBounty({
      id: 'b3',
      title: 'Freestyle about Tuvalu at Channel 5 event',
      description: 'Rap a freestyle about Tuvalu at our live event.',
      skillsNeeded: [],
    });
    expect(result).not.toBeNull();
    const inferredLower = result!.inferredSkills.map(s => s.toLowerCase());
    const hasPerforming = inferredLower.some(s =>
      s.includes('music') || s.includes('event') || s.includes('communicat') || s.includes('public speaking')
    );
    expect(hasPerforming).toBe(true);
  });

  it('uses description when title decomposition has low confidence', () => {
    // A title with no recognisable keywords will get low confidence from
    // decomposeTask, so description should be consulted.
    const result = inferSkillsFromBounty({
      id: 'b4',
      title: 'Zxq flerp blorg',
      description: 'We need someone to deliver packages and drive across town.',
      skillsNeeded: [],
    });
    expect(result).not.toBeNull();
    // source should include 'description' or 'both'
    expect(['description', 'both']).toContain(result!.source);
    const inferredLower = result!.inferredSkills.map(s => s.toLowerCase());
    const hasDelivery = inferredLower.some(s => s.includes('deliver') || s.includes('driv') || s.includes('courier'));
    expect(hasDelivery).toBe(true);
  });

  it('caps inferred skills at 5', () => {
    // Use a description that would decompose into many capabilities
    const result = inferSkillsFromBounty({
      id: 'b5',
      title: 'Cooking food delivery shopping driving cleaning filming',
      description: 'Do everything: cook, deliver food, shop, drive, clean, and film the whole thing.',
      skillsNeeded: [],
    });
    expect(result).not.toBeNull();
    expect(result!.inferredSkills.length).toBeLessThanOrEqual(5);
  });

  it('deduplicates inferred skills', () => {
    // Title and description both mention delivery → should not appear twice
    const result = inferSkillsFromBounty({
      id: 'b6',
      title: 'Delivery service needed',
      description: 'We need delivery and courier services. Delivery is the main task.',
      skillsNeeded: [],
    });
    expect(result).not.toBeNull();
    const skills = result!.inferredSkills;
    const unique = [...new Set(skills.map(s => s.toLowerCase()))];
    expect(skills.length).toBe(unique.length);
  });

  it('sets source to "title" when title has sufficient confidence', () => {
    const result = inferSkillsFromBounty({
      id: 'b7',
      title: 'Grocery shopping and errand running',
      description: 'Short description.',
      skillsNeeded: [],
    });
    expect(result).not.toBeNull();
    // Title "grocery shopping and errand running" should be high confidence
    expect(['title', 'both']).toContain(result!.source);
  });

  it('populates decomposition field', () => {
    const result = inferSkillsFromBounty({
      id: 'b8',
      title: 'Food delivery for event',
      description: '',
      skillsNeeded: [],
    });
    expect(result).not.toBeNull();
    expect(result!.decomposition).toBeDefined();
    expect(result!.decomposition.searchTerms).toBeInstanceOf(Array);
  });
});

// ---------------------------------------------------------------------------
// buildUpdateParams
// ---------------------------------------------------------------------------

describe('buildUpdateParams', () => {
  it('returns bountyId and skillsNeeded from inference', () => {
    const inference: InferredSkills = {
      bountyId: 'test-bounty-123',
      originalSkills: [],
      inferredSkills: ['delivery', 'driving', 'sourcing'],
      source: 'title',
      confidence: 'high',
      decomposition: {
        originalSkill: 'test',
        inferredCapabilities: ['delivery'],
        searchTerms: ['delivery'],
        confidence: 'high',
        reasoning: 'test',
      },
    };
    const params = buildUpdateParams(inference);
    expect(params.bountyId).toBe('test-bounty-123');
    expect(params.skillsNeeded).toEqual(['delivery', 'driving', 'sourcing']);
  });

  it('returns a new object (immutability)', () => {
    const inference: InferredSkills = {
      bountyId: 'b-imm',
      originalSkills: [],
      inferredSkills: ['rapping'],
      source: 'title',
      confidence: 'medium',
      decomposition: {
        originalSkill: 'test',
        inferredCapabilities: [],
        searchTerms: [],
        confidence: 'low',
        reasoning: '',
      },
    };
    const params = buildUpdateParams(inference);
    // Mutating params should not affect inference
    (params as { skillsNeeded: string[] }).skillsNeeded.push('extra');
    expect(inference.inferredSkills).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------
// inferAndUpdateBounty
// ---------------------------------------------------------------------------

describe('inferAndUpdateBounty', () => {
  it('calls update_bounty with inferred skills', async () => {
    const mockUpdateBounty = jest.fn().mockResolvedValue({ success: true });
    const mcp = { update_bounty: mockUpdateBounty };

    const result = await inferAndUpdateBounty(
      {
        id: 'b10',
        title: 'Need Japanese cigarettes dropped off',
        description: 'Pick up Mevius cigarettes and deliver.',
        skillsNeeded: [],
      },
      mcp
    );

    expect(result.updated).toBe(true);
    expect(result.inference).not.toBeNull();
    expect(mockUpdateBounty).toHaveBeenCalledTimes(1);
    const callArgs = mockUpdateBounty.mock.calls[0][0] as Record<string, unknown>;
    expect(callArgs).toHaveProperty('bountyId', 'b10');
    expect(callArgs).toHaveProperty('skillsNeeded');
    expect(Array.isArray(callArgs.skillsNeeded)).toBe(true);
  });

  it('does NOT call update_bounty when skills already exist', async () => {
    const mockUpdateBounty = jest.fn();
    const mcp = { update_bounty: mockUpdateBounty };

    const result = await inferAndUpdateBounty(
      {
        id: 'b11',
        title: 'Delivery task',
        description: 'Some delivery work.',
        skillsNeeded: ['delivery'],
      },
      mcp
    );

    expect(result.updated).toBe(false);
    expect(result.inference).toBeNull();
    expect(mockUpdateBounty).not.toHaveBeenCalled();
  });

  it('handles MCP error gracefully without throwing', async () => {
    const mockUpdateBounty = jest.fn().mockRejectedValue(new Error('Network error'));
    const mcp = { update_bounty: mockUpdateBounty };

    const result = await inferAndUpdateBounty(
      {
        id: 'b12',
        title: 'Grocery shopping errand',
        description: 'Pick up groceries.',
        skillsNeeded: [],
      },
      mcp
    );

    expect(result.updated).toBe(false);
    expect(result.error).toBeDefined();
    expect(typeof result.error).toBe('string');
    expect(result.inference).not.toBeNull();
  });
});
