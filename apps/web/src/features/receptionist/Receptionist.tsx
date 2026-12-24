import { useEffect, useRef } from 'react';
import { t, type MessageKey } from '../../i18n/messages';
import { useExperienceStore } from '../../state/experience-store';
import { PANEL, PRIMARY, SECONDARY } from '../experience/controls';
import { LanguageSwitch } from '../experience/LanguageSwitch';
import { Composer } from './Composer';
import { Icon, IconButton, LevelMeter, Notice } from './controls';
import { MessageList } from './MessageList';
import type { ReceptionistStatus } from './receptionist-machine';
import { connectToExperience, useReceptionistStore } from './receptionist-store';
import { RequestForm } from './RequestForm';
import { speechLoudness } from './voice/speech-player';

const STATUS: Record<ReceptionistStatus, MessageKey> = {
  idle: 'statusIdle',
  greeting: 'statusSpeaking',
  listening: 'statusListening',
  processing: 'statusProcessing',
  speaking: 'statusSpeaking',
  guiding: 'statusGuiding',
  error: 'statusError',
};

function Header() {
  const locale = useExperienceStore((s) => s.locale);
  const status = useReceptionistStore((s) => s.receptionist.status);
  const config = useReceptionistStore((s) => s.config);
  const connection = useReceptionistStore((s) => s.connection);
  const soundOn = useReceptionistStore((s) => s.soundOn);
  const toggleSound = useReceptionistStore((s) => s.toggleSound);
  const stopSpeaking = useReceptionistStore((s) => s.stopSpeaking);
  const hide = useReceptionistStore((s) => s.hide);
  const ready = connection === 'ready';
  const speaking = status === 'speaking' || status === 'greeting';

  return (
    <header className="border-b border-white/10 py-2 pr-2 pl-4">
      <div className="flex items-center gap-1">
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-semibold">{t(locale, 'receptionist')}</h2>
          {ready && (
            <p className="flex items-center gap-2 text-xs text-on-surface-muted">
              <span
                aria-hidden="true"
                className={`size-2 rounded-full ${status === 'error' ? 'bg-danger-500' : status === 'idle' || status === 'guiding' ? 'bg-success-500' : 'animate-pulse bg-accent-500'}`}
              />
              {t(locale, STATUS[status])}
            </p>
          )}
        </div>
        {ready && soundOn && speaking && (
          <>
            <LevelMeter level={speechLoudness} />
            <IconButton label={t(locale, 'stopSpeaking')} icon="stop" onClick={stopSpeaking} />
          </>
        )}
        {ready && config?.voice.output && (
          <IconButton
            label={t(locale, soundOn ? 'soundOff' : 'soundOn')}
            icon={soundOn ? 'soundOn' : 'soundOff'}
            onClick={toggleSound}
          />
        )}
        <IconButton label={t(locale, 'close')} icon="close" onClick={hide} />
      </div>
      {ready && config && (
        <p className="pb-1 text-xs text-on-surface-muted">
          {t(locale, config.mode === 'ai' ? 'modeAi' : 'modeGuided')}
        </p>
      )}
      <div className="sm:hidden">
        <LanguageSwitch />
      </div>
    </header>
  );
}

function Content() {
  const locale = useExperienceStore((s) => s.locale);
  const connection = useReceptionistStore((s) => s.connection);
  const connect = useReceptionistStore((s) => s.connect);
  const form = useReceptionistStore((s) => s.form);

  if (connection === 'ready') {
    if (form) return <RequestForm form={form} />;
    return (
      <>
        <MessageList />
        <Composer />
      </>
    );
  }
  return (
    <div className="space-y-3 p-4">
      <Notice role={connection === 'failed' ? 'alert' : 'status'}>
        {t(
          locale,
          connection === 'failed'
            ? 'connectFailed'
            : connection === 'disabled'
              ? 'chatDisabled'
              : 'connecting',
        )}
      </Notice>
      {connection === 'failed' && (
        <button type="button" className={SECONDARY} onClick={() => void connect()}>
          {t(locale, 'retry')}
        </button>
      )}
    </div>
  );
}

/** Conversation with the receptionist beside the 3D view, which stays visible and usable. */
export function Receptionist() {
  const locale = useExperienceStore((s) => s.locale);
  const open = useReceptionistStore((s) => s.open);
  const show = useReceptionistStore((s) => s.show);
  const hide = useReceptionistStore((s) => s.hide);
  const launcher = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  useEffect(connectToExperience, []);
  useEffect(() => {
    if (wasOpen.current && !open) launcher.current?.focus();
    wasOpen.current = open;
  }, [open]);

  if (!open) {
    return (
      <button
        ref={launcher}
        type="button"
        onClick={show}
        className={`${PRIMARY} absolute right-4 bottom-6 shadow-lg`}
      >
        <Icon name="chat" />
        {t(locale, 'askReceptionist')}
      </button>
    );
  }
  return (
    <div
      role="dialog"
      aria-label={t(locale, 'receptionist')}
      onKeyDown={(event) => {
        if (event.key === 'Escape') hide();
      }}
      className={`${PANEL} absolute right-4 bottom-4 flex max-h-[calc(100%-6rem)] min-h-64 w-[min(25rem,calc(100%-2rem))] flex-col bg-surface-1/95 sm:top-20 max-sm:inset-x-0 max-sm:bottom-0 max-sm:h-[80%] max-sm:max-h-none max-sm:w-auto max-sm:rounded-b-none`}
    >
      <Header />
      <Content />
    </div>
  );
}
