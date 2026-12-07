import type { Env } from './env';
import { runCron } from './cron';
import { errorResponse, json, preflight, withCors } from './http';
import { Router } from './router';
import { cloudinarySignature } from './routes/cloudinary';
import { downloadFile, uploadFile } from './routes/files';
import { submitAppFeedback, submitQuery } from './routes/forms';

export const router = new Router()
  .on('GET', '/health', async () => json({ ok: true }))
  .on('POST', '/forms/contact', submitQuery('general'))
  .on('POST', '/forms/ask-doctor', submitQuery('doctor'))
  .on('POST', '/forms/app-feedback', submitAppFeedback)
  .on('POST', '/uploads/cloudinary-signature', cloudinarySignature)
  .on('POST', '/files', uploadFile)
  .on('GET', '/files/:id', downloadFile);

export default {
  async fetch(request, env, ctx): Promise<Response> {
    if (request.method === 'OPTIONS') return preflight(request, env);
    let response: Response;
    try {
      response = await router.handle(request, env, ctx);
    } catch (err) {
      response = errorResponse(err);
    }
    return withCors(response, request, env);
  },

  async scheduled(controller, env, ctx): Promise<void> {
    ctx.waitUntil(runCron(controller.cron, env));
  },
} satisfies ExportedHandler<Env>;
