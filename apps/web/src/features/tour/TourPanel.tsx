import type { ReactNode } from 'react';
import { t, type MessageKey } from '../../i18n/messages';
import { tourRoom, useExperienceStore, type TourState } from '../../state/experience-store';
import { roomTexts, useRoomTexts, useTourContent } from '../../state/tour-content';
import { PANEL, PRIMARY, SECONDARY } from '../experience/controls';
import { Key } from '../experience/Key';
import { Icon, IconButton, LevelMeter } from '../receptionist/controls';
import { useReceptionistStore } from '../receptionist/receptionist-store';
import { speechLoudness } from '../receptionist/voice/speech-player';
import { useNarrator } from './narrator';

/** What the guide is saying. A screen reader gets each sentence when it begins. */
function Subtitle() {
  const locale = useExperienceStore((s) => s.locale);
  const { parts, part, status } = useNarrator();
  const text = parts[part]?.text[locale];
  return (
    <p
      role="status"
      lang={locale}
      className={`mt-2 min-h-[2lh] text-pretty sm:min-h-[3lh] sm:text-lg ${status === 'finished' ? 'text-on-surface-muted' : ''}`}
    >
      {text}
    </p>
  );
}

function VoiceNotice() {
  const locale = useExperienceStore((s) => s.locale);
  const soundOn = useReceptionistStore((s) => s.soundOn);
  const connected = useTourContent((s) => s.data?.voice ?? false);
  const failed = useNarrator((s) => s.voiceFailed);
  const loading = useNarrator((s) => s.status === 'loading');
  if (!soundOn) return null;
  const message: MessageKey | null = !connected
    ? 'voiceMissing'
    : failed
      ? 'voiceBroken'
      : loading
        ? 'voiceLoading'
        : null;
  return message && <p className="mt-1 text-xs text-on-surface-muted">{t(locale, message)}</p>;
}

function VoiceControls() {
  const locale = useExperienceStore((s) => s.locale);
  const soundOn = useReceptionistStore((s) => s.soundOn);
  const toggleSound = useReceptionistStore((s) => s.toggleSound);
  const connected = useTourContent((s) => s.data?.voice ?? false);
  const muted = useNarrator((s) => s.muted);
  const toggleMuted = useNarrator((s) => s.toggleMuted);
  if (!connected) return null;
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

function Progress({ index, count }: { index: number; count: number }) {
  return (
    <div aria-hidden="true" className="mt-2 flex gap-1">
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          className={`h-1 flex-1 rounded-full ${i < index ? 'bg-brand-600' : i === index ? 'bg-accent-500' : 'bg-surface-2'}`}
        />
      ))}
    </div>
  );
}

function StopControls({ tour, last }: { tour: TourState; last: boolean }) {
  const locale = useExperienceStore((s) => s.locale);
  const { nextStop, endTour } = useExperienceStore.getState();
  const status = useNarrator((s) => s.status);
  const { pause, resume, repeat, skip } = useNarrator.getState();
  const show = useReceptionistStore((s) => s.show);
  const chatOpen = useReceptionistStore((s) => s.open);
  const isTalking = status === 'loading' || status === 'playing';
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2 max-sm:gap-x-1">
      {isTalking ? (
        <button type="button" className={SECONDARY} onClick={skip}>
          <span className="max-sm:hidden">{t(locale, 'tourSkipExplanation')}</span>
          <span className="sm:hidden">{t(locale, 'skip')}</span>
        </button>
      ) : (
        <button
          type="button"
          className={PRIMARY}
          onClick={last ? endOrFinish(tour, nextStop, endTour) : nextStop}
        >
          {t(locale, last ? 'tourFinish' : 'tourNext')} <Key>E</Key>
        </button>
      )}
      {/* On small screens the button for questions stands right below this panel. */}
      {!chatOpen && (
        <button type="button" className={`${SECONDARY} max-lg:hidden`} onClick={show}>
          {t(locale, 'askReceptionist')}
        </button>
      )}
      <span className="flex items-center">
        {status !== 'finished' && (
          <IconButton
            label={t(locale, isTalking ? 'tourPause' : 'tourPlay')}
            icon={isTalking ? 'pause' : 'play'}
            onClick={() => (isTalking ? pause() : resume())}
          />
        )}
        <IconButton label={t(locale, 'tourRepeat')} icon="repeat" onClick={repeat} />
        <VoiceControls />
      </span>
    </div>
  );
}

