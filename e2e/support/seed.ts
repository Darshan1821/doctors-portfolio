import { googleUser, istDay, put, reset } from './emulator';

export interface World {
  doctorUid: string;
  patientUid: string;
  today: string;
}

/**
 * A clean emulator with one published doctor, one clinic, a patient with a
 * profile and a care link, and today's checked-in visit. Also used before
 * `e2e:build`, which prerenders public pages from this data.
 */
export async function seed(): Promise<World> {
  await reset();
  const doctorUid = await googleUser('doctor@example.com', 'Shreya Patel', { doctor: true });
  const patientUid = await googleUser('priya@example.com', 'Priya Shah');
  const today = istDay();
  const start = new Date(`${today}T10:00:00+05:30`);

  await put('clinics/c1', {
    name: 'Vakhariya Ayurveda',
    status: true,
    phone: '0261 555 0101',
    location: { address: '12 Ring Road', city: 'Surat', latitude: 21.17, longitude: 72.83 },
    timings: [{ label: 'Mon–Sat', from: '10:00', to: '18:00' }],
  });
  await put('doctors/d1', {
    uid: doctorUid,
    firstName: 'Shreya',
    lastName: 'Patel',
    slug: 'shreya-patel',
    status: true,
    published: true,
    clinicIds: ['c1'],
    fees: { c1: 500 },
    qualifications: ['BAMS', 'MD (Ayu)'],
    designation: 'Ayurveda physician',
    registration: { number: 'GBI-12345', council: 'Gujarat Board of Ayurvedic & Unani Systems' },
  });
  await put(`patients/${patientUid}`, {
    name: 'Priya Shah',
    phone: '9876543210',
    email: 'priya@example.com',
    accountUid: patientUid,
    ownerUid: patientUid,
    gender: 'female',
    dob: '1992-04-10',
    city: 'Surat',
  });
  await put(`careLinks/${doctorUid}_${patientUid}`, {
    doctorUid,
    patientId: patientUid,
    patientName: 'Priya Shah',
    patientPhone: '9876543210',
    lastBookedDate: today,
    source: 'booking',
  });
  await put('appointments/a1', {
    doctorId: 'd1',
    doctorUid,
    doctorName: 'Dr. Shreya Patel',
    patientId: patientUid,
    patientAccountUid: patientUid,
    patientName: 'Priya Shah',
    patientPhone: '9876543210',
    location: 'c1',
    locationName: 'Vakhariya Ayurveda',
    date: today,
    start: '10:00',
    end: '10:15',
    startAt: start,
    endAt: new Date(start.getTime() + 15 * 60e3),
    type: 'new',
    note: 'Acidity for 3 months',
    status: 'CHECKED_IN',
    checkedInAt: start,
    lockId: `d1_c1_${today.replace(/-/g, '')}_1000`,
    payment: { mode: 'clinic', amount: 500, ref: 'AYR-7K3Q9P' },
    rescheduleCount: 0,
    source: 'online',
  });
  return { doctorUid, patientUid, today };
}

// `tsx e2e/support/seed.ts` seeds once (before the e2e build).
if (process.argv[1]?.endsWith('seed.ts')) {
  seed().then((w) => console.log('Seeded', w));
}
