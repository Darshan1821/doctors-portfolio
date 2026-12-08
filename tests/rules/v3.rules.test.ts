import {
  RulesTestEnvironment,
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

/**
 * v3 platform collections (PRD §9): every role × collection × operation that
 * matters, especially the negative cases (other patients, no care link, admin
 * and clinical data, Worker-only writes).
 */
let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-doctors-portfolio-v3',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
});
afterAll(() => env.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const seed: [string, Record<string, unknown>][] = [
      ['doctors/docA', { firstName: 'A', status: 'approved', uid: 'docA', bio: 'x' }],
      ['doctors/docA/private/settings', { upiId: 'clinic@upi' }],
      ['doctors/docA/schedules/c1', { slotMinutes: 15 }],
      // Legacy profile: id predates sign-in, linked to docA by its `uid` field.
      ['doctors/legacy1', { firstName: 'S', status: true, uid: 'docA' }],
      ['careLinks/docA_p1', { source: 'booking', doctorUid: 'docA', patientId: 'p1' }],
      ['patients/p1', { name: 'Asha', accountUid: 'pat1', ownerUid: 'pat1' }],
      ['patients/p2', { name: 'Bina', accountUid: 'pat2', ownerUid: 'pat2' }],
      [
        'appointments/a1',
        { doctorUid: 'docA', patientId: 'p1', patientAccountUid: 'pat1', status: 'CONFIRMED' },
      ],
      ['appointments/a1/events/e1', { to: 'CONFIRMED' }],
      ['slotLocks/docA_c1_20261210_1000', { status: 'CONFIRMED' }],
      [
        'prescriptions/rxDraft',
        { doctorUid: 'docA', patientId: 'p1', patientAccountUid: 'pat1', status: 'draft' },
      ],
      [
        'prescriptions/rxFinal',
        { doctorUid: 'docA', patientId: 'p1', patientAccountUid: 'pat1', status: 'final' },
      ],
      ['reports/r1', { patientId: 'p1', patientAccountUid: 'pat1' }],
      ['clinicalNotes/n1', { doctorUid: 'docA', patientId: 'p1', text: 'note' }],
      ['notifications/pat1/items/i1', { title: 'Hi', read: false }],
      ['doctorApplications/applicant', { status: 'pending', name: 'New Doc' }],
      ['doctorApplications/approvedDoc', { status: 'approved', name: 'Old Doc' }],
      ['queries/qDoc', { doctorUid: 'docA', status: 'pending', message: 'Q' }],
      ['appFeedback/af1', { message: 'Nice', status: 'new' }],
      ['auditLog/l1', { action: 'x' }],
      ['files/f1', { key: 'report/p1/f1' }],
      ['privacyRequests/pat1', { uid: 'pat1', type: 'deactivate', status: 'open' }],
      [
        'feedback/a1',
        { appointmentId: 'a1', doctorUid: 'docA', patientAccountUid: 'pat1', rating: 5 },
      ],
    ];
    for (const [path, data] of seed) await setDoc(doc(db, path), data);
  });
});

const anon = () => env.unauthenticatedContext().firestore();
const as = (uid: string, claims: Record<string, unknown> = {}) =>
  env.authenticatedContext(uid, claims).firestore();
const pat1 = () => as('pat1');
const pat2 = () => as('pat2');
const docA = () => as('docA', { doctor: true });
const docB = () => as('docB', { doctor: true });
const admin = () => as('adm', { admin: true });

