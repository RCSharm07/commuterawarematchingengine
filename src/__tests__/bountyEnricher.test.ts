import {
  enrichBountyDescription,
  buildEnrichedBountyParams,
  type EnrichedBountyDescription,
} from '@/lib/came/bountyEnricher';
import type { FeasibilityResult } from '@/lib/came/feasibility';

// ---------------------------------------------------------------------------
// enrichBountyDescription
// ---------------------------------------------------------------------------

describe('enrichBountyDescription', () => {
  const baseArgs = {
    originalDescription: 'I need someone to pick up cigarettes from the store.',
    skill: 'cigarette delivery',
    city: 'Austin',
    state: 'TX',
    country: 'US',
  };

  it('preserves original description', () => {
    const result = enrichBountyDescription(
      baseArgs.originalDescription,
      baseArgs.skill,
      baseArgs.city,
      baseArgs.state,
      baseArgs.country
    );
    expect(result.originalDescription).toBe(baseArgs.originalDescription);
  });

  it('enriched description contains original description', () => {
    const result = enrichBountyDescription(
      baseArgs.originalDescription,
      baseArgs.skill,
      baseArgs.city,
      baseArgs.state,
      baseArgs.country
    );
    expect(result.enrichedDescription).toContain(baseArgs.originalDescription);
  });

  it('enriched description appends CAME section', () => {
    const result = enrichBountyDescription(
      baseArgs.originalDescription,
      baseArgs.skill,
      baseArgs.city,
      baseArgs.state,
      baseArgs.country
    );
    expect(result.enrichedDescription).toContain('[CAME Intelligence');
    expect(result.cameSection).toContain('[CAME Intelligence');
  });

  it('CAME section includes inferred capabilities', () => {
    const result = enrichBountyDescription(
      baseArgs.originalDescription,
      baseArgs.skill,
      baseArgs.city,
      baseArgs.state,
      baseArgs.country
    );
    // cigarette delivery should decompose into delivery capability
    expect(result.cameSection).toContain('delivery');
  });

  it('CAME section includes key skills needed', () => {
    const result = enrichBountyDescription(
      baseArgs.originalDescription,
      baseArgs.skill,
      baseArgs.city,
      baseArgs.state,
      baseArgs.country
    );
    expect(result.cameSection).toContain('Key skills needed:');
  });

  it('CAME section includes location context', () => {
    const result = enrichBountyDescription(
      baseArgs.originalDescription,
      baseArgs.skill,
      baseArgs.city,
      baseArgs.state,
      baseArgs.country
    );
    expect(result.cameSection).toContain('Austin');
    expect(result.cameSection).toContain('TX');
  });

  it('adds commuter welcome message for limited coverage feasibility', () => {
    const limitedFeasibility: FeasibilityResult = {
      feasible: false,
      reason: 'No humans in Austin',
      suggestion: 'RentAHuman has limited coverage in United States.',
      searchStrategy: 'remote_only',
    };

    const result = enrichBountyDescription(
      baseArgs.originalDescription,
      baseArgs.skill,
      baseArgs.city,
      baseArgs.state,
      baseArgs.country,
      limitedFeasibility
    );

    expect(result.cameSection).toContain('limited coverage');
    expect(result.cameSection).toContain('commute');
  });

  it('does not add limited coverage message when feasibility is good', () => {
    const goodFeasibility: FeasibilityResult = {
      feasible: true,
      reason: '5 humans found in Austin',
      searchStrategy: 'local',
    };

    const result = enrichBountyDescription(
      baseArgs.originalDescription,
      baseArgs.skill,
      baseArgs.city,
      baseArgs.state,
      baseArgs.country,
      goodFeasibility
    );

    expect(result.cameSection).not.toContain('limited coverage');
  });
});

// ---------------------------------------------------------------------------
// buildEnrichedBountyParams
// ---------------------------------------------------------------------------

describe('buildEnrichedBountyParams', () => {
  const baseParams = {
    title: 'Cigarette Pickup',
    description: 'I need someone to pick up cigarettes from the store.',
    skill: 'cigarette delivery',
    city: 'Austin',
    state: 'TX',
    country: 'US',
    budget: 25,
    estimatedHours: 1,
  };

  it('includes enriched description in output params', () => {
    const params = buildEnrichedBountyParams(baseParams);
    const desc = params['description'] as string;
    expect(desc).toContain('I need someone to pick up cigarettes');
    expect(desc).toContain('[CAME Intelligence');
  });

  it('sets skillsNeeded from decomposition', () => {
    const params = buildEnrichedBountyParams(baseParams);
    const skills = params['skillsNeeded'] as string[];
    expect(Array.isArray(skills)).toBe(true);
    expect(skills.length).toBeGreaterThan(0);
  });

  it('infers errands category for delivery tasks', () => {
    const params = buildEnrichedBountyParams(baseParams);
    expect(params['category']).toBe('errands');
  });

  it('maps delivery tasks to errands category', () => {
    const deliveryParams = { ...baseParams, skill: 'package delivery' };
    const params = buildEnrichedBountyParams(deliveryParams);
    expect(params['category']).toBe('errands');
  });

  it('maps food tasks to food-tasting category', () => {
    const foodParams = { ...baseParams, skill: 'food tasting at restaurant' };
    const params = buildEnrichedBountyParams(foodParams);
    expect(params['category']).toBe('food-tasting');
  });

  it('maps photography tasks to other category', () => {
    const photoParams = { ...baseParams, skill: 'event photography' };
    const params = buildEnrichedBountyParams(photoParams);
    expect(params['category']).toBe('other');
  });

  it('maps cleaning tasks to home-services category', () => {
    const cleaningParams = { ...baseParams, skill: 'house cleaning' };
    const params = buildEnrichedBountyParams(cleaningParams);
    expect(params['category']).toBe('home-services');
  });

  it('maps meetings/events tasks to meetings category', () => {
    const meetingParams = { ...baseParams, skill: 'attend conference meeting' };
    const params = buildEnrichedBountyParams(meetingParams);
    expect(params['category']).toBe('meetings');
  });

  it('maps documentation/research tasks to documentation category', () => {
    const docParams = { ...baseParams, skill: 'research and documentation' };
    const params = buildEnrichedBountyParams(docParams);
    expect(params['category']).toBe('documentation');
  });

  it('includes title, budget, estimatedHours, city, state, country in output', () => {
    const params = buildEnrichedBountyParams(baseParams);
    expect(params['title']).toBe('Cigarette Pickup');
    expect(params['budget']).toBe(25);
    expect(params['estimatedHours']).toBe(1);
    expect(params['city']).toBe('Austin');
    expect(params['state']).toBe('TX');
    expect(params['country']).toBe('US');
  });

  it('uses feasibility context when provided for limited coverage', () => {
    const limitedFeasibility: FeasibilityResult = {
      feasible: false,
      reason: 'No humans in Austin',
      suggestion: 'Limited coverage',
      searchStrategy: 'remote_only',
    };
    const params = buildEnrichedBountyParams(baseParams, limitedFeasibility);
    const desc = params['description'] as string;
    expect(desc).toContain('commute');
  });
});
