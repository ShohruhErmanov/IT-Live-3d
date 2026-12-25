import { create } from 'zustand';
import { getRoom, getScene, type TourPart } from '@itla/scene-config';
import type { CharacterAnimationId, RoomId } from '@itla/shared-types';
import { media, tourRoom, useExperienceStore } from '../../state/experience-store';
import { tourStop, useTourContent } from '../../state/tour-content';
import { onExperienceEvent } from '../../three/experience-events';
import { guide } from '../../three/guide/guide';
import { visitor } from '../../three/navigation/visitor';
import { fetchTourSpeech } from '../receptionist/api';
import {
  isBusyAnswering,
  isAnswering,
  reduceReceptionist,
  type ReceptionistEvent,
} from '../receptionist/receptionist-machine';
import { useReceptionistStore } from '../receptionist/receptionist-store';
import { playSpeech, SoundBlockedError, stopSpeech, type Sound } from '../receptionist/voice/speech-player';

export type NarratorStatus =
  | 'silent'
  /** The sentence is on the screen, its sound is on the way. */
  | 'loading'
  | 'playing'
  | 'paused'
  /** Everything about this room has been said. */
  | 'finished';

interface NarratorStore {
  roomId: RoomId | null;
  parts: readonly TourPart[];
  /** Index of the current part; its text is the subtitle. */
  part: number;
  status: NarratorStatus;
  /** Who paused: a question of the visitor ends by itself, the pause button does not. */
  pausedBy: 'visitor' | 'question' | null;
  /** The voice of this stop did not come; the text goes on without it. */
  voiceFailed: boolean;
  /** … because the browser wants a click first. */
  soundBlocked: boolean;
  /** Seconds until the tour goes on by itself; null = the visitor decides. */
  autoIn: number | null;

  explain: (roomId: RoomId, start?: 'paused') => void;
  pause: (by?: 'visitor' | 'question') => void;
  resume: () => void;
  /** Says the current room again from the beginning. */
  repeat: () => void;
  /** Ends the explanation; the visitor stays at the stop. */
  skip: () => void;
  stop: () => void;
  stayHere: () => void;
}

const AUTO_ADVANCE_S = 8;
/** Longer than this nobody waits for a voice; the sentence is then only read. */
const VOICE_WAIT_MS = 7000;
/** A shorter gap between two sentences is a breath, a longer one is waiting. */
const BREATH_MS = 250;
/** The visitor has begun to look around on their own. */
const WANDERED_M = 0.6;

/** Comfortable reading speed for a sentence that nobody speaks. */
export const subtitleTime = (text: string) => Math.max(2500, 900 + text.length * 62);

const sounds = new Map<string, Promise<Sound>>();
const KEPT_SOUNDS = 8;

/** Every sentence is fetched once and one ahead, so that there is no gap between two of them. */
function soundOf(roomId: RoomId, part: number): Promise<Sound> | null {
  const { data } = useTourContent.getState();
  if (!data?.voice || !useReceptionistStore.getState().soundOn) return null;
  const { locale } = useExperienceStore.getState();
  const key = [roomId, part, locale, data.version].join('/');
  let sound = sounds.get(key);
  if (!sound) {
    sound = fetchTourSpeech(roomId, part, locale, data.version);
    sounds.set(key, sound);
    // A failure is tried again next time.
    sound.catch(() => sounds.delete(key));
    const [oldest] = sounds.keys();
    if (sounds.size > KEPT_SOUNDS && oldest) sounds.delete(oldest);
  }
  return sound;
}

const inTime = <T>(promise: Promise<T>, ms: number): Promise<T> =>
  Promise.race([
    promise,
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Too late')), ms)),
  ]);

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const tell = (event: ReceptionistEvent) =>
  useReceptionistStore.setState((s) => ({ receptionist: reduceReceptionist(s.receptionist, event) }));

/**
 * Explains the rooms of the tour sentence by sentence: voice, subtitle, gesture and the direction she turns to all follow
 * from the same `part`, so they cannot run apart. Pausing keeps the sentence, resuming says it again from its beginning.
 */