describe('clinical data', () => {
  it('appointments: the patient and the doctor only', async () => {
    await assertSucceeds(getDoc(doc(pat1(), 'appointments/a1')));
    await assertSucceeds(getDoc(doc(docA(), 'appointments/a1')));
    await assertSucceeds(getDoc(doc(pat1(), 'appointments/a1/events/e1')));
    await assertFails(getDoc(doc(pat2(), 'appointments/a1')));
    await assertFails(getDoc(doc(docB(), 'appointments/a1')));
    await assertFails(getDoc(doc(admin(), 'appointments/a1')));
    await assertFails(getDoc(doc(admin(), 'appointments/a1/events/e1')));
    await assertFails(updateDoc(doc(pat1(), 'appointments/a1'), { status: 'CANCELLED' }));
    await assertFails(setDoc(doc(pat1(), 'appointments/new'), { patientAccountUid: 'pat1' }));
  });

  it('appointment queries must be scoped to the caller', async () => {
    await assertSucceeds(
      getDocs(query(collection(pat1(), 'appointments'), where('patientAccountUid', '==', 'pat1'))),
    );
    await assertFails(getDocs(collection(pat1(), 'appointments')));
  });

  it('patients: self, owner, or care-linked doctor; never admin', async () => {
    await assertSucceeds(getDoc(doc(pat1(), 'patients/p1')));
    await assertSucceeds(getDoc(doc(docA(), 'patients/p1')));
    await assertFails(getDoc(doc(docA(), 'patients/p2')));
    await assertFails(getDoc(doc(pat2(), 'patients/p1')));
    await assertFails(getDoc(doc(admin(), 'patients/p1')));
  });

  it('patients: create family members, cannot hijack accounts', async () => {
    await assertSucceeds(
      setDoc(doc(pat1(), 'patients/kid'), { name: 'Kid', ownerUid: 'pat1', accountUid: null }),
    );
    await assertFails(
      setDoc(doc(pat1(), 'patients/x'), { name: 'X', ownerUid: 'pat1', accountUid: 'pat2' }),
    );
    await assertFails(setDoc(doc(pat1(), 'patients/y'), { name: 'Y', ownerUid: 'pat2' }));
    await assertSucceeds(updateDoc(doc(pat1(), 'patients/p1'), { name: 'Asha P' }));
    await assertFails(updateDoc(doc(pat1(), 'patients/p1'), { accountUid: 'pat2' }));
    await assertFails(deleteDoc(doc(pat1(), 'patients/p1')));
  });

  it('prescriptions: patient sees final only; doctor drafts with a care link; never deleted', async () => {
    await assertSucceeds(getDoc(doc(pat1(), 'prescriptions/rxFinal')));
    await assertFails(getDoc(doc(pat1(), 'prescriptions/rxDraft')));
    await assertSucceeds(getDoc(doc(docA(), 'prescriptions/rxDraft')));
    await assertFails(getDoc(doc(admin(), 'prescriptions/rxFinal')));

    const draft = {
      doctorUid: 'docA',
      patientId: 'p1',
      patientAccountUid: 'pat1',
      status: 'draft',
    };
    await assertSucceeds(setDoc(doc(docA(), 'prescriptions/new'), draft));
    await assertFails(setDoc(doc(docA(), 'prescriptions/new2'), { ...draft, patientId: 'p2' }));
    await assertFails(setDoc(doc(docB(), 'prescriptions/new3'), { ...draft, doctorUid: 'docB' }));
    await assertFails(setDoc(doc(docA(), 'prescriptions/new4'), { ...draft, status: 'final' }));
    await assertSucceeds(updateDoc(doc(docA(), 'prescriptions/rxDraft'), { notes: 'x' }));
    await assertFails(updateDoc(doc(docA(), 'prescriptions/rxDraft'), { status: 'final' }));
    await assertFails(updateDoc(doc(docA(), 'prescriptions/rxFinal'), { notes: 'x' }));
    await assertFails(deleteDoc(doc(docA(), 'prescriptions/rxDraft')));

    // The patient's records page and the "prescription for this visit" lookup.
    const mine = collection(pat1(), 'prescriptions');
    await assertSucceeds(
      getDocs(
        query(mine, where('patientAccountUid', '==', 'pat1'), where('status', '==', 'final')),
      ),
    );
    await assertSucceeds(
      getDocs(
        query(
          mine,
          where('patientAccountUid', '==', 'pat1'),
          where('status', '==', 'final'),
          where('appointmentId', '==', 'a1'),
        ),
      ),
    );
    // Without the status filter the query could include drafts: refused.
    await assertFails(getDocs(query(mine, where('patientAccountUid', '==', 'pat1'))));
    // The doctor's per-patient list.
    await assertSucceeds(
      getDocs(
        query(
          collection(docA(), 'prescriptions'),
          where('doctorUid', '==', 'docA'),
          where('patientId', '==', 'p1'),
        ),
      ),
    );
  });

  it('reports and clinical notes', async () => {
    await assertSucceeds(getDoc(doc(pat1(), 'reports/r1')));
    await assertSucceeds(getDoc(doc(docA(), 'reports/r1')));
    await assertFails(getDoc(doc(docB(), 'reports/r1')));
    await assertFails(getDoc(doc(admin(), 'reports/r1')));
    await assertFails(
      setDoc(doc(pat1(), 'reports/r2'), { patientId: 'p1', patientAccountUid: 'pat1' }),
    );

    await assertSucceeds(getDoc(doc(docA(), 'clinicalNotes/n1')));
    await assertFails(getDoc(doc(pat1(), 'clinicalNotes/n1')));
    await assertFails(getDoc(doc(admin(), 'clinicalNotes/n1')));
    await assertSucceeds(
      setDoc(doc(docA(), 'clinicalNotes/n2'), { doctorUid: 'docA', patientId: 'p1', text: 't' }),
    );
    await assertFails(
      setDoc(doc(docA(), 'clinicalNotes/n3'), { doctorUid: 'docA', patientId: 'p2', text: 't' }),
    );
    await assertFails(deleteDoc(doc(docA(), 'clinicalNotes/n1')));
  });

  it('care links: the doctor reads their own, nobody writes', async () => {
    await assertSucceeds(getDoc(doc(docA(), 'careLinks/docA_p1')));
    await assertFails(getDoc(doc(docB(), 'careLinks/docA_p1')));
    await assertFails(setDoc(doc(docB(), 'careLinks/docB_p1'), { source: 'forged' }));
    await assertSucceeds(
      getDocs(query(collection(docA(), 'careLinks'), where('doctorUid', '==', 'docA'))),
    );
    await assertFails(
      getDocs(query(collection(docB(), 'careLinks'), where('doctorUid', '==', 'docA'))),
    );
    await assertFails(getDocs(collection(docA(), 'careLinks')));
  });
});

