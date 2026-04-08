import {
  parseLocationInput,
  assessFeasibility,
  isSameCountry,
  commuterFeasibilityScore,
} from '@/lib/came/feasibility';

describe('parseLocationInput', () => {
  it('parses "Almaty, Kazakhstan" → city=Almaty, country=KZ', () => {
    const result = parseLocationInput('Almaty, Kazakhstan');
    expect(result.city).toBe('Almaty');
    expect(result.inferredCountry).toBe('KZ');
  });

  it('parses "Sydney, Australia" → city=Sydney, country=AU', () => {
    const result = parseLocationInput('Sydney, Australia');
    expect(result.city).toBe('Sydney');
    expect(result.inferredCountry).toBe('AU');
  });

  it('parses "New Delhi, India" → city=New Delhi, country=IN', () => {
    const result = parseLocationInput('New Delhi, India');
    expect(result.city).toBe('New Delhi');
    expect(result.inferredCountry).toBe('IN');
  });

  it('parses "Arlington, TX" as city with state (no country change)', () => {
    const result = parseLocationInput('Arlington, TX');
    expect(result.city).toBe('Arlington, TX');
    expect(result.inferredCountry).toBeUndefined();
  });

  it('parses plain city name without country', () => {
    const result = parseLocationInput('Topeka');
    expect(result.city).toBe('Topeka');
    expect(result.inferredCountry).toBeUndefined();
  });

  it('handles "USA" alias', () => {
    const result = parseLocationInput('Chicago, USA');
    expect(result.city).toBe('Chicago');
    expect(result.inferredCountry).toBe('US');
  });

  it('handles "UK" alias', () => {
    const result = parseLocationInput('London, UK');
    expect(result.city).toBe('London');
    expect(result.inferredCountry).toBe('GB');
  });
});

describe('assessFeasibility', () => {
  it('returns feasible with local strategy when local results exist', () => {
    const r = assessFeasibility('Topeka', 'US', 3, 3);
    expect(r.feasible).toBe(true);
    expect(r.searchStrategy).toBe('local');
  });

  it('returns feasible with same_country when country has humans', () => {
    const r = assessFeasibility('Almaty', 'KZ', 0, 5);
    expect(r.feasible).toBe(true);
    expect(r.searchStrategy).toBe('same_country');
    expect(r.suggestion).toContain('Kazakhstan');
  });

  it('returns NOT feasible when country has zero humans', () => {
    const r = assessFeasibility('Almaty', 'KZ', 0, 0);
    expect(r.feasible).toBe(false);
    expect(r.searchStrategy).toBe('remote_only');
    expect(r.suggestion).toContain('limited coverage');
  });
});

describe('isSameCountry', () => {
  it('matches same country codes', () => {
    expect(isSameCountry('US', 'US')).toBe(true);
    expect(isSameCountry('us', 'US')).toBe(true);
  });

  it('rejects different countries', () => {
    expect(isSameCountry('US', 'KZ')).toBe(false);
    expect(isSameCountry('AU', 'IN')).toBe(false);
  });
});

describe('commuterFeasibilityScore', () => {
  it('returns 0 for cross-country match', () => {
    expect(commuterFeasibilityScore('Albuquerque', 'US', 'Almaty', 'KZ')).toBe(0);
  });

  it('returns 100 for same city same country', () => {
    expect(commuterFeasibilityScore('Topeka', 'US', 'Topeka', 'US')).toBe(100);
  });

  it('returns 50 for same country different city', () => {
    expect(commuterFeasibilityScore('Dallas', 'US', 'Arlington', 'US')).toBe(50);
  });
});
