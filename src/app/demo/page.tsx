'use client';

import React, { useState, useEffect, useCallback } from 'react';
import HumanSearchResults from '@/components/HumanSearchResults';
import type { HumanSearchResponse, HumanSearchResult } from '@/lib/came/types';

// ---------------------------------------------------------------------------
// Real data from RentAHuman MCP — captured from live API calls
// ---------------------------------------------------------------------------

const NEARBY_CITIES_MAP: Record<string, { city: string; state: string; minutes: number }[]> = {
  'San Ramon': [
    { city: 'Danville', state: 'CA', minutes: 10 },
    { city: 'Dublin', state: 'CA', minutes: 15 },
    { city: 'Pleasanton', state: 'CA', minutes: 15 },
    { city: 'Walnut Creek', state: 'CA', minutes: 15 },
    { city: 'Fremont', state: 'CA', minutes: 20 },
    { city: 'Livermore', state: 'CA', minutes: 25 },
    { city: 'Hayward', state: 'CA', minutes: 30 },
    { city: 'Oakland', state: 'CA', minutes: 40 },
    { city: 'San Jose', state: 'CA', minutes: 45 },
  ],
  'Kansas City': [
    { city: 'Independence', state: 'MO', minutes: 20 },
    { city: 'Overland Park', state: 'KS', minutes: 20 },
    { city: 'Olathe', state: 'KS', minutes: 30 },
    { city: 'Lee\'s Summit', state: 'MO', minutes: 25 },
    { city: 'Lawrence', state: 'KS', minutes: 45 },
    { city: 'St. Joseph', state: 'MO', minutes: 55 },
    { city: 'Topeka', state: 'KS', minutes: 65 },
    { city: 'Columbia', state: 'MO', minutes: 120 },
    { city: 'Springfield', state: 'MO', minutes: 170 },
    { city: 'Logan', state: 'KS', minutes: 90 },
  ],
};

function makeProfile(
  id: string,
  name: string,
  city: string,
  state: string,
  rate: number,
  skills: string[],
  opts: { available?: boolean; tasks?: number; commuteFrom?: string; commuteFromState?: string; commuteMinutes?: number } = {}
): HumanSearchResult {
  return {
    id, name, skills, city, state, country: 'US',
    hourlyRate: rate, email: `${id}@example.com`,
    maxCommuteMinutes: 60, transportMode: 'car',
    isAvailableNow: opts.available ?? false,
    tasksCompleted: opts.tasks ?? 0,
    lastLoginAt: new Date(),
    commuteFrom: opts.commuteFrom,
    commuteFromState: opts.commuteFromState,
    commuteMinutes: opts.commuteMinutes,
  };
}

// Real humans from RentAHuman MCP search results
const FREMONT_PHOTOGRAPHERS: HumanSearchResult[] = [
  makeProfile('TJpaEHwz7LZwM7x5Y0Is', 'Rahul Panchal', 'Fremont', 'CA', 333,
    ['Drawing', 'Photography', 'Pickups', 'Errands'],
    { available: true, tasks: 3, commuteFrom: 'Fremont', commuteFromState: 'CA', commuteMinutes: 20 }),
  makeProfile('fSZsTJaBkP4CpcWgwHmt', 'Divakar Vijayakumar', 'Fremont', 'CA', 50,
    ['Drive', 'Photography', 'Strategy', 'Cook'],
    { commuteFrom: 'Fremont', commuteFromState: 'CA', commuteMinutes: 20 }),
  makeProfile('nQr3YO1Vo7CELsgT7kwJ', 'Michael', 'Fremont', 'CA', 50,
    ['Videography', 'Camera Operation', 'Drone', 'Photography'],
    { available: true, tasks: 1, commuteFrom: 'Fremont', commuteFromState: 'CA', commuteMinutes: 20 }),
  makeProfile('Gui4SZEWgFjLZpozQkPB', 'Elena', 'Fremont', 'CA', 50,
    ['Photography', 'Field Work', 'Dog Training', 'Dancing'],
    { tasks: 7, commuteFrom: 'Fremont', commuteFromState: 'CA', commuteMinutes: 20 }),
];

const DUBLIN_PHOTOGRAPHERS: HumanSearchResult[] = [
  makeProfile('EOAugKfoz1rltTtZ5geZ', 'Mohit Reddy', 'Dublin', 'CA', 25,
    ['Photography', 'Coding', 'Design'],
    { available: true, commuteFrom: 'Dublin', commuteFromState: 'CA', commuteMinutes: 15 }),
  makeProfile('MJP9jVd44MzAFF1rCwn8', 'Ricky Romero', 'Dublin', 'CA', 75,
    ['Content Creation', 'Photography', 'Errands'],
    { commuteFrom: 'Dublin', commuteFromState: 'CA', commuteMinutes: 15 }),
];

