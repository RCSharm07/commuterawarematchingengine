/**
 * CAME profile field Firestore helpers
 * Thin wrappers that accept a db instance for testability.
 */
import { FieldValue } from 'firebase-admin/firestore';
import type { Firestore } from 'firebase-admin/firestore';
import type { CommuteMinutes, TransportMode } from './types';

/** Update commute preferences for a human profile */
export async function updateCommutePreferences(
  db: Firestore,
  humanId: string,
  maxCommuteMinutes: CommuteMinutes,
  transportMode: TransportMode | null
): Promise<void> {
  await db.collection('humans').doc(humanId).update({
    maxCommuteMinutes,
    transportMode,
  });
}

/** Update the isAvailableNow flag for a human profile */
export async function updateAvailability(
  db: Firestore,
  humanId: string,
  isAvailableNow: boolean
): Promise<void> {
  await db.collection('humans').doc(humanId).update({ isAvailableNow });
}

/** Atomically increment tasksCompleted by 1 on bounty completion */
export async function incrementTasksCompleted(
  db: Firestore,
  humanId: string
): Promise<void> {
  await db.collection('humans').doc(humanId).update({
    tasksCompleted: FieldValue.increment(1),
  });
}

/** Stamp lastLoginAt with the current time on every login/session */
export async function updateLastLogin(
  db: Firestore,
  humanId: string
): Promise<void> {
  await db.collection('humans').doc(humanId).update({
    lastLoginAt: new Date(),
  });
}
