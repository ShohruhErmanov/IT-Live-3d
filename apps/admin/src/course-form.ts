import {
  CourseInputSchema,
  type AdminCourse,
  type CourseInput,
  type LocalizedText,
} from '@itla/shared-types';

const EMPTY: LocalizedText = { uz: '', ru: '', en: '' };

/** Number fields as they are typed; empty means "not published yet". */
export const NUMBER_FIELDS = [
  'minAge',
  'maxAge',
  'durationWeeks',
  'lessonsPerWeek',
  'lessonMinutes',
] as const;
export const REQUIRED_TEXTS = ['title', 'summary', 'description'] as const;
export const OPTIONAL_TEXTS = [
  'prerequisites',
  'scheduleNote',
  'trialLessonPolicy',
  'evaluationMethod',
  'certificateNote',
] as const;

export type CourseForm = Record<(typeof NUMBER_FIELDS)[number], string> &
  Record<(typeof REQUIRED_TEXTS)[number] | (typeof OPTIONAL_TEXTS)[number], LocalizedText> & {
    slug: string;
    learningOutcomes: LocalizedText[];
    tags: string[];
    price: string;
    currency: string;
    priceVisible: boolean;
    sortOrder: string;
  };

export function toForm(course: AdminCourse | null): CourseForm {
  const text = (value: LocalizedText | null | undefined) => ({ ...EMPTY, ...value });
  const number = (value: number | null | undefined) =>
    value === null || value === undefined ? '' : String(value);
  return {
    slug: course?.slug ?? '',
    title: text(course?.title),
    summary: text(course?.summary),
    description: text(course?.description),
    learningOutcomes: course?.learningOutcomes ?? [],
    prerequisites: text(course?.prerequisites),
    scheduleNote: text(course?.scheduleNote),
    trialLessonPolicy: text(course?.trialLessonPolicy),
    evaluationMethod: text(course?.evaluationMethod),
    certificateNote: text(course?.certificateNote),
    tags: course?.tags ?? [],
    minAge: number(course?.minAge),
    maxAge: number(course?.maxAge),
    durationWeeks: number(course?.durationWeeks),
    lessonsPerWeek: number(course?.lessonsPerWeek),
    lessonMinutes: number(course?.lessonMinutes),
    price: course?.priceMinor == null ? '' : String(course.priceMinor / 100),
    currency: course?.currency ?? 'UZS',
    priceVisible: course?.priceVisible ?? false,
    sortOrder: number(course?.sortOrder ?? 0),
  };
}

const isEmpty = (value: LocalizedText) => !value.uz.trim() && !value.ru.trim() && !value.en.trim();
const number = (value: string) =>
  value.trim() === '' ? null : Number(value.replace(',', '.').replace(/\s/g, ''));

/** Names of the fields that are not right yet, or the course as the API expects it. */
export function fromForm(form: CourseForm): { course: CourseInput } | { wrong: string[] } {
  const price = number(form.price);
  const parsed = CourseInputSchema.safeParse({
    slug: form.slug.trim(),
    ...Object.fromEntries(REQUIRED_TEXTS.map((key) => [key, form[key]])),
    ...Object.fromEntries(OPTIONAL_TEXTS.map((key) => [key, isEmpty(form[key]) ? null : form[key]])),
    ...Object.fromEntries(NUMBER_FIELDS.map((key) => [key, number(form[key])])),
    learningOutcomes: form.learningOutcomes.filter((outcome) => !isEmpty(outcome)),
    tags: form.tags,
    priceMinor: price === null ? null : Math.round(price * 100),
    currency: price === null ? null : form.currency.trim().toUpperCase(),
    priceVisible: form.priceVisible,
    sortOrder: number(form.sortOrder) ?? 0,
  });
  if (parsed.success) return { course: parsed.data };
  return { wrong: [...new Set(parsed.error.issues.map((issue) => String(issue.path[0])))] };
}
