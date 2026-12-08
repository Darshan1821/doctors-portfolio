/**
 * Ayurvedic prescriptions (PRD §8.4) and their print templates (§8.5). Pure
 * TypeScript shared by the browser and the Worker (which finalises them).
 */

// ---------------------------------------------------------------- content

/** When a medicine is taken; printed from the dictionary in the template's language. */
export type DoseTime =
  '' | 'before-food' | 'after-food' | 'with-food' | 'empty-stomach' | 'bedtime';

export interface RxMedicine {
  name: string;
  /** vati, churna, kashaya, taila… */
  form?: string;
  dose?: string;
  /** e.g. 1-0-1 */
  frequency?: string;
  time?: DoseTime;
  anupana?: string;
  duration?: string;
  notes?: string;
}

export interface RxProcedure {
  name: string;
  sessions?: string;
  notes?: string;
}

export interface RxContent {
  complaints: { complaint: string; duration?: string }[];
  history?: string;
  exam: {
    nadi?: string;
    jihva?: string;
    mala?: string;
    mutra?: string;
    agni?: string;
    koshtha?: string;
    prakriti?: string;
    vikriti?: string;
    bp?: string;
    pulse?: string;
    weight?: string;
  };
  diagnosis: { roga?: string; modern?: string };
  medicines: RxMedicine[];
  procedures: RxProcedure[];
  /** One item per line. */
  pathya?: string;
  apathya?: string;
  vihara?: string;
  investigations?: string;
  followUp: { date?: string; notes?: string };
}

export type RxStatus = 'draft' | 'final';

