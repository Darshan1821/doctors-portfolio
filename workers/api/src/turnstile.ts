import type { Env } from './env';
import { HttpError } from './http';

/** Verifies a Cloudflare Turnstile token server-side (siteverify). Throws 403 on failure. */
export async function verifyTurnstile(token: unknown, request: Request, env: Env): Promise<void> {
  if (!env.TURNSTILE_SECRET) throw new Error('TURNSTILE_SECRET is not configured.');
  if (typeof token !== 'string' || !token || token.length > 2048) {
    throw new HttpError(403, 'captcha_failed', 'Please complete the spam check and try again.');
  }
  const form = new FormData();
  form.set('secret', env.TURNSTILE_SECRET);
  form.set('response', token);
  const ip = request.headers.get('cf-connecting-ip');
  if (ip) form.set('remoteip', ip);
  const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body: form,
  });
  const outcome = (await res.json().catch(() => ({}))) as { success?: boolean };
  if (!outcome.success) {
    throw new HttpError(
      403,
      'captcha_failed',
      'The spam check failed or expired. Please try again.',
    );
  }
}
