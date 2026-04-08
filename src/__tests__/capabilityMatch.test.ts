import { decomposeTask, scoreCapabilityMatch } from '@/lib/came/capabilityMatch';

describe('decomposeTask', () => {
  it('decomposes "cigarette delivery" into delivery + purchases', () => {
    const d = decomposeTask('cigarette delivery');
    expect(d.inferredCapabilities).toContain('delivery');
    expect(d.searchTerms.length).toBeGreaterThan(0);
    expect(d.confidence).not.toBe('low');
  });

  it('decomposes "furniture assembly" into physical capabilities', () => {
    const d = decomposeTask('furniture assembly');
    expect(d.inferredCapabilities).toContain('physical');
  });

  it('decomposes "grocery shopping" into purchases + errands', () => {
    const d = decomposeTask('grocery shopping');
    expect(d.inferredCapabilities).toContain('purchases');
  });

  it('decomposes "sign holding" into events + physical', () => {
    const d = decomposeTask('sign holding');
    expect(d.inferredCapabilities).toContain('events');
  });

  it('decomposes "food delivery" into delivery + food', () => {
    const d = decomposeTask('food delivery');
    expect(d.inferredCapabilities).toContain('delivery');
    expect(d.inferredCapabilities).toContain('food');
  });

  it('returns errands fallback for unrecognized tasks', () => {
    const d = decomposeTask('hexagonal origami folding');
    expect(d.inferredCapabilities).toContain('errands');
    // Falls back to errands with 2 generic terms → medium confidence (not high)
    expect(['low', 'medium']).toContain(d.confidence);
  });

  it('returns high confidence when multiple capabilities match', () => {
    const d = decomposeTask('food delivery and shopping');
    expect(d.confidence).toBe('high');
  });

  it('includes reasoning string', () => {
    const d = decomposeTask('cigarette delivery');
    expect(d.reasoning).toContain('cigarette delivery');
    expect(d.reasoning).toContain('delivery');
  });
});

describe('scoreCapabilityMatch', () => {
  it('scores Emily Paulsen (Topeka) high for cigarette delivery', () => {
    const decomp = decomposeTask('cigarette delivery');
    const emilySkills = [
      'Real world tasks', 'Picking up packages', 'Driving',
      'Shopping', 'Delivery', 'Errands', 'Purchases',
    ];
    const score = scoreCapabilityMatch(emilySkills, decomp);
    expect(score.matchedCount).toBeGreaterThan(0);
    expect(score.matchedSkills).toContain('Delivery');
    expect(score.label).toMatch(/strong|good/i);
  });

  it('scores a human with no matching skills as weak', () => {
    const decomp = decomposeTask('cigarette delivery');
    const score = scoreCapabilityMatch(['painting', 'yoga'], decomp);
    expect(score.percentage).toBeLessThanOrEqual(25);
  });

  it('scores a human with partial skills as partial/good match', () => {
    const decomp = decomposeTask('food delivery');
    const score = scoreCapabilityMatch(['Driving', 'Photography'], decomp);
    expect(score.matchedCount).toBeGreaterThanOrEqual(1);
  });

  it('percentage is capped at 100', () => {
    const decomp = decomposeTask('delivery');
    const score = scoreCapabilityMatch([
      'delivery', 'courier', 'transport', 'driving', 'pickups',
    ], decomp);
    expect(score.percentage).toBeLessThanOrEqual(100);
  });

  it('returns matched skill names from original human profile', () => {
    const decomp = decomposeTask('grocery shopping');
    const score = scoreCapabilityMatch(['Shopping', 'Cooking', 'Driving'], decomp);
    expect(score.matchedSkills).toContain('Shopping');
    // Should preserve original casing
    expect(score.matchedSkills.every(s => typeof s === 'string')).toBe(true);
  });
});
