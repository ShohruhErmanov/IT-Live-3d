import { create } from 'zustand';
import type {
  AssistantAction,
  AssistantTurn,
  Locale,
  NoticeId,
  ReceptionistConfig,
  RoomId,
} from '@itla/shared-types';
import { ROOM_REGISTRY, getRoom } from '@itla/scene-config';
import { tourRoom, useExperienceStore } from '../../state/experience-store';
import { dispatchExperienceAction } from '../../three/experience-actions';
import { onExperienceEvent } from '../../three/experience-events';
import * as api from './api';
import {
  INITIAL_STATE,
  reduceReceptionist,
  type ReceptionistEvent,
  type ReceptionistState,
} from './receptionist-machine';
import { MicrophoneError, startRecording, type MicrophoneProblem, type Recording } from './voice/recorder';
import {
  pauseSpeech,
  playSpeech,
  releaseSound,
  resumeSpeech,
  setMuted,
  SoundBlockedError,
  stopSpeech,
  unlockSound,
  type Sound,
} from './voice/speech-player';

export interface Entry {
  id: string;
  from: 'visitor' | 'receptionist';
  text: string;
  turn?: AssistantTurn;
  /** The message did not arrive; it can be sent again. */
  failed?: Extract<NoticeId, 'not-sent' | 'too-many' | 'still-answering'>;
}

export type RequestForm = Extract<AssistantAction, { type: 'SHOW_BOOKING' | 'REQUEST_ADMIN_HANDOFF' }>;
export type VoiceProblem =
  | MicrophoneProblem
  | Extract<NoticeId, 'nothing-heard' | 'not-understood'>
  | 'speech-failed'
  /** The voice is there, but the browser wants a click before it plays anything. */
  | 'sound-blocked';

interface ReceptionistStore {
  open: boolean;
  connection: 'none' | 'connecting' | 'ready' | 'failed' | 'disabled';
  config: ReceptionistConfig | null;
  conversationId: string | null;
  receptionist: ReceptionistState;
  entries: Entry[];
  /** Text in the input field; recognised speech lands here first, so that the visitor can check it. */
  input: string;
  microphone: 'off' | 'asking' | 'recording' | 'recognising';
  voiceProblem: VoiceProblem | null;
  /** She talks: every answer and the tour are heard. Off = the visitor wants only text. */
  soundOn: boolean;
  /** She goes on talking without being heard. */
  muted: boolean;
  form: RequestForm | null;

  show: () => void;
  hide: () => void;
  connect: () => Promise<void>;
  setInput: (input: string) => void;
  send: (text: string) => Promise<void>;
  retry: (entryId: string) => void;
  /** Runs an action the visitor has just pressed. */
  perform: (action: AssistantAction) => void;
  openForm: (form: RequestForm | null) => void;
  toggleMicrophone: () => Promise<void>;
  toggleSound: () => void;
  toggleMuted: () => void;
  /** Called from a click after which she will talk: browsers allow the sound only then. */
  startSound: () => void;
  stopSpeaking: () => void;
  pauseSpeaking: () => void;
  resumeSpeaking: () => void;
  /** Says an answer again, also when the others are only read. */
  replay: (entryId: string) => void;
  leave: () => void;
}

/** How long the figure keeps talking for an answer that is only read. */
const readingTime = (text: string) => Math.min(9000, 1200 + text.length * 45);
/** An error stays visible at its message; the receptionist herself is ready again after this time. */
const ERROR_MS = 5000;
/** Answers that can be heard again without asking the server. */
const KEPT_SOUNDS = 4;

const speechOf = (turn: AssistantTurn) => turn.actions.find((a) => a.type === 'SPEAK')?.text ?? '';
const gestureOf = (turn: AssistantTurn) =>
  turn.actions.find((a) => a.type === 'PLAY_ANIMATION')?.animation ?? 'talking';

/** What "this room" means: the stop of the tour at which the visitor stands, otherwise the room around them. */
function currentRoom(): RoomId | undefined {
  const { started, sceneId, tour } = useExperienceStore.getState();
  if (!started) return undefined;
  if (tour?.visitorThere && getRoom(tourRoom(tour)).sceneId === sceneId) return tourRoom(tour);
  return ROOM_REGISTRY.find((room) => room.sceneId === sceneId && room.interior === 'modelled')?.id;
}

/** True while the site takes over the language of an answer, which is not a choice of the visitor. */
let followingAnswer = false;

/** Cards, buttons and forms appear in the language in which the visitor was answered. */
function followLanguage(turn: AssistantTurn): void {
  const locale = turn.actions.find((a) => a.type === 'SPEAK')?.locale;
  const { locale: current, setLocale } = useExperienceStore.getState();
  if (!locale || locale === current) return;
  followingAnswer = true;
  setLocale(locale);
  followingAnswer = false;
}

