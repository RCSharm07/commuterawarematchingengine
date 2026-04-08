// CAME — Bounty-Fit Assessor
// Scores how well a human's background fits a specific bounty's requirements.

export interface BountyContext {
  skill: string;
  title: string;
  description: string;
  city: string;
  country: string;
  budget: number;
}

export interface HumanContext {
  skills: string[];
  bio: string;
  headline: string;
  isProfileComplete: boolean;
  isVerified: boolean;
  capabilityMatchPercentage?: number;
}

export type FitLevel = 'strong' | 'partial' | 'weak';

export interface FitSignal {
  signal: string;
  weight: number;
  matched: boolean;
}

export interface BountyFitResult {
  fitScore: number;        // 0-100
  fitLevel: FitLevel;      // strong (70+), partial (30-69), weak (<30)
  matchedSignals: FitSignal[];
  reasoning: string;
}

const STOPWORDS = new Set([
  'a', 'an', 'the', 'in', 'on', 'at', 'for', 'to', 'of',
  'and', 'or', 'is', 'are', 'was', 'with', 'need', 'needed',
  'someone', 'looking',
]);

export function extractKeywords(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[\s,;.!?:()\-\/]+/)
    .filter((word) => word.length > 2 && !STOPWORDS.has(word));
}

function buildBountyKeywords(bounty: BountyContext): string[] {
  const combined = `${bounty.skill} ${bounty.title} ${bounty.description}`;
  return extractKeywords(combined);
}

function scoreSkillOverlap(bountyKeywords: string[], human: HumanContext, bountySkill: string): FitSignal {
  const bountySkillLower = bountySkill.toLowerCase().trim();
  const humanSkillKeywords = human.skills.flatMap((s) => extractKeywords(s));
  const keywordMatchCount = humanSkillKeywords.filter((kw) => bountyKeywords.includes(kw)).length;

  // Exact skill name match bonus: if the human has the exact searched skill listed
  const hasExactSkill = human.skills.some((s) => {
    const sl = s.toLowerCase().trim();
    return sl === bountySkillLower || sl.includes(bountySkillLower) || bountySkillLower.includes(sl);
  });

  // Exact match gets 25 points immediately, keyword matches add on top
  const exactBonus = hasExactSkill ? 25 : 0;
  const keywordPts = Math.min(keywordMatchCount * 13, 20);
  const pts = Math.min(exactBonus + keywordPts, 45); // raised cap to 45

  return {
    signal: hasExactSkill
      ? `Exact skill match "${bountySkillLower}" + ${keywordMatchCount} keyword${keywordMatchCount !== 1 ? 's' : ''}`
      : `Direct skill overlap (${keywordMatchCount} matching keyword${keywordMatchCount !== 1 ? 's' : ''})`,
    weight: pts,
    matched: pts > 0,
  };
}

function scoreBioHeadline(bountyKeywords: string[], human: HumanContext): FitSignal {
  const bioHeadlineKeywords = extractKeywords(`${human.bio} ${human.headline}`);
  const matchCount = bioHeadlineKeywords.filter((kw) => bountyKeywords.includes(kw)).length;
  const pts = Math.min(matchCount * 8, 25);

  return {
    signal: `Bio/headline relevance (${matchCount} matching keyword${matchCount !== 1 ? 's' : ''})`,
    weight: pts,
    matched: pts > 0,
  };
}

function scoreCapabilityMatch(human: HumanContext): FitSignal {
  if (human.capabilityMatchPercentage === undefined) {
    return { signal: 'Capability match (not provided)', weight: 0, matched: false };
  }

  const pts = Math.round((human.capabilityMatchPercentage / 100) * 20);
  return {
    signal: `Capability match integration (${human.capabilityMatchPercentage}%)`,
    weight: pts,
    matched: pts > 0,
  };
}

function scoreTrustSignals(human: HumanContext): FitSignal[] {
  return [
    {
      signal: 'Identity verified',
      weight: 10,
      matched: human.isVerified,
    },
    {
      signal: 'Profile complete',
      weight: 5,
      matched: human.isProfileComplete,
    },
    {
      signal: 'Descriptive bio (50+ chars)',
      weight: 5,
      matched: human.bio.length > 50,
    },
  ];
}

function deriveFitLevel(score: number): FitLevel {
  if (score >= 70) return 'strong';
  if (score >= 30) return 'partial';
  return 'weak';
}

function buildReasoning(
  signals: FitSignal[],
  fitLevel: FitLevel,
  fitScore: number
): string {
  const earned = signals.filter((s) => s.matched);
  const topSignals = earned
    .map((s) => s.signal.toLowerCase())
    .slice(0, 3)
    .join(', ');

  const levelDesc =
    fitLevel === 'strong'
      ? 'a strong fit'
      : fitLevel === 'partial'
        ? 'a partial fit'
        : 'a weak fit';

  if (earned.length === 0) {
    return `Score ${fitScore}/100 — ${levelDesc}. No matching signals found between this human's profile and the bounty requirements.`;
  }

  return `Score ${fitScore}/100 — ${levelDesc}. Matched on: ${topSignals}.`;
}

export function assessBountyFit(
  bounty: BountyContext,
  human: HumanContext
): BountyFitResult {
  const bountyKeywords = buildBountyKeywords(bounty);

  const skillSignal = scoreSkillOverlap(bountyKeywords, human, bounty.skill);
  const bioSignal = scoreBioHeadline(bountyKeywords, human);
  const capabilitySignal = scoreCapabilityMatch(human);
  const trustSignals = scoreTrustSignals(human);

  const allSignals: FitSignal[] = [
    skillSignal,
    bioSignal,
    capabilitySignal,
    ...trustSignals,
  ];

  const fitScore = Math.min(
    allSignals.reduce((sum, s) => sum + (s.matched ? s.weight : 0), 0),
    100
  );

  const fitLevel = deriveFitLevel(fitScore);
  const reasoning = buildReasoning(allSignals, fitLevel, fitScore);

  return { fitScore, fitLevel, matchedSignals: allSignals, reasoning };
}
