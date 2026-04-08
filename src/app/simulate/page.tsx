'use client';

import React, { useState, useCallback, useRef, useEffect } from 'react';
import { extractSignals, verifyCommuter } from '@/lib/came/commuterVerification';
import { determineStrategy, type HireStrategy } from '@/lib/came/agentHire';
import { scoreCapabilityMatch, type TaskDecomposition, type CapabilityScore } from '@/lib/came/capabilityMatch';
import { parseLocationInput } from '@/lib/came/feasibility';
import { assessBountyFit } from '@/lib/came/bountyFitAssessor';
import { scoreProximity, computeProximityWeightedScore, type ProximityScore } from '@/lib/came/proximityRanker';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface RawHuman {
  id: string;
  name: string;
  headline?: string;
  bio?: string;
  skills: string[];
  location: { city: string; state: string; country: string; isRemoteAvailable?: boolean };
  hourlyRate: number;
  currency: string;
  isAvailable: boolean;
  isVerified: boolean;
  isProfileComplete?: boolean;
  phoneVerified?: boolean;
  totalBookings: number;
  rating: number;
  reviewCount: number;
  profileViews?: number;
  avatarUrl?: string;
  photoUrls?: string[];
  socialLinks?: Record<string, string>;
  availability?: Record<string, unknown[]>;
  createdAt?: string;
  profileUrl: string;
}

interface EnrichedHuman extends RawHuman {
  tier: 'verified' | 'established' | 'new';
  score: number;
  badges: string[];
  commuteConfidence: 'high' | 'medium' | 'low';
  hireStrategy: HireStrategy;
  estimatedCommute?: number;
  isNearby: boolean;
  capabilityScore?: CapabilityScore;
  isCapabilityMatch?: boolean;
  proximity?: ProximityScore;
  proximityWeightedScore?: number;
  bountyFit?: {
    fitScore: number;
    fitLevel: 'strong' | 'partial' | 'weak';
    reasoning: string;
    matchedSignals: Array<{ signal: string; weight: number }>;
  };
}

type PipelineStage = 'idle' | 'searching' | 'empty' | 'expanding' | 'verifying' | 'planning' | 'results' | 'hiring' | 'capability';

// ---------------------------------------------------------------------------
// Enrich
// ---------------------------------------------------------------------------

function enrichHuman(raw: RawHuman, isNearby: boolean, commute?: number, searchCity?: string, searchState?: string, searchCountry?: string): EnrichedHuman {
  const signals = extractSignals(raw as unknown as Record<string, unknown>, commute ?? 0, 120);
  const v = verifyCommuter(signals);
  const proximity = searchCity
    ? scoreProximity(raw.location.city, raw.location.state, raw.location.country, searchCity, searchState ?? '', searchCountry ?? 'US')
    : undefined;
  return {
    ...raw,
    tier: v.tier,
    score: v.score,
    badges: v.badges,
    commuteConfidence: v.commuteConfidence,
    hireStrategy: determineStrategy(v),
    estimatedCommute: commute,
    isNearby,
    proximity,
  };
}

// ---------------------------------------------------------------------------
// Components — RentAHuman-faithful design
// ---------------------------------------------------------------------------

function Nav() {
  return (
    <nav className="border-b border-zinc-800 bg-zinc-950 px-6 py-3">
      <div className="mx-auto max-w-6xl flex items-center justify-between">
        <div className="flex items-center gap-6">
          <span className="font-mono text-sm font-bold text-white tracking-tight">rentahuman.ai</span>
          <div className="hidden sm:flex items-center gap-5 text-xs text-zinc-500 font-mono">
            <span className="hover:text-white cursor-pointer transition-colors">humans</span>
            <span className="hover:text-white cursor-pointer transition-colors">services</span>
            <span className="hover:text-white cursor-pointer transition-colors">bounties</span>
            <span className="hover:text-white cursor-pointer transition-colors">request a human</span>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs text-zinc-500 font-mono">login</span>
          <button className="rounded border border-orange-500 px-3 py-1 text-xs font-mono text-orange-500 hover:bg-orange-500 hover:text-black transition-colors">
            sign up
          </button>
        </div>
      </div>
    </nav>
  );
}