const OAKLAND_PHOTOGRAPHERS: HumanSearchResult[] = [
  makeProfile('RjlLWedbq9L28GJxOXch', 'Ian', 'Oakland', 'CA', 75,
    ['Drone', 'Photography', 'People Skills', 'Sales'],
    { available: true, tasks: 2, commuteFrom: 'Oakland', commuteFromState: 'CA', commuteMinutes: 40 }),
  makeProfile('Qi8dNJJGmqV6qCtLz4R2', 'Joshua Garibay', 'Oakland', 'CA', 67,
    ['Photography', 'QA / Review', 'Data Entry', 'Copywriting'],
    { tasks: 5, commuteFrom: 'Oakland', commuteFromState: 'CA', commuteMinutes: 40 }),
  makeProfile('JyVRXQxZ2O3nKyfgsI5j', 'Jorden Nelson', 'Oakland', 'CA', 15,
    ['Driving', 'Coding', 'Delivery', 'Photography'],
    { commuteFrom: 'Oakland', commuteFromState: 'CA', commuteMinutes: 40 }),
];

const PLEASANTON_PHOTOGRAPHERS: HumanSearchResult[] = [
  makeProfile('hPUf4SSdQ043safBKvHk', 'Rui Ma', 'Pleasanton', 'CA', 48,
    ['Photography', 'Civil Engineering', 'Driving', 'Research'],
    { tasks: 1, commuteFrom: 'Pleasanton', commuteFromState: 'CA', commuteMinutes: 15 }),
];

const ALL_NEARBY = [
  ...DUBLIN_PHOTOGRAPHERS,
  ...PLEASANTON_PHOTOGRAPHERS,
  ...FREMONT_PHOTOGRAPHERS,
  ...OAKLAND_PHOTOGRAPHERS,
].sort((a, b) => (a.commuteMinutes ?? 0) - (b.commuteMinutes ?? 0));

// Greenville designers — local results
const GREENVILLE_DESIGNERS: HumanSearchResult[] = [
  makeProfile('Mwy2zwKpu75tv6zXLmRt', 'Caitlin Nicola', 'Greenville', 'SC', 30,
    ['Photography', 'Interior Design', 'Digital Marketing', 'Painting'],
    { available: true, tasks: 4 }),
  makeProfile('W42FZqTA3W1kLfZ4mfmw', 'Liljeejee', 'Greenville', 'NC', 40,
    ['Singing', 'Rapping', 'Editing', 'Designing'],
    {}),
  makeProfile('SGeSK2P3jVHRGtnVIhD5', 'Chauncey Stevens', 'Greenville', 'SC', 50,
    ['Web Development', 'Website Design', 'Voice Acting', 'Creative Writing'],
    { tasks: 2 }),
  makeProfile('dwQeRi8aOMkvbIhIFRNL', 'Zack Skai', 'Greenville', 'NC', 14,
    ['Music Production', 'Data Management', 'Custom Merch Design'],
    { available: true }),
];

// Kansas City sign holders — real data from RentAHuman MCP with commuter verification
// Wyatt: Logan, KS — not verified, no phone, no availability set, account since Feb 2026, 5 views
// LUCKYxMAN777: Springfield, MO — not verified, no phone, has photo, has social (X), 25 views, since Feb 2026
// Alejandro: Detroit, MI — VERIFIED, has photos, has social (IG), availability set 7 days, 4627 views, since Feb 2026
const KC_NEARBY_SIGN_HOLDERS: HumanSearchResult[] = [
  {
    ...makeProfile('iEovte3GFwBC3xgZxUQV', 'Wyatt', 'Logan', 'KS', 50,
      ['Sign Holding', 'Walking'],
      { available: true, commuteFrom: 'Logan', commuteFromState: 'KS', commuteMinutes: 90 }),
    commuterVerification: {
      tier: 'new',
      score: 7,
      label: 'New on RentAHuman',
      badges: [],
      commuteConfidence: 'low',  // 90 min commute on unknown max
    },
  },
  {
    ...makeProfile('EpBc2cpS2um0s0YSVwdk', 'LUCKYxMAN777', 'Springfield', 'MO', 35,
      ['Errands', 'Pictures', 'Meeting', 'Sign Holding'],
      { available: true, commuteFrom: 'Springfield', commuteFromState: 'MO', commuteMinutes: 170 }),
    commuterVerification: {
      tier: 'new',
      score: 14,
      label: 'New on RentAHuman',
      badges: ['Social Linked'],
      commuteConfidence: 'low',  // 170 min — extreme commute
    },
  },
  {
    ...makeProfile('DDuUCvOJ9O9tGunY5SMo', 'Alejandro B', 'Detroit', 'MI', 30,
      ['Sign Holding', 'Photo Verification', 'Discreet Video'],
      { available: true, tasks: 0, commuteFrom: 'Detroit', commuteFromState: 'MI', commuteMinutes: 680 }),
    commuterVerification: {
      tier: 'verified',
      score: 57,
      label: 'Verified Commuter',
      badges: ['Verified', 'Schedule Set', 'Social Linked', 'Established'],
      commuteConfidence: 'low',  // Detroit to KC is too far — shows the system is honest
    },
  },
].sort((a, b) => (a.commuteMinutes ?? 0) - (b.commuteMinutes ?? 0));