/** `prescriptions/{id}`. Drafts are written by the doctor; the Worker finalises. */
export interface Prescription {
  id: string;
  status: RxStatus;
  doctorUid: string;
  doctorId: string;
  doctorName: string;
  patientId: string;
  patientAccountUid: string | null;
  patientName: string;
  /** "34 y · Female" when known. */
  patientAgeSex?: string;
  appointmentId: string | null;
  /** Clinic id or `online`: picks the template. */
  location: string;
  locationName: string;
  /** yyyy-MM-dd (India). */
  date: string;
  content: RxContent;
  /** 1 for the first issue; amendments count up. */
  version: number;
  /** Amendment of this earlier prescription (its id). */
  supersedes?: string | null;
  /** Set on the earlier one when an amendment is finalised. */
  supersededBy?: string | null;
  verifyCode?: string | null;
  /** The template as printed, frozen at finalising. */
  layout?: RxTemplate | null;
  finalizedAt?: Date | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export function emptyContent(): RxContent {
  return {
    complaints: [],
    history: '',
    exam: {},
    diagnosis: {},
    medicines: [],
    procedures: [],
    pathya: '',
    apathya: '',
    vihara: '',
    investigations: '',
    followUp: {},
  };
}

const trim = (v: unknown, max: number): string =>
  typeof v === 'string' ? v.trim().slice(0, max) : '';
const rows = <T>(v: unknown, max: number, map: (x: Record<string, unknown>) => T | null): T[] =>
  (Array.isArray(v) ? v : [])
    .slice(0, max)
    .map((x) => (x && typeof x === 'object' ? map(x as Record<string, unknown>) : null))
    .filter((x): x is T => x !== null);
const TIMES: DoseTime[] = [
  '',
  'before-food',
  'after-food',
  'with-food',
  'empty-stomach',
  'bedtime',
];

/** Trims every field, caps lengths and drops empty rows. Used before saving and finalising. */
export function cleanContent(raw: unknown): RxContent {
  const c = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const exam = (c['exam'] ?? {}) as Record<string, unknown>;
  const dx = (c['diagnosis'] ?? {}) as Record<string, unknown>;
  const fu = (c['followUp'] ?? {}) as Record<string, unknown>;
  const examKeys = Object.keys(EXAM_LABELS) as (keyof RxContent['exam'])[];
  const date = trim(fu['date'], 10);
  return {
    complaints: rows(c['complaints'], 20, (x) => {
      const complaint = trim(x['complaint'], 200);
      return complaint ? { complaint, duration: trim(x['duration'], 60) } : null;
    }),
    history: trim(c['history'], 2000),
    exam: Object.fromEntries(
      examKeys.map((k) => [k, trim(exam[k], 200)]).filter(([, v]) => v),
    ) as RxContent['exam'],
    diagnosis: { roga: trim(dx['roga'], 300), modern: trim(dx['modern'], 300) },
    medicines: rows(c['medicines'], 40, (x) => {
      const name = trim(x['name'], 120);
      if (!name) return null;
      const time = TIMES.includes(x['time'] as DoseTime) ? (x['time'] as DoseTime) : '';
      return {
        name,
        form: trim(x['form'], 40),
        dose: trim(x['dose'], 60),
        frequency: trim(x['frequency'], 40),
        time,
        anupana: trim(x['anupana'], 80),
        duration: trim(x['duration'], 60),
        notes: trim(x['notes'], 200),
      };
    }),
    procedures: rows(c['procedures'], 20, (x) => {
      const name = trim(x['name'], 120);
      return name
        ? { name, sessions: trim(x['sessions'], 40), notes: trim(x['notes'], 200) }
        : null;
    }),
    pathya: trim(c['pathya'], 2000),
    apathya: trim(c['apathya'], 2000),
    vihara: trim(c['vihara'], 2000),
    investigations: trim(c['investigations'], 1000),
    followUp: { date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : '', notes: trim(fu['notes'], 300) },
  };
}

/** A prescription needs at least a diagnosis, a medicine or a procedure to be issued. */
export function canFinalize(c: RxContent): boolean {
  return !!(c.diagnosis.roga || c.medicines.length || c.procedures.length);
}

/** Lines of a multi-line field, without blanks or leading bullets. */
export function lines(text: string | undefined): string[] {
  return (text ?? '')
    .split('\n')
    .map((l) => l.replace(/^\s*[-•*]\s*/, '').trim())
    .filter(Boolean);
}

// ---------------------------------------------------------------- verification

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** `7K3Q-9PXM`: 31^8 combinations, no 0/O or 1/I/L to misread from paper. */
export function newVerifyCode(random: (n: number) => Uint8Array): string {
  const bytes = random(8);
  const chars = Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]);
  return `${chars.slice(0, 4).join('')}-${chars.slice(4).join('')}`;
}

export const VERIFY_CODE_RE = /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/;

/** What the public `/rx/:code` page shows: no clinical content (HERO-11). */
export interface RxVerification {
  valid: boolean;
  /** Replaced by a later version (the paper copy is out of date). */
  replaced: boolean;
  doctorName: string;
  qualifications: string;
  registration: string;
  clinicName: string;
  date: string;
  version: number;
  patientInitials: string;
}

// ---------------------------------------------------------------- template

export type RxLanguage = 'en' | 'gu' | 'hi' | 'en+gu' | 'en+hi';
export type RxSection =
  | 'complaints'
  | 'exam'
  | 'diagnosis'
  | 'medicines'
  | 'procedures'
  | 'pathya'
  | 'vihara'
  | 'investigations'
  | 'followUp';
export type RxColumn = 'dose' | 'frequency' | 'time' | 'anupana' | 'duration' | 'notes';

/** `prescriptionTemplates/{doctorUid}_{location}`: one letterhead per doctor × clinic. */
export interface RxTemplate {
  paper: 'A4' | 'A5';
  marginMm: number;
  /** Body text size in points. */
  fontPt: number;
  language: RxLanguage;
  accent: string;
  headerLayout: 'left' | 'centre' | 'split';
  logoUrl?: string | null;
  header: {
    clinicName: string;
    address: string;
    phone: string;
    timings: string;
    doctorName: string;
    qualifications: string;
    registration: string;
  };
  sections: { key: RxSection; show: boolean }[];
  columns: Record<RxColumn, boolean>;
  footer: {
    signatureUrl?: string | null;
    stampUrl?: string | null;
    disclaimer: string;
    showVerify: boolean;
  };
  /** Counts up on every save; a finalised prescription keeps the copy it was printed with. */
  version: number;
}

