import {
  RulesTestEnvironment,
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-doctors-portfolio',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
});

afterAll(() => env.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'clinics/c1'), { name: 'Rajkot', status: true });
    await setDoc(doc(db, 'doctors/d1'), { firstName: 'Shreya', lastName: 'Patel', status: true });
    await setDoc(doc(db, 'queries/q1'), { patientName: 'A', status: 'pending' });
    await setDoc(doc(db, 'feedback/f-pub'), { patientName: 'B', status: true });
    await setDoc(doc(db, 'feedback/f-hidden'), { patientName: 'C', status: false });
    await setDoc(doc(db, 'faqs/faq-on'), { question: 'Q', active: true });
    await setDoc(doc(db, 'faqs/faq-off'), { question: 'Q', active: false });
    await setDoc(doc(db, 'blogs/b-draft'), { title: 'T', status: false });
  });
});

const anon = () => env.unauthenticatedContext().firestore();
const user = () => env.authenticatedContext('user-1').firestore();
const admin = () => env.authenticatedContext('admin-1', { admin: true }).firestore();

const validQuery = () => ({
  patientName: 'Asha',
  patientEmail: 'asha@example.com',
  patientMobileNo: '+91 98765 43210',
  message: 'I would like to book a consultation.',
  status: 'pending',
  createdAt: serverTimestamp(),
});

/** Exactly what the legacy feedback form submits today. */
const legacyFeedback = () => ({
  doctorId: 'd1',
  clinicId: 'c1',
  ratings: 5,
  patientName: 'Asha',
  patientEmail: 'asha@example.com',
  patientMobileNo: '9876543210',
  details: 'Very helpful consultation.',
  status: true,
  doctorName: 'Shreya Patel',
  clinicName: 'Rajkot',
});

describe('catalogue (legacy-compatible)', () => {
  it('anyone can read clinics and doctors', async () => {
    await assertSucceeds(getDocs(collection(anon(), 'clinics')));
    await assertSucceeds(getDoc(doc(anon(), 'doctors/d1')));
  });

  it('only admins can write catalogue', async () => {
    await assertFails(setDoc(doc(anon(), 'clinics/c2'), { name: 'X' }));
    await assertFails(setDoc(doc(user(), 'clinics/c2'), { name: 'X' }));
    await assertFails(updateDoc(doc(user(), 'doctors/d1'), { status: false }));
    await assertSucceeds(setDoc(doc(admin(), 'clinics/c2'), { name: 'X', status: true }));
  });
});

describe('queries (patient PII)', () => {
  it('anonymous can submit a valid query', async () => {
    await assertSucceeds(addDoc(collection(anon(), 'queries'), validQuery()));
  });

  it('rejects extra fields, wrong status, spoofed time and bad email', async () => {
    const col = collection(anon(), 'queries');
    await assertFails(addDoc(col, { ...validQuery(), extra: 'x' }));
    await assertFails(addDoc(col, { ...validQuery(), status: 'resolved' }));
    await assertFails(addDoc(col, { ...validQuery(), createdAt: new Date(2020, 0, 1) }));
    await assertFails(addDoc(col, { ...validQuery(), patientEmail: 'not-an-email' }));
  });

  it('accepts doctorId only for an existing doctor (Ask the doctor)', async () => {
    const col = collection(anon(), 'queries');
    await assertSucceeds(addDoc(col, { ...validQuery(), doctorId: 'd1' }));
    await assertFails(addDoc(col, { ...validQuery(), doctorId: 'no-such-doctor' }));
  });

  it('nobody but admin can read, update or delete queries', async () => {
    await assertFails(getDoc(doc(anon(), 'queries/q1')));
    await assertFails(getDocs(collection(user(), 'queries')));
    await assertFails(updateDoc(doc(user(), 'queries/q1'), { status: 'resolved' }));
    await assertSucceeds(getDocs(collection(admin(), 'queries')));
    await assertSucceeds(updateDoc(doc(admin(), 'queries/q1'), { status: 'resolved' }));
    await assertSucceeds(deleteDoc(doc(admin(), 'queries/q1')));
  });
});

describe('feedback', () => {
  it('accepts the legacy form payload', async () => {
    await assertSucceeds(addDoc(collection(anon(), 'feedback'), legacyFeedback()));
  });

  it('rejects invalid ratings and unknown fields', async () => {
    const col = collection(anon(), 'feedback');
    await assertFails(addDoc(col, { ...legacyFeedback(), ratings: 9 }));
    await assertFails(addDoc(col, { ...legacyFeedback(), ratings: 4.5 }));
    await assertFails(addDoc(col, { ...legacyFeedback(), isAdmin: true }));
  });

  it('public can list published feedback only', async () => {
    await assertSucceeds(
      getDocs(query(collection(anon(), 'feedback'), where('status', '==', true))),
    );
    await assertFails(getDocs(collection(anon(), 'feedback')));
    await assertFails(getDoc(doc(anon(), 'feedback/f-hidden')));
  });

  it('only admin can moderate', async () => {
    await assertFails(updateDoc(doc(user(), 'feedback/f-pub'), { status: false }));
    await assertSucceeds(updateDoc(doc(admin(), 'feedback/f-pub'), { status: false }));
  });
});

describe('content', () => {
  it('shows only active FAQs and published blogs to the public', async () => {
    await assertSucceeds(getDoc(doc(anon(), 'faqs/faq-on')));
    await assertFails(getDoc(doc(anon(), 'faqs/faq-off')));
    await assertFails(getDoc(doc(anon(), 'blogs/b-draft')));
    await assertSucceeds(getDoc(doc(admin(), 'blogs/b-draft')));
  });
});

describe('signed-in non-admin users', () => {
  it('get no extra privileges (closes the legacy "any login is admin" gap)', async () => {
    await assertFails(setDoc(doc(user(), 'faqs/new'), { question: 'Q', active: true }));
    await assertFails(setDoc(doc(user(), 'settings/site'), { phone: '1' }));
  });
});

describe('unknown collections', () => {
  it('are denied', async () => {
    await assertFails(getDoc(doc(anon(), 'secrets/x')));
    await assertFails(setDoc(doc(admin(), 'secrets/x'), { a: 1 }));
  });
});
