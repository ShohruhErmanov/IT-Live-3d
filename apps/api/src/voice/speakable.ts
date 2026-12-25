import type { Locale } from '@itla/shared-types';

/**
 * Turns a text for the screen into the words a voice should say. The meaning stays the same: figures become words, marks that
 * are only for the eye disappear, and staff can say how a name is pronounced.
 *
 * Russian and English figures are left to the voice service. In Russian the ending depends on the noun, and a wrong case would be
 * worse than what the service does itself.
 */
export function speakable(text: string, locale: Locale, pronunciations = ''): string {
  let spoken = plain(text);
  if (locale === 'uz') {
    spoken = uzbekApostrophes(spoken);
    for (const [written, said] of parsePronunciations(pronunciations)) {
      // Whole words in the case in which they are written: "it" is an Uzbek word, "IT" is not.
      const word = new RegExp(
        `(?<![\\p{L}\\p{N}])${written.replace(/[\\^$.*+?()[\]{}|/-]/g, '\\$&')}(?![\\p{L}\\p{N}])`,
        'gu',
      );
      spoken = spoken.replace(word, () => said);
    }
    spoken = uzbekNumbers(spoken);
  }
  return spoken
    .replace(/[ \t]+/g, ' ')
    .replace(/ +([,.!?;:])/g, '$1')
    .trim();
}

/** The longest name first, so that "IT LIVE" is not taken apart by "IT". */
export function parsePronunciations(lines: string): [written: string, said: string][] {
  return lines
    .split('\n')
    .map((line) => line.split('=').map((part) => uzbekApostrophes(part.trim())))
    .filter((parts): parts is [string, string] => parts.length === 2 && parts.every(Boolean))
    .sort(([a], [b]) => b.length - a.length);
}

function plain(text: string): string {
  return (
    text
      .replace(/https?:\/\/(?:www\.)?([^\s/]+)\S*/g, '$1')
      .replace(/\p{Extended_Pictographic}|\uFE0F|\u200D/gu, '')
      // Newer models read [whispers] as a stage direction and <break> as a command.
      .replace(/[[\]<>*#`|_]/g, ' ')
      .split('\n')
      .map((line) => line.replace(/^\s*(?:[•–—-]\s+|\d+[.)]\s+)/, '').trim())
      .filter(Boolean)
      // Lines of a list have no full stop; without one the voice would run through them.
      .map((line) => (/[.!?:;,…]["»”]?$/.test(line) ? line : `${line}.`))
      .join('\n')
      // A single line keeps its own ending: a name needs no full stop.
      .replace(/^([^\n]*)\.$/, (whole, line: string) => (/[.]\s*$/.test(text) ? whole : line))
  );
}

/** Uzbek texts are typed with six different characters. One spelling each: o‘ and g‘ are letters, ’ is a pause. */
export function uzbekApostrophes(text: string): string {
  return text
    .replace(/([oOgG])['‘’ʻʼ`´](?=\p{L}|$|[^\p{L}])/gu, '$1‘')
    .replace(/(?<=\p{L})['‘ʻʼ`´](?=\p{L})/gu, (mark, at: number, whole: string) =>
      /[oOgG]/.test(whole[at - 1]!) ? mark : '’',
    );
}

const ONES = ['nol', 'bir', 'ikki', 'uch', 'to‘rt', 'besh', 'olti', 'yetti', 'sakkiz', 'to‘qqiz'];
const TENS = ['', 'o‘n', 'yigirma', 'o‘ttiz', 'qirq', 'ellik', 'oltmish', 'yetmish', 'sakson', 'to‘qson'];
const SCALES = ['', 'ming', 'million', 'milliard'];
const MONTHS = 'yanvar fevral mart aprel may iyun iyul avgust sentabr oktabr noyabr dekabr'.split(' ');

/** 0 to 999 999 999 999. */
export function uzbekNumber(value: number): string {
  if (value === 0) return ONES[0]!;
  const words: string[] = [];
  for (let scale = SCALES.length - 1; scale >= 0; scale -= 1) {
    const group = Math.floor(value / 1000 ** scale) % 1000;
    if (group === 0) continue;
    const hundreds = Math.floor(group / 100);
    const tens = Math.floor(group / 10) % 10;
    if (hundreds > 0) words.push(...(hundreds > 1 ? [ONES[hundreds]!] : []), 'yuz');
    if (tens > 0) words.push(TENS[tens]!);
    // "Ming", not "bir ming"; but "bir million".
    if (group % 10 > 0 && !(scale === 1 && group === 1)) words.push(ONES[group % 10]!);
    if (scale > 0) words.push(SCALES[scale]!);
  }
  return words.join(' ');
}

const uzbekOrdinal = (value: number) => {
  const word = uzbekNumber(value);
  return word + (/[aeiou‘]$/.test(word) ? 'nchi' : 'inchi');
};

function uzbekNumbers(text: string): string {
  const say = (digits: string) => uzbekNumber(Number(digits.replace(/\D/g, '')));
  return (
    text
      // Telephone numbers in the groups in which they are written.
      .replace(/\+\d[\d ()-]{7,18}\d/g, (phone) =>
        phone
          .match(/\d+/g)!
          .map((group) => (group.startsWith('0') ? [...group].map(say).join(' ') : say(group)))
          .join(', '),
      )
      .replace(
        /(?<![\d.])(\d{1,2})\.(\d{1,2})\.(\d{4})(?![\d.]*\d)/g,
        (whole, day: string, month: string, year: string) => {
          const name = MONTHS[Number(month) - 1];
          return name ? `${uzbekOrdinal(Number(year))} yil ${uzbekOrdinal(Number(day))} ${name}` : whole;
        },
      )
      .replace(/(?<![\d:])([01]?\d|2[0-3]):([0-5]\d)(?![\d:])/g, (_, hour: string, minute: string) =>
        minute === '00' ? say(hour) : `${say(hour)} ${say(minute)}`,
      )
      // Decimals, versions and names such as "3D" are left as they are.
      .replace(
        /(?<![\p{L}\d]|\d[.,:/])(\d{1,3}(?:[ \u00A0]\d{3})+|\d{1,12})(?!\d|[.,:/]\d|\p{L})(?:(%)|-(?=\p{L})|\s?[-–—]\s?(\d{1,9})(?!\d|[.,:/]\d|\p{L})(%)?)?/gu,
        (whole, first: string, percent?: string, last?: string, lastPercent?: string) => {
          if (last) return `${say(first)}, ${say(last)}${lastPercent ? ' foiz' : ''}`;
          if (percent) return `${say(first)} foiz`;
          return whole.endsWith('-') ? `${uzbekOrdinal(Number(first.replace(/\D/g, '')))} ` : say(first);
        },
      )
  );
}
