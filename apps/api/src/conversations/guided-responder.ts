import { ASSISTANT_LIMITS, type AssistantAction, type Locale, type VisitorNeeds } from '@itla/shared-types';
import { ANSWER_SCORE, type KnowledgeHit } from '../knowledge/knowledge.service';
import { courseSource, documentSource, type CourseEntry, type Draft, type TurnInput } from './draft';
import { detectIntent, findInterests, findRoom, readNeeds, type Intent } from './intents';
import { answerChoices, formatPrice, PHRASES, SUGGESTIONS } from './phrases';
import { recommend } from './recommend';
import { normalize, normalizeQuery, searchTerms } from './text';

const HANDOFF: AssistantAction = { type: 'REQUEST_ADMIN_HANDOFF', reason: 'information_unavailable' };
const NEEDS_ORDER = [
  'visitorType',
  'ageBand',
  'interests',
  'experience',
] as const satisfies (keyof VisitorNeeds)[];

/**
 * Answers without a language model: rules find out what is wanted, the text comes from fixed phrases, published course
 * data and approved documents word for word. Whatever they do not cover is "an administrator has to confirm it".
 * Runs when no provider is configured, when the daily limit is reached and whenever a model answer cannot be used.
 */
export function respondGuided(input: TurnInput): Draft {
  const { locale } = input;
  const say = PHRASES[locale];
  const suggest = SUGGESTIONS[locale];
  const text = normalizeQuery(input.text, locale);
  const intent = detectIntent(text);
  const answers = readNeeds(text, input.asked);
  const continues = Boolean(input.asked) && continuesConsultation(input.asked!, answers, intent, input.text);
  // Asking for the price of another course in between does not change what was said about the student.
  const needs =
    continues || intent === 'recommend' ? { ...input.needs, ...answers } : { ...answers, ...input.needs };

  const reply = (answer: string, rest: Partial<Draft> = {}): Draft => ({
    answer,
    grounding: 'conversational',
    sources: [],
    actions: [],
    suggestions: [],
    needs,
    // The question of the consultation stays open while the visitor asks about something else.
    ...(input.asked && { asked: input.asked }),
    ...rest,
  });
  const unknown = (answer: string = say.unknown): Draft =>
    reply(answer, { grounding: 'unknown', actions: [HANDOFF], suggestions: [suggest.courses, suggest.tour] });
  const best = input.knowledge.find((hit) => hit.locale === locale && hit.textScore >= ANSWER_SCORE);
  const named = findCourses(text, input.courses);

  if (continues) return consult(needs, input, reply);

  switch (intent) {
    case 'human':
      return reply(say.human, {
        actions: [{ type: 'REQUEST_ADMIN_HANDOFF', reason: 'visitor_requested_human' }],
      });
    case 'identity':
      return reply(say.identity, { suggestions: [suggest.courses, suggest.human] });
    case 'end-tour':
      return reply(say.endTour, {
        actions: [{ type: 'END_TOUR' }],
        suggestions: [suggest.courses, suggest.trial],
      });
    case 'back-to-reception':
      return reply(say.back, { actions: [{ type: 'RETURN_TO_RECEPTION' }] });
    case 'tour':
      return reply(say.tour, { actions: [{ type: 'START_TOUR' }] });
    case 'room': {
      const id = findRoom(text);
      const room = input.rooms.find((r) => r.id === id)!;
      return reply(`${room.description[locale]} ${say.room}`, {
        actions: [{ type: 'NAVIGATE_TO_ROOM', roomId: room.id }],
        suggestions: [suggest.tour, suggest.courses],
      });
    }
    case 'this-room': {
      const room = input.rooms.find((r) => r.id === input.roomId);
      return room
        ? reply(`${room.name[locale]}. ${room.description[locale]} ${say.moreAboutRoom}`, {
            suggestions: [suggest.tour, suggest.courses],
          })
        : unknown();
    }
    case 'unknown-room':
      return reply(say.noSuchRoom(input.rooms.map((r) => r.name[locale]).join('; ')), {
        actions: [{ type: 'START_TOUR' }],
        suggestions: [suggest.courses],
      });
    case 'about': {
      const about = input.knowledge.find((h) => h.topic === 'academy.about' && h.locale === locale) ?? best;
      return about ? quote(about, reply, [suggest.courses, suggest.tour]) : unknown();
    }
    case 'booking': {
      const course = named.length === 1 ? named[0]! : undefined;
      const form: AssistantAction = { type: 'SHOW_BOOKING', ...(course && { courseId: course.course.id }) };
      const policy = course?.course.trialLesson;
      return reply([policy, say.booking].filter(Boolean).join(' '), {
        actions: [form],
        ...(policy && { grounding: 'grounded' as const, sources: [courseSource(course)] }),
      });
    }
    case 'certificate': {
      const [entry] = named;
      const note = named.length === 1 && entry!.course.certificate;
      if (note) return reply(note, { grounding: 'grounded', sources: [courseSource(entry!)] });
      return best ? quote(best, reply, [suggest.courses]) : unknown();
    }
    case 'outcome':
      return best ? quote(best, reply, [suggest.courses]) : unknown(say.noPromise);
    case 'price':
    case 'schedule':
      return priceOrSchedule(intent, named, best, input, reply, unknown);
    case 'recommend':
      if (best && named.length === 0) return quote(best, reply, [suggest.child, suggest.trial]);
      return input.courses.length === 0 ? unknown(say.noCourses) : consult(needs, input, reply);
    case 'greeting':
      return reply(say.hello, { suggestions: [suggest.about, suggest.child, suggest.courses, suggest.tour] });
    case 'goodbye':
      return reply(say.goodbye, { gesture: 'goodbye' });
  }

  if (named.length > 0) return aboutCourses(named, locale, reply);
  if (best) return quote(best, reply, [suggest.courses, suggest.trial]);
  if (intent !== 'courses') return unknown();
  if (input.courses.length === 0) return unknown(say.noCourses);

  const wanted = findInterests(text);
  if (wanted.length > 0) {
    const matching = input.courses.filter(({ course }) => wanted.some((tag) => course.tags.includes(tag)));
    return matching.length > 0 ? aboutCourses(matching, locale, reply) : unknown(say.courseNotFound);
  }
  // "Do you have a 1C course?": a word that no course contains is a course we do not know, not a request for the list.
  const generic =
    /^(?:kurs|yo'nalish|o'qit|o'rgat|dars|ro'yxat|mavjud|barcha|hamma|курс|направлен|есть|учи|спис|все|доступн|course|teach|list|offer|available|all|program)/;
  const special = searchTerms(text).filter((term) => !generic.test(term));
  // With more words than one it may be any question in which a course is mentioned.
  if (special.length > 0) return unknown(special.length === 1 ? say.courseNotFound : say.unknown);
  return reply(say.courses(titles(input.courses)), {
    grounding: 'grounded',
    sources: input.courses.slice(0, 10).map(courseSource),
    suggestions: [...input.courses.slice(0, 3).map(({ course }) => fit(course.title)), suggest.child],
  });
}

