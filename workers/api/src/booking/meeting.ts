import type { Env } from '../env';
import { clinicGoogleToken } from '../google/access-token';

/**
 * Video links for online consultations (DOC-18). Free either way:
 * - `MEETING_PROVIDER=meet`: a Google Meet link from an event in the clinic
 *   account's own calendar (Calendar API, scope `calendar.events` on the same
 *   refresh token as Gmail and Drive). If that fails for any reason (scope not
 *   granted, API off, quota), a Jitsi room is used instead.
 * - otherwise: a Jitsi Meet room with an unguessable name. Patients join from
 *   the browser without an account; meet.jit.si asks the first person in the
 *   room (the doctor) to sign in once, with Google for example.
 * The doctor can always replace the link with their own (`POST /booking/:id/meeting`).
 */
export interface Meeting {
  link: string;
  /** Clinic calendar event behind a Meet link, deleted when the visit is cancelled. */
  eventId: string | null;
}

const CALENDAR = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
const ALPHABET = 'abcdefghijkmnopqrstuvwxyz23456789';

export function jitsiLink(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const name = [...bytes].map((b) => ALPHABET[b % ALPHABET.length]).join('');
  return `https://meet.jit.si/AyurvedaConsult-${name}`;
}

interface MeetingFor {
  startAt: Date;
  endAt: Date;
  payment: { ref: string };
}

/** A new meeting for an appointment; never throws (falls back to Jitsi). */
export async function createMeeting(env: Env, id: string, a: MeetingFor): Promise<Meeting> {
  if (env.MEETING_PROVIDER === 'meet') {
    try {
      return await googleMeet(env, id, a);
    } catch (err) {
      console.warn('Google Meet link failed, using Jitsi', err);
    }
  }
  return { link: jitsiLink(), eventId: null };
}

async function googleMeet(env: Env, id: string, a: MeetingFor): Promise<Meeting> {
  const token = await clinicGoogleToken(env);
  const res = await fetch(`${CALENDAR}?conferenceDataVersion=1&sendUpdates=none`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    // No patient details in the calendar: the app holds those.
    body: JSON.stringify({
      summary: 'Online consultation',
      description: `Booking ${a.payment.ref}. Details in the doctor's app.`,
      start: { dateTime: new Date(a.startAt).toISOString() },
      end: { dateTime: new Date(a.endAt).toISOString() },
      visibility: 'private',
      reminders: { useDefault: false },
      conferenceData: {
        createRequest: {
          requestId: `${id}-${Date.now()}`,
          conferenceSolutionKey: { type: 'hangoutsMeet' },
        },
      },
    }),
  });
  const body = (await res.json().catch(() => ({}))) as {
    id?: string;
    hangoutLink?: string;
    conferenceData?: { entryPoints?: { entryPointType?: string; uri?: string }[] };
  };
  if (!res.ok || !body.id) throw new Error(`Calendar API ${res.status}`);
  const link =
    body.hangoutLink ??
    body.conferenceData?.entryPoints?.find((e) => e.entryPointType === 'video')?.uri;
  if (!link?.startsWith('https://meet.google.com/')) {
    await dropMeeting(env, body.id);
    throw new Error('Calendar event has no Meet link');
  }
  return { link, eventId: body.id };
}

/** Best effort: removes the clinic calendar event of a Meet link. */
export async function dropMeeting(env: Env, eventId: string | null | undefined): Promise<void> {
  if (!eventId) return;
  try {
    const token = await clinicGoogleToken(env);
    await fetch(`${CALENDAR}/${encodeURIComponent(eventId)}?sendUpdates=none`, {
      method: 'DELETE',
      headers: { authorization: `Bearer ${token}` },
    });
  } catch (err) {
    console.warn('Could not delete the meeting event', err);
  }
}

/** A link the doctor pasted: https only, no spaces, sensible length. */
export function cleanMeetingLink(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const link = value.trim();
  if (link.length > 500 || /\s/.test(link)) return null;
  try {
    const url = new URL(link);
    return url.protocol === 'https:' && url.hostname.includes('.') ? url.toString() : null;
  } catch {
    return null;
  }
}
