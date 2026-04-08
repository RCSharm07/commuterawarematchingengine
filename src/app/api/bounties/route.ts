import { NextRequest, NextResponse } from 'next/server';
import { db, COLLECTIONS } from '@/lib/firebase/config';
import { verifyAuthToken } from '@/lib/firebase/auth';
import { notifyNearbyHumans } from '@/lib/came/notifyNearbyHumans';
import type { Bounty } from '@/lib/came/types';

interface CreateBountyBody {
  title: string;
  description: string;
  skill: string;
  city: string;
  state: string;
  country: string;
  budget: number;
  spotsAvailable: number;
}

function validateBody(body: Partial<CreateBountyBody>): string | null {
  const required: (keyof CreateBountyBody)[] = [
    'title',
    'description',
    'skill',
    'city',
    'state',
    'country',
    'budget',
    'spotsAvailable',
  ];

  for (const field of required) {
    if (body[field] === undefined || body[field] === null || body[field] === '') {
      return `Missing required field: ${field}`;
    }
  }

  if (typeof body.budget !== 'number' || body.budget <= 0) {
    return 'budget must be a positive number';
  }

  if (
    typeof body.spotsAvailable !== 'number' ||
    !Number.isInteger(body.spotsAvailable) ||
    body.spotsAvailable < 1
  ) {
    return 'spotsAvailable must be a positive integer';
  }

  return null;
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const uid = await verifyAuthToken(req);
  if (!uid) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: Partial<CreateBountyBody>;

  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const validationError = validateBody(body);
  if (validationError) {
    return NextResponse.json({ error: validationError }, { status: 400 });
  }

  const payload = body as CreateBountyBody;

  const docData = {
    title: payload.title,
    description: payload.description,
    skill: payload.skill,
    city: payload.city,
    state: payload.state,
    country: payload.country,
    budget: payload.budget,
    spotsAvailable: payload.spotsAvailable,
    status: 'open' as const,
    creatorId: uid,
    createdAt: new Date(),
  };

  let docRef: { id: string };

  try {
    docRef = await db.collection(COLLECTIONS.bounties).add(docData);
  } catch (err) {
    console.error('[POST /api/bounties] Firestore error:', err);
    return NextResponse.json({ error: 'Failed to create bounty' }, { status: 500 });
  }

  const bounty: Bounty = { id: docRef.id, ...docData };

  // Fire-and-forget: notify nearby humans without blocking the response
  notifyNearbyHumans(bounty).catch((err) => {
    console.error('[POST /api/bounties] Notification error:', err);
  });

  return NextResponse.json({ bounty }, { status: 201 });
}
