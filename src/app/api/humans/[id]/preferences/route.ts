/**
 * PATCH /api/humans/[id]/preferences
 * Updates CAME commute preferences and/or availability for a human profile.
 */
import type { NextRequest } from 'next/server';
import { db } from '@/lib/firebase/config';
import { verifyAuthToken } from '@/lib/firebase/auth';
import {
  updateCommutePreferences,
  updateAvailability,
} from '@/lib/came/profileFields';
import { COMMUTE_OPTIONS, TRANSPORT_MODES } from '@/lib/came/types';
import type { CommuteMinutes, TransportMode } from '@/lib/came/types';

const VALID_COMMUTE_MINUTES = new Set<CommuteMinutes | null>(
  COMMUTE_OPTIONS.map((o) => o.value)
);
const VALID_TRANSPORT_MODES = new Set<string>(TRANSPORT_MODES);

interface PreferencesBody {
  maxCommuteMinutes?: CommuteMinutes;
  transportMode?: TransportMode | null;
  isAvailableNow?: boolean;
}

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function PATCH(req: NextRequest, ctx: RouteParams) {
  const uid = await verifyAuthToken(req);
  if (!uid) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await ctx.params;

  if (uid !== id) {
    return Response.json({ error: 'Forbidden: cannot modify another user\'s preferences' }, { status: 403 });
  }

  let body: PreferencesBody;
  try {
    body = (await req.json()) as PreferencesBody;
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const hasCommute =
    'maxCommuteMinutes' in body || 'transportMode' in body;
  const hasAvailability = 'isAvailableNow' in body;

  if (!hasCommute && !hasAvailability) {
    return Response.json(
      { error: 'Body must include at least one of: maxCommuteMinutes, transportMode, isAvailableNow' },
      { status: 400 }
    );
  }

  // Validate commute fields when present
  if (hasCommute) {
    const { maxCommuteMinutes, transportMode } = body;

    if (
      'maxCommuteMinutes' in body &&
      !VALID_COMMUTE_MINUTES.has(maxCommuteMinutes as CommuteMinutes)
    ) {
      return Response.json(
        { error: `Invalid maxCommuteMinutes: ${maxCommuteMinutes}. Allowed: ${[...VALID_COMMUTE_MINUTES].join(', ')}` },
        { status: 400 }
      );
    }

    if (
      'transportMode' in body &&
      transportMode !== null &&
      transportMode !== undefined &&
      !VALID_TRANSPORT_MODES.has(transportMode as string)
    ) {
      return Response.json(
        { error: `Invalid transportMode: ${transportMode}. Allowed: ${TRANSPORT_MODES.join(', ')}` },
        { status: 400 }
      );
    }
  }

  // Validate availability field when present
  if (hasAvailability && typeof body.isAvailableNow !== 'boolean') {
    return Response.json(
      { error: `isAvailableNow must be a boolean, got: ${typeof body.isAvailableNow}` },
      { status: 400 }
    );
  }

  try {
    if (hasCommute) {
      const maxCommuteMinutes =
        'maxCommuteMinutes' in body ? (body.maxCommuteMinutes as CommuteMinutes) : null;
      const transportMode =
        'transportMode' in body ? (body.transportMode as TransportMode | null) : null;

      await updateCommutePreferences(db, id, maxCommuteMinutes, transportMode);
    }

    if (hasAvailability) {
      await updateAvailability(db, id, body.isAvailableNow as boolean);
    }

    return Response.json({ success: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return Response.json({ error: `Failed to update preferences: ${message}` }, { status: 500 });
  }
}
