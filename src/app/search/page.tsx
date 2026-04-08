'use client';

import React, { useState, useCallback, useRef } from 'react';
import { extractSignals, verifyCommuter, type CommuterVerification } from '@/lib/came/commuterVerification';
import { determineStrategy, type HireStrategy } from '@/lib/came/agentHire';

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
  verification: CommuterVerification;
  hireStrategy: HireStrategy;
  isNearby: boolean;
  estimatedCommute?: number;
}

interface SearchState {
  skill: string;
  city: string;
  state: string;
  loading: boolean;
  results: EnrichedHuman[];
  searched: boolean;
  localCount: number;
  expanded: boolean;
}

interface BountyDraft {
  title: string;
  description: string;
  price: string;
  hours: string;
}

// ---------------------------------------------------------------------------
// Commuter intelligence
// ---------------------------------------------------------------------------

function enrichHuman(raw: RawHuman, isNearby: boolean, estimatedCommute?: number): EnrichedHuman {
  const signals = extractSignals(
    raw as unknown as Record<string, unknown>,
    estimatedCommute ?? 0,
    120 // assume 2hr max for scoring purposes
  );
  const verification = verifyCommuter(signals);
  const hireStrategy = determineStrategy(verification);

  return { ...raw, verification, hireStrategy, isNearby, estimatedCommute };
}

// ---------------------------------------------------------------------------
// UI helpers
// ---------------------------------------------------------------------------

const tierStyles: Record<string, string> = {
  verified: 'bg-green-900/50 text-green-400 border-green-700',
  established: 'bg-blue-900/50 text-blue-400 border-blue-700',
  new: 'bg-gray-800 text-gray-400 border-gray-700',
};

const strategyLabels: Record<HireStrategy, { label: string; color: string; desc: string }> = {
  auto_hire: { label: 'Auto-Hire', color: 'text-green-400', desc: 'Agent hires directly via rent_human' },
  conversation_first: { label: 'Conversation First', color: 'text-blue-400', desc: 'Agent confirms availability, then hires' },
  notify_only: { label: 'Notify Only', color: 'text-gray-500', desc: 'Email notification, human applies if interested' },
};

