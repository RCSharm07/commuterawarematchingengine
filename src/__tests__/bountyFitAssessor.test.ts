import {
  assessBountyFit,
  extractKeywords,
  BountyContext,
  HumanContext,
} from '@/lib/came/bountyFitAssessor';

const babysittingBounty: BountyContext = {
  skill: 'babysitting toddlers',
  title: 'Babysitter needed for 2 toddlers',
  description: 'Need someone experienced with toddlers aged 2-3 for a Saturday afternoon',
  city: 'Almaty',
  country: 'KZ',
  budget: 50,
};

describe('assessBountyFit', () => {
  it('scores high (70+) for human with matching skills and relevant bio', () => {
    const human: HumanContext = {
      skills: ['babysitting', 'childcare', 'toddlers'],
      bio: 'Experienced babysitter with 5 years caring for toddlers and young children. CPR certified.',
      headline: 'Professional babysitter and childcare specialist',
      isProfileComplete: true,
      isVerified: true,
    };

    const result = assessBountyFit(babysittingBounty, human);

    expect(result.fitScore).toBeGreaterThanOrEqual(70);
    expect(result.fitLevel).toBe('strong');
  });

  it('scores medium (30-69) for human with partial childcare skills', () => {
    const human: HumanContext = {
      skills: ['childcare', 'babysitter'],
      bio: 'Available to help with children and toddlers when needed.',
      headline: 'Childcare assistant',
      isProfileComplete: true,
      isVerified: false,
    };

    const result = assessBountyFit(babysittingBounty, human);

    expect(result.fitScore).toBeGreaterThanOrEqual(30);
    expect(result.fitScore).toBeLessThan(70);
    expect(result.fitLevel).toBe('partial');
  });

  it('scores low (<30) for human with unrelated skills', () => {
    const human: HumanContext = {
      skills: ['coding', '3D printing', 'soldering'],
      bio: 'Software engineer and maker, love building hardware projects.',
      headline: 'Full-stack developer and hardware enthusiast',
      isProfileComplete: false,
      isVerified: false,
    };

    const result = assessBountyFit(babysittingBounty, human);

    expect(result.fitScore).toBeLessThan(30);
    expect(result.fitLevel).toBe('weak');
  });

  it('bio mention boosts score vs no bio', () => {
    const humanWithBio: HumanContext = {
      skills: ['childcare'],
      bio: 'Experienced with toddlers and babysitting children of all ages.',
      headline: 'Babysitter available',
      isProfileComplete: false,
      isVerified: false,
    };

    const humanNoBio: HumanContext = {
      skills: ['childcare'],
      bio: '',
      headline: '',
      isProfileComplete: false,
      isVerified: false,
    };

    const resultWithBio = assessBountyFit(babysittingBounty, humanWithBio);
    const resultNoBio = assessBountyFit(babysittingBounty, humanNoBio);

    expect(resultWithBio.fitScore).toBeGreaterThan(resultNoBio.fitScore);
  });

  it('reasoning string is non-empty and descriptive', () => {
    const human: HumanContext = {
      skills: ['babysitting'],
      bio: 'Love working with kids.',
      headline: 'Babysitter',
      isProfileComplete: true,
      isVerified: true,
    };

    const result = assessBountyFit(babysittingBounty, human);

    expect(result.reasoning).toBeTruthy();
    expect(result.reasoning.length).toBeGreaterThan(20);
  });

  it('matchedSignals array contains signal objects with signal/weight/matched fields', () => {
    const human: HumanContext = {
      skills: ['babysitting'],
      bio: 'Experienced childcare provider.',
      headline: 'Babysitter',
      isProfileComplete: true,
      isVerified: false,
    };

    const result = assessBountyFit(babysittingBounty, human);

    expect(Array.isArray(result.matchedSignals)).toBe(true);
    expect(result.matchedSignals.length).toBeGreaterThan(0);

    for (const signal of result.matchedSignals) {
      expect(signal).toHaveProperty('signal');
      expect(signal).toHaveProperty('weight');
      expect(signal).toHaveProperty('matched');
      expect(typeof signal.signal).toBe('string');
      expect(typeof signal.weight).toBe('number');
      expect(typeof signal.matched).toBe('boolean');
    }
  });

  it('capabilityMatchPercentage feeds into score', () => {
    const humanLowCapability: HumanContext = {
      skills: [],
      bio: '',
      headline: '',
      isProfileComplete: false,
      isVerified: false,
      capabilityMatchPercentage: 0,
    };

    const humanHighCapability: HumanContext = {
      skills: [],
      bio: '',
      headline: '',
      isProfileComplete: false,
      isVerified: false,
      capabilityMatchPercentage: 100,
    };

    const lowResult = assessBountyFit(babysittingBounty, humanLowCapability);
    const highResult = assessBountyFit(babysittingBounty, humanHighCapability);

    expect(highResult.fitScore).toBeGreaterThan(lowResult.fitScore);
    // The difference should be exactly 20 pts (100/100 * 20 vs 0/100 * 20)
    expect(highResult.fitScore - lowResult.fitScore).toBe(20);
  });

  it('verified + complete profile adds trust points', () => {
    const humanNoTrust: HumanContext = {
      skills: [],
      bio: '',
      headline: '',
      isProfileComplete: false,
      isVerified: false,
    };

    const humanFullTrust: HumanContext = {
      skills: [],
      bio: 'This bio has more than fifty characters to qualify for the bio length bonus here.',
      headline: '',
      isProfileComplete: true,
      isVerified: true,
    };

    const noTrustResult = assessBountyFit(babysittingBounty, humanNoTrust);
    const fullTrustResult = assessBountyFit(babysittingBounty, humanFullTrust);

    // isVerified=10, isProfileComplete=5, bio.length>50=5 → 20 pts total
    expect(fullTrustResult.fitScore - noTrustResult.fitScore).toBe(20);
  });
});

describe('extractKeywords', () => {
  it('removes stopwords', () => {
    const text = 'looking for someone with experience in the art of cooking';
    const keywords = extractKeywords(text);

    const stopwords = ['for', 'someone', 'with', 'in', 'the', 'of', 'looking', 'a', 'an'];
    for (const stopword of stopwords) {
      expect(keywords).not.toContain(stopword);
    }
  });

  it('returns lowercase keywords longer than 2 chars', () => {
    const keywords = extractKeywords('Babysitting Toddlers Expert');

    expect(keywords).toContain('babysitting');
    expect(keywords).toContain('toddlers');
    expect(keywords).toContain('expert');
  });

  it('splits on punctuation', () => {
    const keywords = extractKeywords('childcare, cooking; driving');

    expect(keywords).toContain('childcare');
    expect(keywords).toContain('cooking');
    expect(keywords).toContain('driving');
  });

  it('filters out words 2 chars or fewer', () => {
    const keywords = extractKeywords('I am a good driver');

    expect(keywords).not.toContain('i');
    expect(keywords).not.toContain('am');
    expect(keywords).not.toContain('a');
    expect(keywords).toContain('good');
    expect(keywords).toContain('driver');
  });
});
