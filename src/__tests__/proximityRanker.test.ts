import {
  scoreProximity,
  computeProximityWeightedScore,
  getNearbyCityNames,
} from '@/lib/came/proximityRanker';

describe('scoreProximity', () => {
  it('scores 100 for same city', () => {
    const r = scoreProximity('San Ramon', 'CA', 'US', 'San Ramon', 'CA', 'US');
    expect(r.tier).toBe('same_city');
    expect(r.score).toBe(100);
  });

  it('scores 80 for known nearby city (Fremont → San Ramon)', () => {
    const r = scoreProximity('Fremont', 'CA', 'US', 'San Ramon', 'CA', 'US');
    expect(r.tier).toBe('nearby');
    expect(r.score).toBe(80);
  });

  it('scores 80 for reverse nearby lookup (San Ramon → Fremont)', () => {
    const r = scoreProximity('San Ramon', 'CA', 'US', 'Fremont', 'CA', 'US');
    expect(r.tier).toBe('nearby');
    expect(r.score).toBe(80);
  });

  it('scores 30 for same state, not nearby', () => {
    const r = scoreProximity('Sacramento', 'CA', 'US', 'San Ramon', 'CA', 'US');
    expect(r.tier).toBe('same_state');
    expect(r.score).toBe(30);
  });

  it('scores 10 for same country, different state', () => {
    const r = scoreProximity('Lima', 'Ohio', 'US', 'San Ramon', 'CA', 'US');
    expect(r.tier).toBe('same_country');
    expect(r.score).toBe(10);
  });

  it('scores 0 for cross-country', () => {
    const r = scoreProximity('London', '', 'GB', 'San Ramon', 'CA', 'US');
    expect(r.tier).toBe('cross_country');
    expect(r.score).toBe(0);
  });

  it('is case-insensitive', () => {
    const r = scoreProximity('FREMONT', 'ca', 'us', 'san ramon', 'CA', 'US');
    expect(r.tier).toBe('nearby');
  });
});

describe('computeProximityWeightedScore — adaptive weighting', () => {
  it('nearby generalist with errands beats distant dog walking specialist', () => {
    // Fremont: proximity 80, fit 30 (errands), commuter 10
    const nearby = computeProximityWeightedScore(80, 30, 10);
    // Lima OH: proximity 10, fit 70 (dog walking), commuter 50
    const distant = computeProximityWeightedScore(10, 70, 50);
    expect(nearby).toBeGreaterThan(distant);
  });

  it('nearby person with ZERO fit does NOT beat distant specialist', () => {
    // Fremont coder: proximity 80, fit 0, commuter 5
    const nearbyCoder = computeProximityWeightedScore(80, 0, 5);
    // Lima dog walker: proximity 10, fit 70, commuter 50
    const distantExpert = computeProximityWeightedScore(10, 70, 50);
    expect(nearbyCoder).toBeLessThan(distantExpert);
  });

  it('nearby with partial fit beats cross-state specialist', () => {
    // Dublin general tasks: proximity 80, fit 25, commuter 8
    const nearbyGeneral = computeProximityWeightedScore(80, 25, 8);
    // Ohio dog walker: proximity 10, fit 60, commuter 20
    const crossStateExpert = computeProximityWeightedScore(10, 60, 20);
    expect(nearbyGeneral).toBeGreaterThan(crossStateExpert);
  });

  it('proximity weight adapts based on fit level', () => {
    // Same proximity, different fit — weight of proximity changes
    const strongFit = computeProximityWeightedScore(80, 60, 10);   // proxWeight 0.50
    const partialFit = computeProximityWeightedScore(80, 30, 10);  // proxWeight 0.40
    const minimalFit = computeProximityWeightedScore(80, 10, 10);  // proxWeight 0.25
    const zeroFit = computeProximityWeightedScore(80, 0, 10);      // proxWeight 0.05

    // Strong fit + proximity > partial + proximity > minimal + proximity > zero + proximity
    expect(strongFit).toBeGreaterThan(partialFit);
    expect(partialFit).toBeGreaterThan(minimalFit);
    expect(minimalFit).toBeGreaterThan(zeroFit);
  });

  it('fit weight is always 0.40', () => {
    // Zero proximity, zero commuter — pure fit
    const pureFit = computeProximityWeightedScore(0, 100, 0);
    expect(pureFit).toBe(40);
  });

  it('returns 0 for all zeros', () => {
    expect(computeProximityWeightedScore(0, 0, 0)).toBe(0);
  });

  it('real scenario: San Ramon dog walking ranking', () => {
    const scores = [
      { name: 'Fremont errands',   score: computeProximityWeightedScore(80, 30, 10) },
      { name: 'Dublin general',    score: computeProximityWeightedScore(80, 25, 8) },
      { name: 'Lima OH dog walker', score: computeProximityWeightedScore(10, 70, 50) },
      { name: 'Fremont coder',     score: computeProximityWeightedScore(80, 0, 5) },
    ];
    scores.sort((a, b) => b.score - a.score);

    // Expected order: Fremont errands > Dublin general > Lima specialist > Fremont coder
    expect(scores[0].name).toBe('Fremont errands');
    expect(scores[1].name).toBe('Dublin general');
    expect(scores[2].name).toBe('Lima OH dog walker');
    expect(scores[3].name).toBe('Fremont coder');
  });
});

describe('getNearbyCityNames', () => {
  it('returns nearby cities for San Ramon', () => {
    const nearby = getNearbyCityNames('San Ramon');
    expect(nearby).toContain('fremont');
    expect(nearby).toContain('dublin');
    expect(nearby).toContain('hayward');
  });

  it('returns empty array for unknown city', () => {
    expect(getNearbyCityNames('Timbuktu')).toEqual([]);
  });

  it('is case-insensitive', () => {
    expect(getNearbyCityNames('SAN RAMON').length).toBeGreaterThan(0);
  });
});
