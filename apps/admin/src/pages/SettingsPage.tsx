import { useState } from 'react';
import type { Locale, ReceptionistSettings } from '@itla/shared-types';
import { request } from '../api';
import { useAction, useLoad } from '../hooks';
import { CARD, Check, ErrorNote, Field, INPUT, LANGUAGES, Page, PRIMARY } from '../ui';

function SettingsForm({ initial }: { initial: ReceptionistSettings }) {
  const [settings, setSettings] = useState(initial);
  const [saved, setSaved] = useState(false);
  const { busy, error, run } = useAction();
  const set = (change: Partial<ReceptionistSettings>) => {
    setSettings((s) => ({ ...s, ...change }));
    setSaved(false);
  };
  return (
    <form
      className={`${CARD} max-w-3xl space-y-4`}
      onSubmit={(event) => {
        event.preventDefault();
        void run(() => request('PUT', '/settings', settings)).then(setSaved);
      }}
    >
      <Check
        label="Virtual administrator yoqilgan"
        checked={settings.enabled}
        onChange={(enabled) => set({ enabled })}
      />
      <Check
        label="Til modeli ishlatilsin (o'chirilsa, faqat tasdiqlangan tayyor matnlar)"
        checked={settings.aiEnabled}
        onChange={(aiEnabled) => set({ aiEnabled })}
      />
      <Check
        label="Ovozli muloqot yoqilgan"
        checked={settings.voiceEnabled}
        onChange={(voiceEnabled) => set({ voiceEnabled })}
      />
      <fieldset className="flex flex-wrap gap-4">
        <legend className="mb-1 text-sm">Tillar (kamida bittasi)</legend>
        {(Object.keys(LANGUAGES) as Locale[]).map((locale) => (
          <Check
            key={locale}
            label={LANGUAGES[locale]}
            checked={settings.locales.includes(locale)}
            disabled={settings.locales.length === 1 && settings.locales[0] === locale}
            onChange={(on) =>
              set({
                locales: on ? [...settings.locales, locale] : settings.locales.filter((l) => l !== locale),
              })
            }
          />
        ))}
      </fieldset>
      <Field
        label="Qo'shimcha ko'rsatmalar"
        hint="Ohang va urg'u uchun. Narx, jadval va va'dalar haqidagi qat'iy qoidalarni o'zgartirmaydi. Faktlarni bu yerga emas, bilimlar bazasiga yozing."
      >
        {(id) => (
          <textarea
            id={id}
            rows={6}
            maxLength={4000}
            className={INPUT}
            value={settings.extraInstructions}
            onChange={(e) => set({ extraInstructions: e.target.value })}
          />
        )}
      </Field>
      <Field
        label="Bir kunda model javoblari chegarasi"
        hint="Barcha tashrif buyuruvchilar uchun birga. Chegaradan keyin tayyor javoblar ishlaydi."
      >
        {(id) => (
          <input
            id={id}
            type="number"
            min={0}
            max={100000}
            required
            className={`${INPUT} max-w-40`}
            value={settings.dailyAiTurns}
            onChange={(e) => set({ dailyAiTurns: e.target.valueAsNumber || 0 })}
          />
        )}
      </Field>
      <ErrorNote>{error}</ErrorNote>
      <div className="flex items-center gap-3">
        <button type="submit" className={PRIMARY} disabled={busy}>
          Saqlash
        </button>
        {saved && <span role="status">Saqlandi</span>}
      </div>
    </form>
  );
}

export function SettingsPage() {
  const { data, error } = useLoad<ReceptionistSettings>('/settings');
  return (
    <Page title="Sozlamalar" error={error} loading={!data}>
      {data && <SettingsForm initial={data} />}
    </Page>
  );
}
