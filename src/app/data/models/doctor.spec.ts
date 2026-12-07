import { doctorSlug, toDoctorProfile } from './doctor';

describe('toDoctorProfile', () => {
  const legacy = {
    id: 'd1',
    firstName: 'Shreya',
    lastName: 'Marsoniya',
    status: true,
    clinicIds: ['c1'],
    gender: 'F',
    dateOfBirth: new Date(1995, 0, 1),
    contactDetails: { email: 'private@example.com', mobileNo: '9999999999' },
    professionalDetails: {
      designation: 'M.D. (Ayu)',
      experience: 5,
      specialization: 'Panchakarma, Liver health',
      patientsTreated: 1000,
    },
  };

  it('maps legacy professional details', () => {
    const d = toDoctorProfile(legacy);
    expect(d.designation).toBe('M.D. (Ayu)');
    expect(d.experienceYears).toBe(5);
    expect(d.patientsTreated).toBe(1000);
    expect(d.specializations).toEqual(['Panchakarma', 'Liver health']);
  });

  it('never carries personal details into the public profile', () => {
    const json = JSON.stringify(toDoctorProfile(legacy));
    expect(json).not.toContain('private@example.com');
    expect(json).not.toContain('9999999999');
    expect(json).not.toContain('dateOfBirth');
    expect(json).not.toContain('gender');
  });

  it('builds a slug from the name unless one is stored', () => {
    expect(doctorSlug({ firstName: 'Shreya', lastName: 'Marsoniya' })).toBe('shreya-marsoniya');
    expect(doctorSlug({ firstName: 'A', lastName: 'B', slug: 'dr-a' })).toBe('dr-a');
  });
});
