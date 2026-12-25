import { useEffect, useId, useRef, useState, type ReactNode, type SubmitEvent } from 'react';
import {
  SPOKEN_NOTICES,
  AGE_BANDS,
  RECEPTIONIST_LIMITS,
  type AgeBand,
  type Locale,
  type PublicCourse,
} from '@itla/shared-types';
import { SUPPORTED_LOCALES } from '@itla/shared-config';
import { t, type MessageKey } from '../../i18n/messages';
import { useExperienceStore } from '../../state/experience-store';
import { PRIMARY, SECONDARY } from '../experience/controls';
import { ApiError, fetchCourses, sendRequest } from './api';
import { Notice } from './controls';
import { buildRequest, type FieldErrors, type RequestFields } from './request';
import { useReceptionistStore, type RequestForm as Form } from './receptionist-store';

const INPUT =
  'mt-1 min-h-11 w-full rounded-control border border-on-surface-muted/40 bg-surface-0 px-3 text-base sm:text-sm aria-invalid:border-danger-500';

const LANGUAGE_NAME: Record<Locale, string> = { uz: "O'zbekcha", ru: 'Русский', en: 'English' };

const AGE_LABEL: Record<AgeBand, string> = {
  'under-7': '< 7',
  '7-9': '7–9',
  '10-12': '10–12',
  '13-15': '13–15',
  '16-17': '16–17',
  '18-plus': '18+',
};

interface FieldProps {
  label: string;
  optional?: boolean;
  error?: MessageKey | undefined;
  children: (props: {
    id: string;
    'aria-invalid': boolean;
    'aria-describedby': string | undefined;
  }) => ReactNode;
}

function Field({ label, optional, error, children }: FieldProps) {
  const locale = useExperienceStore((s) => s.locale);
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div className="text-sm">
      <label htmlFor={id}>
        {label} {optional && <span className="text-on-surface-muted">({t(locale, 'formOptional')})</span>}
      </label>
      {children({ id, 'aria-invalid': Boolean(error), 'aria-describedby': error && errorId })}
      {error && (
        <p id={errorId} className="mt-1 text-red-300">
          {t(locale, error)}
        </p>
      )}
    </div>
  );
}

