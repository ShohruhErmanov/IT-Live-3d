import { useState } from 'react';
import {
  SPEECH_MODELS,
  TOUR_SPEECH,
  VOICE_STABILITY,
  type Locale,
  type ReceptionistSettings,
} from '@itla/shared-types';
import { request } from '../api';
import { useAction } from '../hooks';
import { CARD, Check, ErrorNote, Field, INPUT, LANGUAGES, SECONDARY } from '../ui';

type Set = (change: Partial<ReceptionistSettings>) => void;

const STABILITY: Record<ReceptionistSettings['voiceStability'], string> = {
  0: 'Jonli, ohangi erkin',
  0.5: 'Tabiiy',
  1: 'Barqaror, ohangi bir xil',
};
const MODEL: Record<ReceptionistSettings['voiceModel'], string> = {
  '': "Serverda ko'rsatilgani",
  eleven_v4: 'ElevenLabs v4',
  eleven_v4_turbo: 'ElevenLabs v4 Turbo',
  eleven_v3: 'ElevenLabs v3',
};
const TOUR: Record<ReceptionistSettings['tourSpeech'], string> = {
  auto: "Gapiradi va keyingi xonaga o'zi o'tadi",
  wait: 'Gapiradi va tashrifchini kutadi',
  text: "Faqat matn ko'rsatadi",
};

interface RangeProps {
  label: string;
  hint: string;
  min: number;
  max: number;
  value: number;
  onChange: (value: number) => void;
}

const Range = ({ label, hint, value, onChange, ...limits }: RangeProps) => (
  <Field label={`${label}: ${value.toFixed(2)}`} hint={hint}>
    {(id) => (
      <input
        id={id}
        type="range"
        step={0.05}
        {...limits}
        className="mt-2 block w-full max-w-md accent-brand-500"
        value={value}
        onChange={(e) => onChange(e.target.valueAsNumber)}
      />
    )}
  </Field>
);

interface ChoiceProps<T extends string | number> {
  label: string;
  hint: string;
  options: readonly T[];
  names: Record<T, string>;
  value: T;
  onChange: (value: T) => void;
}

const Choice = <T extends string | number>(props: ChoiceProps<T>) => (
  <Field label={props.label} hint={props.hint}>
    {(id) => (
      <select
        id={id}
        className={`${INPUT} max-w-md`}
        value={props.value}
        onChange={(e) => props.onChange(props.options[e.target.selectedIndex]!)}
      >
        {props.options.map((option) => (
          <option key={option} value={option}>
            {props.names[option]}
          </option>
        ))}
      </select>
    )}
  </Field>
);

