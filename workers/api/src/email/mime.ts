export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  replyTo?: string;
}

/** RFC 2047 encoded-word for non-ASCII headers (Gujarati/Hindi names in subjects). */
export function encodeHeader(value: string): string {
  const safe = value.replace(/[\r\n]+/g, ' ');
  if (/^[\x20-\x7E]*$/.test(safe)) return safe;
  return `=?UTF-8?B?${base64(new TextEncoder().encode(safe))}?=`;
}

/** Header-injection guard: an address must be a single plain mailbox. */
export function assertAddress(value: string): string {
  if (!/^[^@\s<>,;"]+@[^@\s<>,;"]+\.[^@\s<>,;"]+$/.test(value))
    throw new Error(`Invalid email address: ${value}`);
  return value;
}

/** Builds a UTF-8 plain-text RFC 5322 message. */
export function buildMime(from: string, msg: EmailMessage): string {
  const headers = [
    `From: ${encodeHeader('Dr. Shreya Patel Ayurveda')} <${assertAddress(from)}>`,
    `To: ${assertAddress(msg.to)}`,
    ...(msg.replyTo ? [`Reply-To: ${assertAddress(msg.replyTo)}`] : []),
    `Subject: ${encodeHeader(msg.subject)}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
  ];
  const body = base64(new TextEncoder().encode(msg.text)).replace(/(.{76})/g, '$1\r\n');
  return `${headers.join('\r\n')}\r\n\r\n${body}`;
}

export function base64(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

export function base64Url(text: string): string {
  return base64(new TextEncoder().encode(text))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}
