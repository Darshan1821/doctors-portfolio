import {
  SAMPLE_CONTENT,
  VERIFY_CODE_RE,
  applyProtocol,
  canFinalize,
  cleanContent,
  defaultTemplate,
  emptyContent,
  lines,
  newVerifyCode,
  normaliseTemplate,
  say,
} from './rx';

describe('prescription content', () => {
  it('trims, caps and drops empty rows', () => {
    const c = cleanContent({
      complaints: [{ complaint: '  Acidity ', duration: '2 m' }, { complaint: '   ' }],
      medicines: [{ name: ' Avipattikar ', time: 'nonsense', dose: 'x'.repeat(100) }, { name: '' }],
      exam: { nadi: ' Pitta ', bogus: 'x' },
      followUp: { date: '12/12/2026', notes: 'soon' },
    });
    expect(c.complaints).toEqual([{ complaint: 'Acidity', duration: '2 m' }]);
    expect(c.medicines).toHaveLength(1);
    expect(c.medicines[0]).toMatchObject({ name: 'Avipattikar', time: '' });
    expect(c.medicines[0].dose).toHaveLength(60);
    expect(c.exam).toEqual({ nadi: 'Pitta' });
    expect(c.followUp).toEqual({ date: '', notes: 'soon' });
    expect(cleanContent(null)).toEqual(cleanContent(emptyContent()));
  });

  it('needs a diagnosis, medicine or therapy to issue', () => {
    expect(canFinalize(emptyContent())).toBe(false);
    expect(canFinalize({ ...emptyContent(), diagnosis: { roga: 'Amlapitta' } })).toBe(true);
    expect(canFinalize(SAMPLE_CONTENT)).toBe(true);
  });

  it('splits lines without bullets or blanks', () => {
    expect(lines('- Rice\n\n• Moong dal \n* Ghee')).toEqual(['Rice', 'Moong dal', 'Ghee']);
  });

  it('adds a protocol without duplicating medicines', () => {
    const c = { ...emptyContent(), medicines: [{ name: 'Avipattikar Churna' }], pathya: 'Rice' };
    const out = applyProtocol(c, {
      id: 'p',
      name: 'Amlapitta',
      medicines: [{ name: 'avipattikar churna' }, { name: 'Kamdudha Ras' }],
      procedures: [],
      pathya: 'Coconut water',
    });
    expect(out.medicines.map((m) => m.name)).toEqual(['Avipattikar Churna', 'Kamdudha Ras']);
    expect(out.diagnosis.roga).toBe('Amlapitta');
    expect(out.pathya).toBe('Rice\nCoconut water');
  });
});

describe('verify codes', () => {
  it('uses only unambiguous characters', () => {
    for (let i = 0; i < 50; i++) {
      const code = newVerifyCode((n) => crypto.getRandomValues(new Uint8Array(n)));
      expect(code).toMatch(VERIFY_CODE_RE);
    }
    expect('ABCD-0O1I').not.toMatch(VERIFY_CODE_RE);
  });
});

describe('templates', () => {
  const base = defaultTemplate({
    doctor: {
      firstName: 'Shreya',
      lastName: 'Patel',
      qualifications: ['BAMS'],
      registration: { number: 'G-1', council: 'GBAUSM' },
    },
    clinic: { name: 'Vakhariya', location: { address: 'Ring Road', city: 'Surat' } },
  });

  it('fills the letterhead from profile and clinic', () => {
    expect(base.header).toMatchObject({
      clinicName: 'Vakhariya',
      address: 'Ring Road, Surat',
      doctorName: 'Dr. Shreya Patel',
      registration: 'Reg. No. G-1, GBAUSM',
    });
    expect(base.sections.every((s) => s.show)).toBe(true);
  });

  it('keeps saved choices and restores missing sections', () => {
    const t = normaliseTemplate(
      {
        paper: 'A5',
        sections: [{ key: 'medicines', show: true }],
        header: { phone: '123' } as never,
      },
      base,
    );
    expect(t.paper).toBe('A5');
    expect(t.sections[0].key).toBe('medicines');
    expect(t.sections).toHaveLength(base.sections.length);
    expect(t.header).toMatchObject({ phone: '123', clinicName: 'Vakhariya' });
  });

  it('labels in one or two languages', () => {
    const w = { en: 'Diet', gu: 'આહાર', hi: 'आहार' };
    expect(say(w, 'gu')).toBe('આહાર');
    expect(say(w, 'en+hi')).toBe('Diet / आहार');
  });
});
