import {
  INTEREST_TAGS,
  type AgeBand,
  type InterestTag,
  type RoomId,
  type VisitorNeeds,
} from '@itla/shared-types';
import { normalize } from './text';

/**
 * Rules that recognise what a visitor wants in Uzbek, Russian and English. Guided mode runs on them; in AI mode they only
 * help the search. Order matters: the first match wins.
 */
export const INTENTS = [
  'identity',
  'human',
  'about',
  'end-tour',
  'back-to-reception',
  'tour',
  'room',
  'this-room',
  'unknown-room',
  'booking',
  'certificate',
  'outcome',
  'price',
  'schedule',
  'recommend',
  'courses',
  'greeting',
  'goodbye',
] as const;
export type Intent = (typeof INTENTS)[number];

const RULES: Partial<Record<Intent, RegExp>> = {
  human:
    /administrator|operator|menejer|odam bilan|bog'lan|qo'ng'iroq qil|администратор|оператор|менеджер|с человеком|позвон|свяж|real person|(?:talk|speak) to (?:a |an )?(?:human|person|someone|admin)|call me/,
  identity:
    /robotmi|botmi|odammisan|odammisiz|kimsan|kimsiz|sun'iy intellekt(?:mi|siz)|ты бот|вы бот|вы робот|ты робот|вы человек|кто (?:вы|ты)|are you (?:a |an )?(?:bot|robot|human|ai|real)|who are you/,
  about:
    /akademiya(?:ngiz|miz)? (?:haqida|to'g'risida)|об? (?:вашей )?академи[ию]|про академию|about (?:the |your )?academy/,
  'end-tour':
    /sayohatni (?:tugat|to'xtat|yakunla)|(?:законч|останов|прекрат)\p{L}* (?:тур|экскурси)|(?:end|stop|finish) (?:the )?tour/u,
  'back-to-reception':
    /re[sc]ep(?:sh|t|ts)\p{L}* ?\p{L}* qayt|(?:вернуться|вернемся|обратно|назад).*(?:ресепш|рецепш)|back to (?:the )?reception/u,
  tour: /sayohat|aylanib chiq|aylantir|virtual ko'rsat|akademiyani (?:virtual )?ko'rsat|экскурси|виртуальн\p{L}* тур|покаж\p{L}* академи|(?:virtual|guided) tour|\btour\b|show me (?:around|the academy)/u,
  'this-room':
    /(?:bu|shu) (?:xona|yer|joy)|qaysi (?:xona|joy)da(?:man|miz)|(?:в как\p{L}* (?:мы |я )?(?:комнат|кабинет))|(?:which|what) room (?:is this|are we|am i)|qayerda(?:man|miz)|(?:эт[аоу]|этой) (?:за )?(?:комнат|кабинет|мест|помещен)|где (?:я|мы)(?!\p{L})|(?:this|the current) (?:room|place)|where (?:am i|are we)/u,
  booking:
    /sinov dars|yozil|ro'yxatdan|ro'yxatga|пробн|записат|запиш|запись на|trial|sign (?:me |us )?up|enrol|register/,
  certificate: /sertifikat|diplom|guvohnoma|сертификат|диплом|certificate|diploma/,
  // What nobody can promise: work and income after a course.
  outcome:
    /ish(?:ga)? (?:top|joylash|bilan ta'min|kafolat)|ishga (?:ol|kir)|daromad|maosh|oylik|pul ishla|трудоустр|найд\p{L}* работ|работ\p{L}* после|зарплат|зарабат|\bjob\b|employ|salary|earn|income/u,
  price:
    /narx|necha pul|qancha turadi|qancha to'la|to'lov|цен[аыуе]|стоим|сколько стоит|оплат|price|cost|fee\b|how much/,
  schedule:
    /jadval|dars vaqti|qachon|qaysi kunlar|soat nech|расписан|когда|по каким дням|во сколько|schedule|when\b|what time/,
  recommend:
    /farzand|bolam|bolalar|o'g'lim|qizim|qaysi (?:kurs|yo'nalish)(?!lar)|mos (?:kurs|keladi)|maslahat|tavsiya|ребен|сын|доч|детей|подойд|подход|посовет|порекоменд|\bchild|\bson\b|daughter|\bkid|recommend|suggest|which course(?!s)|right course|consult/,
  courses:
    /kurs|yo'nalish|o'qitasiz|o'rgatasiz|курс|направлен|чему уч|course|what do you teach|program(?:me)?s\b/,
  greeting:
    /^(?:salom|assalom|va alaykum|привет|здравств|добрый|hello|hi\b|hey\b|good (?:morning|afternoon|evening))/,
  goodbye: /^(?:xayr|ko'rishguncha|sog' bo'ling|пока(?!\p{L})|до свидан|всего добр|bye|goodbye|see you)/u,
};

/**
 * "Scratch xonasi", "комната Scratch", "room 5". The name alone is not enough: Scratch is also a course, and Claude, Google
 * and the others are products that visitors ask about.
 */
const named = (name: string, number: number) =>
  new RegExp(
    `(?:${name}) (?:xona|room|комнат)|(?:комнат|кабинет|класс)\\p{L}* (?:${name})|` +
      `(?<!\\d)${number}[ -]*(?:chi )?(?:raqamli )?xona|(?:комнат|кабинет)\\p{L}* (?:номер |№ ?)?${number}(?!\\d)|room (?:number )?${number}(?!\\d)`,
    'u',
  );

/** How visitors call the rooms. Only rooms of the registry can be found, so an invented one never matches. */
const ROOM_NAMES: readonly (readonly [RoomId, RegExp])[] = [
  ['reception', /re[sc]ep(?:sh|t|ts)|ресепш|рецепш/],
  ['hr-room', /\bhr\b|kadrlar|отдел\p{L}* кадров/u],
  ['claude-room', named('claude|клод', 2)],
  ['apple-room', named('apple|эппл', 3)],
  ['scratch-room', named('scratch|скретч', 5)],
  ['microsoft-room', named('microsoft|майкрософт', 6)],
  [
    'room-7',
    new RegExp(
      `${named('direktor|director|директор\\p{L}*', 7).source}|кабинет\\p{L}* директор|director's office`,
      'u',
    ),
  ],
  ['room-8', named('sakkizinchi|восьм\\p{L}*|eighth', 8)],
  ['meta-room', named('meta|мета', 9)],
  ['google-room', named('google|гугл', 10)],
  ['openai-room', named('openai|open ai', 11)],
  [
    'study-room',
    /kovorking|koworking|coworking|co-working|коворкинг|o'quv xona|учебн\p{L}* комнат|study room|classroom/u,
  ],
  ['kitchen', /oshxona|кухн|kitchen/],
  ['staircase', /zinapoya|лестниц|stairs|staircase/],
  ['entrance', /kirish (?:eshi|joy)|вход[ае]?(?!\p{L})|entrance/u],
  ['hall', /\bholl?\b|\bzal\b|холл|hallway|\bhall\b/],
];
const ROOM_WISH =
  /ko'rsat|olib bor|bor(?:aylik|amiz)|o't(?:aylik|amiz|ib)|qayer|qani|haqida|покаж|отвед|пойд|где|что за|расскаж|show|take me|go to|where|what is|tell me/;

/** Asks to be shown a room that nobody registered, e.g. "Frontend xonasini ko'rsat". */
const OTHER_ROOM =
  /xona\p{L}* (?:\p{L}+ )?(?:ko'rsat|olib bor)|(?:покаж|отвед)\p{L}* .*(?:комнат|кабинет|класс)|(?:show|take) me .*\broom\b/u;

export function findRoom(message: string): RoomId | null {
  const text = normalize(message);
  return ROOM_NAMES.find(([, pattern]) => pattern.test(text))?.[0] ?? null;
}

export function detectIntent(message: string): Intent | null {
  const text = normalize(message);
  return (
    INTENTS.find((intent) => {
      if (intent === 'room') return ROOM_WISH.test(text) && findRoom(text) !== null;
      if (intent === 'unknown-room') return OTHER_ROOM.test(text);
      return RULES[intent]!.test(text);
    }) ?? null
  );
}

// ---- Reading the answers of the needs assessment ---------------------------------------------------------------------

const INTEREST_WORDS: Record<InterestTag, RegExp> = {
  programming: /dastur|kod yoz|программ|код|programming|coding|code|python|java\b|c\+\+/,
  websites: /veb|web|sayt|сайт|frontend|backend|front-end|фронтенд|бэкенд|site/,
  games: /o'yin|игр|game|roblox|minecraft|scratch|unity/,
  mobile: /mobil|android|ios\b|мобильн|mobile|telefon ilova|приложени/,
  design: /dizayn|дизайн|design|figma|photoshop|grafik/,
  security: /xavfsizlik|cyber|kiber|кибер|безопасност|security|haker|хакер|hack/,
  'data-ai':
    /sun'iy intellekt|искусственн\p{L}* интеллект|нейросет|\bai\b|machine learning|data|ma'lumotlar tahlil|анализ данных/u,
  robotics: /robot|робот|arduino|lego/,
};

export function findInterests(message: string): InterestTag[] {
  const text = normalize(message);
  return INTEREST_TAGS.filter((tag) => INTEREST_WORDS[tag].test(text));
}

export function ageToBand(age: number): AgeBand | null {
  if (!Number.isInteger(age) || age < 3 || age > 99) return null;
  if (age < 7) return 'under-7';
  if (age < 10) return '7-9';
  if (age < 13) return '10-12';
  if (age < 16) return '13-15';
  if (age < 18) return '16-17';
  return '18-plus';
}

/** `expected`: the question asked last; only then a bare "11" or "yo'q" is understood as its answer. */
export function readNeeds(message: string, expected?: keyof VisitorNeeds): VisitorNeeds {
  const text = normalize(message);
  const needs: VisitorNeeds = {};

  if (
    /farzand|bolam|o'g'lim|qizim|ota-?ona|onasi|otasi|ребен|мой сын|моя доч|сыну|дочери|дочке|родител|my (?:child|son|daughter|kid)|parent/.test(
      text,
    )
  ) {
    needs.visitorType = 'parent';
  } else if (
    /o'zim uchun|men o'zim|o'quvchi|talaba|для себя|я сам|ученик|студент|for myself|for me\b|student/.test(
      text,
    )
  ) {
    needs.visitorType = 'student';
  }

  const aged = /(?<!\d)(\d{1,2})\s*-?\s*(?:yosh|yoshda|yoshli|лет|год|года|years?|y\.?o)/.exec(text);
  const bare = expected === 'ageBand' ? /\d{1,2}/.exec(text) : null;
  const band = ageToBand(Number(aged?.[1] ?? bare?.[0] ?? NaN));
  if (band) needs.ageBand = band;

  const interests = findInterests(text);
  if (interests.length > 0) needs.interests = interests;

  if (
    /tajriba(?:si|m)? yo'q|hech qachon|никогда|hech narsa bilma|boshlang'ich|noldan|опыта нет|нет опыта|без опыта|с нуля|начина|no experience|beginner|from scratch|never/.test(
      text,
    )
  ) {
    needs.experience = 'none';
  } else if (/yaxshi bila|erkin|уверен|хорошо знаю|confident|advanced/.test(text)) {
    needs.experience = 'confident';
  } else if (/ozgina|biroz|ozroq|bir oz|немного|чуть|основы|a (?:little|bit)|some|basics/.test(text)) {
    needs.experience = 'some';
  } else if (expected === 'experience') {
    if (/^(?:yo'q|нет|no)(?!\p{L})/u.test(text)) needs.experience = 'none';
    else if (/^(?:ha|да|yes)(?!\p{L})/u.test(text)) needs.experience = 'some';
  }
  return needs;
}
