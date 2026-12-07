import type { Env } from './env';
import { clinicGoogleToken } from './google/access-token';

/**
 * Scheduled work (wrangler.jsonc `triggers.crons`, PRD §8.6).
 * Booking housekeeping (expire holds, reminders, auto-reject reschedules) is added in P7.
 */
export async function runCron(cron: string, env: Env): Promise<void> {
  if (cron === '30 21 * * *') {
    await triggerRebuild(env);
    return;
  }
  await gmailHealthCheck(env);
}

/** Fails loudly in Worker logs if the clinic Google token was revoked (email and files would stop). */
async function gmailHealthCheck(env: Env): Promise<void> {
  if (!env.GOOGLE_REFRESH_TOKEN) return;
  try {
    await clinicGoogleToken(env);
  } catch (err) {
    console.error(
      'cron: clinic Google token health check FAILED; email and file storage are down.',
      err,
    );
  }
}

/** Nightly prerender refresh: fires the `rebuild` workflow via repository_dispatch. */
export async function triggerRebuild(env: Env): Promise<void> {
  if (!env.GITHUB_TOKEN || !env.GITHUB_REPO) return;
  const res = await fetch(`https://api.github.com/repos/${env.GITHUB_REPO}/dispatches`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${env.GITHUB_TOKEN}`,
      accept: 'application/vnd.github+json',
      'user-agent': 'doctors-portfolio-api',
    },
    body: JSON.stringify({ event_type: 'rebuild' }),
  });
  if (!res.ok) console.error(`cron: rebuild dispatch failed (${res.status})`);
}