export const useNarrator = create<NarratorStore>()((set, get) => {
  /** Counts the runs; whatever an older one still waits for no longer matters. */
  let run = 0;
  let countdown: ReturnType<typeof setInterval> | undefined;

  const halt = () => {
    run += 1;
    clearInterval(countdown);
    guide.pointAt = null;
    stopSpeech();
  };

  const gestureFor = (part: number): CharacterAnimationId => {
    const { tour } = useExperienceStore.getState();
    const { parts } = get();
    if (tour && !tour.single) {
      if (tour.index === 0 && part === 0) return 'greeting';
      if (tour.index === tour.order.length - 1 && part === parts.length - 1) return 'goodbye';
    }
    return parts[part]!.pointAt ? 'pointing' : 'explaining';
  };

  const say = async (from: number) => {
    halt();
    const mine = run;
    const isOld = () => mine !== run;
    const { roomId, parts } = get();
    if (!roomId) return;
    const scene = getScene(getRoom(roomId).sceneId);
    for (let part = from; part < parts.length; part += 1) {
      const { text, pointAt } = parts[part]!;
      const { locale } = useExperienceStore.getState();
      set({ part, status: 'loading', pausedBy: null, autoIn: null });
      const target = scene.interactiveObjects.find((object) => object.id === pointAt);
      guide.pointAt = target?.position ?? null;
      const sound = get().voiceFailed ? null : soundOf(roomId, part);
      if (part + 1 < parts.length && sound) void soundOf(roomId, part + 1);
      const start = (audible: boolean) => {
        if (isOld()) return;
        set({ status: 'playing' });
        tell({ type: 'ANSWER_STARTED', gesture: gestureFor(part), audible, aboutRoom: true });
      };
      let heard = false;
      if (sound) {
        const waiting = setTimeout(() => {
          if (!isOld()) tell({ type: 'SPEECH_REQUESTED' });
        }, BREATH_MS);
        try {
          const data = await inTime(sound, VOICE_WAIT_MS);
          if (isOld()) return;
          await playSpeech(data, () => {
            clearTimeout(waiting);
            start(true);
          });
          heard = true;
        } catch (error) {
          if (isOld()) return;
          set({ voiceFailed: true, soundBlocked: error instanceof SoundBlockedError });
        } finally {
          clearTimeout(waiting);
        }
      }
      if (isOld()) return;
      if (!heard) {
        start(false);
        await wait(subtitleTime(text[locale]));
        if (isOld()) return;
      }
    }
    finish();
  };

  const finish = () => {
    halt();
    set({ status: 'finished', pausedBy: null, autoIn: null });
    tell({ type: 'ANSWER_FINISHED' });
    const { tour } = useExperienceStore.getState();
    const isLast = !tour || tour.single || tour.index === tour.order.length - 1;
    const waits = useTourContent.getState().data?.speech === 'wait';
    if (isLast || waits || media('(prefers-reduced-motion: reduce)')) return;
    const from = { x: visitor.x, z: visitor.z };
    set({ autoIn: AUTO_ADVANCE_S });
    countdown = setInterval(() => {
      const experience = useExperienceStore.getState();
      const isBusy =
        useReceptionistStore.getState().open ||
        experience.openObjectId !== null ||
        document.hidden ||
        Math.hypot(visitor.x - from.x, visitor.z - from.z) > WANDERED_M;
      if (isBusy) return get().stayHere();
      const left = get().autoIn! - 1;
      if (left > 0) return set({ autoIn: left });
      get().stayHere();
      experience.nextStop();
    }, 1000);
  };

  return {
    roomId: null,
    parts: [],
    part: 0,
    status: 'silent',
    pausedBy: null,
    voiceFailed: false,
    soundBlocked: false,
    autoIn: null,

    explain: (roomId, start) => {
      halt();
      set({
        roomId,
        parts: tourStop(roomId).parts,
        part: 0,
        voiceFailed: false,
        soundBlocked: false,
        autoIn: null,
      });
      if (start === 'paused') set({ status: 'paused', pausedBy: 'question' });
      else void say(0);
    },
    pause: (by = 'visitor') => {
      const { status } = get();
      if (status === 'finished') return get().stayHere();
      if (status !== 'loading' && status !== 'playing') {
        // The pause button also counts while a question is being answered.
        if (status === 'paused' && by === 'visitor') set({ pausedBy: by });
        return;
      }
      halt();
      set({ status: 'paused', pausedBy: by });
      if (by === 'visitor') tell({ type: 'ANSWER_PAUSED' });
    },
    resume: () => {
      if (get().status !== 'paused') return;
      useReceptionistStore.getState().startSound();
      void say(get().part);
    },
    repeat: () => {
      if (!get().roomId) return;
      set({ voiceFailed: false, soundBlocked: false });
      useReceptionistStore.getState().startSound();
      void say(0);
    },
    skip: () => {
      if (get().roomId) finish();
    },
    stop: () => {
      const { status } = get();
      const wasTalking =
        status === 'playing' ||
        status === 'loading' ||
        (status === 'paused' && useReceptionistStore.getState().receptionist.status === 'paused');
      halt();
      set({ roomId: null, parts: [], part: 0, status: 'silent', pausedBy: null, autoIn: null });
      if (wasTalking) tell({ type: 'ANSWER_FINISHED' });
    },
    stayHere: () => {
      clearInterval(countdown);
      set({ autoIn: null });
    },
  };
});