export const SECTION_ORDER: RxSection[] = [
  'complaints',
  'exam',
  'diagnosis',
  'medicines',
  'procedures',
  'pathya',
  'vihara',
  'investigations',
  'followUp',
];

export interface LetterheadSource {
  doctor: {
    firstName?: string;
    lastName?: string;
    qualifications?: string[];
    designation?: string;
    registration?: { number?: string; council?: string } | null;
  };
  clinic?: {
    name?: string;
    location?: { address?: string; city?: string };
    phone?: string;
    timings?: { label: string; from?: string; to?: string }[];
  } | null;
}

/** A sensible first template, filled from the doctor's profile and the clinic. */
export function defaultTemplate({ doctor, clinic }: LetterheadSource): RxTemplate {
  const reg = doctor.registration;
  return {
    paper: 'A4',
    marginMm: 14,
    fontPt: 10.5,
    language: 'en',
    accent: '#6b7c5e',
    headerLayout: 'split',
    logoUrl: null,
    header: {
      clinicName: clinic?.name ?? 'Online consultation',
      address: [clinic?.location?.address, clinic?.location?.city].filter(Boolean).join(', '),
      phone: clinic?.phone ?? '',
      timings: (clinic?.timings ?? [])
        .map((t) => [t.label, t.from && t.to ? `${t.from}–${t.to}` : ''].filter(Boolean).join(' '))
        .join(' · '),
      doctorName: `Dr. ${doctor.firstName ?? ''} ${doctor.lastName ?? ''}`
        .replace(/\s+/g, ' ')
        .trim(),
      qualifications: [(doctor.qualifications ?? []).join(', '), doctor.designation]
        .filter(Boolean)
        .join(' · '),
      registration: reg?.number
        ? `Reg. No. ${reg.number}${reg.council ? `, ${reg.council}` : ''}`
        : '',
    },
    sections: SECTION_ORDER.map((key) => ({ key, show: true })),
    columns: {
      dose: true,
      frequency: true,
      time: true,
      anupana: true,
      duration: true,
      notes: false,
    },
    footer: {
      signatureUrl: null,
      stampUrl: null,
      disclaimer: 'Take medicines only as advised. Not valid for medico-legal purposes.',
      showVerify: true,
    },
    version: 0,
  };
}

/** Fills gaps in a stored template (older versions, missing sections) from the defaults. */
export function normaliseTemplate(
  t: Partial<RxTemplate> | null | undefined,
  base: RxTemplate,
): RxTemplate {
  if (!t) return base;
  const known = new Set(SECTION_ORDER);
  const sections = (t.sections ?? []).filter((s) => known.has(s.key));
  for (const key of SECTION_ORDER)
    if (!sections.some((s) => s.key === key)) sections.push({ key, show: true });
  return {
    ...base,
    ...t,
    header: { ...base.header, ...(t.header ?? {}) },
    columns: { ...base.columns, ...(t.columns ?? {}) },
    footer: { ...base.footer, ...(t.footer ?? {}) },
    sections,
  };
}

// ---------------------------------------------------------------- labels (EN / GU / HI)

type Words = Record<'en' | 'gu' | 'hi', string>;

