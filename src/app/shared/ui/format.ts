/** `12 Dec 2026, 4:05 pm` in the clinic's time zone. */
export function formatDateTime(value: Date | string | null | undefined): string {
  if (!value) return '—';
  const d = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata',
  });
}

export const doctorName = (d: { firstName?: string; lastName?: string }): string =>
  `Dr. ${d.firstName ?? ''} ${d.lastName ?? ''}`.replace(/\s+/g, ' ').trim();
