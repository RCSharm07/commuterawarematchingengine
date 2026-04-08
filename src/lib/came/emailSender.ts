import { Resend } from 'resend';
import type { Bounty } from './types';

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function getResendClient(): Resend {
  if (!process.env.RESEND_API_KEY) {
    throw new Error('RESEND_API_KEY environment variable is not set');
  }
  return new Resend(process.env.RESEND_API_KEY);
}

function buildSubject(bounty: Bounty): string {
  return `Bounty near you: ${escapeHtml(bounty.title)}`;
}

function buildHtml(bounty: Bounty, commuteMinutes: number): string {
  const bountyUrl = `https://rentahuman.ai/bounties/${encodeURIComponent(bounty.id)}`;

  return `
    <p>
      A new <strong>${escapeHtml(bounty.skill)}</strong> bounty was posted in
      <strong>${escapeHtml(bounty.city)}</strong>, just <strong>${commuteMinutes} minutes</strong>
      from you.
    </p>
    <p><strong>${escapeHtml(bounty.title)}</strong> — $${bounty.budget}</p>
    <p>${escapeHtml(bounty.description)}</p>
    <p>
      <a href="${bountyUrl}">View bounty on RentAHuman.ai</a>
    </p>
  `.trim();
}

/**
 * Sends a bounty notification email to a nearby human.
 * Returns true on success, false on any failure — never throws.
 */
export async function sendBountyNotification(
  to: string,
  bounty: Bounty,
  commuteMinutes: number
): Promise<boolean> {
  try {
    const resend = getResendClient();

    const { error } = await resend.emails.send({
      from: 'bounties@rentahuman.ai',
      to,
      subject: buildSubject(bounty),
      html: buildHtml(bounty, commuteMinutes),
    });

    if (error) {
      return false;
    }

    return true;
  } catch {
    return false;
  }
}
