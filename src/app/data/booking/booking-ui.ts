import { Appointment, AppointmentStatus } from './types';

/** `upi://pay` link (NPCI deep-link spec) with the amount and reference filled in. */
export function upiUri(o: {
  upiId: string;
  payeeName: string;
  amount: number;
  ref: string;
}): string {
  const q = new URLSearchParams({
    pa: o.upiId,
    pn: o.payeeName,
    am: o.amount.toFixed(2),
    cu: 'INR',
    tn: o.ref,
  });
  return `upi://pay?${q.toString().replace(/\+/g, '%20')}`;
}

/** PNG data URL of a QR code; the library loads only when a QR is shown. */
export async function qrDataUrl(text: string): Promise<string> {
  const { toDataURL } = await import('qrcode');
  return toDataURL(text, { margin: 1, width: 240, errorCorrectionLevel: 'M' });
}

const stamp = (d: Date) =>
  new Date(d)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');

type CalendarAppointment = Pick<
  Appointment,
  'id' | 'doctorName' | 'locationName' | 'startAt' | 'endAt' | 'location' | 'meetingLink'
>;

const title = (a: CalendarAppointment) => `Consultation with ${a.doctorName}`;
/** Online visits: the video link is the place, so calendar apps show a Join link. */
const place = (a: CalendarAppointment) => a.meetingLink || a.locationName;
const details = (a: CalendarAppointment, siteUrl: string) =>
  (a.meetingLink ? `Join the video consultation: ${a.meetingLink}\n` : '') +
  `Booking details: ${siteUrl}/patient/appointments/${a.id}`;

/** Google Calendar "add event" link (PAT-18). */
export function googleCalendarUrl(a: CalendarAppointment, siteUrl: string): string {
  const q = new URLSearchParams({
    action: 'TEMPLATE',
    text: title(a),
    dates: `${stamp(a.startAt)}/${stamp(a.endAt)}`,
    location: place(a),
    details: details(a, siteUrl),
    ctz: 'Asia/Kolkata',
  });
  return `https://calendar.google.com/calendar/render?${q}`;
}

/** `.ics` file for Apple Calendar, Outlook and others (PAT-18). */
export function icsFile(a: CalendarAppointment, siteUrl: string): Blob {
  const esc = (s: string) => s.replace(/[\\;,]/g, (m) => `\\${m}`).replace(/\n/g, '\\n');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Ayurveda Clinic//Booking//EN',
    'BEGIN:VEVENT',
    `UID:${a.id}@clinic-booking`,
    `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(a.startAt)}`,
    `DTEND:${stamp(a.endAt)}`,
    `SUMMARY:${esc(title(a))}`,
    `LOCATION:${esc(place(a))}`,
    `DESCRIPTION:${esc(details(a, siteUrl))}`,
    ...(a.meetingLink ? [`URL:${a.meetingLink}`] : []),
    'BEGIN:VALARM',
    'TRIGGER:-PT2H',
    'ACTION:DISPLAY',
    `DESCRIPTION:${esc(title(a))}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
}

/** Saves a Blob as a file (browser only). */
export function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement('a'), { href: url, download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** "Tue 8 Dec · 10:30–10:45" in India time, whatever the device zone. */
export function slotLabel(a: Pick<Appointment, 'date' | 'start' | 'end'>): string {
  return `${dayLabel(a.date)} · ${to12h(a.start)}–${to12h(a.end)}`;
}

export function dayLabel(date: string, opts: Intl.DateTimeFormatOptions = {}): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
    ...opts,
  });
}

export function to12h(t: string): string {
  const [h, m] = t.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

/** True while the patient may still change or cancel online. */
export function beforeCutoff(a: Pick<Appointment, 'startAt'>, hours: number, now = new Date()) {
  return now.getTime() < new Date(a.startAt).getTime() - hours * 3_600_000;
}

/** Bookings that still lie ahead for the patient (not finished, not void). */
export const UPCOMING: AppointmentStatus[] = [
  'HELD',
  'REQUESTED',
  'PAYMENT_SUBMITTED',
  'CONFIRMED',
  'RESCHEDULE_REQUESTED',
  'CHECKED_IN',
];

/** What the patient should do next, in plain words; null when nothing. */
export function nextStep(a: Pick<Appointment, 'status' | 'payment'>): string | null {
  switch (a.status) {
    case 'HELD':
      return 'Pay and enter the UPI reference to keep this time.';
    case 'PAYMENT_SUBMITTED':
      return 'The doctor will confirm once they see your payment.';
    case 'REQUESTED':
      return a.payment.mode === 'clinic'
        ? 'Waiting for the doctor to confirm. You pay at the clinic.'
        : 'Waiting for the doctor to confirm.';
    case 'RESCHEDULE_REQUESTED':
      return 'Your new time is waiting for the doctor. Your current time stays booked.';
    default:
      return null;
  }
}

/** Newest first by start time. */
export const byStart = (dir: 1 | -1) => (a: Appointment, b: Appointment) =>
  dir * (new Date(a.startAt).getTime() - new Date(b.startAt).getTime());
