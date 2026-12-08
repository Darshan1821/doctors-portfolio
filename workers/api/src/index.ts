import type { Env } from './env';
import { runCron } from './cron';
import { errorResponse, json, preflight, withCors } from './http';
import { Router } from './router';
import { approveDoctor, listUsers, rejectDoctor, setAdmin, suspendDoctor } from './routes/admin';
import {
  callIn,
  cancel,
  checkout,
  confirm,
  decideReschedule,
  hold,
  markRefunded,
  policy,
  reject,
  requestReschedule,
  reschedule,
  runningLate,
  setVisitStatus,
  slots,
  submitPayment,
  walkIn,
  setMeeting,
} from './routes/booking';
import { cloudinarySignature } from './routes/cloudinary';
import { submitApplication } from './routes/doctor';
import { feedbackConsent, publishFeedback, replyFeedback, submitFeedback } from './routes/feedback';
import { downloadFile, uploadFile } from './routes/files';
import { submitAppFeedback, submitQuery } from './routes/forms';
import { claim, listClaims, requestDeactivation } from './routes/privacy';
import { finalize as finalizeRx, verify as verifyRx } from './routes/rx';

export const router = new Router()
  .on('GET', '/health', async () => json({ ok: true }))
  .on('POST', '/forms/contact', submitQuery('general'))
  .on('POST', '/forms/ask-doctor', submitQuery('doctor'))
  .on('POST', '/forms/app-feedback', submitAppFeedback)
  .on('POST', '/uploads/cloudinary-signature', cloudinarySignature)
  .on('POST', '/files', uploadFile)
  .on('GET', '/files/:id', downloadFile)
  .on('POST', '/doctor/application', submitApplication)
  .on('GET', '/booking/slots', slots)
  .on('GET', '/booking/:id/checkout', checkout)
  .on('GET', '/booking/:id/policy', policy)
  .on('POST', '/booking/hold', hold)
  .on('POST', '/booking/walk-in', walkIn)
  .on('POST', '/booking/running-late', runningLate)
  .on('POST', '/booking/:id/payment', submitPayment)
  .on('POST', '/booking/:id/cancel', cancel)
  .on('POST', '/booking/:id/reschedule-request', requestReschedule)
  .on('POST', '/booking/:id/confirm', confirm)
  .on('POST', '/booking/:id/reject', reject)
  .on('POST', '/booking/:id/reschedule-decision', decideReschedule)
  .on('POST', '/booking/:id/reschedule', reschedule)
  .on('POST', '/booking/:id/status', setVisitStatus)
  .on('POST', '/booking/:id/call', callIn)
  .on('POST', '/booking/:id/refund', markRefunded)
  .on('POST', '/booking/:id/meeting', setMeeting)
  .on('POST', '/feedback', submitFeedback)
  .on('POST', '/feedback/:id/reply', replyFeedback)
  .on('POST', '/feedback/:id/publish', publishFeedback)
  .on('POST', '/feedback/:id/consent', feedbackConsent)
  .on('GET', '/privacy/claims', listClaims)
  .on('POST', '/privacy/claims/:id', claim)
  .on('POST', '/privacy/deactivate', requestDeactivation)
  .on('POST', '/rx/:id/finalize', finalizeRx)
  .on('GET', '/rx/verify/:code', verifyRx)
  .on('POST', '/admin/doctors/:uid/approve', approveDoctor)
  .on('POST', '/admin/doctors/:uid/reject', rejectDoctor)
  .on('POST', '/admin/doctors/:id/suspend', suspendDoctor)
  .on('GET', '/admin/users', listUsers)
  .on('POST', '/admin/users/:uid/admin', setAdmin);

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
