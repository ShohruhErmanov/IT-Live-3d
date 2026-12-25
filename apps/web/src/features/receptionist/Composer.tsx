import { useEffect, useRef } from 'react';
import { RECEPTIONIST_LIMITS, SPOKEN_NOTICES, type Locale, type NoticeId } from '@itla/shared-types';
import { t, type MessageKey } from '../../i18n/messages';
import { useExperienceStore } from '../../state/experience-store';
import { IconButton, LevelMeter, Notice } from './controls';
import { recordingLoudness, useReceptionistStore, type VoiceProblem } from './receptionist-store';

const PROBLEM = {
  denied: 'micDenied',
  missing: 'micMissing',
  unsupported: 'micUnsupported',
  'speech-failed': 'speechFailed',
  'sound-blocked': 'soundBlocked',
} as const satisfies Partial<Record<VoiceProblem, MessageKey>>;

const problemText = (problem: VoiceProblem, locale: Locale): string =>
  problem in SPOKEN_NOTICES
    ? SPOKEN_NOTICES[problem as NoticeId][locale]
    : t(locale, PROBLEM[problem as keyof typeof PROBLEM]);

/** Text field with microphone. Recognised speech only fills the field: the visitor checks it and sends it. */
export function Composer() {
  const locale = useExperienceStore((s) => s.locale);
  const input = useReceptionistStore((s) => s.input);
  const setInput = useReceptionistStore((s) => s.setInput);
  const send = useReceptionistStore((s) => s.send);
  const microphone = useReceptionistStore((s) => s.microphone);
  const toggleMicrophone = useReceptionistStore((s) => s.toggleMicrophone);
  const voiceProblem = useReceptionistStore((s) => s.voiceProblem);
  const canRecord = useReceptionistStore((s) => s.config?.voice.input === true);
  const processing = useReceptionistStore((s) => s.receptionist.status === 'processing');
  const field = useRef<HTMLTextAreaElement>(null);
  const wasRecognising = useRef(false);
  const recording = microphone === 'recording';

  useEffect(() => {
    if (wasRecognising.current && microphone === 'off') field.current?.focus();
    wasRecognising.current = microphone === 'recognising';
  }, [microphone]);
  // On a phone the keyboard would cover the greeting before anybody has read it.
  useEffect(() => {
    if (!useExperienceStore.getState().touch) field.current?.focus();
  }, []);

  const hint =
    microphone === 'asking'
      ? t(locale, 'micAsking')
      : recording
        ? t(locale, 'micRecording')
        : microphone === 'recognising'
          ? t(locale, 'micRecognising')
          : voiceProblem && problemText(voiceProblem, locale);

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void send(input);
      }}
      className="space-y-2 border-t border-white/10 p-3"
    >
      {hint && (
        <div className="flex items-center gap-3">
          {recording && <LevelMeter level={recordingLoudness} />}
          <Notice role={voiceProblem && microphone === 'off' ? 'alert' : 'status'}>{hint}</Notice>
        </div>
      )}
      <div className="flex items-end gap-1">
        <textarea
          ref={field}
          rows={1}
          value={input}
          aria-label={t(locale, 'messageLabel')}
          placeholder={t(locale, 'messagePlaceholder')}
          maxLength={RECEPTIONIST_LIMITS.maxMessageChars}
          disabled={microphone !== 'off'}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
            event.preventDefault();
            void send(input);
          }}
          className="field-sizing-content max-h-32 min-h-11 w-full resize-none rounded-control border border-on-surface-muted/40 bg-surface-0 px-3 py-2.5 text-base disabled:opacity-60 sm:text-sm"
        />
        {canRecord && (
          <IconButton
            label={t(locale, recording ? 'micStop' : 'micStart')}
            icon={recording ? 'stop' : 'microphone'}
            pressed={recording}
            disabled={processing || microphone === 'asking' || microphone === 'recognising'}
            onClick={() => void toggleMicrophone()}
            className={recording ? 'bg-danger-500 text-white hover:bg-danger-500' : ''}
          />
        )}
        <IconButton
          type="submit"
          label={t(locale, 'sendMessage')}
          icon="send"
          disabled={microphone !== 'off' || !input.trim()}
          className="bg-brand-600 text-white hover:bg-brand-700"
        />
      </div>
    </form>
  );
}