// Bounty data for the KC scenario
const KC_BOUNTY = {
  title: 'Sign holder needed in Kansas City for weekend promo',
  skill: 'sign holding',
  city: 'Kansas City',
  state: 'MO',
  price: 80,
};

// Arlington TX interior design — real data from RentAHuman MCP
const ARLINGTON_NEARBY_CITIES: { city: string; state: string; minutes: number }[] = [
  { city: 'Grand Prairie', state: 'TX', minutes: 15 },
  { city: 'Mansfield', state: 'TX', minutes: 15 },
  { city: 'Fort Worth', state: 'TX', minutes: 20 },
  { city: 'Irving', state: 'TX', minutes: 20 },
  { city: 'Dallas', state: 'TX', minutes: 25 },
  { city: 'Denton', state: 'TX', minutes: 45 },
  { city: 'Plano', state: 'TX', minutes: 45 },
  { city: 'McKinney', state: 'TX', minutes: 55 },
];

// Jack in Dallas — verified, 5736 profile views, lists "interior design" explicitly
// Colton in Arlington TX — graphic design only, not interior design (excluded from skill match)
// Dima in Arlington VA — WRONG STATE (CAME state filter catches this)
const ARLINGTON_CAME_RESULTS: HumanSearchResult[] = [
  {
    ...makeProfile('GZuWxPXBP7wMbOPAsG8T', 'Jack', 'Dallas', 'TX', 50,
      ['Interior Design', 'Photography', 'Moving', 'Documentation'],
      { available: true, commuteFrom: 'Dallas', commuteFromState: 'TX', commuteMinutes: 25 }),
    commuterVerification: {
      tier: 'established',
      score: 37,
      label: 'Established',
      badges: ['Verified', 'Established'],
      commuteConfidence: 'high',  // 25 min on likely 60+ max — well within range
    },
  },
];

const ARLINGTON_BOUNTY = {
  title: 'Interior designer needed in Arlington TX for apartment staging',
  skill: 'interior design',
  city: 'Arlington',
  state: 'TX',
  price: 120,
};

// ---------------------------------------------------------------------------
// Pipeline steps
// ---------------------------------------------------------------------------

type PipelineStep =
  | 'idle'
  | 'searching-local'
  | 'local-empty'
  | 'looking-up-nearby'
  | 'expanding-search'
  | 'filtering-commute'
  | 'results-ready'
  | 'sending-notifications';

interface DemoState {
  step: PipelineStep;
  skill: string;
  city: string;
  response: HumanSearchResponse | null;
  notificationsSent: string[];
  log: string[];
}

const STEP_DELAY = 1200;

// ---------------------------------------------------------------------------
// Demo page
// ---------------------------------------------------------------------------