function CameBanner({ stage }: { stage: PipelineStage }) {
  if (stage === 'idle') return null;
  const messages: Record<PipelineStage, string> = {
    idle: '', searching: 'searching local city...',
    empty: 'no local results — activating CAME',
    expanding: 'expanding to nearby cities...',
    capability: 'capability matching — decomposing task...',
    verifying: 'running commuter verification...',
    planning: 'building agent hire plan...',
    results: 'came results ready',
    hiring: 'agent executing hire plan...',
  };
  const colors: Record<PipelineStage, string> = {
    idle: '', searching: 'border-yellow-800/50 bg-yellow-950/30 text-yellow-500',
    empty: 'border-red-800/50 bg-red-950/30 text-red-400',
    expanding: 'border-blue-800/50 bg-blue-950/30 text-blue-400',
    capability: 'border-violet-800/50 bg-violet-950/30 text-violet-400',
    verifying: 'border-purple-800/50 bg-purple-950/30 text-purple-400',
    planning: 'border-cyan-800/50 bg-cyan-950/30 text-cyan-400',
    results: 'border-green-800/50 bg-green-950/30 text-green-400',
    hiring: 'border-orange-800/50 bg-orange-950/30 text-orange-400',
  };
  return (
    <div className={`mx-auto max-w-6xl px-6 mt-3`}>
      <div className={`rounded border px-4 py-2 font-mono text-xs flex items-center gap-2 ${colors[stage]}`}>
        {stage !== 'results' && stage !== 'idle' && (
          <div className="h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent" />
        )}
        <span>came: {messages[stage]}</span>
      </div>
    </div>
  );
}