/** A wish to be contacted. Says from the start that it is not a booking, and claims success only after the server has saved it. */
export function RequestForm({ form }: { form: Form }) {
  const locale = useExperienceStore((s) => s.locale);
  const config = useReceptionistStore((s) => s.config)!;
  const conversationId = useReceptionistStore((s) => s.conversationId);
  const openForm = useReceptionistStore((s) => s.openForm);
  const trial = form.type === 'SHOW_BOOKING';
  const [fields, setFields] = useState<RequestFields>({
    name: '',
    phone: '',
    email: '',
    ageBand: '',
    courseId: (form.type === 'SHOW_BOOKING' && form.courseId) || '',
    time: '',
    language: locale,
    note: '',
    consent: false,
  });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [state, setState] = useState<'editing' | 'sending' | 'failed' | 'too-many' | 'received'>('editing');
  const [courses, setCourses] = useState<PublicCourse[]>([]);
  /** Same content, same key: pressing "send" again after a lost answer does not create a second request. */
  const key = useRef(crypto.randomUUID());
  const top = useRef<HTMLHeadingElement>(null);

  const received = state === 'received';
  useEffect(() => top.current?.focus(), [received]);
  useEffect(() => {
    let current = true;
    // Without the list the visitor simply cannot choose a course; the request itself still works.
    fetchCourses(locale).then(
      (list) => current && setCourses(list),
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [locale]);

  const set = <K extends keyof RequestFields>(name: K, value: RequestFields[K]) => {
    key.current = crypto.randomUUID();
    setFields((f) => ({ ...f, [name]: value }));
    setErrors({});
  };

  const submit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const element = event.currentTarget;
    const result = buildRequest(fields, {
      kind: trial ? 'trial-lesson' : 'callback',
      consentVersion: config.consent.version,
      conversationId,
    });
    if ('errors' in result) {
      setErrors(result.errors);
      requestAnimationFrame(() => element.querySelector<HTMLElement>('[aria-invalid=true]')?.focus());
      return;
    }
    setState('sending');
    try {
      await sendRequest(result.request, key.current);
      setState('received');
    } catch (error) {
      setState(error instanceof ApiError && error.code === 'RATE_LIMITED' ? 'too-many' : 'failed');
    }
  };

  if (received) {
    return (
      <div className="space-y-3 overflow-y-auto p-4">
        <h3 ref={top} tabIndex={-1} className="text-lg font-semibold outline-none">
          {t(locale, 'formReceivedTitle')}
        </h3>
        <Notice>{t(locale, 'formReceived')}</Notice>
        <button type="button" className={PRIMARY} onClick={() => openForm(null)}>
          {t(locale, 'close')}
        </button>
      </div>
    );
  }

  return (
    <form noValidate onSubmit={(event) => void submit(event)} className="space-y-3 overflow-y-auto p-4">
      <h3 ref={top} tabIndex={-1} className="text-lg font-semibold outline-none">
        {t(locale, trial ? 'formTrialTitle' : 'formCallbackTitle')}
      </h3>
      <Notice>{t(locale, 'formIntro')}</Notice>
      <Field label={t(locale, 'formName')} error={errors.name}>
        {(props) => (
          <input
            {...props}
            className={INPUT}
            autoComplete="name"
            maxLength={100}
            value={fields.name}
            onChange={(e) => set('name', e.target.value)}
          />
        )}
      </Field>
      <div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t(locale, 'formPhone')} error={errors.phone}>
            {(props) => (
              <input
                {...props}
                className={INPUT}
                type="tel"
                autoComplete="tel"
                maxLength={30}
                placeholder="+998"
                value={fields.phone}
                onChange={(e) => set('phone', e.target.value)}
              />
            )}
          </Field>
          <Field label={t(locale, 'formEmail')} error={errors.email}>
            {(props) => (
              <input
                {...props}
                className={INPUT}
                type="email"
                autoComplete="email"
                maxLength={254}
                value={fields.email}
                onChange={(e) => set('email', e.target.value)}
              />
            )}
          </Field>
        </div>
        <p className="mt-1 text-xs text-on-surface-muted">{t(locale, 'formContactHint')}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t(locale, 'formAge')} optional>
          {(props) => (
            <select
              {...props}
              className={INPUT}
              value={fields.ageBand}
              onChange={(e) => set('ageBand', e.target.value)}
            >
              <option value="">{t(locale, 'formNotChosen')}</option>
              {AGE_BANDS.map((band) => (
                <option key={band} value={band}>
                  {AGE_LABEL[band]}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label={t(locale, 'formLanguage')}>
          {(props) => (
            <select
              {...props}
              className={INPUT}
              value={fields.language}
              onChange={(e) => set('language', e.target.value)}
            >
              {SUPPORTED_LOCALES.map((code) => (
                <option key={code} value={code} lang={code}>
                  {LANGUAGE_NAME[code]}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>
      {courses.length > 0 && (
        <Field label={t(locale, 'formCourse')} optional>
          {(props) => (
            <select
              {...props}
              className={INPUT}
              value={fields.courseId}
              onChange={(e) => set('courseId', e.target.value)}
            >
              <option value="">{t(locale, 'formNotChosen')}</option>
              {courses.map(({ id, title }) => (
                <option key={id} value={id}>
                  {title}
                </option>
              ))}
            </select>
          )}
        </Field>
      )}
      <Field label={t(locale, 'formTime')} optional>
        {(props) => (
          <input
            {...props}
            className={INPUT}
            maxLength={100}
            value={fields.time}
            onChange={(e) => set('time', e.target.value)}
          />
        )}
      </Field>
      <Field label={t(locale, 'formNote')} optional>
        {(props) => (
          <textarea
            {...props}
            className={`${INPUT} py-2`}
            rows={2}
            maxLength={RECEPTIONIST_LIMITS.maxNoteChars}
            value={fields.note}
            onChange={(e) => set('note', e.target.value)}
          />
        )}
      </Field>
      <div>
        <label className="flex gap-3 text-sm">
          <input
            type="checkbox"
            className="mt-0.5 size-5 shrink-0 accent-brand-500"
            checked={fields.consent}
            aria-invalid={Boolean(errors.consent)}
            onChange={(e) => set('consent', e.target.checked)}
          />
          <span>{config.consent.text[locale]}</span>
        </label>
        {errors.consent && <p className="mt-1 text-sm text-red-300">{t(locale, errors.consent)}</p>}
      </div>
      {(state === 'failed' || state === 'too-many') && (
        <Notice role="alert">
          {state === 'failed' ? t(locale, 'formFailed') : SPOKEN_NOTICES['too-many'][locale]}
        </Notice>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className={PRIMARY} disabled={state === 'sending'}>
          {t(locale, state === 'sending' ? 'formSending' : 'formSubmit')}
        </button>
        <button type="button" className={SECONDARY} onClick={() => openForm(null)}>
          {t(locale, 'cancel')}
        </button>
      </div>
    </form>
  );
}
