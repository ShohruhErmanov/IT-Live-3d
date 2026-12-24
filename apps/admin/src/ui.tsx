import { useId, type ReactNode } from 'react';
import type { Locale, LocalizedText } from '@itla/shared-types';

const BUTTON =
  'inline-flex min-h-10 items-center justify-center rounded-control px-4 text-sm font-medium transition-colors disabled:opacity-50';
export const PRIMARY = `${BUTTON} bg-brand-600 text-white hover:bg-brand-700`;
export const SECONDARY = `${BUTTON} border border-on-surface-muted/40 hover:bg-surface-2`;
export const DANGER = `${BUTTON} border border-red-400/60 text-red-300 hover:bg-red-950`;
export const INPUT =
  'mt-1 min-h-10 w-full rounded-control border border-on-surface-muted/40 bg-surface-0 px-3 py-2 text-sm disabled:opacity-60';
export const CARD = 'rounded-panel border border-white/10 bg-surface-1 p-4';

export const LANGUAGES: Record<Locale, string> = { uz: "O'zbekcha", ru: 'Ruscha', en: 'Inglizcha' };

const dateTime = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'short', timeStyle: 'short' });
export const formatDate = (iso: string) => dateTime.format(new Date(iso));

export function ErrorNote({ children }: { children: string | null }) {
  return (
    children && (
      <p role="alert" className="rounded-control bg-red-950 p-3 text-sm text-red-200">
        {children}
      </p>
    )
  );
}

export function Page({
  title,
  action,
  error,
  loading,
  children,
}: {
  title: string;
  action?: ReactNode;
  error?: string | null;
  loading?: boolean;
  children?: ReactNode;
}) {
  return (
    <section className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{title}</h1>
        {action}
      </header>
      <ErrorNote>{error ?? null}</ErrorNote>
      {loading && !error ? <p role="status">Yuklanmoqda…</p> : children}
    </section>
  );
}

const TONE = {
  good: 'bg-green-950 text-green-200',
  warn: 'bg-amber-950 text-amber-200',
  bad: 'bg-red-950 text-red-200',
  plain: 'bg-surface-2 text-on-surface-muted',
};
export function Badge({ tone = 'plain', children }: { tone?: keyof typeof TONE; children: ReactNode }) {
  return (
    <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs whitespace-nowrap ${TONE[tone]}`}>
      {children}
    </span>
  );
}

export function Table({ head, children, empty }: { head: string[]; children: ReactNode[]; empty: string }) {
  if (children.length === 0) return <p className="text-on-surface-muted">{empty}</p>;
  return (
    <div className="overflow-x-auto rounded-panel border border-white/10">
      <table className="w-full text-left text-sm [&_td]:px-3 [&_td]:py-2 [&_td]:align-top [&_th]:px-3 [&_th]:py-2">
        <thead className="bg-surface-2 text-on-surface-muted">
          <tr>
            {head.map((title) => (
              <th key={title} scope="col" className="font-medium">
                {title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-white/10">{children}</tbody>
      </table>
    </div>
  );
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div className="text-sm">
      <label htmlFor={id} className="block">
        {label}
      </label>
      {children(id)}
      {hint && <p className="mt-1 text-xs text-on-surface-muted">{hint}</p>}
    </div>
  );
}

export function Check({
  label,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <input
        type="checkbox"
        className="size-4 accent-brand-500"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      {label}
    </label>
  );
}

/** The same text in the three languages of the academy, side by side. */
export function LocalizedField({
  label,
  hint,
  value,
  rows = 1,
  onChange,
}: {
  label: string;
  hint?: string;
  value: LocalizedText;
  rows?: number;
  onChange: (value: LocalizedText) => void;
}) {
  return (
    <fieldset>
      <legend className="text-sm">{label}</legend>
      <div className="grid gap-2 md:grid-cols-3">
        {(Object.keys(LANGUAGES) as Locale[]).map((locale) => (
          <textarea
            key={locale}
            lang={locale}
            rows={rows}
            aria-label={`${label}, ${LANGUAGES[locale]}`}
            placeholder={LANGUAGES[locale]}
            className={INPUT}
            value={value[locale]}
            onChange={(e) => onChange({ ...value, [locale]: e.target.value })}
          />
        ))}
      </div>
      {hint && <p className="mt-1 text-xs text-on-surface-muted">{hint}</p>}
    </fieldset>
  );
}