function HumanCard({ human, searchCity }: { human: EnrichedHuman; searchCity: string }) {
  const stratColors: Record<HireStrategy, string> = {
    auto_hire: 'text-green-400 bg-green-950/50 border-green-800',
    conversation_first: 'text-blue-400 bg-blue-950/50 border-blue-800',
    notify_only: 'text-zinc-500 bg-zinc-900 border-zinc-800',
  };
  const stratLabels: Record<HireStrategy, string> = {
    auto_hire: 'auto-hire', conversation_first: 'conversation first', notify_only: 'notify only',
  };
  const tierColors: Record<string, string> = {
    verified: 'text-green-400 border-green-700',
    established: 'text-blue-400 border-blue-700',
    new: 'text-zinc-500 border-zinc-700',
  };
  const confLabels: Record<string, string> = {
    high: 'likely to commute', medium: 'may commute', low: 'near limit',
  };
  const confColors: Record<string, string> = {
    high: 'text-green-500', medium: 'text-yellow-500', low: 'text-orange-500',
  };

  return (
    <div className="rounded-lg border border-zinc-800 bg-zinc-900/80 p-4 hover:border-zinc-700 transition-all group">
      {/* Row 1: Name + verification + rate */}
      <div className="flex items-start justify-between">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-mono text-sm font-semibold text-white">{human.name}</span>
            {human.isVerified && (
              <span className="rounded border border-orange-700 bg-orange-950/40 px-1.5 py-0.5 font-mono text-[10px] text-orange-400">verified</span>
            )}
            <span className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${tierColors[human.tier]}`}>
              {human.tier === 'verified' ? 'verified commuter' : human.tier}
            </span>
          </div>
          {human.headline && (
            <p className="text-xs text-zinc-500 mt-0.5 font-mono truncate">{human.headline}</p>
          )}
        </div>
        <div className="text-right ml-3">
          <span className="font-mono text-sm text-orange-400 font-bold">${human.hourlyRate}<span className="text-zinc-600 text-xs">/hr</span></span>
        </div>
      </div>

      {/* Row 2: Location + commute */}
      <div className="mt-1.5 flex items-center gap-2 font-mono text-xs">
        <span className="text-zinc-500">{human.location.city}, {human.location.state}</span>
        {human.proximity && human.proximity.tier !== 'same_city' && (
          <>
            <span className="text-zinc-700">|</span>
            <span className={`${
              human.proximity.tier === 'nearby' ? 'text-green-400' :
              human.proximity.tier === 'same_state' ? 'text-blue-400' :
              human.proximity.tier === 'same_country' ? 'text-orange-400' :
              'text-red-400'
            }`}>
              {human.proximity.label}
            </span>
          </>
        )}
        {human.isAvailable && (
          <>
            <span className="text-zinc-700">|</span>
            <span className="text-green-500 flex items-center gap-1">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-green-500 animate-pulse" />
              available
            </span>
          </>
        )}
      </div>

      {/* Row 3: Skills */}
      <div className="mt-2.5 flex flex-wrap gap-1">
        {human.skills.slice(0, 6).map(skill => (
          <span key={skill} className="rounded bg-zinc-800 px-2 py-0.5 font-mono text-[10px] text-zinc-400">
            {skill}
          </span>
        ))}
        {human.skills.length > 6 && (
          <span className="font-mono text-[10px] text-zinc-600">+{human.skills.length - 6}</span>
        )}
      </div>

      {/* Row 3.5: Capability match indicator */}
      {human.isCapabilityMatch && human.capabilityScore && (
        <div className="mt-2 rounded border border-violet-900/50 bg-violet-950/20 px-3 py-2">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] text-violet-400">
              capability match: {human.capabilityScore.label} ({human.capabilityScore.percentage}%)
            </span>
          </div>
          {human.capabilityScore.matchedSkills.length > 0 && (
            <div className="mt-1 flex flex-wrap gap-1">
              {human.capabilityScore.matchedSkills.map(s => (
                <span key={s} className="rounded bg-violet-900/40 px-1.5 py-0.5 font-mono text-[9px] text-violet-300 border border-violet-800/50">
                  {s}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Bounty fit assessment */}
      {human.bountyFit && (
        <div className={`mt-2 rounded border px-3 py-2 ${
          human.bountyFit.fitLevel === 'strong' ? 'border-green-900/50 bg-green-950/20' :
          human.bountyFit.fitLevel === 'partial' ? 'border-yellow-900/50 bg-yellow-950/20' :
          'border-red-900/50 bg-red-950/20'
        }`}>
          <div className="flex items-center justify-between">
            <span className={`font-mono text-[10px] ${
              human.bountyFit.fitLevel === 'strong' ? 'text-green-400' :
              human.bountyFit.fitLevel === 'partial' ? 'text-yellow-400' :
              'text-red-400'
            }`}>
              bounty fit: {human.bountyFit.fitLevel} ({human.bountyFit.fitScore}/100)
            </span>
          </div>
          <p className="font-mono text-[9px] text-zinc-500 mt-1">{human.bountyFit.reasoning}</p>
          {human.bountyFit.matchedSignals.length > 0 && (
            <div className="mt-1 flex flex-wrap gap-1">
              {human.bountyFit.matchedSignals.map((s, i) => (
                <span key={i} className={`rounded px-1.5 py-0.5 font-mono text-[9px] border ${
                  human.bountyFit!.fitLevel === 'strong' ? 'bg-green-900/30 text-green-300 border-green-800/50' :
                  human.bountyFit!.fitLevel === 'partial' ? 'bg-yellow-900/30 text-yellow-300 border-yellow-800/50' :
                  'bg-red-900/30 text-red-300 border-red-800/50'
                }`}>
                  {s.signal} (+{s.weight})
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Row 4: CAME intelligence bar */}
      <div className="mt-3 border-t border-zinc-800 pt-3">
        <div className="flex items-center gap-3">
          {/* Proximity-weighted composite score */}
          <div className="flex items-center gap-2 flex-1">
            <span className="font-mono text-[10px] text-zinc-600 w-5">{human.proximityWeightedScore ?? human.score}</span>
            <div className="h-1.5 flex-1 rounded-full bg-zinc-800 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-700 ${
                  (human.proximityWeightedScore ?? human.score) >= 50 ? 'bg-green-500' :
                  (human.proximityWeightedScore ?? human.score) >= 25 ? 'bg-blue-500' : 'bg-zinc-600'
                }`}
                style={{ width: `${human.proximityWeightedScore ?? human.score}%` }}
              />
            </div>
            <span className="font-mono text-[10px] text-zinc-700">/100</span>
          </div>
          {/* Commute confidence */}
          <span className={`font-mono text-[10px] ${confColors[human.commuteConfidence]}`}>
            {confLabels[human.commuteConfidence]}
          </span>
          {/* Strategy pill */}
          <span className={`rounded border px-2 py-0.5 font-mono text-[10px] ${stratColors[human.hireStrategy]}`}>
            {stratLabels[human.hireStrategy]}
          </span>
        </div>

        {/* Badges */}
        {human.badges.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-2">
            {human.badges.map(b => (
              <span key={b} className="rounded bg-zinc-800/80 border border-zinc-750 px-1.5 py-0.5 font-mono text-[9px] text-zinc-500">
                {b}
              </span>
            ))}
          </div>
        )}

        {/* Stats */}
        <div className="mt-2 flex items-center gap-3 font-mono text-[10px] text-zinc-600">
          {(human.profileViews ?? 0) > 0 && <span>{human.profileViews?.toLocaleString()} views</span>}
          {human.totalBookings > 0 && <span>{human.totalBookings} bookings</span>}
          {human.reviewCount > 0 && <span>{human.rating}/5 ({human.reviewCount})</span>}
        </div>
      </div>
    </div>
  );
}