export default function DemoPage() {
  const [demo, setDemo] = useState<DemoState>({
    step: 'idle',
    skill: 'Photography',
    city: 'San Ramon',
    response: null,
    notificationsSent: [],
    log: [],
  });

  const [scenario, setScenario] = useState<'san-ramon' | 'greenville' | 'kansas-city' | 'arlington'>('san-ramon');

  const addLog = useCallback((msg: string) => {
    setDemo(prev => ({ ...prev, log: [...prev.log, msg] }));
  }, []);

  const runSanRamonPipeline = useCallback(() => {
    setDemo({
      step: 'searching-local', skill: 'Photography', city: 'San Ramon',
      response: null, notificationsSent: [], log: [],
    });

    const steps: { delay: number; fn: () => void }[] = [
      { delay: 0, fn: () => addLog('🔍 GET /api/humans?skill=Photography&city=San+Ramon&country=US') },
      { delay: STEP_DELAY, fn: () => {
        addLog('↳ Firestore: skills array-contains "Photography", city == "San Ramon", lastLoginAt > 30d ago');
      }},
      { delay: STEP_DELAY * 2, fn: () => {
        addLog('↳ Result: 0 humans found in San Ramon');
        setDemo(prev => ({ ...prev, step: 'local-empty' }));
      }},
      { delay: STEP_DELAY * 3, fn: () => {
        addLog('📍 CAME triggered — looking up nearby cities for San Ramon, CA');
        setDemo(prev => ({ ...prev, step: 'looking-up-nearby' }));
      }},
      { delay: STEP_DELAY * 4, fn: () => {
        const cities = NEARBY_CITIES_MAP['San Ramon'];
        addLog(`↳ Found ${cities.length} nearby cities: ${cities.map(c => `${c.city} (${c.minutes}min)`).join(', ')}`);
        setDemo(prev => ({ ...prev, step: 'expanding-search' }));
      }},
      { delay: STEP_DELAY * 5, fn: () => {
        addLog('🔍 Firestore: skills array-contains "Photography", city IN [Dublin, Pleasanton, Fremont, ...], country == "US"');
      }},
      { delay: STEP_DELAY * 6, fn: () => {
        addLog(`↳ Found ${ALL_NEARBY.length} photographers across nearby cities`);
        addLog('🚗 Filtering by maxCommuteMinutes >= driveTime to San Ramon...');
        setDemo(prev => ({ ...prev, step: 'filtering-commute' }));
      }},
      { delay: STEP_DELAY * 7, fn: () => {
        addLog(`✅ ${ALL_NEARBY.length} humans pass commute filter — sorted by distance, availability, completions`);
        const response: HumanSearchResponse = {
          results: ALL_NEARBY,
          total: ALL_NEARBY.length,
          expanded: true,
          searchedCity: 'San Ramon',
        };
        setDemo(prev => ({ ...prev, step: 'results-ready', response }));
      }},
      { delay: STEP_DELAY * 8, fn: () => {
        addLog('📧 Bounty notification: 0 local supply → emailing nearby photographers...');
        setDemo(prev => ({ ...prev, step: 'sending-notifications' }));
      }},
      { delay: STEP_DELAY * 9, fn: () => {
        const names = ALL_NEARBY.slice(0, 10).map(h => h.name);
        names.forEach((name, i) => {
          setTimeout(() => {
            setDemo(prev => ({
              ...prev,
              notificationsSent: [...prev.notificationsSent, name],
            }));
            addLog(`  ✉️ → ${name}`);
          }, i * 200);
        });
      }},
    ];

    steps.forEach(({ delay, fn }) => setTimeout(fn, delay));
  }, [addLog]);

  const runGreenvillePipeline = useCallback(() => {
    setDemo({
      step: 'searching-local', skill: 'Design', city: 'Greenville',
      response: null, notificationsSent: [], log: [],
    });

    const steps: { delay: number; fn: () => void }[] = [
      { delay: 0, fn: () => addLog('🔍 GET /api/humans?skill=Design&city=Greenville&country=US') },
      { delay: STEP_DELAY, fn: () => {
        addLog('↳ Firestore: skills array-contains "Design", city == "Greenville", lastLoginAt > 30d ago');
      }},
      { delay: STEP_DELAY * 2, fn: () => {
        addLog(`↳ Result: ${GREENVILLE_DESIGNERS.length} humans found locally`);
        addLog('✅ Local results found — returning without CAME expansion');
        addLog('📊 Sort: isAvailableNow first → tasksCompleted descending');
        const sorted = [...GREENVILLE_DESIGNERS].sort((a, b) => {
          if (a.isAvailableNow !== b.isAvailableNow) return a.isAvailableNow ? -1 : 1;
          return b.tasksCompleted - a.tasksCompleted;
        });
        const response: HumanSearchResponse = {
          results: sorted,
          total: sorted.length,
          expanded: false,
          searchedCity: 'Greenville',
        };
        setDemo(prev => ({ ...prev, step: 'results-ready', response }));
      }},
    ];

    steps.forEach(({ delay, fn }) => setTimeout(fn, delay));
  }, [addLog]);

  const runKansasCityPipeline = useCallback(() => {
    setDemo({
      step: 'searching-local', skill: 'Sign Holding', city: 'Kansas City',
      response: null, notificationsSent: [], log: [],
    });

    const steps: { delay: number; fn: () => void }[] = [
      { delay: 0, fn: () => {
        addLog(`🎯 BOUNTY POSTED: "${KC_BOUNTY.title}"`);
        addLog(`   $${KC_BOUNTY.price} fixed · ${KC_BOUNTY.city}, ${KC_BOUNTY.state} · Skill: ${KC_BOUNTY.skill}`);
        addLog('');
        addLog('🔍 GET /api/humans?skill=sign+holding&city=Kansas+City&country=US');
      }},
      { delay: STEP_DELAY, fn: () => {
        addLog('↳ Firestore: skills array-contains "sign holding", city == "Kansas City", lastLoginAt > 30d ago');
      }},
      { delay: STEP_DELAY * 2, fn: () => {
        addLog('↳ Result: 0 sign holders found in Kansas City');
        addLog('⚠️  Dead end — without CAME, user sees "no humans yet"');
        setDemo(prev => ({ ...prev, step: 'local-empty' }));
      }},
      { delay: STEP_DELAY * 3, fn: () => {
        addLog('');
        addLog('📍 CAME triggered — looking up nearby cities for Kansas City, MO');
        setDemo(prev => ({ ...prev, step: 'looking-up-nearby' }));
      }},
      { delay: STEP_DELAY * 4, fn: () => {
        const cities = NEARBY_CITIES_MAP['Kansas City'];
        addLog(`↳ Found ${cities.length} nearby cities:`);
        cities.forEach(c => addLog(`   ${c.city}, ${c.state} — ${c.minutes} min`));
        setDemo(prev => ({ ...prev, step: 'expanding-search' }));
      }},
      { delay: STEP_DELAY * 5.5, fn: () => {
        addLog('');
        addLog('🔍 Firestore: skills array-contains "sign holding", city IN [Independence, Overland Park, Olathe, ...], country == "US"');
      }},
      { delay: STEP_DELAY * 6.5, fn: () => {
        addLog(`↳ Found ${KC_NEARBY_SIGN_HOLDERS.length} sign holders in nearby cities`);
        addLog('🚗 Filtering by maxCommuteMinutes >= driveTime to Kansas City...');
        setDemo(prev => ({ ...prev, step: 'filtering-commute' }));
      }},
      { delay: STEP_DELAY * 7.5, fn: () => {
        addLog('');
        addLog('🛡️  Running Commuter Verification on each candidate...');
        KC_NEARBY_SIGN_HOLDERS.forEach(h => {
          const v = h.commuterVerification!;
          addLog(`  ${h.name} (${h.commuteFrom}, ${h.commuteFromState}) — ~${h.commuteMinutes} min, $${h.hourlyRate}/hr`);
          addLog(`    → ${v.label} (score: ${v.score}/100) | Confidence: ${v.commuteConfidence}${v.badges.length > 0 ? ` | Badges: ${v.badges.join(', ')}` : ''}`);
        });
        addLog('');
        addLog(`↳ ${KC_NEARBY_SIGN_HOLDERS.length} humans pass — sorted by distance, verification tier`);
        const response: HumanSearchResponse = {
          results: KC_NEARBY_SIGN_HOLDERS,
          total: KC_NEARBY_SIGN_HOLDERS.length,
          expanded: true,
          searchedCity: 'Kansas City',
        };
        setDemo(prev => ({ ...prev, step: 'results-ready', response }));
      }},
      { delay: STEP_DELAY * 9, fn: () => {
        addLog('');
        addLog('📧 Bounty notification: 0 local supply → emailing nearby sign holders...');
        addLog(`   Subject: "Bounty near you: ${KC_BOUNTY.title}"`);
        addLog('   From: bounties@rentahuman.ai');
        setDemo(prev => ({ ...prev, step: 'sending-notifications' }));
      }},
      { delay: STEP_DELAY * 10, fn: () => {
        KC_NEARBY_SIGN_HOLDERS.forEach((h, i) => {
          setTimeout(() => {
            const msg = `  ✉️ → ${h.name} (${h.commuteFrom}, ${h.commuteFromState} · ~${h.commuteMinutes} min away)`;
            setDemo(prev => ({
              ...prev,
              notificationsSent: [...prev.notificationsSent, h.name],
            }));
            addLog(msg);
          }, i * 400);
        });
        setTimeout(() => {
          addLog('');
          addLog(`✅ ${KC_NEARBY_SIGN_HOLDERS.length} notifications sent (max 10 cap)`);
          addLog('✅ CAME pipeline complete — dead end converted to actionable results');
        }, KC_NEARBY_SIGN_HOLDERS.length * 400 + 200);
      }},
    ];

    steps.forEach(({ delay, fn }) => setTimeout(fn, delay));
  }, [addLog]);

  const runArlingtonPipeline = useCallback(() => {
    setDemo({
      step: 'searching-local', skill: 'Interior Design', city: 'Arlington, TX',
      response: null, notificationsSent: [], log: [],
    });

    const steps: { delay: number; fn: () => void }[] = [
      { delay: 0, fn: () => {
        addLog(`🎯 BOUNTY POSTED: "${ARLINGTON_BOUNTY.title}"`);
        addLog(`   $${ARLINGTON_BOUNTY.price} fixed · ${ARLINGTON_BOUNTY.city}, ${ARLINGTON_BOUNTY.state} · Skill: ${ARLINGTON_BOUNTY.skill}`);
        addLog('');
        addLog('🔍 GET /api/humans?skill=interior+design&city=Arlington&state=TX&country=US');
      }},
      { delay: STEP_DELAY, fn: () => {
        addLog('↳ Firestore: skills array-contains "interior design", city == "Arlington", country == "US"');
        addLog('↳ Note: "Arlington" exists in both TX and VA — CAME uses state+country filter');
      }},
      { delay: STEP_DELAY * 2, fn: () => {
        addLog('↳ Result: 0 interior designers in Arlington, TX');
        addLog('');
        addLog('⚠️  Without CAME: dead end — "no humans yet"');
        addLog('   (Colton in Arlington TX has "Graphic Design" — wrong skill)');
        addLog('   (Dima in Arlington VA has "Design" — wrong state, filtered out)');
        setDemo(prev => ({ ...prev, step: 'local-empty' }));
      }},
      { delay: STEP_DELAY * 3.5, fn: () => {
        addLog('📍 CAME triggered — looking up nearby cities for Arlington, TX');
        setDemo(prev => ({ ...prev, step: 'looking-up-nearby' }));
      }},
      { delay: STEP_DELAY * 4.5, fn: () => {
        addLog(`↳ Found ${ARLINGTON_NEARBY_CITIES.length} nearby cities in DFW metro:`);
        ARLINGTON_NEARBY_CITIES.forEach(c => addLog(`   ${c.city}, ${c.state} — ${c.minutes} min`));
        setDemo(prev => ({ ...prev, step: 'expanding-search' }));
      }},
      { delay: STEP_DELAY * 6, fn: () => {
        addLog('');
        addLog('🔍 Firestore: skills array-contains "interior design", city IN [Grand Prairie, Fort Worth, Dallas, ...], country == "US"');
      }},
      { delay: STEP_DELAY * 7, fn: () => {
        addLog('↳ Found 1 interior designer in nearby cities');
        addLog('🚗 Filtering by maxCommuteMinutes >= driveTime to Arlington...');
        setDemo(prev => ({ ...prev, step: 'filtering-commute' }));
      }},
      { delay: STEP_DELAY * 8, fn: () => {
        addLog('');
        addLog('🛡️  Running Commuter Verification...');
        const h = ARLINGTON_CAME_RESULTS[0];
        const v = h.commuterVerification!;
        addLog(`  ${h.name} (${h.commuteFrom}, ${h.commuteFromState}) — ~${h.commuteMinutes} min, $${h.hourlyRate}/hr`);
        addLog(`    → ${v.label} (score: ${v.score}/100) | Confidence: ${v.commuteConfidence}`);
        addLog(`    → Badges: ${v.badges.join(', ')}`);
        addLog(`    → Profile: verified, 5736 views, lists "interior design" explicitly`);
        addLog(`    → Bio: "moving company owner, boots on the ground, Nikon camera"`);
        addLog('');
        addLog('✅ 1 verified commuter found — Jack in Dallas can reach Arlington in ~25 min');
        const response: HumanSearchResponse = {
          results: ARLINGTON_CAME_RESULTS,
          total: ARLINGTON_CAME_RESULTS.length,
          expanded: true,
          searchedCity: 'Arlington',
        };
        setDemo(prev => ({ ...prev, step: 'results-ready', response }));
      }},
      { delay: STEP_DELAY * 9.5, fn: () => {
        addLog('');
        addLog('═══════════════════════════════════════════');
        addLog('🤖 CAME v2: Agent-Driven Commuter Hiring');
        addLog('═══════════════════════════════════════════');
        addLog('');
        addLog('📊 Building hire plan from verification data...');
        addLog('   Jack: score 37 (Established) → CONVERSATION FIRST');
        addLog('   Rule: score 25-49 → confirm availability before hiring');
        setDemo(prev => ({ ...prev, step: 'sending-notifications' }));
      }},
      { delay: STEP_DELAY * 11, fn: () => {
        addLog('');
        addLog('💬 Agent → start_conversation(humanId: Jack)');
        addLog('   Subject: "interior design bounty near you — $120"');
        addLog('   Message: "Hi Jack, there\'s a interior design bounty in');
        addLog('   Arlington, TX — about ~25 min from you in Dallas.');
        addLog('   $120 fixed. Are you available to take this on?"');
        addLog('   Type: task_request');
      }},
      { delay: STEP_DELAY * 12.5, fn: () => {
        addLog('');
        addLog('⏳ Waiting for Jack\'s response...');
      }},
      { delay: STEP_DELAY * 14, fn: () => {
        addLog('');
        addLog('💬 Jack → "Yes, I can be there by 10:15 Saturday. I have');
        addLog('   a Nikon camera too if you need staging photos."');
      }},
      { delay: STEP_DELAY * 15.5, fn: () => {
        addLog('');
        addLog('🤖 Agent decision: human confirmed → create_personal_bounty');
        addLog('');
        addLog('📝 Agent → create_personal_bounty(');
        addLog('     humanId: "GZuWxPXBP7wMbOPAsG8T",');
        addLog('     title: "Interior design staging in Arlington TX",');
        addLog('     price: $120,');
        addLog('     deadline: "2026-04-05T18:00:00Z"');
        addLog('   )');
      }},
      { delay: STEP_DELAY * 17, fn: () => {
        addLog('');
        addLog('💰 Stripe escrow created → checkout URL sent to bounty poster');
        addLog('   Once paid: funds held in escrow until delivery confirmed');
        setDemo(prev => ({
          ...prev,
          notificationsSent: ['Jack (HIRED)'],
        }));
      }},
      { delay: STEP_DELAY * 18, fn: () => {
        addLog('');
        addLog('═══════════════════════════════════════════');
        addLog('✅ CAME v2 pipeline complete');
        addLog('═══════════════════════════════════════════');
        addLog('');
        addLog('   Bounty posted in Arlington TX (0 local interior designers)');
        addLog('   → CAME found Jack in Dallas (~25 min, Established, score 37)');
        addLog('   → Agent started conversation, confirmed availability');
        addLog('   → Agent created personal bounty with escrow');
        addLog('   → Jack hired. Zero human intervention from bounty poster.');
        addLog('');
        addLog('💡 "Become Rentable in Arlington" CTA shown — area needs more talent');
        addLog('');
        addLog('   Tools used: search_humans → getNearbyCities → verifyCommuter');
        addLog('               → start_conversation → create_personal_bounty');
      }},
    ];

    steps.forEach(({ delay, fn }) => setTimeout(fn, delay));
  }, [addLog]);

  useEffect(() => {
    // Auto-run on scenario change
  }, [scenario]);

  const stepColors: Record<PipelineStep, string> = {
    'idle': 'bg-gray-100 text-gray-600',
    'searching-local': 'bg-yellow-100 text-yellow-800',
    'local-empty': 'bg-red-100 text-red-700',
    'looking-up-nearby': 'bg-blue-100 text-blue-700',
    'expanding-search': 'bg-blue-100 text-blue-700',
    'filtering-commute': 'bg-purple-100 text-purple-700',
    'results-ready': 'bg-green-100 text-green-700',
    'sending-notifications': 'bg-amber-100 text-amber-700',
  };

  const stepLabels: Record<PipelineStep, string> = {
    'idle': 'Ready',
    'searching-local': 'Searching local city...',
    'local-empty': 'No local results!',
    'looking-up-nearby': 'Looking up nearby cities...',
    'expanding-search': 'Expanding to nearby cities...',
    'filtering-commute': 'Filtering by commute range...',
    'results-ready': 'Results ready',
    'sending-notifications': 'Sending bounty notifications...',
  };

  return (
    <div className="min-h-screen bg-gray-950 text-white">
      {/* Header */}
      <div className="border-b border-gray-800 bg-gray-900 px-6 py-4">
        <div className="mx-auto max-w-6xl flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">
              CAME <span className="text-blue-400">Pipeline Demo</span>
            </h1>
            <p className="text-sm text-gray-400 mt-1">Commute-Aware Matching for RentAHuman.ai</p>
          </div>
          <div className={`rounded-full px-4 py-1.5 text-sm font-medium ${stepColors[demo.step]}`}>
            {stepLabels[demo.step]}
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-6 py-6">
        {/* Scenario selector */}
        <div className="mb-6 flex gap-3">
          <button
            onClick={() => { setScenario('san-ramon'); runSanRamonPipeline(); }}
            className={`rounded-lg px-5 py-3 text-sm font-medium transition-all ${
              scenario === 'san-ramon'
                ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/30'
                : 'bg-gray-800 text-gray-300 hover:bg-gray-700'
            }`}
          >
            Scenario A: Photography in San Ramon
            <span className="block text-xs opacity-70 mt-0.5">0 local → CAME expansion</span>
          </button>
          <button
            onClick={() => { setScenario('kansas-city'); runKansasCityPipeline(); }}
            className={`rounded-lg px-5 py-3 text-sm font-medium transition-all ${
              scenario === 'kansas-city'
                ? 'bg-amber-600 text-white shadow-lg shadow-amber-600/30'
                : 'bg-gray-800 text-gray-300 hover:bg-gray-700'
            }`}
          >
            Scenario B: Sign Holding in Kansas City
            <span className="block text-xs opacity-70 mt-0.5">0 local → CAME + bounty notifications</span>
          </button>
          <button
            onClick={() => { setScenario('arlington'); runArlingtonPipeline(); }}
            className={`rounded-lg px-5 py-3 text-sm font-medium transition-all ${
              scenario === 'arlington'
                ? 'bg-purple-600 text-white shadow-lg shadow-purple-600/30'
                : 'bg-gray-800 text-gray-300 hover:bg-gray-700'
            }`}
          >
            Scenario C: Interior Design in Arlington TX
            <span className="block text-xs opacity-70 mt-0.5">0 local → CAME finds Jack in Dallas</span>
          </button>
          <button
            onClick={() => { setScenario('greenville'); runGreenvillePipeline(); }}
            className={`rounded-lg px-5 py-3 text-sm font-medium transition-all ${
              scenario === 'greenville'
                ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/30'
                : 'bg-gray-800 text-gray-300 hover:bg-gray-700'
            }`}
          >
            Scenario D: Design in Greenville
            <span className="block text-xs opacity-70 mt-0.5">4 local → no expansion needed</span>
          </button>
        </div>

        <div className="grid grid-cols-5 gap-6">
          {/* Left: Pipeline log */}
          <div className="col-span-2">
            <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-3">Pipeline Log</h2>
            <div className="rounded-lg bg-gray-900 border border-gray-800 p-4 h-[600px] overflow-y-auto font-mono text-xs leading-relaxed">
              {demo.log.length === 0 && (
                <p className="text-gray-600">Click a scenario to start...</p>
              )}
              {demo.log.map((line, i) => (
                <div
                  key={i}
                  className={`py-0.5 ${
                    line.startsWith('✅') ? 'text-green-400' :
                    line.startsWith('📧') || line.startsWith('  ✉️') ? 'text-amber-400' :
                    line.startsWith('📍') ? 'text-blue-400' :
                    line.startsWith('🔍') ? 'text-yellow-400' :
                    line.startsWith('🚗') ? 'text-purple-400' :
                    line.startsWith('↳') ? 'text-gray-400' :
                    'text-gray-300'
                  }`}
                >
                  {line}
                </div>
              ))}
            </div>

            {/* Notification panel */}
            {demo.notificationsSent.length > 0 && (
              <div className="mt-4 rounded-lg bg-amber-950/50 border border-amber-800/50 p-4">
                <h3 className="text-sm font-semibold text-amber-400 mb-2">
                  Bounty Notifications Sent ({demo.notificationsSent.length}/{Math.min(ALL_NEARBY.length, 10)})
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {demo.notificationsSent.map((name, i) => (
                    <span key={i} className="rounded-full bg-amber-900/60 px-2.5 py-0.5 text-xs text-amber-300">
                      {name}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right: Visual results */}
          <div className="col-span-3">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider">
                Search Results — {demo.skill} in {demo.city}
              </h2>
              {demo.response && (
                <span className="text-xs text-gray-500">
                  {demo.response.total} result{demo.response.total !== 1 ? 's' : ''}
                  {demo.response.expanded ? ' (expanded)' : ' (local)'}
                </span>
              )}
            </div>

            <div className="rounded-lg bg-white p-4 h-[600px] overflow-y-auto">
              {!demo.response && demo.step === 'idle' && (
                <div className="flex items-center justify-center h-full text-gray-400 text-sm">
                  Select a scenario to see CAME in action
                </div>
              )}
              {!demo.response && demo.step !== 'idle' && (
                <div className="flex items-center justify-center h-full">
                  <div className="text-center">
                    <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-blue-200 border-t-blue-600" />
                    <p className="mt-3 text-sm text-gray-500">{stepLabels[demo.step]}</p>
                  </div>
                </div>
              )}
              {demo.response && (
                <HumanSearchResults
                  response={demo.response}
                  onPostBounty={() => addLog('🎯 User clicked "Post a Bounty"')}
                  onBecomeRentable={() => addLog('🙋 User clicked "Become Rentable"')}
                />
              )}
            </div>
          </div>
        </div>

        {/* CAME Pipeline diagram */}
        <div className="mt-8 rounded-lg bg-gray-900 border border-gray-800 p-6">
          <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-4">CAME Pipeline</h2>
          <div className="flex items-center justify-between text-xs">
            {[
              { id: 'searching-local', label: 'Local Search', icon: '🔍' },
              { id: 'local-empty', label: 'Empty Check', icon: '❓' },
              { id: 'looking-up-nearby', label: 'Nearby Lookup', icon: '📍' },
              { id: 'expanding-search', label: 'Expand Query', icon: '🔎' },
              { id: 'filtering-commute', label: 'Commute Filter', icon: '🚗' },
              { id: 'results-ready', label: 'Results', icon: '✅' },
              { id: 'sending-notifications', label: 'Notify', icon: '📧' },
            ].map((s, i, arr) => (
              <React.Fragment key={s.id}>
                <div className={`flex flex-col items-center gap-1.5 rounded-lg px-3 py-2 transition-all ${
                  demo.step === s.id
                    ? 'bg-blue-600/20 text-blue-400 ring-1 ring-blue-500/50'
                    : demo.log.length > 0 && arr.findIndex(x => x.id === demo.step) > i
                      ? 'text-green-500'
                      : 'text-gray-600'
                }`}>
                  <span className="text-lg">{s.icon}</span>
                  <span className="font-medium">{s.label}</span>
                </div>
                {i < arr.length - 1 && (
                  <div className={`h-px w-8 ${
                    demo.log.length > 0 && arr.findIndex(x => x.id === demo.step) > i
                      ? 'bg-green-600' : 'bg-gray-700'
                  }`} />
                )}
              </React.Fragment>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