/**
 * The visitor follows or listens; nobody walks around now. Touch screens then leave out the joystick, which would cover
 * what is being shown. It comes back with a pause, and when the visitor chooses to stay.
 */
export function useIsLed(): boolean {
  const status = useExperienceStore((s) => s.tour?.status);
  const isShowing = useNarrator(
    (s) => s.status === 'loading' || s.status === 'playing' || (s.status === 'finished' && s.autoIn !== null),
  );
  return status === 'moving' || (status === 'at-stop' && isShowing);
}

/** Connects the narrator with the tour and with the conversation while the experience is on the screen. */
export function connectNarrator(): () => void {
  const narrator = useNarrator.getState;
  const isTalking = () => narrator().status === 'loading' || narrator().status === 'playing';

  const stopEvents = onExperienceEvent((event) => {
    if (event.type !== 'TOUR_STOP_REACHED') return;
    const { receptionist, microphone } = useReceptionistStore.getState();
    // A question of the visitor comes first; the explanation waits for its button or for the end of the conversation.
    const isAsked =
      receptionist.status === 'processing' || isBusyAnswering(receptionist) || microphone !== 'off';
    narrator().explain(event.roomId, isAsked ? 'paused' : undefined);
  });

  const stopTour = useExperienceStore.subscribe((now, before) => {
    if (now.tour !== before.tour) {
      const { tour } = now;
      if (tour?.status === 'paused') narrator().pause();
      else if (tour?.status !== 'at-stop') narrator().stop();
      else if (before.tour?.status === 'paused') narrator().resume();
      // The next voice is fetched while both are still walking.
      if (tour?.status === 'moving' && before.tour?.status !== 'moving') void soundOf(tourRoom(tour), 0);
    }
    if (now.locale !== before.locale && isTalking()) {
      narrator().pause('question');
      // A voice that failed in one language may well speak the other one.
      useNarrator.setState({ voiceFailed: false });
      narrator().resume();
    }
  });

  const stopConversation = useReceptionistStore.subscribe((now, before) => {
    if (now.receptionist !== before.receptionist && isTalking()) {
      const { status } = now.receptionist;
      const isInterrupted =
        status === 'processing' ||
        status === 'listening' ||
        status === 'greeting' ||
        (narrator().status === 'playing' && !isAnswering(now.receptionist));
      if (isInterrupted) narrator().pause('question');
    }
    if (now.open && !before.open) {
      const isMine = isTalking() || now.receptionist.status === 'paused';
      if (isTalking()) narrator().pause('question');
      if (isMine) tell({ type: 'ANSWER_FINISHED' });
      narrator().stayHere();
    }
    // The visitor has closed the conversation: she goes on with the sentence at which she was interrupted.
    if (!now.open && before.open && narrator().pausedBy === 'question') narrator().resume();
    if (now.soundOn !== before.soundOn && !now.open) {
      narrator().pause('question');
      if (narrator().pausedBy === 'question') narrator().resume();
    }
  });

  return () => {
    stopEvents();
    stopTour();
    stopConversation();
    narrator().stop();
    sounds.clear();
  };
}