export const SECTION_LABELS: Record<RxSection, Words> = {
  complaints: { en: 'Complaints', gu: 'ફરિયાદો', hi: 'शिकायतें' },
  exam: { en: 'Examination', gu: 'પરીક્ષણ', hi: 'परीक्षण' },
  diagnosis: { en: 'Diagnosis', gu: 'નિદાન', hi: 'निदान' },
  medicines: { en: 'Medicines', gu: 'ઔષધ', hi: 'औषधि' },
  procedures: { en: 'Therapies', gu: 'ચિકિત્સા', hi: 'चिकित्सा' },
  pathya: { en: 'Diet', gu: 'આહાર', hi: 'आहार' },
  vihara: { en: 'Lifestyle', gu: 'વિહાર', hi: 'विहार' },
  investigations: { en: 'Tests advised', gu: 'સૂચવેલ તપાસ', hi: 'सुझाई गई जाँच' },
  followUp: { en: 'Follow-up', gu: 'ફરી બતાવવા', hi: 'पुनः दिखाएँ' },
};

export const WORDS = {
  pathya: { en: 'Take', gu: 'પથ્ય (લેવું)', hi: 'पथ्य (लें)' },
  apathya: { en: 'Avoid', gu: 'અપથ્ય (ટાળવું)', hi: 'अपथ्य (न लें)' },
  medicine: { en: 'Medicine', gu: 'દવા', hi: 'दवा' },
  dose: { en: 'Dose', gu: 'માત્રા', hi: 'मात्रा' },
  frequency: { en: 'How often', gu: 'કેટલી વાર', hi: 'कितनी बार' },
  time: { en: 'When', gu: 'ક્યારે', hi: 'कब' },
  anupana: { en: 'With', gu: 'અનુપાન', hi: 'अनुपान' },
  duration: { en: 'For', gu: 'સમયગાળો', hi: 'अवधि' },
  notes: { en: 'Notes', gu: 'નોંધ', hi: 'टिप्पणी' },
  sessions: { en: 'sessions', gu: 'સત્ર', hi: 'सत्र' },
  date: { en: 'Date', gu: 'તારીખ', hi: 'दिनांक' },
  patient: { en: 'Patient', gu: 'દર્દી', hi: 'रोगी' },
  history: { en: 'History', gu: 'ઇતિહાસ', hi: 'इतिहास' },
  modern: { en: 'Correlation', gu: 'આધુનિક નિદાન', hi: 'आधुनिक निदान' },
  verify: { en: 'Verify at', gu: 'ચકાસો', hi: 'सत्यापित करें' },
  signature: { en: 'Signature', gu: 'સહી', hi: 'हस्ताक्षर' },
} satisfies Record<string, Words>;

export const EXAM_LABELS: Record<keyof RxContent['exam'], Words> = {
  nadi: { en: 'Nadi', gu: 'નાડી', hi: 'नाड़ी' },
  jihva: { en: 'Jihva', gu: 'જિહ્વા', hi: 'जिह्वा' },
  mala: { en: 'Mala', gu: 'મળ', hi: 'मल' },
  mutra: { en: 'Mutra', gu: 'મૂત્ર', hi: 'मूत्र' },
  agni: { en: 'Agni', gu: 'અગ્નિ', hi: 'अग्नि' },
  koshtha: { en: 'Koshtha', gu: 'કોષ્ઠ', hi: 'कोष्ठ' },
  prakriti: { en: 'Prakriti', gu: 'પ્રકૃતિ', hi: 'प्रकृति' },
  vikriti: { en: 'Vikriti', gu: 'વિકૃતિ', hi: 'विकृति' },
  bp: { en: 'BP', gu: 'બી.પી.', hi: 'बी.पी.' },
  pulse: { en: 'Pulse', gu: 'પલ્સ', hi: 'नब्ज़' },
  weight: { en: 'Weight', gu: 'વજન', hi: 'वज़न' },
};

export const TIME_LABELS: Record<Exclude<DoseTime, ''>, Words> = {
  'before-food': { en: 'Before food', gu: 'જમ્યા પહેલાં', hi: 'खाने से पहले' },
  'after-food': { en: 'After food', gu: 'જમ્યા પછી', hi: 'खाने के बाद' },
  'with-food': { en: 'With food', gu: 'જમવા સાથે', hi: 'खाने के साथ' },
  'empty-stomach': { en: 'Empty stomach', gu: 'ખાલી પેટે', hi: 'खाली पेट' },
  bedtime: { en: 'At bedtime', gu: 'સૂતી વખતે', hi: 'सोते समय' },
};