/** Wishes that are never an answer to a question of the consultation. */
const OTHER_WISH: readonly (Intent | null)[] = [
  'human',
  'identity',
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
];

/** Does the message go on with the consultation, or is the visitor asking about something else in between? */
function continuesConsultation(
  asked: keyof VisitorNeeds,
  answers: VisitorNeeds,
  intent: Intent | null,
  text: string,
): boolean {
  if (Object.keys(answers).length === 0 || OTHER_WISH.includes(intent)) return false;
  const question = text.trimEnd().endsWith('?');
  // "Never" contains "when" in Uzbek and Russian: an answer stays one, whatever else its words might mean.
  if (answers[asked] !== undefined) return !(question && intent === 'courses');
  return !question && (intent === null || intent === 'recommend');
}

type Reply = (answer: string, rest?: Partial<Draft>) => Draft;

/** One question at a time; as soon as age and interests are known, a proposal. */
function consult(needs: VisitorNeeds, input: TurnInput, reply: Reply): Draft {
  const { locale } = input;
  const say = PHRASES[locale];
  const courses = input.courses.map((c) => c.course);
  const next = NEEDS_ORDER.find((key) => needs[key] === undefined);
  if (next) {
    return reply(say.ask[next], {
      needs,
      asked: next,
      suggestions: answerChoices(next, locale, courses).map(fit),
    });
  }
  const done: Reply = (answer, rest) => {
    const { asked: _asked, ...draft } = reply(answer, rest);
    return draft;
  };
  const found = recommend(needs, courses);
  if (found.length === 0) {
    return done(say.nothingFits, { needs, grounding: 'unknown', actions: [HANDOFF] });
  }
  const list = found.map(({ course, ageFits, sharedInterests }) => {
    const reasons = [
      sharedInterests.length > 0 && say.reasonInterest,
      ageFits ? say.reasonAge : say.reasonOpen,
    ].filter(Boolean);
    return `• ${course.title}: ${reasons.join(', ')}`;
  });
  const entries = found.map(({ course }) => input.courses.find((c) => c.course.id === course.id)!);
  return done(say.recommended(list.join('\n')), {
    needs,
    grounding: 'grounded',
    sources: entries.map(courseSource),
    actions: [showCourses(entries), { type: 'SHOW_BOOKING', courseId: entries[0]!.course.id }],
  });
}

