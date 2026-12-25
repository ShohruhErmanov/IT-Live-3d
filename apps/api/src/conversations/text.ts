import type { Locale } from '@itla/shared-types';

/** Pure text helpers shared by search, intent rules and answer checks. */

const UZBEK_CYRILLIC: Record<string, string> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  д: 'd',
  е: 'e',
  ё: 'yo',
  ж: 'j',
  з: 'z',
  и: 'i',
  й: 'y',
  к: 'k',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ф: 'f',
  х: 'x',
  ц: 's',
  ч: 'ch',
  ш: 'sh',
  ъ: "'",
  ь: '',
  э: 'e',
  ю: 'yu',
  я: 'ya',
  ў: "o'",
  қ: 'q',
  ғ: "g'",
  ҳ: 'h',
};

/** Lower case, one kind of apostrophe, single spaces: "O‘quv  Markazi" becomes "o'quv markazi". */
export function normalize(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[‘’ʻʼ`´]/g, "'")
    .replace(/ё/g, 'е')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Approved Uzbek texts are in Latin script; a question in Cyrillic is converted so that it can find them. */
export function normalizeQuery(text: string, locale: Locale): string {
  const normalized = normalize(text);
  if (locale !== 'uz') return normalized;
  return normalized.replace(/[а-яёўқғҳ]/g, (c) => UZBEK_CYRILLIC[c] ?? c);
}

const STOP_WORDS = new Set(
  (
    'va bilan uchun ham bu shu men siz sizda sizlarda bizda bor bormi haqida ayting aytib bering qanday qanaqa qaysi nima ' +
    'necha qancha qachon qayer qayerda kerak mumkin iltimos edi ekan emas yoki lekin ' +
    'и в на по с у о об для как что это есть ли мне вы вас ваш меня мой какие какой какая сколько когда где расскажите ' +
    'пожалуйста можно или не а но из за до при ' +
    'the a an and or of to in on at for with about is are do does you your i my me we it this that what which how when ' +
    'where much many can could please tell have has there any'
  ).split(' '),
);

/** Words worth searching for; at most 12 so that a long message cannot make the query expensive. */
export function searchTerms(normalized: string): string[] {
  const words = normalized.match(/[\p{L}\p{N}][\p{L}\p{N}'+#.-]*/gu) ?? [];
  const terms = words.map((w) => w.replace(/['.-]+$/, '')).filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
  return [...new Set(terms)].slice(0, 12);
}

const PHONE = /(?<!\d|\d[.,])\+?\d[\d\s()-]{7,16}\d(?!\d|[.,]\d)/g;
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/g;

/**
 * Removes contact data before a message is stored or sent to a provider. The form is the only place for it. Amounts such
 * as "1 200 000" stay: a phone number has a plus sign or at least nine digits.
 */
export function redactContacts(text: string): string {
  return text.replace(EMAIL, '[email]').replace(PHONE, (match) => {
    const digits = match.replace(/\D/g, '');
    const groupedAmount = /^\d{1,3}(?:[ ]\d{3})+$/.test(match.trim());
    return (match.trim().startsWith('+') || digits.length >= 9) && !groupedAmount ? '[telefon]' : match;
  });
}

const MARKERS: Record<Locale, RegExp> = {
  uz: /(?:^|[^\p{L}])(?:va|bilan|uchun|bormi|bor|qancha|qanday|qaysi|qachon|qayerda|haqida|menga|men|sizda|kerak|yozil\p{L}*|kurs(?:i|lar|lari|iga|ini)|farzand\p{L}*|bolam|o'g'lim|qizim|narxi|salom|assalomu|rahmat|ayting|bering|ko'rsating|mumkinmi|necha|yosh(?:da|li)?|xohlayman|\p{L}+(?:moqchiman|yapman|imiz|ingiz|dagi|ning))(?=$|[^\p{L}'])/gu,
  ru: /[а-я]{2,}/gu,
  en: /(?:^|[^\p{L}])(?:the|is|are|do|does|what|which|how|when|where|my|your|you|can|have|about|course|courses|hello|hi|please|tell|want|would|price|son|daughter|child|for|there|any|an|of|to|in|on|show|take|me|and|will|not|it|this|that|who|why)(?=$|[^\p{L}'])/gu,
};

/**
 * Language of a message, or null when it is not clear (one word, a course name, a number). Null keeps the language of
 * the conversation, so "Frontend?" never switches it.
 */
export function detectLocale(text: string): Locale | null {
  const normalized = normalize(text);
  if (/[ўқғҳ]/.test(normalized)) return 'uz';
  const count = (locale: Locale) => normalized.match(MARKERS[locale])?.length ?? 0;
  const cyrillic = normalized.match(/[а-я]/g)?.length ?? 0;
  const latin = normalized.match(/[a-z]/g)?.length ?? 0;
  if (cyrillic > latin) return count('ru') > 0 ? 'ru' : null;
  const uz = count('uz');
  const en = count('en');
  if (uz === en) return null;
  return uz > en ? 'uz' : en >= 2 ? 'en' : null;
}