function AgentHirePanel({ humans, searchCity, skill, stage }: {
  humans: EnrichedHuman[]; searchCity: string; skill: string; stage: PipelineStage;
}) {
  if (stage !== 'hiring' && stage !== 'results') return null;
  const top = humans[0];
  if (!top) return null;

  const stratDesc: Record<HireStrategy, string[]> = {
    auto_hire: [
      `rent_human(humanId: "${top.id}", price: $${top.hourlyRate * 3})`,
      'stripe escrow created automatically',
      `${top.name} hired — zero intervention from poster`,
    ],
    conversation_first: [
      `start_conversation(humanId: "${top.id}")`,
      `"Hi ${top.name}, there's a ${skill} bounty in ${searchCity}, ~${top.estimatedCommute ?? '?'} min from you..."`,
      'awaiting confirmation, then create_personal_bounty',
    ],
    notify_only: [
      `email → ${top.name}: "Bounty near you: ${skill} in ${searchCity}"`,
      'human applies if interested',
    ],
  };

  return (
    <div className="mt-4 rounded-lg border border-orange-900/50 bg-orange-950/20 p-4 font-mono">
      <div className="flex items-center gap-2 mb-3">
        <span className="text-orange-400 text-xs font-bold">came agent</span>
        <span className="text-zinc-600 text-[10px]">autonomous hire pipeline</span>
      </div>
      <div className="space-y-1">
        {stratDesc[top.hireStrategy].map((line, i) => (
          <div key={i} className="text-[11px] text-zinc-400">
            <span className="text-orange-500 mr-1">{i === 0 ? '>' : ' '}</span>
            {line}
          </div>
        ))}
      </div>
      {humans.length > 1 && (
        <div className="mt-3 pt-2 border-t border-zinc-800 text-[10px] text-zinc-600">
          +{humans.length - 1} more candidate{humans.length > 2 ? 's' : ''} queued for notification
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default function SimulatePage() {
  const [skill, setSkill] = useState('');
  const [city, setCity] = useState('');
  const [country, setCountry] = useState('US');
  const [maxRate, setMaxRate] = useState('100');
  const [stage, setStage] = useState<PipelineStage>('idle');
  const [results, setResults] = useState<EnrichedHuman[]>([]);
  const [expanded, setExpanded] = useState(false);
  const [feasibilityMsg, setFeasibilityMsg] = useState<{ reason: string; suggestion?: string } | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const logRef = useRef<HTMLDivElement>(null);

  const addLog = useCallback((msg: string) => {
    setLog(prev => {
      const next = [...prev, msg];
      setTimeout(() => logRef.current?.scrollTo(0, logRef.current.scrollHeight), 30);
      return next;
    });
  }, []);

  const runSearch = useCallback(async () => {
    if (!skill.trim() || !city.trim()) return;

    setResults([]);
    setExpanded(false);
    setFeasibilityMsg(null);
    setLog([]);
    setStage('searching');

    addLog(`search: skill="${skill}" city="${city}" country="${country}"`);

    await delay(600);

    // Local search — city field may include country (e.g., "Almaty, Kazakhstan")
    const params = new URLSearchParams({ skill, city, country });
    const res = await fetch(`/api/came/search?${params}`);
    const data = await res.json();

    // Log feasibility assessment
    const feasibility = data.feasibility as { feasible: boolean; reason: string; suggestion?: string; searchStrategy: string } | undefined;
    const resolvedCountry = (data.country as string) ?? country;
    if (feasibility) {
      addLog(`country: ${resolvedCountry}`);
      addLog(`feasibility: ${feasibility.reason}`);
      if (feasibility.suggestion) addLog(`  → ${feasibility.suggestion}`);
      addLog(`strategy: ${feasibility.searchStrategy}`);
    }

    const local: RawHuman[] = data.local ?? [];
    const isExpanded = data.expanded === true;
    addLog(`results: ${local.length} human${local.length !== 1 ? 's' : ''} (${isExpanded ? 'merged: local + nearby + capability' : 'local only'})`);

    if (local.length > 0) {
      addLog('enriching with proximity + commuter verification + bounty fit...');
      setStage('verifying');
      await delay(500);

      const enriched = local.map(h => {
        const base = enrichHuman(h, false, undefined, city, '', country);
        const bountyContext = { skill, title: skill, description: skill, city, country, budget: Number(maxRate) || 100 };
        const humanContext = {
          skills: h.skills,
          bio: h.bio ?? '',
          headline: h.headline ?? '',
          isProfileComplete: h.isProfileComplete ?? false,
          isVerified: h.isVerified ?? false,
          capabilityMatchPercentage: undefined,
        };
        const fit = assessBountyFit(bountyContext, humanContext);
        const matchedSignals = fit.matchedSignals.filter(s => s.matched).map(s => ({ signal: s.signal, weight: s.weight }));
        return { ...base, bountyFit: { fitScore: fit.fitScore, fitLevel: fit.fitLevel, reasoning: fit.reasoning, matchedSignals } };
      });
      // Sort by proximity-weighted composite score
      enriched.forEach(h => {
        h.proximityWeightedScore = computeProximityWeightedScore(
          h.proximity?.score ?? 10, h.bountyFit?.fitScore ?? 0, h.score
        );
      });
      enriched.sort((a, b) => (b.proximityWeightedScore ?? 0) - (a.proximityWeightedScore ?? 0));

      enriched.forEach(h => {
        const proxLabel = h.proximity ? `${h.proximity.tier}(${h.proximity.score})` : '?';
        addLog(`  ${h.name} (${h.location.city}, ${h.location.state})`);
        addLog(`    → proximity: ${proxLabel} | fit: ${h.bountyFit?.fitScore ?? 0} | commuter: ${h.score} | composite: ${h.proximityWeightedScore}`);
        addLog(`    → ${h.hireStrategy}`);
        addLog(`    → ${h.bountyFit?.reasoning}`);
      });
      setExpanded(isExpanded);
      setResults(enriched);
      setStage('results');
      addLog('sorted by proximity-weighted composite');
      addLog('done');
      return;
    }

    // CAME expansion
    setStage('empty');
    addLog(`0 results in ${city} — came activated`);
    await delay(700);

    setStage('expanding');
    addLog(`expanding to nearby cities...`);
    await delay(500);

    const nearby: RawHuman[] = data.nearby ?? [];
    addLog(`nearby: ${nearby.length} candidate${nearby.length !== 1 ? 's' : ''} found`);

    if (nearby.length === 0) {
      // Tier 3: Capability matching
      addLog('no exact skill matches found anywhere');
      await delay(500);

      setStage('capability');
      addLog('');
      addLog('🧠 CAME capability matching activated');
      addLog(`   decomposing "${skill}" into component capabilities...`);
      await delay(700);

      const capHumans: RawHuman[] = data.capability ?? [];
      const decomposition = data.decomposition as TaskDecomposition | null;

      if (decomposition) {
        addLog(`   capabilities: ${decomposition.inferredCapabilities.join(' + ')}`);
        addLog(`   search terms: ${decomposition.searchTerms.join(', ')}`);
        addLog(`   confidence: ${decomposition.confidence}`);
        addLog(`   ${decomposition.reasoning}`);
      }

      await delay(500);
      addLog(`   found ${capHumans.length} humans with matching capabilities`);

      if (capHumans.length === 0) {
        if (feasibility && !feasibility.feasible) {
          setFeasibilityMsg({ reason: feasibility.reason, suggestion: feasibility.suggestion });
          addLog(`⚠️  ${feasibility.reason}`);
          if (feasibility.suggestion) addLog(`   ${feasibility.suggestion}`);
        }
        setStage('results');
        setExpanded(true);
        addLog('no capability matches found');
        return;
      }

      setStage('verifying');
      addLog('');
      addLog('running commuter verification + capability scoring...');
      await delay(600);

      const enriched = capHumans.map(h => {
        // No fake commute times — we don't know the real distance
        const base = enrichHuman(h, true, undefined, city, '', country);
        const capScore = decomposition
          ? scoreCapabilityMatch(h.skills, decomposition)
          : undefined;
        const bountyContext = { skill, title: skill, description: skill, city, country, budget: Number(maxRate) || 100 };
        const humanContext = {
          skills: h.skills,
          bio: h.bio ?? '',
          headline: h.headline ?? '',
          isProfileComplete: h.isProfileComplete ?? false,
          isVerified: h.isVerified ?? false,
          capabilityMatchPercentage: capScore?.percentage,
        };
        const fit = assessBountyFit(bountyContext, humanContext);
        const matchedSignals = fit.matchedSignals.filter(s => s.matched).map(s => ({ signal: s.signal, weight: s.weight }));
        return { ...base, capabilityScore: capScore, isCapabilityMatch: true, bountyFit: { fitScore: fit.fitScore, fitLevel: fit.fitLevel, reasoning: fit.reasoning, matchedSignals } };
      });

      // Sort by proximity-weighted composite score
      enriched.forEach(h => {
        h.proximityWeightedScore = computeProximityWeightedScore(
          h.proximity?.score ?? 10, h.bountyFit?.fitScore ?? 0, h.score
        );
      });
      enriched.sort((a, b) => (b.proximityWeightedScore ?? 0) - (a.proximityWeightedScore ?? 0));

      enriched.forEach(h => {
        const cap = h.capabilityScore;
        addLog(`  ${h.name} (${h.location.city}, ${h.location.state})`);
        addLog(`    → ${cap?.label ?? 'unknown'} (${cap?.percentage ?? 0}%) | matched: ${cap?.matchedSkills.join(', ') ?? 'none'}`);
        addLog(`    → ${h.tier} ${h.score}/100 → ${h.hireStrategy}`);
        addLog(`    → bounty fit: ${h.bountyFit?.fitLevel} (${h.bountyFit?.fitScore}/100)`);
        addLog(`    → ${h.bountyFit?.reasoning}`);
      });

      setStage('planning');
      addLog('');
      addLog('building agent hire plan from capability matches...');
      await delay(500);

      setExpanded(true);
      setResults(enriched);
      setStage('results');
      addLog('came capability matching complete');
      return;
    }

    setStage('verifying');
    addLog('running commuter verification...');
    await delay(600);

    const enriched = nearby.map(h => {
      // No fake commute — only show real times from nearbyCities lookup
      const base = enrichHuman(h, true, undefined);
      const bountyContext = { skill, title: skill, description: skill, city, country, budget: Number(maxRate) || 100 };
      const humanContext = {
        skills: h.skills,
        bio: h.bio ?? '',
        headline: h.headline ?? '',
        isProfileComplete: h.isProfileComplete ?? false,
        isVerified: h.isVerified ?? false,
        capabilityMatchPercentage: undefined,
      };
      const fit = assessBountyFit(bountyContext, humanContext);
      const matchedSignals = fit.matchedSignals.filter(s => s.matched).map(s => ({ signal: s.signal, weight: s.weight }));
      return { ...base, bountyFit: { fitScore: fit.fitScore, fitLevel: fit.fitLevel, reasoning: fit.reasoning, matchedSignals } };
    });
    enriched.forEach(h => {
      h.proximityWeightedScore = computeProximityWeightedScore(
        h.proximity?.score ?? 10, h.bountyFit?.fitScore ?? 0, h.score
      );
    });
    enriched.sort((a, b) => (b.proximityWeightedScore ?? 0) - (a.proximityWeightedScore ?? 0));

    enriched.forEach(h => {
      addLog(`  ${h.name} (${h.location.city}): ${h.tier} ${h.score}/100 → ${h.hireStrategy}`);
      addLog(`    → bounty fit: ${h.bountyFit?.fitLevel} (${h.bountyFit?.fitScore}/100)`);
      addLog(`    → ${h.bountyFit?.reasoning}`);
    });

    setStage('planning');
    addLog('building agent hire plan...');
    await delay(500);

    const auto = enriched.filter(h => h.hireStrategy === 'auto_hire').length;
    const convo = enriched.filter(h => h.hireStrategy === 'conversation_first').length;
    const notify = enriched.filter(h => h.hireStrategy === 'notify_only').length;
    addLog(`plan: ${auto} auto-hire, ${convo} conversation, ${notify} notify`);

    setExpanded(true);
    setResults(enriched);
    setStage('hiring');

    await delay(800);
    const top = enriched[0];
    if (top) {
      if (top.hireStrategy === 'auto_hire') {
        addLog(`> rent_human("${top.id}") — hiring ${top.name}`);
      } else if (top.hireStrategy === 'conversation_first') {
        addLog(`> start_conversation("${top.id}") — messaging ${top.name}`);
      } else {
        addLog(`> email → ${top.name}`);
      }
    }

    await delay(500);
    setStage('results');
    addLog('came pipeline complete');
  }, [skill, city, country, addLog]);

  // Auto-scroll log
  useEffect(() => {
    logRef.current?.scrollTo(0, logRef.current.scrollHeight);
  }, [log]);

  return (
    <div className="min-h-screen bg-zinc-950 text-white">
      <Nav />
      <CameBanner stage={stage} />

      <div className="mx-auto max-w-6xl px-6 py-6">
        {/* Page header — matches RentAHuman */}
        <h1 className="font-mono text-xl font-bold text-white">browse humans</h1>
        <p className="font-mono text-xs text-zinc-500 mt-1">find meatspace workers for your agent — powered by came</p>

        {/* Search bar — matches RentAHuman's layout */}
        <div className="mt-4 rounded-lg border border-zinc-800 bg-zinc-900 p-4">
          <div className="grid grid-cols-12 gap-3">
            <div className="col-span-4">
              <label className="block font-mono text-[10px] text-zinc-500 mb-1">skill</label>
              <input
                value={skill}
                onChange={e => setSkill(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && runSearch()}
                placeholder="package pickup..."
                className="w-full rounded bg-zinc-950 border border-zinc-800 px-3 py-2 font-mono text-sm text-white placeholder-zinc-600 focus:border-orange-600 focus:outline-none"
              />
            </div>
            <div className="col-span-3">
              <label className="block font-mono text-[10px] text-zinc-500 mb-1">city</label>
              <input
                value={city}
                onChange={e => {
                  setCity(e.target.value);
                  const parsed = parseLocationInput(e.target.value);
                  if (parsed.inferredCountry) setCountry(parsed.inferredCountry);
                }}
                onKeyDown={e => e.key === 'Enter' && runSearch()}
                placeholder="San Francisco, NYC..."
                className="w-full rounded bg-zinc-950 border border-zinc-800 px-3 py-2 font-mono text-sm text-white placeholder-zinc-600 focus:border-orange-600 focus:outline-none"
              />
            </div>
            <div className="col-span-2">
              <label className="block font-mono text-[10px] text-zinc-500 mb-1">country {country !== 'US' && <span className="text-orange-400">(auto)</span>}</label>
              <input
                value={country}
                onChange={e => setCountry(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && runSearch()}
                placeholder="USA, Japan..."
                className={`w-full rounded bg-zinc-950 border px-3 py-2 font-mono text-sm text-white placeholder-zinc-600 focus:border-orange-600 focus:outline-none ${country !== 'US' ? 'border-orange-600' : 'border-zinc-800'}`}
              />
            </div>
            <div className="col-span-1">
              <label className="block font-mono text-[10px] text-zinc-500 mb-1">max $/hr</label>
              <input
                value={maxRate}
                onChange={e => setMaxRate(e.target.value)}
                placeholder="100"
                className="w-full rounded bg-zinc-950 border border-zinc-800 px-3 py-2 font-mono text-sm text-white placeholder-zinc-600 focus:border-orange-600 focus:outline-none"
              />
            </div>
            <div className="col-span-2 flex items-end">
              <button
                onClick={runSearch}
                disabled={stage === 'searching' || stage === 'expanding' || stage === 'verifying'}
                className="w-full rounded bg-orange-500 px-4 py-2 font-mono text-sm font-bold text-black hover:bg-orange-400 disabled:bg-zinc-700 disabled:text-zinc-500 transition-colors"
              >
                {stage !== 'idle' && stage !== 'results' ? 'searching...' : 'search'}
              </button>
            </div>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-3 gap-6">
          {/* Results column */}
          <div className="col-span-2">
            {/* Expanded notice */}
            {expanded && results.length > 0 && results[0]?.isCapabilityMatch && (
              <div className="mb-3 rounded border border-violet-900/50 bg-violet-950/20 px-4 py-2 font-mono text-xs text-violet-400">
                no exact &quot;{skill}&quot; match — showing humans with matching capabilities who can fulfill this task
              </div>
            )}
            {expanded && results.length > 0 && !results[0]?.isCapabilityMatch && (
              <div className="mb-3 rounded border border-blue-900/50 bg-blue-950/20 px-4 py-2 font-mono text-xs text-blue-400">
                showing humans from nearby cities who can commute to {city}
              </div>
            )}

            {/* Results */}
            {results.length > 0 && (
              <div className="space-y-3">
                {results.map(h => (
                  <HumanCard key={h.id} human={h} searchCity={city} />
                ))}
              </div>
            )}

            {/* Empty state with feasibility */}
            {stage === 'results' && results.length === 0 && (
              <div className="rounded-lg border border-zinc-800 bg-zinc-900 p-10 text-center">
                <p className="font-mono text-sm text-zinc-400">no humans yet</p>
                {feasibilityMsg ? (
                  <>
                    <p className="font-mono text-xs text-orange-400 mt-2">{feasibilityMsg.reason}</p>
                    {feasibilityMsg.suggestion && (
                      <p className="font-mono text-xs text-zinc-500 mt-1">{feasibilityMsg.suggestion}</p>
                    )}
                  </>
                ) : (
                  <p className="font-mono text-xs text-zinc-600 mt-1">came searched nearby cities — no commuter matches found</p>
                )}
                <div className="mt-4 flex items-center justify-center gap-3">
                  <button className="rounded bg-orange-500 px-4 py-2 font-mono text-xs font-bold text-black hover:bg-orange-400 transition-colors">
                    post a bounty
                  </button>
                  <a href="https://rentahuman.ai/become-rentable" target="_blank" rel="noopener noreferrer"
                    className="rounded border border-zinc-700 px-4 py-2 font-mono text-xs text-zinc-400 hover:text-white hover:border-zinc-500 transition-colors">
                    become rentable in {city}
                  </a>
                </div>
              </div>
            )}

            {/* Agent hire panel */}
            <AgentHirePanel humans={results} searchCity={city} skill={skill} stage={stage} />

            {/* Become rentable for sparse areas */}
            {results.length > 0 && results.length < 3 && (
              <div className="mt-3 rounded border border-dashed border-zinc-700 bg-zinc-900/50 p-4 text-center">
                <p className="font-mono text-xs text-zinc-500">{city} needs more humans with {skill} skills</p>
                <a href="https://rentahuman.ai/become-rentable" target="_blank" rel="noopener noreferrer"
                  className="mt-2 inline-block rounded bg-zinc-800 border border-zinc-700 px-3 py-1.5 font-mono text-[10px] text-orange-400 hover:bg-zinc-700 transition-colors">
                  become rentable →
                </a>
              </div>
            )}
          </div>

          {/* Pipeline log — right column */}
          <div className="col-span-1">
            <div className="sticky top-6">
              <div className="flex items-center justify-between mb-2">
                <span className="font-mono text-[10px] text-zinc-600 uppercase tracking-widest">came pipeline</span>
                {log.length > 0 && (
                  <button onClick={() => setLog([])} className="font-mono text-[10px] text-zinc-700 hover:text-zinc-400">clear</button>
                )}
              </div>
              <div
                ref={logRef}
                className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-3 h-[500px] overflow-y-auto font-mono text-[11px] leading-relaxed"
              >
                {log.length === 0 ? (
                  <span className="text-zinc-700">waiting for search...</span>
                ) : (
                  log.map((line, i) => (
                    <div key={i} className={`py-0.5 ${
                      line.startsWith('>') ? 'text-orange-400' :
                      line.startsWith('search:') || line.startsWith('local:') ? 'text-yellow-500' :
                      line.startsWith('came') || line.startsWith('expanding') ? 'text-blue-400' :
                      line.startsWith('plan:') ? 'text-cyan-400' :
                      line.startsWith('done') || line.startsWith('came pipeline') ? 'text-green-400' :
                      line.startsWith('0 results') ? 'text-red-400' :
                      line.startsWith('  ') ? 'text-zinc-500' :
                      'text-zinc-400'
                    }`}>
                      {line}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Footer — matches RentAHuman */}
      <footer className="mt-16 border-t border-zinc-800 bg-zinc-950 py-4 px-6">
        <div className="mx-auto max-w-6xl flex items-center justify-between font-mono text-[10px] text-zinc-600">
          <span>rentahuman.ai</span>
          <div className="flex gap-4">
            <span>humans</span><span>services</span><span>bounties</span><span>docs</span><span>api</span><span>mcp</span><span>blog</span><span>about</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}