function aboutCourses(entries: readonly CourseEntry[], locale: Locale, reply: Reply): Draft {
  const shown = entries.slice(0, ASSISTANT_LIMITS.maxComparedCourses);
  const text =
    shown.length === 1
      ? shown[0]!.course.description // numbers, price and schedule are on the card next to the answer
      : shown.map(({ course }) => `• ${course.title}: ${course.summary}`).join('\n');
  return reply(clip(text, PHRASES[locale].limited), {
    grounding: 'grounded',
    sources: shown.map(courseSource),
    actions: [showCourses(shown)],
    suggestions: [SUGGESTIONS[locale].trial, SUGGESTIONS[locale].child],
  });
}

function priceOrSchedule(
  intent: 'price' | 'schedule',
  named: readonly CourseEntry[],
  best: KnowledgeHit | undefined,
  input: TurnInput,
  reply: Reply,
  unknown: (answer?: string) => Draft,
): Draft {
  const { locale } = input;
  const say = PHRASES[locale];
  const suggest = SUGGESTIONS[locale];
  if (named.length === 0) {
    if (best) return quote(best, reply, [suggest.courses]);
    if (input.courses.length === 0) return unknown();
    return reply(say.whichCourse(titles(input.courses)), {
      suggestions: input.courses.slice(0, 4).map(({ course }) => fit(course.title)),
    });
  }
  const shown = named.slice(0, ASSISTANT_LIMITS.maxComparedCourses);
  const value = ({ course }: CourseEntry) =>
    intent === 'price' ? course.price && formatPrice(course.price, locale) : course.schedule;
  const lines = shown.map((entry) => {
    const { title } = entry.course;
    const known = value(entry);
    if (intent === 'price') return known ? say.price(title, known) : say.priceUnknown(title);
    return known ? say.schedule(title, known) : say.scheduleUnknown(title);
  });
  const confirmed = shown.filter((entry) => value(entry)).length;
  return reply(lines.join('\n'), {
    grounding: confirmed === shown.length ? 'grounded' : confirmed > 0 ? 'partial' : 'unknown',
    sources: shown.map(courseSource),
    actions: confirmed === shown.length ? [showCourses(shown)] : [showCourses(shown), HANDOFF],
    suggestions: [suggest.trial],
  });
}

/** Approved text word for word: nothing can be added or bent on the way. */
function quote(hit: KnowledgeHit, reply: Reply, suggestions: string[]): Draft {
  return reply(clip(hit.content.replace(/\*\*|^#+ /gm, ''), ''), {
    grounding: 'grounded',
    sources: [documentSource(hit)],
    suggestions,
  });
}

/** Courses whose name the visitor mentioned. Words such as "course" in a title do not count as a mention. */
export function findCourses(text: string, courses: readonly CourseEntry[]): CourseEntry[] {
  const words = new Set(searchTerms(text));
  return courses.filter(({ course }) => {
    const title = normalize(course.title);
    if (title.length >= 3 && text.includes(title)) return true;
    const names = searchTerms(`${title} ${course.slug.replaceAll('-', ' ')}`).filter(
      (w) =>
        w.length >= 4 &&
        !/^(?:kurs|курс|course|dastur|программ|program|develop|разработ|asos|основ|basic|junior|bolalar|детей|kids)/.test(
          w,
        ),
    );
    return names.some((name) => [...words].some((word) => word.startsWith(name)));
  });
}

function showCourses(entries: readonly CourseEntry[]): AssistantAction {
  return entries.length === 1
    ? { type: 'SHOW_COURSE', courseId: entries[0]!.course.id }
    : { type: 'COMPARE_COURSES', courseIds: entries.map((e) => e.course.id) };
}

function titles(courses: readonly CourseEntry[]): string {
  const shown = courses.slice(0, 12).map(({ course }) => course.title);
  return shown.join(', ') + (courses.length > shown.length ? ', …' : '');
}

const fit = (text: string) => text.slice(0, ASSISTANT_LIMITS.maxSuggestionChars);

function clip(text: string, note: string): string {
  const max = ASSISTANT_LIMITS.maxSpeechChars - note.length - 2;
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('\n'));
  return `${cut.slice(0, end > max / 2 ? end + 1 : max).trim()}${note ? ` ${note}` : '…'}`;
}
