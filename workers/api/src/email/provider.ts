import type { Env } from '../env';
import { clinicGoogleToken } from '../google/access-token';
import { base64Url, buildMime, type EmailMessage } from './mime';

export type { EmailMessage } from './mime';

/** Swappable sender (PRD §8.1): Gmail today; a domain-based provider if a custom domain is added. */
export interface EmailProvider {
  send(message: EmailMessage): Promise<void>;
}

/** Sends as the clinic's own Gmail account via `gmail.send`, which keeps DMARC aligned. */
export class GmailProvider implements EmailProvider {
  constructor(private readonly env: Env) {}

  async send(message: EmailMessage): Promise<void> {
    const raw = base64Url(buildMime(this.env.GMAIL_SENDER!, message));
    const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${await clinicGoogleToken(this.env)}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ raw }),
    });
    if (!res.ok)
      throw new Error(`Gmail send failed (${res.status}): ${(await res.text()).slice(0, 200)}`);
  }
}

/** Development fallback when Gmail isn't configured: logs instead of sending. */
export class ConsoleProvider implements EmailProvider {
  async send(message: EmailMessage): Promise<void> {
    console.log(`[email] to=${message.to} subject=${message.subject}\n${message.text}`);
  }
}

/**
 * Applies the daily cap (Gmail consumer accounts allow ~500/day; we stay well below).
 * Over the cap, email is skipped and callers rely on in-app/push notifications.
 */
export class CappedProvider implements EmailProvider {
  constructor(
    private readonly inner: EmailProvider,
    private readonly kv: KVNamespace,
    private readonly cap: number,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async send(message: EmailMessage): Promise<void> {
    const key = `email:count:${this.now().toISOString().slice(0, 10)}`;
    const sent = Number((await this.kv.get(key)) ?? 0);
    if (sent >= this.cap) throw new Error(`Daily email cap (${this.cap}) reached; email skipped.`);
    await this.inner.send(message);
    await this.kv.put(key, String(sent + 1), { expirationTtl: 2 * 86400 });
  }
}

export function emailProvider(env: Env): EmailProvider {
  const configured =
    env.GOOGLE_CLIENT_ID &&
    env.GOOGLE_CLIENT_SECRET &&
    env.GOOGLE_REFRESH_TOKEN &&
    env.GMAIL_SENDER;
  const inner = configured ? new GmailProvider(env) : new ConsoleProvider();
  return new CappedProvider(inner, env.CACHE, Number(env.EMAIL_DAILY_CAP ?? 150));
}