/** One room was explained on request: there is nothing to complete. */
const endOrFinish = (tour: TourState, next: () => void, end: () => void) => (tour.single ? end : next);

function Countdown() {
  const locale = useExperienceStore((s) => s.locale);
  const autoIn = useNarrator((s) => s.autoIn);
  const stayHere = useNarrator((s) => s.stayHere);
  if (autoIn === null) return null;
  return (
    <p className="mt-2 flex flex-wrap items-center gap-x-3 text-sm text-on-surface-muted">
      {t(locale, 'tourAutoNext').replace('{n}', String(autoIn))}
      <button
        type="button"
        className="min-h-9 rounded-control px-2 text-on-surface underline underline-offset-4 hover:bg-surface-2"
        onClick={stayHere}
      >
        {t(locale, 'tourStay')}
      </button>
    </p>
  );
}

/** Guided tour: where it is, what is being said, and every way to steer it. */
export function TourPanel({ tour }: { tour: TourState }) {
  const locale = useExperienceStore((s) => s.locale);
  const travelling = useExperienceStore((s) => s.travelling);
  const { endTour, nextStop, pauseTour, previousStop, resumeTour, skipWalk } = useExperienceStore.getState();
  // Next to the conversation only a wide screen has room for both and the picture.
  const chatOpen = useReceptionistStore((s) => s.open);
  const audible = useReceptionistStore((s) => s.receptionist.audible);
  const talking = useNarrator((s) => s.status === 'playing');
  const data = useTourContent((s) => s.data);
  const { index, order, single, status } = tour;
  const room = useRoomTexts(tourRoom(tour));
  const next = order[index + 1];
  const last = next === undefined;

  let body: ReactNode;
  if (status === 'at-stop') {
    body = (
      <>
        <div className={chatOpen ? 'max-xl:hidden' : ''}>
          <Subtitle />
          <VoiceNotice />
        </div>
        <Countdown />
        <StopControls tour={tour} last={last} />
      </>
    );
  } else if (status === 'moving') {
    body = (
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <p role="status" className="mr-auto text-sm text-on-surface-muted">
          {t(locale, travelling ? 'tourOnTheWay' : 'tourGuideComing')}
        </p>
        <button type="button" className={SECONDARY} onClick={pauseTour}>
          {t(locale, 'tourPause')}
        </button>
        <button type="button" className={SECONDARY} onClick={skipWalk}>
          {t(locale, 'skip')}
        </button>
      </div>
    );
  } else {
    body = (
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <p role="status" className="mr-auto text-sm text-on-surface-muted">
          {t(locale, 'tourPaused')}
        </p>
        <button type="button" className={PRIMARY} onClick={resumeTour}>
          {t(locale, 'tourResume')}
        </button>
      </div>
    );
  }

  return (
    <section
      aria-label={t(locale, single ? 'oneRoom' : 'fullTour')}
      className={`${PANEL} pointer-events-auto w-full max-w-2xl p-4 max-sm:p-3 sm:px-5 ${chatOpen ? 'max-xl:p-3' : ''}`}
    >
      <div className="flex items-start gap-1">
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap gap-x-3 text-sm text-on-surface-muted">
            <span>
              {single ? t(locale, 'oneRoom') : `${t(locale, 'tourStop')} ${index + 1} / ${order.length}`}
            </span>
            {next && (
              <span className="max-sm:hidden">
                {t(locale, 'tourNextRoom')}: {roomTexts(next, data).name[locale]}
              </span>
            )}
          </p>
          <h2 className="flex items-center gap-3 text-lg font-semibold">
            {room.name[locale]}
            {talking && audible && <LevelMeter level={speechLoudness} />}
          </h2>
        </div>
        {!single && (
          <>
            <IconButton
              label={t(locale, 'tourPrevious')}
              icon="previous"
              disabled={index === 0}
              onClick={previousStop}
            />
            <IconButton label={t(locale, 'tourNext')} icon="next" disabled={last} onClick={nextStop} />
          </>
        )}
        <IconButton label={t(locale, 'tourEnd')} icon="close" onClick={endTour} />
      </div>
      {!single && <Progress index={index} count={order.length} />}
      {body}
    </section>
  );
}
