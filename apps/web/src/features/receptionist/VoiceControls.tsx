import { t } from '../../i18n/messages';
import { useExperienceStore } from '../../state/experience-store';
import { Icon, IconButton, LevelMeter } from './controls';
import { isAnswering } from './receptionist-machine';
import { useReceptionistStore } from './receptionist-store';
import { speechLoudness } from './voice/speech-player';

/** Whether she is heard. Shared by the conversation and the tour, so that both always agree. */
export function VoiceControls() {
  const locale = useExperienceStore((s) => s.locale);
  const { soundOn, muted, toggleSound, toggleMuted } = useReceptionistStore();
  return (
    <>
      {soundOn && (
        <IconButton
          label={t(locale, muted ? 'unmute' : 'mute')}
          icon={muted ? 'soundOff' : 'soundOn'}
          onClick={toggleMuted}
        />
      )}
      <button
        type="button"
        aria-label={t(locale, 'textOnly')}
        aria-pressed={!soundOn}
        onClick={toggleSound}
        className="grid min-h-11 min-w-11 place-items-center rounded-control px-2 text-sm text-on-surface-muted hover:bg-surface-2 aria-pressed:bg-surface-2 aria-pressed:text-on-surface"
      >
        <span className="max-sm:hidden">{t(locale, 'textOnly')}</span>
        <span className="sm:hidden">
          <Icon name="text" />
        </span>
      </button>
    </>
  );
}

/** What she is saying in the conversation, and every way to steer it. */
export function VoiceBar() {
  const locale = useExperienceStore((s) => s.locale);
  const connected = useReceptionistStore((s) => s.config?.voice.output === true);
  const { status, audible } = useReceptionistStore((s) => s.receptionist);
  const talks = useReceptionistStore((s) => isAnswering(s.receptionist)) && audible;
  const { pauseSpeaking, resumeSpeaking, stopSpeaking } = useReceptionistStore.getState();
  if (!connected) return <p className="text-xs text-on-surface-muted">{t(locale, 'voiceNotConnected')}</p>;
  return (
    <div role="group" aria-label={t(locale, 'voiceControls')} className="flex items-center">
      {talks && <IconButton label={t(locale, 'pauseSpeaking')} icon="pause" onClick={pauseSpeaking} />}
      {status === 'paused' && (
        <IconButton label={t(locale, 'resumeSpeaking')} icon="play" onClick={resumeSpeaking} />
      )}
      {(talks || status === 'paused' || status === 'preparing') && (
        <IconButton label={t(locale, 'stopSpeaking')} icon="stop" onClick={stopSpeaking} />
      )}
      {talks && <LevelMeter level={speechLoudness} />}
      <span className="ml-auto flex items-center">
        <VoiceControls />
      </span>
    </div>
  );
}
