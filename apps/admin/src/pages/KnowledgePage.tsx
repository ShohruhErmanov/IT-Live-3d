import { useState } from 'react';
import {
  hasPermission,
  KnowledgeInputSchema,
  type AdminKnowledgeDocument,
  type KnowledgeInput,
  type KnowledgeTransition,
  type Locale,
  type StaffProfile,
} from '@itla/shared-types';
import { request } from '../api';
import { DOCUMENT_TYPES, DocumentError, readDocument } from '../document-text';
import { useAction, useLoad } from '../hooks';
import {
  Badge,
  CARD,
  ErrorNote,
  Field,
  formatDate,
  INPUT,
  LANGUAGES,
  Page,
  PRIMARY,
  SECONDARY,
  Table,
} from '../ui';

const STATUS = {
  DRAFT: { text: 'Qoralama', tone: 'plain' },
  IN_REVIEW: { text: "Ko'rib chiqilmoqda", tone: 'warn' },
  APPROVED: { text: 'Tasdiqlangan', tone: 'good' },
  RETIRED: { text: 'Olib tashlangan', tone: 'plain' },
} as const;

const ACTIONS: {
  action: KnowledgeTransition;
  text: string;
  from: AdminKnowledgeDocument['status'][];
  publishes: boolean;
}[] = [
  { action: 'submit', text: "Ko'rib chiqishga yuborish", from: ['DRAFT'], publishes: false },
  { action: 'return', text: 'Qoralamaga qaytarish', from: ['IN_REVIEW'], publishes: false },
  { action: 'approve', text: "Tasdiqlash va e'lon qilish", from: ['DRAFT', 'IN_REVIEW'], publishes: true },
  { action: 'retire', text: "E'londan olish", from: ['APPROVED'], publishes: true },
];

export type Draft = Partial<KnowledgeInput> & { id?: string };
type Filter = 'all' | 'faq' | 'review';
/** The same limit as in KnowledgeInputSchema. */
const MAX_CONTENT = 20_000;

