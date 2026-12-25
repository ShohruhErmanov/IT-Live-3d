import {
  CORE_TOPICS,
  type AdminCourse,
  type AdminKnowledgeDocument,
  type AdminReadiness,
  type Locale,
} from '@itla/shared-types';

type Document = Pick<AdminKnowledgeDocument, 'topic' | 'locale' | 'status' | 'validUntil'>;
type Course = Omit<AdminCourse, 'revision' | 'updatedAt'>;

/** Compares what visitors ask first with what is approved. It reports gaps only; it never fills one. */
export function findGaps(
  documents: readonly Document[],
  courses: readonly Course[],
  locales: readonly Locale[],
  now = new Date(),
): AdminReadiness {
  const state = (topic: string, locale: Locale) => {
    const versions = documents.filter((d) => d.topic === topic && d.locale === locale);
    const approved = versions.filter((d) => d.status === 'APPROVED');
    if (approved.some((d) => !d.validUntil || new Date(d.validUntil) > now)) return 'approved';
    if (versions.some((d) => d.status === 'DRAFT' || d.status === 'IN_REVIEW')) return 'waiting';
    return approved.length > 0 ? 'expired' : 'missing';
  };
  const published = courses.filter((c) => c.status === 'PUBLISHED');
  return {
    topics: CORE_TOPICS.map((topic) => ({
      topic,
      locales: locales.map((locale) => ({ locale, state: state(topic, locale) })),
    })),
    publishedCourses: published.length,
    courses: published.flatMap((course) => {
      const missing = (
        [
          ['age', course.minAge === null && course.maxAge === null],
          ['duration', course.durationWeeks === null],
          ['price', !course.priceVisible],
          ['schedule', course.scheduleNote === null],
          ['trialLesson', course.trialLessonPolicy === null],
          ['evaluation', course.evaluationMethod === null],
          ['certificate', course.certificateNote === null],
        ] as const
      ).flatMap(([gap, open]) => (open ? [gap] : []));
      return missing.length > 0 ? [{ id: course.id, title: course.title.uz, missing }] : [];
    }),
  };
}
