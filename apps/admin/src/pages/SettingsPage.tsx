import { useState } from 'react';
import { VOICE_STABILITY, type Locale, type ReceptionistSettings } from '@itla/shared-types';
import { request } from '../api';
import { useAction, useLoad } from '../hooks';
import { CARD, Check, ErrorNote, Field, INPUT, LANGUAGES, Page, PRIMARY } from '../ui';

const STABILITY: Record<ReceptionistSettings['voiceStability'], string> = {
  0: 'Jonli, ohangi erkin',
  0.5: 'Tabiiy',
  1: 'Barqaror, ohangi bir xil',
};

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
                // The default always has to be one of the languages that are switched on.
                ...(!on &&
                  settings.defaultLocale === locale && {
                    defaultLocale: settings.locales.find((l) => l !== locale)!,
                  }),
              })
            }
          />
        ))}
      </fieldset>
      <Field label="Asosiy til" hint="Til tanlamagan tashrifchini administrator shu tilda kutib oladi.">
        {(id) => (
          <select
            id={id}
            className={`${INPUT} max-w-60`}
            value={settings.defaultLocale}
            onChange={(e) => set({ defaultLocale: e.target.value as Locale })}
          >
            {settings.locales.map((locale) => (
              <option key={locale} value={locale}>
                {LANGUAGES[locale]}
              </option>
            ))}
          </select>
        )}
      </Field>
      <fieldset className="space-y-3">
        <legend className="mb-1 font-semibold">Ovoz</legend>
        <Field
          label="Ovoz identifikatori"
          hint="Ovoz xizmatidagi ovoz raqami (Voice ID). Bo'sh qoldirilsa, serverda ko'rsatilgan ovoz ishlaydi. Bu yerga API kalit yozmang: kalit faqat serverdagi .env faylida turadi."
        >
          {(id) => (
            <input
              id={id}
              className={`${INPUT} max-w-md`}
              maxLength={100}
              pattern="[A-Za-z0-9:\-]*"
              autoComplete="off"
              spellCheck={false}
              value={settings.voiceId}
              onChange={(e) => set({ voiceId: e.target.value.trim() })}
            />
          )}
        </Field>
        <Field label={`Nutq tezligi: ${settings.voiceSpeed.toFixed(2)}`} hint="1.00 – odatdagi tezlik.">
          {(id) => (
            <input
              id={id}
              type="range"
              min={0.7}
              max={1.2}
              step={0.05}
              className="mt-2 block w-full max-w-md accent-brand-500"
              value={settings.voiceSpeed}
              onChange={(e) => set({ voiceSpeed: e.target.valueAsNumber })}
            />
          )}
        </Field>
        <Field
          label="Ohang barqarorligi"
          hint="O'zgarishdan keyin «Xonalar va sayohat» bo'limida natijani eshitib ko'ring. Azure ovozi buni hisobga olmaydi."
        >
          {(id) => (
            <select
              id={id}
              className={`${INPUT} max-w-60`}
              value={settings.voiceStability}
              onChange={(e) =>
                set({ voiceStability: Number(e.target.value) as ReceptionistSettings['voiceStability'] })
              }
            >
              {VOICE_STABILITY.map((value) => (
                <option key={value} value={value}>
                  {STABILITY[value]}
                </option>
              ))}
            </select>
          )}
        </Field>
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