const confidenceColors: Record<string, string> = {
  high: 'text-green-500',
  medium: 'text-yellow-500',
  low: 'text-orange-500',
};

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default function SearchPage() {
  const [search, setSearch] = useState<SearchState>({
    skill: '', city: '', state: '', loading: false,
    results: [], searched: false, localCount: 0, expanded: false,
  });

  const [bounty, setBounty] = useState<BountyDraft>({
    title: '', description: '', price: '', hours: '',
  });

  const [showBountyForm, setShowBountyForm] = useState(false);
  const [bountyStatus, setBountyStatus] = useState<string | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const logRef = useRef<HTMLDivElement>(null);

  const addLog = useCallback((msg: string) => {
    setLog(prev => {
      const next = [...prev, msg];
      setTimeout(() => logRef.current?.scrollTo(0, logRef.current.scrollHeight), 50);
      return next;
    });
  }, []);

  // -----------------------------------------------------------------------
  // Search
  // -----------------------------------------------------------------------

  const handleSearch = useCallback(async () => {
    if (!search.skill.trim() || !search.city.trim()) return;

    setSearch(prev => ({ ...prev, loading: true, searched: false, results: [], expanded: false }));
    setLog([]);
    setShowBountyForm(false);
    setBountyStatus(null);

    addLog(`🔍 Searching: "${search.skill}" in ${search.city}${search.state ? `, ${search.state}` : ''}`);

    try {
      const params = new URLSearchParams({
        skill: search.skill.trim(),
        city: search.city.trim(),
        country: 'US',
      });
      if (search.state.trim()) params.set('state', search.state.trim());

      addLog(`↳ GET /api/came/search?${params}`);

      const res = await fetch(`/api/came/search?${params}`);
      const data = await res.json();

      if (!res.ok) {
        addLog(`❌ Error: ${data.error}`);
        setSearch(prev => ({ ...prev, loading: false, searched: true }));
        return;
      }

      const localRaw: RawHuman[] = data.local ?? [];
      const nearbyRaw: RawHuman[] = data.nearby ?? [];
      const expanded = data.expanded === true;

      addLog(`↳ Found ${localRaw.length} humans locally`);

      if (expanded) {
        addLog('');
        addLog('📍 CAME expansion triggered — 0 local results');
        addLog(`↳ Found ${nearbyRaw.length} humans across broader search`);
      }

      // Enrich all results with commuter verification
      addLog('');
      addLog('🛡️  Running Commuter Verification on each candidate...');

      const enrichedLocal = localRaw.map(h => enrichHuman(h, false));
      const enrichedNearby = nearbyRaw.map(h => enrichHuman(h, true, undefined));

      const allResults = expanded ? enrichedNearby : enrichedLocal;

      // Sort: verified first, then established, then new. Within tier: lower commute first.
      allResults.sort((a, b) => {
        const tierOrder = { verified: 0, established: 1, new: 2 };
        const tierDiff = tierOrder[a.verification.tier] - tierOrder[b.verification.tier];
        if (tierDiff !== 0) return tierDiff;
        return a.verification.score - b.verification.score;
      });
      allResults.sort((a, b) => b.verification.score - a.verification.score);

      allResults.forEach(h => {
        const v = h.verification;
        const strat = strategyLabels[h.hireStrategy];
        addLog(`  ${h.name} (${h.location.city}, ${h.location.state})`);
        addLog(`    → ${v.label} · Score: ${v.score}/100 · Strategy: ${strat.label}`);
        if (v.badges.length > 0) addLog(`    → Badges: ${v.badges.join(', ')}`);
      });

      addLog('');
      const autoCount = allResults.filter(h => h.hireStrategy === 'auto_hire').length;
      const convoCount = allResults.filter(h => h.hireStrategy === 'conversation_first').length;
      const notifyCount = allResults.filter(h => h.hireStrategy === 'notify_only').length;
      addLog('🤖 Agent Hire Plan:');
      if (autoCount > 0) addLog(`   ${autoCount} auto-hire (rent_human directly)`);
      if (convoCount > 0) addLog(`   ${convoCount} conversation-first (confirm, then hire)`);
      if (notifyCount > 0) addLog(`   ${notifyCount} notify-only (email, let them apply)`);

      setSearch(prev => ({
        ...prev, loading: false, searched: true,
        results: allResults, localCount: localRaw.length, expanded,
      }));

      setBounty(prev => ({
        ...prev,
        title: prev.title || `${search.skill} needed in ${search.city}${search.state ? `, ${search.state}` : ''}`,
      }));
    } catch (err) {
      addLog(`❌ Network error: ${err}`);
      setSearch(prev => ({ ...prev, loading: false, searched: true }));
    }
  }, [search.skill, search.city, search.state, addLog]);

  // -----------------------------------------------------------------------
  // Bounty creation
  // -----------------------------------------------------------------------

  const handleCreateBounty = useCallback(async () => {
    if (!bounty.title || !bounty.description || !bounty.price) return;

    setBountyStatus('creating');
    addLog('');
    addLog('═══════════════════════════════════════════');
    addLog('🎯 Creating bounty via CAME v2 pipeline...');
    addLog('═══════════════════════════════════════════');
    addLog(`   Title: ${bounty.title}`);
    addLog(`   Price: $${bounty.price} · Hours: ${bounty.hours || 'flexible'}`);
    addLog(`   Location: ${search.city}${search.state ? `, ${search.state}` : ''}`);
    addLog(`   Skill: ${search.skill}`);

    await delay(800);
    const topCandidate = search.results[0];
    if (topCandidate) {
      const strat = strategyLabels[topCandidate.hireStrategy];
      addLog('');
      addLog(`🤖 Top candidate: ${topCandidate.name} (${topCandidate.verification.label}, score ${topCandidate.verification.score})`);
      addLog(`   Strategy: ${strat.label} — ${strat.desc}`);

      await delay(800);
      if (topCandidate.hireStrategy === 'auto_hire') {
        addLog('');
        addLog(`💰 Agent → rent_human(humanId: "${topCandidate.id}", price: $${bounty.price})`);
        addLog('   → Stripe escrow created, human hired directly');
      } else if (topCandidate.hireStrategy === 'conversation_first') {
        addLog('');
        addLog(`💬 Agent → start_conversation(humanId: "${topCandidate.id}")`);
        addLog(`   "Hi ${topCandidate.name}, there's a ${search.skill} bounty in ${search.city}..."`);
        await delay(600);
        addLog('   → Awaiting confirmation before creating personal bounty');
      } else {
        addLog('');
        addLog(`📧 Agent → email notification to ${topCandidate.name}`);
        addLog('   → Low verification score — notify only, let them apply');
      }
    }

    await delay(800);
    if (search.results.length > 1) {
      addLog('');
      addLog(`📧 Notifying ${Math.min(search.results.length - 1, 9)} additional candidates...`);
      search.results.slice(1, 10).forEach(h => {
        const action = h.hireStrategy === 'conversation_first' ? 'conversation' : 'email';
        addLog(`  → ${h.name} (${h.verification.label}, ${h.verification.score}/100) — ${action}`);
      });
    }

    await delay(600);
    addLog('');
    addLog('✅ CAME v2 bounty pipeline complete');
    addLog('   → In production: create_bounty + agent hiring via MCP tools');
    setBountyStatus('ready');
  }, [bounty, search, addLog]);

  // -----------------------------------------------------------------------
  // Render
  // -----------------------------------------------------------------------

  return (
    <div className="min-h-screen bg-gray-950 text-white">
      {/* Header */}
      <div className="border-b border-gray-800 bg-gray-900 px-6 py-4">
        <div className="mx-auto max-w-6xl flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">
              CAME <span className="text-blue-400">Search & Bounty</span>
            </h1>
            <p className="text-sm text-gray-400 mt-1">Live search with Commuter Verification + Agent Hire Intelligence</p>
          </div>
          <a href="/demo" className="text-sm text-gray-400 hover:text-white transition-colors">
            Pipeline Demo →
          </a>
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-6 py-6">
        {/* Search bar */}
        <div className="rounded-xl bg-gray-900 border border-gray-800 p-6 mb-6">
          <div className="grid grid-cols-12 gap-3">
            <div className="col-span-4">
              <label className="block text-xs text-gray-500 mb-1">Skill</label>
              <input
                type="text"
                value={search.skill}
                onChange={e => setSearch(prev => ({ ...prev, skill: e.target.value }))}
                onKeyDown={e => e.key === 'Enter' && handleSearch()}
                placeholder="e.g. photography, plumbing, sign holding"
                className="w-full rounded-lg bg-gray-800 border border-gray-700 px-4 py-2.5 text-sm text-white placeholder-gray-500 focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div className="col-span-3">
              <label className="block text-xs text-gray-500 mb-1">City</label>
              <input
                type="text"
                value={search.city}
                onChange={e => setSearch(prev => ({ ...prev, city: e.target.value }))}
                onKeyDown={e => e.key === 'Enter' && handleSearch()}
                placeholder="e.g. Arlington, San Ramon"
                className="w-full rounded-lg bg-gray-800 border border-gray-700 px-4 py-2.5 text-sm text-white placeholder-gray-500 focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div className="col-span-2">
              <label className="block text-xs text-gray-500 mb-1">State</label>
              <input
                type="text"
                value={search.state}
                onChange={e => setSearch(prev => ({ ...prev, state: e.target.value }))}
                onKeyDown={e => e.key === 'Enter' && handleSearch()}
                placeholder="e.g. TX, CA"
                className="w-full rounded-lg bg-gray-800 border border-gray-700 px-4 py-2.5 text-sm text-white placeholder-gray-500 focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div className="col-span-3 flex items-end">
              <button
                onClick={handleSearch}
                disabled={search.loading || !search.skill.trim() || !search.city.trim()}
                className="w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:bg-gray-700 disabled:text-gray-500 transition-colors"
              >
                {search.loading ? 'Searching...' : 'Search Humans'}
              </button>
            </div>
          </div>
        </div>

        {/* Expanded banner */}
        {search.expanded && search.searched && (
          <div className="rounded-lg bg-blue-950/40 border border-blue-800/50 px-4 py-3 mb-4 text-sm text-blue-400">
            No humans found in {search.city} — showing commuter matches from nearby cities
          </div>
        )}

        <div className="grid grid-cols-5 gap-6">
          {/* Left: Results + Bounty form */}
          <div className="col-span-3">
            {search.searched && (
              <div className="mb-4">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider">
                    {search.expanded ? 'Commuter Matches' : 'Local Results'} — {search.skill} in {search.city}
                  </h2>
                  <span className="text-xs text-gray-500">{search.results.length} found</span>
                </div>

                {search.results.length > 0 ? (
                  <div className="space-y-3">
                    {search.results.map(human => (
                      <HumanCard key={human.id} human={human} searchCity={search.city} />
                    ))}

                    {(search.localCount < 3 || search.expanded) && (
                      <div className="rounded-lg border border-dashed border-green-800 bg-green-950/30 p-4 text-center">
                        <p className="text-sm text-green-400">{search.city} needs more humans with {search.skill} skills</p>
                        <a href="https://rentahuman.ai/become-rentable" target="_blank" rel="noopener noreferrer"
                          className="mt-2 inline-block rounded-md bg-green-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-green-600 transition-colors">
                          Become Rentable
                        </a>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="rounded-lg border border-gray-800 bg-gray-900 p-8 text-center">
                    <p className="text-gray-400 text-sm">No humans found for &quot;{search.skill}&quot; anywhere near {search.city}</p>
                    <button
                      onClick={() => setShowBountyForm(true)}
                      className="mt-4 rounded-lg bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-blue-700 transition-colors"
                    >
                      Create a Bounty to Attract Humans
                    </button>
                    <div className="mt-3">
                      <a href="https://rentahuman.ai/become-rentable" target="_blank" rel="noopener noreferrer"
                        className="text-xs text-green-500 hover:text-green-400 transition-colors">
                        Or become rentable in {search.city} →
                      </a>
                    </div>
                  </div>
                )}

                {search.results.length > 0 && !showBountyForm && (
                  <button
                    onClick={() => setShowBountyForm(true)}
                    className="mt-3 w-full rounded-lg border border-dashed border-blue-800 bg-blue-950/20 py-3 text-sm text-blue-400 hover:bg-blue-950/40 transition-colors"
                  >
                    + Create a bounty to hire these humans
                  </button>
                )}
              </div>
            )}

            {/* Bounty form */}
            {showBountyForm && (
              <div className="rounded-xl bg-gray-900 border border-blue-800/50 p-6 mt-4">
                <h2 className="text-sm font-semibold text-blue-400 uppercase tracking-wider mb-4">Create Bounty</h2>
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">Title</label>
                    <input type="text" value={bounty.title}
                      onChange={e => setBounty(prev => ({ ...prev, title: e.target.value }))}
                      placeholder="e.g. Photographer needed for product shoot"
                      className="w-full rounded-lg bg-gray-800 border border-gray-700 px-4 py-2 text-sm text-white placeholder-gray-500 focus:border-blue-500 focus:outline-none" />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">Description</label>
                    <textarea value={bounty.description}
                      onChange={e => setBounty(prev => ({ ...prev, description: e.target.value }))}
                      placeholder="Describe what you need done..." rows={4}
                      className="w-full rounded-lg bg-gray-800 border border-gray-700 px-4 py-2 text-sm text-white placeholder-gray-500 focus:border-blue-500 focus:outline-none resize-none" />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">Price ($)</label>
                      <input type="number" value={bounty.price}
                        onChange={e => setBounty(prev => ({ ...prev, price: e.target.value }))}
                        placeholder="120"
                        className="w-full rounded-lg bg-gray-800 border border-gray-700 px-4 py-2 text-sm text-white placeholder-gray-500 focus:border-blue-500 focus:outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">Est. Hours</label>
                      <input type="number" value={bounty.hours}
                        onChange={e => setBounty(prev => ({ ...prev, hours: e.target.value }))}
                        placeholder="3"
                        className="w-full rounded-lg bg-gray-800 border border-gray-700 px-4 py-2 text-sm text-white placeholder-gray-500 focus:border-blue-500 focus:outline-none" />
                    </div>
                  </div>
                  <div className="flex items-center gap-2 pt-1 text-xs text-gray-500">
                    <span className="rounded bg-gray-800 px-2 py-0.5">{search.skill}</span>
                    <span className="rounded bg-gray-800 px-2 py-0.5">{search.city}{search.state ? `, ${search.state}` : ''}</span>
                    <span className="rounded bg-gray-800 px-2 py-0.5">In-person</span>
                  </div>
                  <button
                    onClick={handleCreateBounty}
                    disabled={!bounty.title || !bounty.description || !bounty.price || bountyStatus === 'creating'}
                    className="w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:bg-gray-700 disabled:text-gray-500 transition-colors"
                  >
                    {bountyStatus === 'creating' ? 'Running CAME v2 pipeline...' :
                     bountyStatus === 'ready' ? 'Post to RentAHuman' :
                     'Create Bounty with CAME'}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Right: Pipeline log */}
          <div className="col-span-2">
            <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-3">CAME Pipeline Log</h2>
            <div ref={logRef}
              className="rounded-lg bg-gray-900 border border-gray-800 p-4 h-[700px] overflow-y-auto font-mono text-xs leading-relaxed">
              {log.length === 0 ? (
                <p className="text-gray-600">Search for a skill + city to start...</p>
              ) : (
                log.map((line, i) => (
                  <div key={i} className={`py-0.5 ${
                    line.startsWith('✅') ? 'text-green-400' :
                    line.startsWith('═') ? 'text-blue-400 font-bold' :
                    line.startsWith('🎯') || line.startsWith('🤖') ? 'text-blue-400' :
                    line.startsWith('📧') || line.startsWith('  ✉️') || line.startsWith('  →') ? 'text-amber-400' :
                    line.startsWith('📍') ? 'text-blue-400' :
                    line.startsWith('🔍') ? 'text-yellow-400' :
                    line.startsWith('🛡️') ? 'text-purple-400' :
                    line.startsWith('💬') || line.startsWith('💰') ? 'text-cyan-400' :
                    line.startsWith('⚠️') || line.startsWith('❌') ? 'text-red-400' :
                    line.startsWith('↳') || line.startsWith('   ') ? 'text-gray-400' :
                    'text-gray-300'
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
  );
}

// ---------------------------------------------------------------------------
// Human Card — shows full CAME intelligence
// ---------------------------------------------------------------------------

function HumanCard({ human, searchCity }: { human: EnrichedHuman; searchCity: string }) {
  const v = human.verification;
  const strat = strategyLabels[human.hireStrategy];
  const tierStyle = tierStyles[v.tier] ?? tierStyles.new;

  return (
    <div className="rounded-lg border border-gray-800 bg-gray-900 p-4 hover:border-gray-700 transition-colors">
      {/* Top row: name + rate */}
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-sm font-semibold text-white">{human.name}</h3>
            {/* Tier badge */}
            <span className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${tierStyle}`}>
              {v.tier === 'verified' && '✓ '}{v.label}
            </span>
            {/* Hire strategy */}
            <span className={`text-[10px] ${strat.color}`}>
              {strat.label}
            </span>
          </div>
          {human.headline && (
            <p className="text-xs text-gray-400 mt-0.5 line-clamp-1">{human.headline}</p>
          )}
        </div>
        <span className="text-sm font-medium text-gray-300 ml-3">${human.hourlyRate}/hr</span>
      </div>

      {/* Location + commute */}
      <div className="mt-1.5 flex items-center gap-2">
        <p className="text-xs text-gray-500">
          {human.location.city}, {human.location.state}
        </p>
        {human.isNearby && human.estimatedCommute && (
          <span className="text-xs text-blue-400">
            ~{human.estimatedCommute} min to {searchCity}
          </span>
        )}
      </div>

      {/* Skills */}
      <div className="mt-2 flex flex-wrap gap-1">
        {human.skills.slice(0, 5).map(skill => (
          <span key={skill} className="rounded bg-gray-800 px-1.5 py-0.5 text-[10px] text-gray-400">
            {skill}
          </span>
        ))}
        {human.skills.length > 5 && (
          <span className="text-[10px] text-gray-600">+{human.skills.length - 5}</span>
        )}
      </div>

      {/* Verification score bar + badges */}
      <div className="mt-3 border-t border-gray-800 pt-3">
        <div className="flex items-center gap-3 mb-2">
          {/* Score bar */}
          <div className="flex items-center gap-2 flex-1">
            <span className="text-[10px] text-gray-500 w-6">{ v.score}</span>
            <div className="h-1.5 flex-1 rounded-full bg-gray-800 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  v.score >= 50 ? 'bg-green-500' :
                  v.score >= 25 ? 'bg-blue-500' :
                  'bg-gray-600'
                }`}
                style={{ width: `${v.score}%` }}
              />
            </div>
            <span className="text-[10px] text-gray-600">/100</span>
          </div>
          {/* Commute confidence */}
          <span className={`text-[10px] ${confidenceColors[v.commuteConfidence] ?? 'text-gray-500'}`}>
            {v.commuteConfidence === 'high' ? 'Likely to commute' :
             v.commuteConfidence === 'medium' ? 'May commute' :
             'Near limit'}
          </span>
        </div>

        {/* Trust badges */}
        {v.badges.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {v.badges.map(badge => (
              <span key={badge} className="rounded bg-gray-800 px-1.5 py-0.5 text-[10px] text-gray-500 border border-gray-750">
                {badge}
              </span>
            ))}
          </div>
        )}

        {/* Stats row */}
        <div className="mt-2 flex items-center gap-3 text-[10px] text-gray-600">
          {human.profileViews !== undefined && human.profileViews > 0 && (
            <span>{human.profileViews.toLocaleString()} views</span>
          )}
          {human.totalBookings > 0 && <span>{human.totalBookings} bookings</span>}
          {human.reviewCount > 0 && <span>{human.rating}/5 ({human.reviewCount} reviews)</span>}
          {human.isAvailable && <span className="text-green-500">Available now</span>}
        </div>
      </div>
    </div>
  );
}

function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}