function KnowledgeEditor({ draft, onDone }: { draft: Draft; onDone: (changed: boolean) => void }) {
  const [form, setForm] = useState({
    topic: draft.topic ?? '',
    locale: draft.locale ?? 'uz',
    title: draft.title ?? '',
    content: draft.content ?? '',
    validUntil: draft.validUntil?.slice(0, 10) ?? '',
  });
  const { busy, error, run, setError } = useAction();
  const set = (change: Partial<typeof form>) => setForm((f) => ({ ...f, ...change }));
  return (
    <form
      className={`${CARD} max-w-3xl space-y-4`}
      onSubmit={(event) => {
        event.preventDefault();
        const parsed = KnowledgeInputSchema.safeParse({
          ...form,
          // Valid through the chosen day, in the time zone of the person who chose it.
          validUntil: form.validUntil ? new Date(`${form.validUntil}T23:59:59`).toISOString() : null,
        });
        if (!parsed.success) {
          setError(
            "Mavzu kichik lotin harflari, nuqta va chiziqchadan iborat bo'lsin; sarlavha va matn bo'sh bo'lmasin.",
          );
          return;
        }
        void run(() =>
          request(draft.id ? 'PUT' : 'POST', draft.id ? `/knowledge/${draft.id}` : '/knowledge', parsed.data),
        ).then((ok) => ok && onDone(true));
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Mavzu kodi" hint="Savol-javob: faq.… Qoida: policy.… Akademiya haqida: academy.about">
          {(id) => (
            <input
              id={id}
              required
              disabled={Boolean(draft.id)}
              className={INPUT}
              placeholder="faq.avtoturargoh"
              value={form.topic}
              onChange={(e) => set({ topic: e.target.value })}
            />
          )}
        </Field>
        <Field label="Til">
          {(id) => (
            <select
              id={id}
              disabled={Boolean(draft.id)}
              className={INPUT}
              value={form.locale}
              onChange={(e) => set({ locale: e.target.value as Locale })}
            >
              {Object.entries(LANGUAGES).map(([code, name]) => (
                <option key={code} value={code}>
                  {name}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>
      <Field label="Sarlavha yoki savol">
        {(id) => (
          <input
            id={id}
            required
            maxLength={200}
            className={INPUT}
            value={form.title}
            onChange={(e) => set({ title: e.target.value })}
          />
        )}
      </Field>
      <Field
        label="Fayldan o'qish (ixtiyoriy)"
        hint=".txt, .md yoki .docx. Matn pastdagi maydonga tushadi: tekshirib, keyin saqlang. PDF faylni avval Word yoki matnga aylantiring."
      >
        {(id) => (
          <input
            id={id}
            type="file"
            accept={DOCUMENT_TYPES}
            className={INPUT}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              readDocument(file).then(
                (content) => {
                  if (content.length > MAX_CONTENT) {
                    setError(
                      `Matn ${MAX_CONTENT} belgidan uzun. Uni mavzular bo'yicha bir necha hujjatga bo'ling.`,
                    );
                    return;
                  }
                  setError(null);
                  setForm((f) => ({ ...f, content, title: f.title || file.name.replace(/\.\w+$/, '') }));
                },
                (cause: unknown) =>
                  setError(cause instanceof DocumentError ? cause.message : "Faylni o'qib bo'lmadi."),
              );
            }}
          />
        )}
      </Field>
      <Field
        label="Matn yoki javob"
        hint="Til modeli ulanmagan holatda bu matn tashrif buyuruvchiga so'zma-so'z ko'rsatiladi."
      >
        {(id) => (
          <textarea
            id={id}
            required
            rows={10}
            maxLength={MAX_CONTENT}
            className={INPUT}
            value={form.content}
            onChange={(e) => set({ content: e.target.value })}
          />
        )}
      </Field>
      <Field label="Amal qilish muddati (ixtiyoriy)" hint="Bu kundan keyin hujjat javoblarda ishlatilmaydi.">
        {(id) => (
          <input
            id={id}
            type="date"
            className={`${INPUT} max-w-48`}
            value={form.validUntil}
            onChange={(e) => set({ validUntil: e.target.value })}
          />
        )}
      </Field>
      <ErrorNote>{error}</ErrorNote>
      <div className="flex gap-2">
        <button type="submit" className={PRIMARY} disabled={busy}>
          Qoralamani saqlash
        </button>
        <button type="button" className={SECONDARY} onClick={() => onDone(false)}>
          Bekor qilish
        </button>
      </div>
    </form>
  );
}

function IndexState({ document }: { document: AdminKnowledgeDocument }) {
  if (document.indexStatus === 'FAILED') return <Badge tone="bad">Xato: {document.indexError}</Badge>;
  if (document.indexStatus === 'PENDING') return <Badge tone="warn">Kutilmoqda</Badge>;
  return (
    <Badge tone="good">
      {document.chunkCount} bo'lak{document.embeddedCount === 0 ? ", so'z bo'yicha qidiruv" : ''}
    </Badge>
  );
}

export function KnowledgePage({
  staff,
  start,
  onStarted,
}: {
  staff: StaffProfile;
  start: Draft | null;
  onStarted: () => void;
}) {
  const { data, error, reload } = useLoad<AdminKnowledgeDocument[]>('/knowledge');
  const [draft, setDraft] = useState<Draft | null>(start);
  const [filter, setFilter] = useState<Filter>('all');
  const { busy, error: actionError, run } = useAction();
  const canPublish = hasPermission(staff.role, 'publishContent');

  if (draft) {
    return (
      <Page title={draft.id ? 'Qoralamani tahrirlash' : draft.topic ? 'Yangi versiya' : 'Yangi hujjat'}>
        <KnowledgeEditor
          draft={draft}
          onDone={(changed) => {
            setDraft(null);
            onStarted();
            if (changed) reload();
          }}
        />
      </Page>
    );
  }
  const shown = (data ?? []).filter(
    (d) => filter === 'all' || (filter === 'faq' ? d.topic.startsWith('faq.') : d.status === 'IN_REVIEW'),
  );
  return (
    <Page
      title="Bilimlar bazasi"
      error={error ?? actionError}
      loading={!data}
      action={
        <div className="flex flex-wrap gap-2">
          {canPublish && (
            <button
              type="button"
              className={SECONDARY}
              disabled={busy}
              onClick={() => void run(() => request('POST', '/knowledge/index')).then(reload)}
            >
              Hammasini qayta indekslash
            </button>
          )}
          <button
            type="button"
            className={PRIMARY}
            onClick={() => setDraft({ ...(filter === 'faq' && { topic: 'faq.' }) })}
          >
            {filter === 'faq' ? "Savol-javob qo'shish" : "Hujjat qo'shish"}
          </button>
        </div>
      }
    >
      <div role="group" aria-label="Saralash" className="flex gap-2">
        {(
          [
            ['all', 'Hammasi'],
            ['faq', 'Savol-javoblar'],
            ['review', "Ko'rib chiqish kerak"],
          ] as const
        ).map(([id, text]) => (
          <button
            key={id}
            type="button"
            aria-pressed={filter === id}
            className={`${SECONDARY} aria-pressed:bg-surface-2`}
            onClick={() => setFilter(id)}
          >
            {text}
          </button>
        ))}
      </div>
      <Table
        head={['Mavzu', 'Sarlavha', 'Til', 'Versiya', 'Holat', 'Indeks', "O'zgartirilgan", 'Amallar']}
        empty="Hujjat yo'q."
      >
        {shown.map((d) => (
          <tr key={d.id}>
            <td className="font-mono text-xs">{d.topic}</td>
            <td>{d.title}</td>
            <td>{d.locale}</td>
            <td>{d.version}</td>
            <td>
              <Badge tone={STATUS[d.status].tone}>{STATUS[d.status].text}</Badge>
            </td>
            <td>
              <IndexState document={d} />
            </td>
            <td>{formatDate(d.updatedAt)}</td>
            <td>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={SECONDARY}
                  onClick={() => {
                    const { topic, locale, title, content, validUntil, id } = d;
                    setDraft({
                      topic,
                      locale,
                      title,
                      content,
                      validUntil,
                      ...(d.status === 'DRAFT' && { id }),
                    });
                  }}
                >
                  {d.status === 'DRAFT' ? 'Tahrirlash' : 'Yangi versiya'}
                </button>
                {ACTIONS.filter((a) => a.from.includes(d.status) && (canPublish || !a.publishes)).map(
                  ({ action, text }) => (
                    <button
                      key={action}
                      type="button"
                      className={SECONDARY}
                      disabled={busy}
                      onClick={() =>
                        void run(() => request('POST', `/knowledge/${d.id}/transitions`, { action })).then(
                          reload,
                        )
                      }
                    >
                      {text}
                    </button>
                  ),
                )}
                <button
                  type="button"
                  className={SECONDARY}
                  disabled={busy}
                  onClick={() => void run(() => request('POST', `/knowledge/${d.id}/index`)).then(reload)}
                >
                  Qayta indekslash
                </button>
              </div>
            </td>
          </tr>
        ))}
      </Table>
    </Page>
  );
}
