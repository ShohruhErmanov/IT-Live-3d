import { useEffect, useState } from 'react';
import type { Locale, PublicCourse } from '@itla/shared-types';
import { t } from '../../i18n/messages';
import { fetchCourse } from './api';
import { Notice } from './controls';
import { formatPrice } from './format';

/** What the academy has published about a course. An unpublished price is named as such, never left to guess. */
function facts(course: PublicCourse, locale: Locale): [label: string, value: string][] {
  const { minAge, maxAge, durationWeeks, lessonsPerWeek, lessonMinutes } = course;
  const age =
    minAge === null && maxAge === null ? null : maxAge === null ? `${minAge}+` : `${minAge ?? 0}–${maxAge}`;
  const lessons = [
    lessonsPerWeek !== null && t(locale, 'perWeek').replace('{n}', String(lessonsPerWeek)),
    lessonMinutes !== null && `${lessonMinutes} ${t(locale, 'minutes')}`,
  ].filter(Boolean);
  const rows: [string, string | null][] = [
    [t(locale, 'courseOutcomes'), course.learningOutcomes.join(', ') || null],
    [t(locale, 'courseAge'), age],
    [t(locale, 'courseDuration'), durationWeeks === null ? null : `${durationWeeks} ${t(locale, 'weeks')}`],
    [t(locale, 'courseLessons'), lessons.join(', ') || null],
    [t(locale, 'coursePrerequisites'), course.prerequisites],
    [t(locale, 'courseSchedule'), course.schedule ?? t(locale, 'askAdministrator')],
    [
      t(locale, 'coursePrice'),
      course.price ? formatPrice(course.price, locale) : t(locale, 'askAdministrator'),
    ],
    [t(locale, 'courseTrial'), course.trialLesson],
    [t(locale, 'courseCertificate'), course.certificate],
  ];
  return rows.filter((row): row is [string, string] => row[1] !== null);
}

export function CourseCard({ courseId, locale }: { courseId: string; locale: Locale }) {
  const [course, setCourse] = useState<PublicCourse | 'failed' | null>(null);
  useEffect(() => {
    let current = true;
    fetchCourse(courseId, locale).then(
      (loaded) => current && setCourse(loaded),
      () => current && setCourse('failed'),
    );
    return () => {
      current = false;
    };
  }, [courseId, locale]);

  if (course === null) return null;
  if (course === 'failed') return <Notice>{t(locale, 'courseFailed')}</Notice>;
  return (
    <article className="rounded-control border border-white/10 bg-surface-0/60 p-3 text-sm">
      <h3 className="font-semibold">{course.title}</h3>
      <p className="mt-1 text-on-surface-muted">{course.summary}</p>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
        {facts(course, locale).map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-on-surface-muted">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </article>
  );
}
