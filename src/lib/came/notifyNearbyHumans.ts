import { db, COLLECTIONS } from '../firebase/config';
import type { Bounty, HumanProfile, NearbyCityEntry } from './types';
import { MAX_NOTIFICATION_EMAILS, GHOST_THRESHOLD_DAYS } from './types';
import { getNearbyCities } from './getNearbyCities';
import { sendBountyNotification } from './emailSender';

interface NotifyResult {
  notified: number;
  skipped: number;
}

function ghostCutoffDate(): Date {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - GHOST_THRESHOLD_DAYS);
  return cutoff;
}

async function findLocalHumans(bounty: Bounty): Promise<HumanProfile[]> {
  const cutoff = ghostCutoffDate();

  const snap = await db
    .collection(COLLECTIONS.humans)
    .where('skills', 'array-contains', bounty.skill)
    .where('city', '==', bounty.city)
    .where('country', '==', bounty.country)
    .where('lastLoginAt', '>=', cutoff)
    .get();

  return snap.docs.map((doc) => doc.data() as HumanProfile);
}

async function findNearbyHumans(
  bounty: Bounty,
  nearbyCities: NearbyCityEntry[]
): Promise<HumanProfile[]> {
  if (nearbyCities.length === 0) return [];

  const cutoff = ghostCutoffDate();
  const cityNames = nearbyCities.map((c) => c.city);

  const snap = await db
    .collection(COLLECTIONS.humans)
    .where('skills', 'array-contains', bounty.skill)
    .where('city', 'in', cityNames)
    .where('country', '==', bounty.country)
    .where('lastLoginAt', '>=', cutoff)
    .get();

  return snap.docs.map((doc) => doc.data() as HumanProfile);
}

interface HumanWithCommute {
  human: HumanProfile;
  commuteMinutes: number;
}

function attachCommuteTimes(
  humans: HumanProfile[],
  nearbyCities: NearbyCityEntry[]
): HumanWithCommute[] {
  const cityToMinutes = new Map<string, number>(
    nearbyCities.map((c) => [c.city, c.minutes])
  );

  return humans
    .map((human) => {
      const commuteMinutes = cityToMinutes.get(human.city);
      if (commuteMinutes === undefined) return null;
      return { human, commuteMinutes };
    })
    .filter((entry): entry is HumanWithCommute => entry !== null);
}

function filterByCommute(entries: HumanWithCommute[]): HumanWithCommute[] {
  return entries.filter(
    ({ human, commuteMinutes }) =>
      human.maxCommuteMinutes !== null &&
      human.maxCommuteMinutes >= commuteMinutes
  );
}

function sortByCommute(entries: HumanWithCommute[]): HumanWithCommute[] {
  return [...entries].sort((a, b) => a.commuteMinutes - b.commuteMinutes);
}

/**
 * Notifies nearby humans about a new bounty when no local supply exists.
 * Sends up to MAX_NOTIFICATION_EMAILS emails, closest humans first.
 */
export async function notifyNearbyHumans(bounty: Bounty): Promise<NotifyResult> {
  const localHumans = await findLocalHumans(bounty);

  if (localHumans.length > 0) {
    return { notified: 0, skipped: 0 };
  }

  const nearbyCities = await getNearbyCities(
    bounty.city,
    bounty.state,
    bounty.country
  );

  if (nearbyCities.length === 0) {
    return { notified: 0, skipped: 0 };
  }

  const nearbyHumans = await findNearbyHumans(bounty, nearbyCities);

  const withCommutes = attachCommuteTimes(nearbyHumans, nearbyCities);
  const eligible = filterByCommute(withCommutes);
  const sorted = sortByCommute(eligible);
  const candidates = sorted.slice(0, MAX_NOTIFICATION_EMAILS);

  let notified = 0;
  let skipped = 0;

  for (const { human, commuteMinutes } of candidates) {
    const sent = await sendBountyNotification(human.email, bounty, commuteMinutes);
    if (sent) {
      notified++;
    } else {
      skipped++;
    }
  }

  return { notified, skipped };
}