/** A label in the template's language; bilingual shows "English / regional". */
export function say(w: Words, lang: RxLanguage): string {
  if (lang === 'en+gu') return `${w.en} / ${w.gu}`;
  if (lang === 'en+hi') return `${w.en} / ${w.hi}`;
  return w[lang];
}

/** Sample content for the template designer's preview. */
export const SAMPLE_CONTENT: RxContent = {
  complaints: [
    { complaint: 'Burning sensation in chest after meals', duration: '3 months' },
    { complaint: 'Sour belching', duration: '1 month' },
  ],
  history: 'Irregular meal times, frequent tea.',
  exam: {
    nadi: 'Pitta-Vata',
    jihva: 'Coated',
    agni: 'Tikshna',
    prakriti: 'Pitta-Vata',
    bp: '124/80',
    pulse: '78',
    weight: '62 kg',
  },
  diagnosis: { roga: 'Amlapitta', modern: 'Hyperacidity / GERD' },
  medicines: [
    {
      name: 'Avipattikar Churna',
      form: 'Churna',
      dose: '3 g',
      frequency: '1-0-1',
      time: 'before-food',
      anupana: 'Lukewarm water',
      duration: '30 days',
    },
    {
      name: 'Kamdudha Ras (Mauktik yukta)',
      form: 'Vati',
      dose: '1 tab',
      frequency: '1-0-1',
      time: 'after-food',
      anupana: 'Water',
      duration: '30 days',
    },
    {
      name: 'Shatavari Ghrita',
      form: 'Ghrita',
      dose: '1 tsp',
      frequency: '1-0-0',
      time: 'empty-stomach',
      anupana: 'Warm milk',
      duration: '15 days',
    },
  ],
  procedures: [{ name: 'Virechana (after Snehapana)', sessions: '1', notes: 'Plan after 2 weeks' }],
  pathya: 'Rice, moong dal, ash gourd\nCoconut water\nMeals at fixed times',
  apathya: 'Spicy, sour and fermented food\nTea and coffee on an empty stomach\nLate dinners',
  vihara: 'Sheetali pranayama 10 min daily\nWalk 20 min after dinner\nSleep by 10:30 pm',
  investigations: 'CBC\nH. pylori stool antigen',
  followUp: { date: '', notes: 'After 2 weeks, or earlier if symptoms worsen.' },
};

// ---------------------------------------------------------------- formulary

/** `medicines/{doctorUid}/items/{id}`: the doctor's own formulary with default dosing. */
export interface FormularyItem extends RxMedicine {
  id: string;
}

/** `protocols/{doctorUid}/items/{id}`: a one-click prescription set, e.g. "Amlapitta". */
export interface RxProtocol {
  id: string;
  name: string;
  medicines: RxMedicine[];
  procedures: RxProcedure[];
  pathya?: string;
  apathya?: string;
  vihara?: string;
  investigations?: string;
}

/** Adds a protocol to the content: its rows after the current ones, its text appended. */
export function applyProtocol(c: RxContent, p: RxProtocol): RxContent {
  const join = (a?: string, b?: string) => [a?.trim(), b?.trim()].filter(Boolean).join('\n');
  const have = new Set(c.medicines.map((m) => m.name.toLowerCase()));
  return {
    ...c,
    diagnosis: { ...c.diagnosis, roga: c.diagnosis.roga || p.name },
    medicines: [...c.medicines, ...p.medicines.filter((m) => !have.has(m.name.toLowerCase()))],
    procedures: [...c.procedures, ...p.procedures],
    pathya: join(c.pathya, p.pathya),
    apathya: join(c.apathya, p.apathya),
    vihara: join(c.vihara, p.vihara),
    investigations: join(c.investigations, p.investigations),
  };
}