describe('doctor profile and workspace', () => {
  it('doctor edits own profile fields, never status', async () => {
    await assertSucceeds(
      updateDoc(doc(docA(), 'doctors/docA'), { bio: 'Updated', published: true }),
    );
    await assertFails(updateDoc(doc(docA(), 'doctors/docA'), { status: 'suspended' }));
    await assertFails(updateDoc(doc(docB(), 'doctors/docA'), { bio: 'Hacked' }));
    await assertFails(updateDoc(doc(pat1(), 'doctors/docA'), { bio: 'Hacked' }));
  });

  it('private settings are the doctor’s only; schedules are public-read', async () => {
    await assertSucceeds(getDoc(doc(docA(), 'doctors/docA/private/settings')));
    await assertFails(getDoc(doc(anon(), 'doctors/docA/private/settings')));
    await assertFails(getDoc(doc(admin(), 'doctors/docA/private/settings')));
    await assertSucceeds(getDoc(doc(anon(), 'doctors/docA/schedules/c1')));
    await assertFails(setDoc(doc(docB(), 'doctors/docA/schedules/c1'), { slotMinutes: 5 }));
  });

  it('a legacy profile linked by uid is editable by that doctor only', async () => {
    await assertSucceeds(updateDoc(doc(docA(), 'doctors/legacy1'), { bio: 'Hello' }));
    await assertFails(updateDoc(doc(docA(), 'doctors/legacy1'), { uid: 'docB' }));
    await assertFails(updateDoc(doc(docB(), 'doctors/legacy1'), { bio: 'Hacked' }));
    await assertSucceeds(setDoc(doc(docA(), 'doctors/legacy1/schedules/c1'), { slotMinutes: 20 }));
    await assertSucceeds(
      setDoc(doc(docA(), 'doctors/legacy1/private/settings'), { upiId: 'x@upi' }),
    );
    await assertSucceeds(setDoc(doc(docA(), 'doctors/legacy1/leaves/l1'), { from: '2026-12-24' }));
    await assertFails(setDoc(doc(docB(), 'doctors/legacy1/leaves/l1'), { from: '2026-12-24' }));
    await assertFails(getDoc(doc(docB(), 'doctors/legacy1/private/settings')));
  });

  it('templates, medicines, protocols are per doctor', async () => {
    await assertSucceeds(setDoc(doc(docA(), 'prescriptionTemplates/docA_c1'), { paper: 'A4' }));
    await assertFails(setDoc(doc(docB(), 'prescriptionTemplates/docA_c1'), { paper: 'A4' }));
    await assertSucceeds(setDoc(doc(docA(), 'medicines/docA/items/m1'), { name: 'Triphala' }));
    await assertFails(getDocs(collection(docB(), 'medicines/docA/items')));
  });

  it('doctor reads and answers only their own questions', async () => {
    await assertSucceeds(getDoc(doc(docA(), 'queries/qDoc')));
    await assertFails(getDoc(doc(docB(), 'queries/qDoc')));
    await assertSucceeds(
      updateDoc(doc(docA(), 'queries/qDoc'), { status: 'answered', reply: 'Yes' }),
    );
    await assertFails(updateDoc(doc(docA(), 'queries/qDoc'), { doctorUid: 'docB' }));
  });

  it('FAQ/blog authoring: own documents only', async () => {
    await assertSucceeds(
      setDoc(doc(docA(), 'faqs/fA'), { authorUid: 'docA', question: 'Q', active: false }),
    );
    await assertFails(
      setDoc(doc(docA(), 'faqs/fB'), { authorUid: 'docB', question: 'Q', active: true }),
    );
    await assertSucceeds(updateDoc(doc(docA(), 'faqs/fA'), { active: true }));
    await assertFails(updateDoc(doc(docA(), 'faqs/fA'), { authorUid: 'docB' }));
    await assertFails(updateDoc(doc(docB(), 'faqs/fA'), { active: false }));
    await assertFails(setDoc(doc(pat1(), 'blogs/bX'), { authorUid: 'pat1', status: true }));
    await assertSucceeds(setDoc(doc(docA(), 'blogs/bA'), { authorUid: 'docA', status: false }));
    await assertFails(deleteDoc(doc(docB(), 'blogs/bA')));
    await assertSucceeds(deleteDoc(doc(docA(), 'blogs/bA')));
  });
});

