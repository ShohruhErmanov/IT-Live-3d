import type { Locale, SpeechTiming } from '@itla/shared-types';
import { SILENT_MOUTH, type MouthShape } from './mouth-shape';

/**
 * Mouth positions from the times of the letters. ElevenLabs gives neither phonemes nor visemes. Uzbek, and to a large part Russian, is
 * written as it is spoken, so there a letter is a good stand-in for its sound. For English this is only an approximation.
 */
interface Cue {
  from: number;
  until: number;
  shape: MouthShape;
}
export type MouthTrack = readonly Cue[];

const shape = (parts: Partial<MouthShape>): MouthShape => ({ ...SILENT_MOUTH, ...parts });

const A = shape({ open: 1 });
/** Uzbek "o" as in "bola": open and a little round. */
const OPEN_O = shape({ open: 0.75, round: 0.35 });
const O = shape({ round: 1, open: 0.25 });
const U = shape({ narrow: 1 });
const I = shape({ wide: 0.85, open: 0.12 });
const E = shape({ half: 0.9, open: 0.15 });
const LIPS = shape({ closed: 1 });
const TEETH = shape({ bite: 1 });
const S = shape({ hiss: 1 });
const SH = shape({ hiss: 0.6, narrow: 0.45 });
/** The tongue does the work and the mouth stays nearly as it was. */
const TONGUE = shape({ half: 0.35, open: 0.08 });
const THROAT = shape({ open: 0.28 });

const spread = (entries: Record<string, MouthShape>) =>
  new Map(Object.entries(entries).flatMap(([letters, s]) => letters.split(' ').map((l) => [l, s] as const)));

const LATIN = {
  'm b p': LIPS,
  'f v': TEETH,
  's z c': S,
  j: SH,
  'd t n l r': TONGUE,
  'k g h q x ’': THROAT,
  y: I,
};
const LETTERS: Record<Locale, Map<string, MouthShape>> = {
  uz: spread({ ...LATIN, a: A, o: OPEN_O, 'o‘': O, u: U, i: I, e: E, w: U, 'sh ch': SH, 'g‘': THROAT }),
  ru: spread({
    'а я': A,
    'о ё': O,
    'у ю': U,
    'и ы й': I,
    'э е': E,
    'м б п': LIPS,
    'ф в': TEETH,
    'с з ц': S,
    'ш щ ж ч': SH,
    'д т н л р': TONGUE,
    'к г х': THROAT,
  }),
  en: spread({
    ...LATIN,
    a: A,
    o: O,
    u: U,
    i: I,
    e: E,
    w: U,
    'sh ch': SH,
    th: TONGUE,
    'oo ou': U,
    'ee ea': I,
  }),
};
/** English and other foreign words in an Uzbek or Russian text. */
const find = (letters: string, locale: Locale) =>
  LETTERS[locale].get(letters) ?? LETTERS.en.get(letters) ?? LETTERS.ru.get(letters);

/** Lips have to be seen closing, however short the sound is. */
const MIN_CLOSED_MS = 70;

export function mouthTrack({ letters, starts, ends }: SpeechTiming, locale: Locale): MouthTrack {
  const cues: Cue[] = [];
  const marks = letters.map((letter) =>
    letter.toLowerCase().replace(/['ʻʼ`´]/, (m) => (m === '´' ? '’' : '‘')),
  );
  for (let i = 0; i < marks.length; i += 1) {
    const pair = marks[i]! + (marks[i + 1] ?? '');
    // "s’h" in Uzbek is two sounds; there the apostrophe stands between them and no pair is found.
    const two = pair.length > 1 ? find(pair, locale) : undefined;
    const found = two ?? find(marks[i]!, locale);
    const last = two ? i + 1 : i;
    if (found) {
      const from = starts[i]!;
      const until = Math.max(ends[last]!, from + (found.closed || found.bite ? MIN_CLOSED_MS : 1));
      cues.push({ from, until, shape: found });
    }
    i = last;
  }
  return cues;
}

/** Sounds flow into each other: the mouth begins the next one before it is heard. */
const BLEND_MS = 45;

/** @param loudness 0–1; louder speech opens the mouth further, and in a pause it closes whatever the times say. */
export function shapeAt(track: MouthTrack, ms: number, loudness: number): MouthShape {
  if (loudness < 0.02) return SILENT_MOUTH;
  // First cue that has not ended.
  let low = 0;
  let high = track.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (track[middle]!.until + BLEND_MS <= ms) low = middle + 1;
    else high = middle;
  }
  const sum = { ...SILENT_MOUTH };
  let covered = 0;
  for (let i = low; i < track.length && track[i]!.from < ms + BLEND_MS; i += 1) {
    const cue = track[i]!;
    const share = (Math.min(cue.until, ms + BLEND_MS) - Math.max(cue.from, ms - BLEND_MS)) / (2 * BLEND_MS);
    if (share <= 0) continue;
    covered += share;
    for (const key of KEYS) sum[key] += cue.shape[key] * share;
  }
  const strength = Math.min(1, 0.45 + loudness);
  const scale = covered > 1 ? 1 / covered : 1;
  for (const key of KEYS) sum[key] *= scale;
  // Closed lips win over the vowels beside them, and they do not depend on the loudness.
  const free = 1 - Math.min(1, 1.6 * Math.max(sum.closed, sum.bite));
  for (const key of KEYS) if (key !== 'closed' && key !== 'bite') sum[key] *= strength * free;
  return sum;
}
const KEYS = Object.keys(SILENT_MOUTH) as (keyof MouthShape)[];
