import type { Locale } from '@itla/shared-types';
import { normalize } from './text';

/**
 * Last check of a model answer before a visitor sees it. It does not judge style; it stops the inventions that would hurt
 * most: numbers (prices, dates, durations, percentages) and promises that no cited source contains.
 */
export interface CheckedAnswer {
  answer: string;
  /** Texts of the sources the answer cites. */
  sources: readonly string[];
  /** What the visitor wrote, and facts about the building: numbers from there may be repeated. */
  mentioned: readonly string[];
}

/** Topics on which an invented sentence would be a false promise. */
const PROMISES: readonly (readonly [string, RegExp])[] = [
  ['certificate', /sertifikat|diplom|сертификат|диплом|certificate|diploma/],
  ['guarantee', /kafolat|гарант|guarant/],
  ['discount', /chegirma|aksiya|скидк|акци[яию]|discount|promo/],
  ['free', /bepul|tekin|бесплатн|free of charge|for free|\bfree\b/],
  [
    'employment',
    /ishga joylash|ishga kir|ish top|ish bilan ta'min|трудоустр|найд\p{L}* работ|получ\p{L}* работ|employment|job placement|(?:get|find) (?:you )?(?:a )?job/u,
  ],
  [
    'income',
    /daromad|maosh|oylik ish haqi|pul ishla|заработ|зарплат|доход|\bincome|salary|salaries|\bearn(?:s|ings)?\b/,
  ],
  [
    'success',
    /muvaffaqiyat darajasi|bitiruvchilarimiz|наши выпускник|успеваемост|success rate|our graduates/,
  ],
];

/** A sentence that leaves the matter open promises nothing. */
const OPEN =
  /administrator|tasdiqlan|aniqlashtir|ma'lumot(?:im)? yo'q|bilmayman|ayta olmayman|администратор|подтвержд|уточн|не знаю|нет (?:подтвержд\p{L}* )?(?:информации|данных)|не могу|confirm|don't know|do not know|no (?:confirmed )?information|can't|cannot/u;

const NUMBER_WORDS: Record<Locale, RegExp> = {
  uz: /(?:^|[^\p{L}'])(?:ikki|uch|to'rt|besh|olti|yetti|sakkiz|to'qqiz|o'n|yigirma|o'ttiz|qirq|ellik|yuz|ming|million)(?:ta)? (?:oy|hafta|yil|kun|soat|daqiqa|so'm|dollar|foiz|marta)/u,
  ru: /(?:^|[^\p{L}])(?:дв[ае]|три|четыре|пять|шесть|семь|восемь|девять|десять|двадцать|тридцать|сорок|пятьдесят|сто|тысяч\p{L}*|миллион\p{L}*) (?:мес|недел|лет|год|дн|час|минут|сум|доллар|процент|раз)/u,
  en: /(?:^|[^\p{L}])(?:two|three|four|five|six|seven|eight|nine|ten|twelve|twenty|thirty|forty|fifty|hundred|thousand|million) (?:month|week|year|day|hour|minute|dollar|sum|percent|times)/u,
};

/** Why the answer must not be shown, or null when it may. */
export function findUnsupportedClaim(
  { answer, sources, mentioned }: CheckedAnswer,
  locale: Locale,
): string | null {
  const known = new Set([...sources, ...mentioned].flatMap(numbers));
  const invented = numbers(answer).find((n) => !known.has(n));
  if (invented !== undefined) return `number ${invented} is in no source`;

  const cited = normalize(sources.join('\n'));
  const text = normalize(answer);
  const inWords = NUMBER_WORDS[locale].exec(text)?.[0].trim();
  if (inWords && !cited.includes(inWords)) return 'amount in words is in no source';

  for (const sentence of text.split(/(?<=[.!?…])\s+/)) {
    if (sentence.endsWith('?') || OPEN.test(sentence)) continue;
    for (const [topic, pattern] of PROMISES) {
      if (pattern.test(sentence) && !pattern.test(cited)) return `claim about "${topic}" is in no source`;
    }
  }
  return null;
}

/** "1 200 000", "1,200,000" and "1200000" are the same number; "7–9" are two. */
function numbers(text: string): string[] {
  const found = text.match(/\d{1,3}(?:[\s\u00a0\u202f.,']\d{3})+(?!\d)|\d+(?:[.,]\d+)?/g) ?? [];
  return found.map((n) =>
    /^\d{1,3}(?:[^\d]\d{3})+$/.test(n) ? n.replace(/\D/g, '') : n.replace(',', '.').replace(/^0+(?=\d)/, ''),
  );
}
