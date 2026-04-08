/**
 * CAME — Stale Bounty Reactivation
 *
 * Identifies open bounties that have gone stale (no applications, past deadline,
 * or low engagement after several days) and builds reactivation plans with
 * expanded search and proactive candidate outreach.
 */

import { decomposeTask } from '@/lib/came/capabilityMatch';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface StaleBounty {
  id: string;
  title: string;
  description: string;
  skillsNeeded: string[];
  city: string;
  state: string;
  country: string;
  applicationCount: number;
  daysSinceCreation: number;
  staleness: 'critical' | 'stale' | 'aging';
  reason: string;
}

export interface ReactivationPlan {
  bounty: StaleBounty;
  searchTerms: string[];
  expandedSearch: boolean;
  estimatedCandidates: number;
  actions: string[];
}

// ---------------------------------------------------------------------------
// Input type for raw bounty data
// ---------------------------------------------------------------------------

interface RawBounty {
  id: string;
  title: string;
  description: string;
  skillsNeeded: string[];
  status: string;
  location: { city?: string; state?: string; country?: string };
  applicationCount: number;
  createdAt: string;
  deadline?: string;
}

// ---------------------------------------------------------------------------
// Staleness ordering for sorting
// ---------------------------------------------------------------------------

const STALENESS_ORDER: Record<StaleBounty['staleness'], number> = {
  critical: 0,
  stale: 1,
  aging: 2,
};

// ---------------------------------------------------------------------------
// identifyStaleBounties
// ---------------------------------------------------------------------------

/**
 * Scan a list of bounties and return those that need reactivation attention.
 *
 * Staleness levels:
 *  - critical: 0 apps AND (deadline passed OR daysSinceCreation > 5)
 *  - stale:    0 apps AND daysSinceCreation > 2
 *  - aging:    applicationCount < 3 AND daysSinceCreation > 3
 *
 * Only open bounties are considered. Results are sorted: critical → stale → aging.
 */
export function identifyStaleBounties(bounties: RawBounty[]): StaleBounty[] {
  const now = Date.now();

  const stale = bounties
    .filter((b) => b.status === 'open')
    .reduce<StaleBounty[]>((acc, b) => {
      const daysSinceCreation = Math.floor(
        (now - new Date(b.createdAt).getTime()) / (1000 * 60 * 60 * 24)
      );
      const deadlinePassed = b.deadline ? new Date(b.deadline).getTime() < now : false;

      let staleness: StaleBounty['staleness'] | null = null;
      let reason = '';

      if (b.applicationCount === 0 && (deadlinePassed || daysSinceCreation > 5)) {
        staleness = 'critical';
        reason = deadlinePassed
          ? '0 applications and deadline has passed'
          : '0 applications after 5+ days';
      } else if (b.applicationCount === 0 && daysSinceCreation > 2) {
        staleness = 'stale';
        reason = `0 applications for ${daysSinceCreation} days`;
      } else if (b.applicationCount < 3 && daysSinceCreation > 3) {
        staleness = 'aging';
        reason = 'fewer than 3 applications after 3+ days';
      }

      if (staleness === null) return acc;

      acc.push({
        id: b.id,
        title: b.title,
        description: b.description,
        skillsNeeded: b.skillsNeeded,
        city: b.location.city ?? '',
        state: b.location.state ?? '',
        country: b.location.country ?? '',
        applicationCount: b.applicationCount,
        daysSinceCreation,
        staleness,
        reason,
      });

      return acc;
    }, []);

  return stale.sort(
    (a, b) => STALENESS_ORDER[a.staleness] - STALENESS_ORDER[b.staleness]
  );
}

// ---------------------------------------------------------------------------
// buildReactivationPlan
// ---------------------------------------------------------------------------

/**
 * Build a reactivation plan for a single stale bounty.
 *
 * - Uses skillsNeeded as search terms when available; falls back to decomposeTask.
 * - Always sets expandedSearch: true.
 * - Critical bounties get an additional "update description / raise price" action.
 * - estimatedCandidates = searchTerms.length * 3.
 */
export function buildReactivationPlan(staleBounty: StaleBounty): ReactivationPlan {
  const searchTerms: string[] =
    staleBounty.skillsNeeded.length > 0
      ? [...staleBounty.skillsNeeded]
      : decomposeTask(staleBounty.title).searchTerms;

  const actions: string[] = [
    'Search nearby cities with capability matching',
    'Contact top 3 candidates via conversation',
  ];

  if (staleBounty.staleness === 'critical') {
    actions.push('Consider updating bounty description or increasing price');
  }

  return {
    bounty: staleBounty,
    searchTerms,
    expandedSearch: true,
    estimatedCandidates: searchTerms.length * 3,
    actions,
  };
}

// ---------------------------------------------------------------------------
// generateReactivationReport
// ---------------------------------------------------------------------------

/**
 * Produce a human-readable text report grouping stale bounties by staleness level.
 */
export function generateReactivationReport(staleBounties: StaleBounty[]): string {
  if (staleBounties.length === 0) {
    return 'No stale bounties — all open bounties are receiving applications.';
  }

  const critical = staleBounties.filter((b) => b.staleness === 'critical');
  const stale = staleBounties.filter((b) => b.staleness === 'stale');
  const aging = staleBounties.filter((b) => b.staleness === 'aging');

  const lines: string[] = [
    'CAME Stale Bounty Report',
    '========================',
    `${staleBounties.length} bounties need attention:`,
    '',
  ];

  const formatBounty = (b: StaleBounty, action: string): string => {
    const deadlineNote =
      b.staleness === 'critical' && b.reason.includes('deadline') ? ', deadline passed' : '';
    return (
      `  - "${b.title}" — ${b.applicationCount} apps, ${b.daysSinceCreation} days${deadlineNote}\n` +
      `    → Action: ${action}`
    );
  };

  if (critical.length > 0) {
    lines.push('CRITICAL (0 apps, 5+ days):');
    critical.forEach((b) =>
      lines.push(formatBounty(b, 'expand search to nearby cities, contact top matches'))
    );
    lines.push('');
  }

  if (stale.length > 0) {
    lines.push('STALE (0 apps, 2+ days):');
    stale.forEach((b) =>
      lines.push(formatBounty(b, 'run capability matching, proactively message candidates'))
    );
    lines.push('');
  }

  if (aging.length > 0) {
    lines.push('AGING (<3 apps, 3+ days):');
    aging.forEach((b) =>
      lines.push(formatBounty(b, 'rank existing applications, expand to nearby cities'))
    );
    lines.push('');
  }

  return lines.join('\n').trimEnd();
}