export function VoiceFields({ settings, set }: { settings: ReceptionistSettings; set: Set }) {
  return (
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
      <Choice
        label="Ovoz modeli"
        hint="O'zbek tilini biladigan modellar. Azure ovozi buni hisobga olmaydi."
        options={SPEECH_MODELS}
        names={MODEL}
        value={settings.voiceModel}
        onChange={(voiceModel) => set({ voiceModel })}
      />
      <Range
        label="Nutq tezligi"
        hint="1.00 – odatdagi tezlik."
        min={0.7}
        max={1.2}
        value={settings.voiceSpeed}
        onChange={(voiceSpeed) => set({ voiceSpeed })}
      />
      <Choice
        label="Ohang barqarorligi"
        hint="O'zgarishdan keyin «Xonalar va sayohat» bo'limida natijani eshitib ko'ring. Azure ovozi buni hisobga olmaydi."
        options={VOICE_STABILITY}
        names={STABILITY}
        value={settings.voiceStability}
        onChange={(voiceStability) => set({ voiceStability })}
      />
      <Range
        label="Asl ovozga o'xshashlik"
        hint="0.75 – odatdagi qiymat. Ayrim modellar buni hisobga olmaydi."
        min={0}
        max={1}
        value={settings.voiceSimilarity}
        onChange={(voiceSimilarity) => set({ voiceSimilarity })}
      />
      <Range
        label="Uslub kuchi"
        hint="0.00 – odatdagi qiymat. Oshirilsa, ovoz ifodaliroq, lekin beqarorroq bo'ladi. Ayrim modellar buni hisobga olmaydi."
        min={0}
        max={1}
        value={settings.voiceStyle}
        onChange={(voiceStyle) => set({ voiceStyle })}
      />
      <Field
        label="Talaffuz lug'ati"
        hint="Har qatorda bitta: yozilishi = aytilishi. Masalan: IT = Ay Ti. O'zbekcha nutqqa ta'sir qiladi, ekrandagi matn o'zgarmaydi."
      >
        {(id) => (
          <textarea
            id={id}
            rows={5}
            maxLength={4000}
            spellCheck={false}
            className={`${INPUT} max-w-md`}
            value={settings.pronunciations}
            onChange={(e) => set({ pronunciations: e.target.value })}
          />
        )}
      </Field>
      <Choice
        label="Sayohatdagi ovoz"
        hint="Xona tushuntirilgandan keyin nima bo'lishi."
        options={TOUR_SPEECH}
        names={TOUR}
        value={settings.tourSpeech}
        onChange={(tourSpeech) => set({ tourSpeech })}
      />
      <Check
        label="Sayohatda ovoz eshitilayotganda ham matn ko'rsatilsin"
        checked={settings.subtitles}
        onChange={(subtitles) => set({ subtitles })}
      />
      <Field
        label="Tayyor ovozni saqlash muddati (kun)"
        hint="Faqat tasdiqlangan matnlar: xonalar, salomlashuv, xabarlar. 0 – saqlanmaydi, har safar pullik so'rov ketadi. Tashrifchilarga berilgan javoblar ovozi hech qachon saqlanmaydi."
      >
        {(id) => (
          <input
            id={id}
            type="number"
            min={0}
            max={365}
            required
            className={`${INPUT} max-w-40`}
            value={settings.speechCacheDays}
            onChange={(e) => set({ speechCacheDays: e.target.valueAsNumber || 0 })}
          />
        )}
      </Field>
    </fieldset>
  );
}

const EMPTY = { uz: '', ru: '', en: '' };

export function GreetingFields({ greeting, set }: { greeting: ReceptionistSettings['greeting']; set: Set }) {
  return (
    <fieldset className="space-y-3">
      <legend className="mb-1 font-semibold">Salomlashuv</legend>
      <p className="text-sm text-on-surface-muted">
        Suhbat boshidagi gap. Uchala til ham bo'sh bo'lsa, tayyor matn ishlaydi; bittasi yozilsa, uchalasi
        kerak.
      </p>
      {(Object.keys(LANGUAGES) as Locale[]).map((locale) => (
        <Field key={locale} label={LANGUAGES[locale]}>
          {(id) => (
            <textarea
              id={id}
              rows={3}
              maxLength={600}
              lang={locale}
              required={greeting !== null}
              className={INPUT}
              value={greeting?.[locale] ?? ''}
              onChange={(e) => {
                const next = { ...EMPTY, ...greeting, [locale]: e.target.value };
                set({ greeting: Object.values(next).some((text) => text.trim()) ? next : null });
              }}
            />
          )}
        </Field>
      ))}
    </fieldset>
  );
}

/** Voices say the same sentence differently every time, so a bad one can be replaced by a new attempt. */
export function RenewSpeech() {
  const [done, setDone] = useState(false);
  const { busy, error, run } = useAction();
  return (
    <section className={`${CARD} mt-4 max-w-3xl space-y-3`}>
      <h2 className="font-semibold">Tayyor ovozlarni yangilash</h2>
      <p className="text-sm text-on-surface-muted">
        Hamma saqlangan gaplar keyingi eshitilganda qaytadan yaratiladi. Bu ovoz xizmatida yangi belgilar
        sarflaydi.
      </p>
      <ErrorNote>{error}</ErrorNote>
      <div className="flex items-center gap-3">
        <button
          type="button"
          className={SECONDARY}
          disabled={busy}
          onClick={() => {
            if (window.confirm('Hamma tayyor ovozlar qaytadan yaratilsinmi?'))
              void run(() => request('POST', '/speech/renew')).then(setDone);
          }}
        >
          Qaytadan yaratish
        </button>
        {done && <span role="status">Keyingi safar yangi ovoz yaratiladi</span>}
      </div>
    </section>
  );
}