describe('clinic holidays', () => {
  it('anyone reads, only admins write, ids are dates', async () => {
    await assertSucceeds(
      setDoc(doc(admin(), 'clinics/c1/holidays/2026-11-08'), { name: 'Diwali' }),
    );
    await assertFails(setDoc(doc(admin(), 'clinics/c1/holidays/diwali'), { name: 'Diwali' }));
    await assertFails(setDoc(doc(docA(), 'clinics/c1/holidays/2026-11-09'), { name: 'X' }));
    await assertSucceeds(getDocs(collection(anon(), 'clinics/c1/holidays')));
  });
});

describe('accounts and onboarding', () => {
  it('users: own profile with whitelisted fields', async () => {
    await assertSucceeds(setDoc(doc(pat1(), 'users/pat1'), { name: 'Asha', language: 'gu' }));
    await assertFails(setDoc(doc(pat1(), 'users/pat1'), { name: 'Asha', roles: ['admin'] }));
    await assertFails(setDoc(doc(pat1(), 'users/pat1'), { language: 'fr' }));
    await assertFails(setDoc(doc(pat2(), 'users/pat1'), { name: 'X' }));
    await assertSucceeds(setDoc(doc(pat1(), 'users/pat1/fcmTokens/tok123'), { userAgent: 'x' }));
    await assertFails(setDoc(doc(pat2(), 'users/pat1/fcmTokens/tok123'), { userAgent: 'x' }));
  });

  it('notifications: own, can only flip `read`', async () => {
    await assertSucceeds(updateDoc(doc(pat1(), 'notifications/pat1/items/i1'), { read: true }));
    await assertFails(updateDoc(doc(pat1(), 'notifications/pat1/items/i1'), { title: 'Edited' }));
    await assertFails(getDoc(doc(pat2(), 'notifications/pat1/items/i1')));
    await assertFails(
      setDoc(doc(pat1(), 'notifications/pat1/items/i2'), { title: 'Fake', read: false }),
    );
  });

  it('doctor applications: applicant edits while pending; cannot self-approve', async () => {
    const applicant = () => as('applicant');
    await assertSucceeds(
      updateDoc(doc(applicant(), 'doctorApplications/applicant'), { name: 'New Doctor' }),
    );
    await assertFails(
      updateDoc(doc(applicant(), 'doctorApplications/applicant'), { status: 'approved' }),
    );
    await assertFails(
      updateDoc(doc(as('approvedDoc'), 'doctorApplications/approvedDoc'), { name: 'X' }),
    );
    await assertSucceeds(
      setDoc(doc(as('fresh'), 'doctorApplications/fresh'), { status: 'pending', name: 'F' }),
    );
    await assertFails(
      setDoc(doc(as('fresh2'), 'doctorApplications/fresh2'), { status: 'approved' }),
    );
    await assertFails(setDoc(doc(as('x'), 'doctorApplications/other'), { status: 'pending' }));
    await assertSucceeds(getDoc(doc(admin(), 'doctorApplications/applicant')));
    await assertFails(getDoc(doc(pat1(), 'doctorApplications/applicant')));
  });
});