/** The running recording. Not in the store: it is a device, not a state to display. */
let recording: Recording | null = null;

export const useReceptionistStore = create<ReceptionistStore>()((set, get) => {
  let finishTimer: ReturnType<typeof setTimeout> | undefined;
  /** Everything that belongs to one conversation; what arrives after the visitor has left is thrown away. */
  let visit = new AbortController();
  /** The question that is being answered. A newer one takes its place. */
  let question = new AbortController();
  /** What she says at the moment, from the request for the sound to its end. Whatever comes next ends it. */
  let speech = new AbortController();
  /** Only in memory and only until the visitor leaves: answers belong to the conversation. */
  const sounds = new Map<string, Promise<Sound>>();
  const notices = new Map<string, Promise<Sound>>();

  const send = (event: ReceptionistEvent) =>
    set((s) => ({ receptionist: reduceReceptionist(s.receptionist, event) }));

  /** From now on nothing of the last answer can be heard, also if its sound is still on the way. */
  const hush = () => {
    speech.abort();
    speech = new AbortController();
    clearTimeout(finishTimer);
    stopSpeech();
  };
  const endAnswer = () => {
    hush();
    send({ type: 'ANSWER_FINISHED' });
  };
  const isHeard = () => get().soundOn && get().config?.voice.output === true;

  const kept = (store: Map<string, Promise<Sound>>, key: string, fetchSound: () => Promise<Sound>) => {
    let sound = store.get(key);
    if (!sound) {
      sound = fetchSound();
      store.set(key, sound);
      // A failure is tried again next time.
      sound.catch(() => store.delete(key));
    }
    return sound;
  };
  const answerSound = (turn: AssistantTurn, locale: Locale, signal: AbortSignal) => {
    const sound = kept(sounds, turn.turnId, () =>
      api.fetchSpeech(turn.conversationId, turn.turnId, locale, signal),
    );
    const [oldest] = sounds.keys();
    if (sounds.size > KEPT_SOUNDS && oldest) sounds.delete(oldest);
    return sound;
  };
  const noticeSound = (id: NoticeId) => {
    const { locale } = useExperienceStore.getState();
    return kept(notices, `${id}/${locale}`, () => api.fetchNotice(id, locale));
  };
  /** Without a connection there is no way to fetch the sentence that says so. */
  const prepareNotice = () => {
    if (isHeard()) noticeSound('not-sent').catch(() => undefined);
  };

  const startAnswer = (turn: AssistantTurn, greeting: boolean, audible: boolean) =>
    send({ type: greeting ? 'GREETED' : 'ANSWER_STARTED', gesture: gestureOf(turn), audible });

  const showSilently = (turn: AssistantTurn, greeting: boolean) => {
    startAnswer(turn, greeting, false);
    finishTimer = setTimeout(() => send({ type: 'ANSWER_FINISHED' }), readingTime(speechOf(turn)));
  };

  const sayAnswer = async (turn: AssistantTurn, greeting: boolean) => {
    const { signal } = speech;
    const locale = turn.actions.find((a) => a.type === 'SPEAK')?.locale ?? 'uz';
    send({ type: 'SPEECH_REQUESTED' });
    try {
      const sound = await answerSound(turn, locale, signal);
      if (signal.aborted) return;
      await playSpeech(sound, () => startAnswer(turn, greeting, true));
      if (!signal.aborted) send({ type: 'ANSWER_FINISHED' });
    } catch (error) {
      if (signal.aborted) return;
      // The text is on the screen already: a silent answer is a small problem, not a failed one.
      set({ voiceProblem: error instanceof SoundBlockedError ? 'sound-blocked' : 'speech-failed' });
      showSilently(turn, greeting);
    }
  };

  /** Says what went wrong, in the words that are on the screen. Without a voice they are only read. */
  const sayNotice = async (id: NoticeId) => {
    if (!isHeard()) return;
    const { signal } = speech;
    try {
      const sound = await noticeSound(id);
      if (signal.aborted) return;
      await playSpeech(sound, () => {
        clearTimeout(finishTimer);
        send({ type: 'ANSWER_STARTED', gesture: 'talking', audible: true });
      });
      if (!signal.aborted) send({ type: 'ANSWER_FINISHED' });
    } catch {
      // A second message about the voice would only distract from the first.
    }
  };

  const present = (turn: AssistantTurn, greeting: boolean) => {
    hush();
    followLanguage(turn);
    const entry: Entry = { id: turn.turnId, from: 'receptionist', text: speechOf(turn), turn };
    set((s) => ({ entries: [...s.entries, entry] }));
    // The visitor has closed the panel meanwhile: the answer waits there, nobody starts to talk on their own.
    if (!get().open) return send({ type: 'ANSWER_PREPARED' });
    // Ending a tour moves nobody, so it needs no second click. Everything that moves the visitor stays a button.
    if (turn.actions.some((a) => a.type === 'END_TOUR')) dispatchExperienceAction({ type: 'END_TOUR' });
    if (isHeard()) void sayAnswer(turn, greeting);
    else showSilently(turn, greeting);
  };

  const deliver = async (entry: Entry) => {
    const { conversationId } = get();
    if (!conversationId) return;
    question.abort();
    question = new AbortController();
    const signal = AbortSignal.any([visit.signal, question.signal]);
    cancelRecording();
    hush();
    prepareNotice();
    send({ type: 'PROCESSING_STARTED' });
    try {
      const roomId = currentRoom();
      const message = { text: entry.text, ...(roomId && { roomId }) };
      const turn = await api.sendMessage(conversationId, message, signal);
      if (!signal.aborted) present(turn, false);
    } catch (error) {
      if (signal.aborted) return;
      const code = error instanceof api.ApiError ? error.code : 'NETWORK';
      const failed =
        code === 'RATE_LIMITED' ? 'too-many' : code === 'CONFLICT' ? 'still-answering' : 'not-sent';
      send({ type: 'FAILED' });
      finishTimer = setTimeout(() => send({ type: 'RECOVERED' }), ERROR_MS);
      set((s) => ({
        entries: s.entries.map((e) => (e.id === entry.id ? { ...e, failed } : e)),
        // Expired or switched off meanwhile: the next opening starts afresh.
        ...((code === 'NOT_FOUND' || code === 'UNAUTHENTICATED' || code === 'FORBIDDEN') && {
          connection: 'failed',
        }),
      }));
      if (get().open) void sayNotice(failed);
    }
  };

  const recognise = async () => {
    const { conversationId } = get();
    if (!recording || !conversationId) return;
    const current = recording;
    const { signal } = visit;
    recording = null;
    set({ microphone: 'recognising' });
    /** Closed, left or written meanwhile: the words would appear in a field where nobody expects them. */
    const isUnwanted = () => signal.aborted || get().microphone !== 'recognising';
    let problem: Extract<VoiceProblem, NoticeId> | null = null;
    try {
      const text = await api.transcribe(conversationId, await current.stop());
      if (isUnwanted()) return;
      if (text) set({ input: text.slice(0, 1000) });
      else problem = 'nothing-heard';
    } catch {
      if (isUnwanted()) return;
      problem = 'not-understood';
    }
    set({ microphone: 'off', voiceProblem: problem });
    send({ type: 'VISITOR_STOPPED_SPEAKING' });
    if (problem) void sayNotice(problem);
  };

  const cancelRecording = () => {
    recording?.cancel();
    recording = null;
    if (get().microphone !== 'asking') set({ microphone: 'off' });
    send({ type: 'VISITOR_STOPPED_SPEAKING' });
  };

  return {
    open: false,
    connection: 'none',
    config: null,
    conversationId: null,
    receptionist: INITIAL_STATE,
    entries: [],
    input: '',
    microphone: 'off',
    voiceProblem: null,
    soundOn: true,
    muted: false,
    form: null,

    show: () => {
      if (document.pointerLockElement) document.exitPointerLock();
      set({ open: true });
      get().startSound();
      if (get().connection === 'none') void get().connect();
    },
    hide: () => {
      cancelRecording();
      endAnswer();
      send({ type: 'CLOSED' });
      set({ open: false });
    },
    connect: async () => {
      const { signal } = visit;
      set({ connection: 'connecting', conversationId: null, entries: [], form: null });
      try {
        const config = await api.fetchConfig();
        if (signal.aborted) return;
        if (!config.enabled) return set({ config, connection: 'disabled' });
        const { conversationId, greeting } = await api.startConversation(
          useExperienceStore.getState().locale,
        );
        // Left while connecting: without this a greeting would be heard on the start page.
        if (signal.aborted) return;
        set({ config, conversationId, connection: 'ready' });
        present(greeting, true);
        prepareNotice();
      } catch {
        if (!signal.aborted) set({ connection: 'failed' });
      }
    },
    setInput: (input) => {
      set({ input });
      send({ type: input ? 'VISITOR_WRITES' : 'VISITOR_STOPPED_SPEAKING' });
    },
    send: async (raw) => {
      const text = raw.trim();
      if (!text) return;
      get().startSound();
      const entry: Entry = { id: crypto.randomUUID(), from: 'visitor', text };
      set((s) => ({ entries: [...s.entries, entry], input: '', voiceProblem: null }));
      await deliver(entry);
    },
    retry: (entryId) => {
      const entry = get().entries.find((e) => e.id === entryId);
      if (!entry?.failed) return;
      const again: Entry = { id: entry.id, from: 'visitor', text: entry.text };
      set((s) => ({ entries: [...s.entries.filter((e) => e.id !== entryId), again] }));
      void deliver(again);
    },
    perform: (action) => {
      // The click that begins a tour is also the one with which the browser allows its sound.
      if (action.type === 'START_TOUR' || action.type === 'NAVIGATE_TO_ROOM') get().startSound();
      if (!dispatchExperienceAction(action).handled) return;
      // On a phone the panel covers the way the visitor has just asked to be shown.
      if (useExperienceStore.getState().touch) get().hide();
    },
    openForm: (form) => set({ form }),
    toggleMicrophone: async () => {
      const { microphone, receptionist } = get();
      if (microphone === 'recording') return recognise();
      if (microphone !== 'off' || receptionist.status === 'processing') return;
      endAnswer();
      const { signal } = visit;
      set({ microphone: 'asking', voiceProblem: null });
      try {
        const started = await startRecording(() => void recognise());
        // Closed while the browser was asking for permission.
        // … or written a question instead.
        if (!get().open || signal.aborted || get().receptionist.status === 'processing')
          return started.cancel();
        recording = started;
        set({ microphone: 'recording' });
        send({ type: 'VISITOR_STARTED_SPEAKING' });
      } catch (error) {
        set({ voiceProblem: error instanceof MicrophoneError ? error.problem : 'unsupported' });
      } finally {
        if (get().microphone === 'asking') set({ microphone: 'off' });
      }
    },
    toggleSound: () => {
      const soundOn = !get().soundOn;
      if (!soundOn) endAnswer();
      set({ soundOn, voiceProblem: null });
      get().startSound();
    },
    toggleMuted: () => {
      const muted = !get().muted;
      set({ muted });
      setMuted(muted);
    },
    startSound: () => {
      if (get().soundOn) unlockSound();
    },
    stopSpeaking: endAnswer,
    pauseSpeaking: () => {
      if (pauseSpeech()) send({ type: 'ANSWER_PAUSED' });
    },
    resumeSpeaking: () => {
      unlockSound();
      // The gesture of the answer has been made already.
      if (resumeSpeech()) send({ type: 'ANSWER_STARTED', gesture: 'talking', audible: true });
      else endAnswer();
    },
    replay: (entryId) => {
      const { entries, config, receptionist } = get();
      const turn = entries.find((e) => e.id === entryId)?.turn;
      if (!turn || !config?.voice.output || receptionist.status === 'processing') return;
      cancelRecording();
      hush();
      unlockSound();
      set({ voiceProblem: null });
      void sayAnswer(turn, false);
    },
    leave: () => {
      visit.abort();
      visit = new AbortController();
      get().hide();
      sounds.clear();
      notices.clear();
      releaseSound();
      set({
        connection: 'none',
        conversationId: null,
        entries: [],
        input: '',
        form: null,
        microphone: 'off',
        receptionist: INITIAL_STATE,
      });
    },
  };
});

