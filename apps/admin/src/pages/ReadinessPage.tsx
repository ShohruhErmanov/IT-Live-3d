import type { AdminReadiness } from '@itla/shared-types';
import { useLoad } from '../hooks';
import { Badge, LANGUAGES, Page, SECONDARY, Table } from '../ui';
import type { Draft } from './KnowledgePage';

/** What to write about. Hints only: the facts have to come from the academy. */
const TOPIC: Record<AdminReadiness['topics'][number]['topic'], { title: string; hint: string }> = {
  'academy.about': { title: 'Akademiya haqida', hint: "kimlar uchun, nimaga o'rgatadi" },
  'contacts.address': { title: 'Manzil', hint: "to'liq manzil va mo'ljal" },
  'contacts.phone': { title: 'Aloqa', hint: 'telefon, Telegram, email' },
  'contacts.hours': { title: 'Ish vaqti', hint: 'kunlar va soatlar' },
  'lessons.format': { title: "O'quv jarayoni", hint: "guruh, dars tartibi, nima kerak bo'ladi" },
  'policy.trial-lesson': { title: 'Sinov darsi', hint: "bor-yo'qligi, sharti" },
  'policy.payment': { title: "To'lov tartibi", hint: "usullari, bo'lib to'lash, qaytarish" },
  'policy.certificate': {
    title: 'Sertifikat',
    hint: 'beriladimi, qanday shart bilan; berilmasa, shuni yozing',
  },
};
const STATE = {
  approved: { text: 'Tasdiqlangan', tone: 'good' },
  waiting: { text: 'Tasdiq kutmoqda', tone: 'warn' },
  expired: { text: 'Muddati tugagan', tone: 'bad' },
  missing: { text: "Yo'q", tone: 'bad' },
} as const;
const GAP: Record<AdminReadiness['courses'][number]['missing'][number], string> = {
  age: 'yosh',
  duration: 'davomiylik',
  price: 'narx',
  schedule: 'jadval',
  trialLesson: 'sinov darsi',
  evaluation: 'baholash',
  certificate: 'sertifikat',
};

export function ReadinessPage({
  onWrite,
  onCourses,
}: {
  onWrite: (draft: Draft) => void;
  onCourses: () => void;
}) {
  const { data, error } = useLoad<AdminReadiness>('/readiness');
  const open = data?.topics.flatMap((t) => t.locales).filter((l) => l.state !== 'approved').length ?? 0;
  return (
    <Page title="Yetishmayotgan ma'lumotlar" error={error} loading={!data}>
      {data && (
        <>
          <p className="max-w-3xl text-sm text-on-surface-muted">
            Virtual administrator faqat shu yerda tasdiqlangan ma'lumotni aytadi. Yo'q ma'lumot so'ralsa, uni
            to'qimaydi va administratorga yo'naltiradi.
          </p>
          <h2 className="text-lg font-semibold">
            Asosiy mavzular{' '}
            {open > 0 ? <Badge tone="warn">{open} ta matn kerak</Badge> : <Badge tone="good">To'liq</Badge>}
          </h2>
          <Table head={['Mavzu', 'Nima yozish kerak', 'Holat']} empty="">
            {data.topics.map(({ topic, locales }) => (
              <tr key={topic}>
                <td>{TOPIC[topic].title}</td>
                <td className="text-on-surface-muted">{TOPIC[topic].hint}</td>
                <td>
                  <ul className="space-y-1">
                    {locales.map(({ locale, state }) => (
                      <li key={locale} className="flex flex-wrap items-center gap-2">
                        <span className="w-20">{LANGUAGES[locale]}</span>
                        <Badge tone={STATE[state].tone}>{STATE[state].text}</Badge>
                        {(state === 'missing' || state === 'expired') && (
                          <button
                            type="button"
                            className={SECONDARY}
                            onClick={() => onWrite({ topic, locale })}
                            aria-label={`${TOPIC[topic].title}, ${LANGUAGES[locale]}: yozish`}
                          >
                            Yozish
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                </td>
              </tr>
            ))}
          </Table>
          <h2 className="text-lg font-semibold">Kurslar</h2>
          {data.publishedCourses === 0 ? (
            <p>
              <Badge tone="bad">E'lon qilingan kurs yo'q</Badge> Kurslar kiritilmaguncha tavsiya ham
              berilmaydi.
            </p>
          ) : (
            <Table head={['Kurs', "Kartada yo'q"]} empty="Barcha e'lon qilingan kurslar to'liq.">
              {data.courses.map((course) => (
                <tr key={course.id}>
                  <td>{course.title}</td>
                  <td>{course.missing.map((gap) => GAP[gap]).join(', ')}</td>
                </tr>
              ))}
            </Table>
          )}
          <button type="button" className={SECONDARY} onClick={onCourses}>
            Kurslarni ochish
          </button>
        </>
      )}
    </Page>
  );
}
