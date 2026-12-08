/**
 * Prakriti (constitution) self-assessment (HERO-9, PAT-5). A general wellness
 * questionnaire, not a diagnosis: the doctor assesses Prakriti in person. The
 * questions and texts need the clinic's review before go-live.
 */
export type Dosha = 'vata' | 'pitta' | 'kapha';
export const DOSHAS: Dosha[] = ['vata', 'pitta', 'kapha'];

export interface PrakritiQuestion {
  id: string;
  topic: string;
  /** One option per dosha, in DOSHAS order. */
  options: [string, string, string];
}

export const QUESTIONS: PrakritiQuestion[] = [
  {
    id: 'frame',
    topic: 'Body frame',
    options: [
      'Slim and light; I find it hard to put on weight',
      'Medium and muscular; my weight stays fairly steady',
      'Broad and solid; I put on weight easily',
    ],
  },
  {
    id: 'skin',
    topic: 'Skin',
    options: [
      'Dry or rough, especially in winter',
      'Warm and sensitive; I flush, burn or get rashes easily',
      'Smooth, soft and slightly oily',
    ],
  },
  {
    id: 'hair',
    topic: 'Hair',
    options: [
      'Dry, frizzy or thin',
      'Fine and straight; early greying or thinning runs in the family',
      'Thick, wavy and lustrous',
    ],
  },
  {
    id: 'appetite',
    topic: 'Appetite',
    options: [
      'Irregular: some days hungry, some days I forget to eat',
      'Strong: I get irritable if a meal is late',
      'Steady but modest: I can skip a meal without trouble',
    ],
  },
  {
    id: 'digestion',
    topic: 'Digestion',
    options: [
      'Gas, bloating or constipation now and then',
      'Quick; acidity or loose stools when I eat the wrong thing',
      'Slow; I feel heavy or sleepy after meals',
    ],
  },
  {
    id: 'sleep',
    topic: 'Sleep',
    options: [
      'Light; I wake easily and my mind keeps going',
      'Moderate and sound; I may wake feeling warm',
      'Deep and long; I find it hard to get up',
    ],
  },
  {
    id: 'climate',
    topic: 'Weather you like least',
    options: ['Cold, dry and windy', 'Hot and sunny', 'Cold and damp'],
  },
  {
    id: 'temperature',
    topic: 'Body temperature and sweat',
    options: [
      'Cold hands and feet; I rarely sweat',
      'I feel warm and sweat easily',
      'Cool skin; I sweat moderately',
    ],
  },
  {
    id: 'energy',
    topic: 'Energy',
    options: [
      'Comes in bursts; I tire quickly',
      'Focused and intense; I push hard',
      'Steady with good stamina; slow to get going',
    ],
  },
  {
    id: 'mind',
    topic: 'How your mind works',
    options: [
      'Quick and creative, full of ideas, easily distracted',
      'Sharp and logical; I like to plan and decide',
      'Calm and steady; I take my time',
    ],
  },
  {
    id: 'stress',
    topic: 'Under stress I tend to',
    options: ['Worry or feel anxious', 'Get irritated or angry', 'Withdraw or avoid things'],
  },
  {
    id: 'memory',
    topic: 'Memory',
    options: [
      'I learn quickly and forget quickly',
      'Clear and sharp',
      'I learn slowly but remember for a long time',
    ],
  },
  {
    id: 'speech',
    topic: 'Speech',
    options: [
      'Fast; I talk a lot',
      'Clear and to the point; I can be persuasive',
      'Slow and soft; I use few words',
    ],
  },
  {
    id: 'pace',
    topic: 'Daily pace',
    options: [
      'Always on the move; I find it hard to sit still',
      'Purposeful and competitive',
      'Relaxed; I prefer a slow, easy pace',
    ],
  },
];

export interface PrakritiResult {
  /** Percentages, summing to 100. */
  vata: number;
  pitta: number;
  kapha: number;
  /** One dosha, or two when the top two are within 10 points (e.g. Pitta-Vata). */
  dominant: Dosha[];
}

/** `answers[i]` is the chosen option index (0 vata, 1 pitta, 2 kapha) for QUESTIONS[i]. */
export function scorePrakriti(answers: number[]): PrakritiResult {
  const counts = [0, 0, 0];
  for (const a of answers) if (a >= 0 && a <= 2) counts[a]++;
  const total = counts[0] + counts[1] + counts[2] || 1;
  const pct = counts.map((n) => Math.round((n / total) * 100));
  // Make the rounding add up to exactly 100 by adjusting the largest share.
  const drift = 100 - (pct[0] + pct[1] + pct[2]);
  pct[pct.indexOf(Math.max(...pct))] += drift;
  const order = DOSHAS.map((d, i) => ({ d, v: pct[i] })).sort((a, b) => b.v - a.v);
  const dominant = order[0].v - order[1].v <= 10 ? [order[0].d, order[1].d] : [order[0].d];
  return { vata: pct[0], pitta: pct[1], kapha: pct[2], dominant };
}

export const DOSHA_NAME: Record<Dosha, string> = { vata: 'Vata', pitta: 'Pitta', kapha: 'Kapha' };

export function prakritiLabel(r: Pick<PrakritiResult, 'dominant'>): string {
  return r.dominant.map((d) => DOSHA_NAME[d]).join('-');
}

/** Compact form for a link: `v35p45k20`. */
export function encodePrakriti(r: PrakritiResult): string {
  return `v${r.vata}p${r.pitta}k${r.kapha}`;
}

export function decodePrakriti(code: string | null | undefined): PrakritiResult | null {
  const m = /^v(\d{1,3})p(\d{1,3})k(\d{1,3})$/.exec(code ?? '');
  if (!m) return null;
  const [v, p, k] = m.slice(1).map(Number);
  if (v + p + k !== 100) return null;
  const order = DOSHAS.map((d, i) => ({ d, v: [v, p, k][i] })).sort((a, b) => b.v - a.v);
  const dominant = order[0].v - order[1].v <= 10 ? [order[0].d, order[1].d] : [order[0].d];
  return { vata: v, pitta: p, kapha: k, dominant };
}

/** General, non-medical notes per dosha (clinic to review). */
export const DOSHA_NOTES: Record<Dosha, { qualities: string; balance: string[] }> = {
  vata: {
    qualities: 'Air and space: light, quick, creative and changeable.',
    balance: [
      'Keep regular times for meals and sleep',
      'Favour warm, cooked, slightly oily food',
      'Stay warm; gentle oil massage (abhyanga) suits Vata',
      'Calming routines: slow walks, pranayama',
    ],
  },
  pitta: {
    qualities: 'Fire and water: sharp, focused, warm and driven.',
    balance: [
      'Do not skip meals; avoid very spicy, sour or fried food',
      'Keep cool in the heat of the day',
      'Leave time for rest and play, not only goals',
      'Cooling foods such as cucumber, coconut and sweet fruit',
    ],
  },
  kapha: {
    qualities: 'Earth and water: steady, calm, strong and loyal.',
    balance: [
      'Regular, brisk exercise; vary your routine',
      'Lighter, warm meals; go easy on sweets and dairy',
      'Rise early and avoid daytime sleep',
      'Warming spices such as ginger and black pepper',
    ],
  },
};
