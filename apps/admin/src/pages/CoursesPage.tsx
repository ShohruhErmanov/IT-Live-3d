import { useState } from 'react';
import {
  hasPermission,
  INTEREST_TAGS,
  type AdminCourse,
  type InterestTag,
  type StaffProfile,
} from '@itla/shared-types';
import { request } from '../api';
import {
  fromForm,
  NUMBER_FIELDS,
  OPTIONAL_TEXTS,
  REQUIRED_TEXTS,
  toForm,
  type CourseForm,
} from '../course-form';
import { useAction, useLoad } from '../hooks';
import {
  Badge,
  CARD,
  Check,
  ErrorNote,
  Field,
  formatDate,
  INPUT,
  LocalizedField,
  Page,
  PRIMARY,
  SECONDARY,
  Table,
} from '../ui';

const LABEL: Record<string, string> = {
  slug: 'Qisqa nom (havola uchun)',
  title: 'Nomi',
  summary: 'Qisqacha',
  description: "To'liq tavsif",
  learningOutcomes: "Nimalarni o'rganadi",
  prerequisites: 'Boshlash uchun talablar',
  scheduleNote: 'Jadval',
  trialLessonPolicy: 'Sinov darsi shartlari',
  evaluationMethod: 'Baholash tartibi',
  certificateNote: 'Sertifikat',
  minAge: 'Eng kichik yosh',
  maxAge: 'Eng katta yosh',
  durationWeeks: 'Davomiyligi, hafta',
  lessonsPerWeek: 'Haftasiga darslar',
  lessonMinutes: 'Bir dars, daqiqa',
  priceMinor: 'Narx',
  currency: 'Valyuta',
  priceVisible: "Narxni ko'rsatish",
  sortOrder: 'Tartib raqami',
};
const TAG: Record<InterestTag, string> = {
  programming: 'Dasturlash',
  websites: 'Veb-saytlar',
  games: "O'yinlar",
  mobile: 'Mobil ilovalar',
  design: 'Dizayn',
  security: 'Xavfsizlik',
  'data-ai': "Ma'lumotlar va AI",
  robotics: 'Robototexnika',
};
export const COURSE_STATUS = {
  DRAFT: { text: 'Qoralama', tone: 'plain' },
  PUBLISHED: { text: "E'lon qilingan", tone: 'good' },
  ARCHIVED: { text: 'Arxivda', tone: 'warn' },
} as const;

