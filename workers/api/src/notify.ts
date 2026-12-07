import type { Env } from './env';
import { emailProvider, type EmailMessage } from './email/provider';
import { Firestore } from './firestore/client';
import { SERVER_TIME } from './firestore/values';
import { SCOPES, serviceAccountToken } from './google/access-token';

export interface Notice {
  /** Signed-in recipient: gets an in-app item and web push. */
  uid?: string;
  /** Email recipient (may be someone without an account, e.g. the admin inbox). */
  email?: string;
  replyTo?: string;
  type: string;
  title: string;
  body: string;
  /** App-relative link, e.g. `/doctor/queries`. */
  link?: string;
}

export interface NoticeResult {
  inApp: boolean;
  push: number;
  email: boolean;
}

/**
 * Fans a notice out to in-app (Firestore), FCM web push and email (PRD §8.6).
 * Each channel is best-effort and independent: a failure is logged, never thrown,
 * because the triggering write has already succeeded.
 */
export async function notify(
  env: Env,
  notice: Notice,
  db = new Firestore(env),
): Promise<NoticeResult> {
  const result: NoticeResult = { inApp: false, push: 0, email: false };
  const link = notice.link ? new URL(notice.link, env.SITE_URL).toString() : undefined;

  if (notice.uid) {
    try {
      await db.create(`notifications/${notice.uid}/items/${crypto.randomUUID()}`, {
        type: notice.type,
        title: notice.title,
        body: notice.body.slice(0, 500),
        link: notice.link ?? null,
        read: false,
        createdAt: SERVER_TIME,
      });
      result.inApp = true;
    } catch (err) {
      console.error('notify: in-app failed', err);
    }
    try {
      result.push = await pushToUser(env, db, notice.uid, notice.title, notice.body, link);
    } catch (err) {
      console.error('notify: push failed', err);
    }
  }

  if (notice.email) {
    const message: EmailMessage = {
      to: notice.email,
      replyTo: notice.replyTo,
      subject: notice.title,
      text: link ? `${notice.body}\n\nOpen: ${link}` : notice.body,
    };
    try {
      await emailProvider(env).send(message);
      result.email = true;
    } catch (err) {
      console.error('notify: email failed', err);
    }
  }
  return result;
}

/** Sends to every registered device (`users/{uid}/fcmTokens/{token}`); prunes dead tokens. */
async function pushToUser(
  env: Env,
  db: Firestore,
  uid: string,
  title: string,
  body: string,
  link?: string,
): Promise<number> {
  const tokens = await db.query('fcmTokens', { parent: `users/${uid}`, limit: 10 });
  if (!tokens.length) return 0;
  const access = await serviceAccountToken(env, [SCOPES.messaging]);
  let delivered = 0;
  for (const t of tokens) {
    const res = await fetch(
      `https://fcm.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/messages:send`,
      {
        method: 'POST',
        headers: { authorization: `Bearer ${access}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          message: {
            token: t.id,
            notification: { title, body: body.slice(0, 240) },
            webpush: link ? { fcm_options: { link } } : undefined,
          },
        }),
      },
    );
    if (res.ok) delivered++;
    else if (res.status === 404 || res.status === 400) {
      // UNREGISTERED / INVALID_ARGUMENT: the browser dropped this subscription.
      await db.commit([{ op: 'delete', path: t.path }]).catch(() => undefined);
    }
  }
  return delivered;
}