/** What answers at the moment. A prepared answer in place of the model is never shown as an answer of the model. */
export function answeredBy({
  config,
  entries,
}: Pick<ReceptionistStore, 'config' | 'entries'>): 'ai' | 'ai-failed' | 'guided' {
  if (config?.mode !== 'ai') return 'guided';
  // The greeting and the texts of the tour are prepared in any case; only answers to a message count.
  const answer = entries.findLast((entry, i) => entry.turn && entries[i - 1]?.from === 'visitor');
  return answer?.turn?.mode === 'guided' ? 'ai-failed' : 'ai';
}

/** Level of the running recording for the display; read every frame, therefore not part of the store. */
export const recordingLoudness = () =>
  useReceptionistStore.getState().microphone === 'recording' ? (recording?.loudness() ?? 0) : 0;

/** Connects the receptionist with the 3D view while the experience is on the screen. Returns the end of the connection. */
export function connectToExperience(): () => void {
  const { getState, setState } = useReceptionistStore;
  const stopEvents = onExperienceEvent((event) => {
    if (event.type === 'RECEPTIONIST_CALLED') getState().show();
  });
  const isGuiding = (tour: { status: string } | null) => tour !== null && tour.status !== 'paused';
  const stopStore = useExperienceStore.subscribe((now, before) => {
    if (isGuiding(now.tour) !== isGuiding(before.tour)) {
      const type = isGuiding(now.tour) ? 'GUIDING_STARTED' : 'GUIDING_ENDED';
      setState((s) => ({ receptionist: reduceReceptionist(s.receptionist, { type }) }));
    }
    const { conversationId } = getState();
    if (now.locale !== before.locale && conversationId && !followingAnswer) {
      // If this fails the conversation stays in its language; the next message shows it.
      api.setConversationLocale(conversationId, now.locale).catch(() => undefined);
    }
  });
  return () => {
    stopEvents();
    stopStore();
    getState().leave();
  };
}