function CourseEditor({
  course,
  onDone,
}: {
  course: AdminCourse | null;
  onDone: (changed: boolean) => void;
}) {
  const [form, setForm] = useState(() => toForm(course));
  const { busy, error, run, setError } = useAction();
  const set = (change: Partial<CourseForm>) => setForm((f) => ({ ...f, ...change }));

  return (
    <form
      noValidate
      className={`${CARD} space-y-4`}
      onSubmit={(event) => {
        event.preventDefault();
        const result = fromForm(form);
        if ('wrong' in result) {
          setError(
            `Tekshiring: ${result.wrong.map((key) => LABEL[key] ?? key).join(', ')}. Matnlar uchala tilda bo'lishi kerak.`,
          );
          return;
        }
        void run(() =>
          request(course ? 'PUT' : 'POST', course ? `/courses/${course.id}` : '/courses', result.course),
        ).then((ok) => ok && onDone(true));
      }}
    >
      <p className="text-sm text-on-surface-muted">
        Faqat tasdiqlangan ma'lumotni kiriting. Bo'sh qoldirilgan maydon haqida virtual administrator taxmin
        qilmaydi, "administrator aytadi" deydi.
      </p>
      <Field label={LABEL.slug!} hint="Kichik lotin harflari va chiziqcha, masalan: frontend">
        {(id) => (
          <input
            id={id}
            className={`${INPUT} max-w-sm`}
            value={form.slug}
            onChange={(e) => set({ slug: e.target.value })}
          />
        )}
      </Field>
      {REQUIRED_TEXTS.map((key) => (
        <LocalizedField
          key={key}
          label={LABEL[key]!}
          rows={key === 'title' ? 1 : key === 'summary' ? 2 : 5}
          value={form[key]}
          onChange={(value) => set({ [key]: value })}
        />
      ))}
      <div className="space-y-2">
        {form.learningOutcomes.map((outcome, i) => (
          <LocalizedField
            key={i}
            label={`${LABEL.learningOutcomes}, ${i + 1}`}
            value={outcome}
            onChange={(value) =>
              set({ learningOutcomes: form.learningOutcomes.map((o, j) => (i === j ? value : o)) })
            }
          />
        ))}
        <button
          type="button"
          className={SECONDARY}
          onClick={() => set({ learningOutcomes: [...form.learningOutcomes, { uz: '', ru: '', en: '' }] })}
        >
          Natija qo'shish
        </button>
      </div>
      <fieldset className="flex flex-wrap gap-x-4 gap-y-2">
        <legend className="mb-1 text-sm">Qiziqishlar (tavsiya shu belgilar bo'yicha beriladi)</legend>
        {INTEREST_TAGS.map((tag) => (
          <Check
            key={tag}
            label={TAG[tag]}
            checked={form.tags.includes(tag)}
            onChange={(on) => set({ tags: on ? [...form.tags, tag] : form.tags.filter((t) => t !== tag) })}
          />
        ))}
      </fieldset>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {NUMBER_FIELDS.map((key) => (
          <Field key={key} label={LABEL[key]!}>
            {(id) => (
              <input
                id={id}
                inputMode="numeric"
                className={INPUT}
                value={form[key]}
                onChange={(e) => set({ [key]: e.target.value })}
              />
            )}
          </Field>
        ))}
      </div>
      {OPTIONAL_TEXTS.map((key) => (
        <LocalizedField
          key={key}
          label={`${LABEL[key]} (ixtiyoriy)`}
          rows={2}
          value={form[key]}
          onChange={(value) => set({ [key]: value })}
        />
      ))}
      <div className="flex flex-wrap items-end gap-3">
        <Field label={LABEL.priceMinor!}>
          {(id) => (
            <input
              id={id}
              inputMode="decimal"
              className={INPUT}
              value={form.price}
              onChange={(e) => set({ price: e.target.value })}
            />
          )}
        </Field>
        <Field label={LABEL.currency!}>
          {(id) => (
            <input
              id={id}
              maxLength={3}
              className={`${INPUT} w-24`}
              value={form.currency}
              onChange={(e) => set({ currency: e.target.value })}
            />
          )}
        </Field>
        <div className="pb-3">
          <Check
            label="Tashrif buyuruvchilarga ko'rsatilsin"
            checked={form.priceVisible}
            onChange={(priceVisible) => set({ priceVisible })}
          />
        </div>
        <Field label={LABEL.sortOrder!}>
          {(id) => (
            <input
              id={id}
              inputMode="numeric"
              className={`${INPUT} w-24`}
              value={form.sortOrder}
              onChange={(e) => set({ sortOrder: e.target.value })}
            />
          )}
        </Field>
      </div>
      <ErrorNote>{error}</ErrorNote>
      <div className="flex gap-2">
        <button type="submit" className={PRIMARY} disabled={busy}>
          Saqlash
        </button>
        <button type="button" className={SECONDARY} onClick={() => onDone(false)}>
          Bekor qilish
        </button>
      </div>
    </form>
  );
}

export function CoursesPage({ staff }: { staff: StaffProfile }) {
  const { data, error, reload } = useLoad<AdminCourse[]>('/courses');
  const [editing, setEditing] = useState<AdminCourse | 'new' | null>(null);
  const action = useAction();
  const canPublish = hasPermission(staff.role, 'publishContent');
  const setStatus = (course: AdminCourse, status: AdminCourse['status']) =>
    void action.run(() => request('PATCH', `/courses/${course.id}/status`, { status })).then(reload);

  if (editing) {
    return (
      <Page title={editing === 'new' ? 'Yangi kurs' : editing.title.uz}>
        <CourseEditor
          course={editing === 'new' ? null : editing}
          onDone={(changed) => {
            setEditing(null);
            if (changed) reload();
          }}
        />
      </Page>
    );
  }
  return (
    <Page
      title="Kurslar"
      error={error ?? action.error}
      loading={!data}
      action={
        <button type="button" className={PRIMARY} onClick={() => setEditing('new')}>
          Kurs qo'shish
        </button>
      }
    >
      <Table
        head={['Kurs', 'Holat', 'Narx', "O'zgartirilgan", 'Amallar']}
        empty="Hali kurs kiritilmagan. Virtual administrator kurslar haqida ma'lumot bera olmaydi."
      >
        {(data ?? []).map((course) => (
          <tr key={course.id}>
            <td>{course.title.uz}</td>
            <td>
              <Badge tone={COURSE_STATUS[course.status].tone}>{COURSE_STATUS[course.status].text}</Badge>
            </td>
            <td>
              {course.priceMinor === null
                ? 'kiritilmagan'
                : course.priceVisible
                  ? "ko'rsatiladi"
                  : 'yashirin'}
            </td>
            <td>{formatDate(course.updatedAt)}</td>
            <td className="flex flex-wrap gap-2">
              {(course.status !== 'PUBLISHED' || canPublish) && (
                <button type="button" className={SECONDARY} onClick={() => setEditing(course)}>
                  Tahrirlash
                </button>
              )}
              {canPublish && course.status !== 'PUBLISHED' && (
                <button
                  type="button"
                  className={PRIMARY}
                  disabled={action.busy}
                  onClick={() => setStatus(course, 'PUBLISHED')}
                >
                  E'lon qilish
                </button>
              )}
              {canPublish && course.status === 'PUBLISHED' && (
                <button
                  type="button"
                  className={SECONDARY}
                  disabled={action.busy}
                  onClick={() => setStatus(course, 'ARCHIVED')}
                >
                  E'londan olish
                </button>
              )}
            </td>
          </tr>
        ))}
      </Table>
    </Page>
  );
}