describe('engagement', () => {
  it('visit feedback: patient and doctor read their own; every write is the Worker’s', async () => {
    await assertSucceeds(getDoc(doc(pat1(), 'feedback/a1')));
    await assertSucceeds(getDoc(doc(docA(), 'feedback/a1')));
    await assertFails(getDoc(doc(pat2(), 'feedback/a1')));
    await assertFails(getDoc(doc(docB(), 'feedback/a1')));
    await assertSucceeds(
      getDocs(query(collection(docA(), 'feedback'), where('doctorUid', '==', 'docA'))),
    );
    await assertSucceeds(
      getDocs(query(collection(pat1(), 'feedback'), where('patientAccountUid', '==', 'pat1'))),
    );
    await assertFails(updateDoc(doc(docA(), 'feedback/a1'), { doctorReply: 'Thanks' }));
    await assertFails(updateDoc(doc(pat1(), 'feedback/a1'), { rating: 1 }));
    await assertFails(
      setDoc(doc(pat1(), 'feedback/a9'), { appointmentId: 'a9', patientAccountUid: 'pat1' }),
    );
  });

  it('privacy requests: own and admin read; only the Worker writes', async () => {
    await assertSucceeds(getDoc(doc(pat1(), 'privacyRequests/pat1')));
    await assertSucceeds(getDoc(doc(admin(), 'privacyRequests/pat1')));
    await assertFails(getDoc(doc(pat2(), 'privacyRequests/pat1')));
    await assertFails(setDoc(doc(pat2(), 'privacyRequests/pat2'), { type: 'deactivate' }));
  });

  it('notifications: list own newest first', async () => {
    const items = (db: ReturnType<typeof pat1>, uid: string) =>
      getDocs(
        query(
          collection(db, `notifications/${uid}/items`),
          orderBy('createdAt', 'desc'),
          limit(10),
        ),
      );
    await assertSucceeds(items(pat1(), 'pat1'));
    await assertFails(items(pat2(), 'pat1'));
  });
});

describe('Worker-only and admin-only', () => {
  it('slot locks are public-read, never client-written', async () => {
    await assertSucceeds(getDoc(doc(anon(), 'slotLocks/docA_c1_20261210_1000')));
    await assertFails(setDoc(doc(pat1(), 'slotLocks/docA_c1_20261210_1015'), { status: 'HELD' }));
  });

  it('appFeedback and auditLog are admin-read; files are closed to everyone', async () => {
    await assertSucceeds(getDoc(doc(admin(), 'appFeedback/af1')));
    await assertFails(getDoc(doc(docA(), 'appFeedback/af1')));
    await assertFails(setDoc(doc(anon(), 'appFeedback/x'), { message: 'spam' }));
    await assertSucceeds(getDoc(doc(admin(), 'auditLog/l1')));
    await assertFails(setDoc(doc(admin(), 'auditLog/l2'), { action: 'forged' }));
    await assertFails(getDoc(doc(admin(), 'files/f1')));
    await assertFails(getDoc(doc(pat1(), 'files/f1')));
  });
});
