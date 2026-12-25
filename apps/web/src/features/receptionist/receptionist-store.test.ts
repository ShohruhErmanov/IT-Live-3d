import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AssistantAction, AssistantTurn } from '@itla/shared-types';
import { useExperienceStore } from '../../state/experience-store';
import * as api from './api';
import { answeredBy, connectToExperience, useReceptionistStore } from './receptionist-store';
import * as recorder from './voice/recorder';
import {
  playSpeech,
  releaseSound,
  resumeSpeech,
  SoundBlockedError,
  stopSpeech,
  unlockSound,
  type Sound,
} from './voice/speech-player';

vi.mock('./api', async (original) => ({
  ...(await original<typeof api>()),
  fetchConfig: vi.fn(),
  startConversation: vi.fn(),
  sendMessage: vi.fn(),
  setConversationLocale: vi.fn(),
  transcribe: vi.fn(),
  fetchSpeech: vi.fn(),
  fetchTourSpeech: vi.fn(),
  fetchNotice: vi.fn(),
}));
vi.mock('./voice/recorder', async (original) => ({
  ...(await original<typeof recorder>()),
  startRecording: vi.fn(),
}));
vi.mock('./voice/speech-player', () => ({
  playSpeech: vi.fn(),
  stopSpeech: vi.fn(),
  pauseSpeech: vi.fn(() => true),
  resumeSpeech: vi.fn(() => true),
  releaseSound: vi.fn(),
  setMuted: vi.fn(),
  unlockSound: vi.fn(),
  SoundBlockedError: class extends Error {},
  speechLoudness: () => 0,
}));

const { MicrophoneError, startRecording } = recorder;

const id = '11111111-1111-4111-8111-111111111111';
let turns = 0;
const turn = (text: string, ...actions: AssistantAction[]): AssistantTurn => ({
  conversationId: id,
  turnId: `22222222-2222-4222-8222-${String(++turns).padStart(12, '0')}`,
  mode: 'guided',
  grounding: 'conversational',
  sources: [],
  actions: [{ type: 'SPEAK', text, locale: 'uz' }, ...actions],
  suggestions: [],
});
const SOUND: Sound = { audio: new ArrayBuffer(1), timing: null, locale: 'uz' };
/** The sound that is playing now. */
let end: () => void;
const chat = () => useReceptionistStore.getState();
const tour = () => useExperienceStore.getState();
let disconnect: () => void;

beforeEach(async () => {
  vi.stubGlobal('document', { pointerLockElement: null });
  tour().reset();
  tour().start('free');
  vi.mocked(api.fetchConfig).mockResolvedValue({
    enabled: true,
    mode: 'guided',
    locales: ['uz', 'ru', 'en'],
    voice: { input: true, output: true },
    consent: { version: 'v', text: { uz: '', ru: '', en: '' } },
  });
  vi.mocked(api.startConversation).mockResolvedValue({ conversationId: id, greeting: turn('Salom') });
  vi.mocked(api.setConversationLocale).mockResolvedValue();
  vi.mocked(api.fetchSpeech).mockResolvedValue(SOUND);
  vi.mocked(api.fetchNotice).mockResolvedValue(SOUND);
  vi.mocked(playSpeech).mockImplementation((_, onStart) => {
    onStart();
    return new Promise((resolve) => (end = () => resolve(true)));
  });
  disconnect = connectToExperience();
  chat().show();
  await vi.waitFor(() => expect(chat().receptionist.status).toBe('greeting'));
  end();
  await vi.waitFor(() => expect(chat().receptionist.status).toBe('idle'));
  vi.mocked(playSpeech).mockClear();
  vi.mocked(api.fetchSpeech).mockClear();
});
afterEach(() => {
  disconnect();
  useReceptionistStore.setState({ soundOn: true, muted: false, voiceProblem: null });
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe('conversation', () => {
  it('never moves the visitor before a click', async () => {
    const before = tour().travel;
    const start: AssistantAction = { type: 'START_TOUR' };
    vi.mocked(api.sendMessage).mockResolvedValue(
      turn('Boramizmi?', start, { type: 'NAVIGATE_TO_ROOM', roomId: 'kitchen' }),
    );
    await chat().send("Akademiyani ko'rsating");
    expect(tour().travel).toBe(before);
    expect(tour().tour).toBeNull();
    chat().perform(start);
    expect(tour().tour).toMatchObject({ index: 0, status: 'moving' });
    expect(chat().receptionist.guiding).toBe(true);
  });

  it('ends a tour as soon as the visitor asks for it', async () => {
    tour().startTour();
    vi.mocked(api.sendMessage).mockResolvedValue(turn('Mayli', { type: 'END_TOUR' }));
    await chat().send("Sayohatni to'xtat");
    expect(tour().tour).toBeNull();
  });

  it('is ready again some time after an error', async () => {
    vi.useFakeTimers();
    chat().toggleSound();
    vi.mocked(api.sendMessage).mockRejectedValueOnce(new api.ApiError('NETWORK'));
    await chat().send('Savol');
    expect(chat().receptionist.status).toBe('error');
    vi.advanceTimersByTime(6000);
    vi.useRealTimers();
    expect(chat().receptionist.status).toBe('idle');
    expect(chat().entries.at(-1)?.failed).toBe('not-sent');
  });

  it('greets nobody who has left while the conversation was starting', async () => {
    chat().leave();
    let begin!: (value: Awaited<ReturnType<typeof api.startConversation>>) => void;
    vi.mocked(api.startConversation).mockReturnValue(new Promise((resolve) => (begin = resolve)));
    chat().show();
    await vi.waitFor(() => expect(api.startConversation).toHaveBeenCalledTimes(2));
    chat().leave();
    begin({ conversationId: id, greeting: turn('Salom') });
    await Promise.resolve();
    await Promise.resolve();
    expect(chat()).toMatchObject({ connection: 'none', conversationId: null, entries: [] });
    expect(chat().receptionist.status).toBe('idle');
  });

  it('keeps an answer that arrives after closing the panel in the conversation, without speaking', async () => {
    let answer!: (value: AssistantTurn) => void;
    vi.mocked(api.sendMessage).mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const sent = chat().send('Savol');
    chat().hide();
    // A second question now would be refused by the server.
    expect(chat().receptionist.status).toBe('processing');
    answer(turn('Kech javob'));
    await sent;
    expect(chat().entries.at(-1)?.text).toBe('Kech javob');
    expect(chat().receptionist.status).toBe('idle');
    expect(api.fetchSpeech).not.toHaveBeenCalled();
  });

  it('stops waiting for an answer when the visitor leaves', async () => {
    let signal: AbortSignal | undefined;
    vi.mocked(api.sendMessage).mockImplementation((_id, _message, given) => {
      signal = given;
      return new Promise((_, reject) =>
        given!.addEventListener('abort', () => reject(new api.ApiError('NETWORK'))),
      );
    });
    const sent = chat().send('Savol');
    chat().leave();
    await sent;
    expect(signal?.aborted).toBe(true);
    expect(chat()).toMatchObject({ entries: [], receptionist: { status: 'idle' } });
  });

  it('tells the server at which stop of the tour "this room" is', async () => {
    vi.mocked(api.sendMessage).mockResolvedValue(turn('Javob'));
    tour().explainRoom('hr-room');
    tour().enterScene('hall');
    tour().arrive(tour().travel.id);
    await chat().send('Bu xona nima?');
    expect(vi.mocked(api.sendMessage).mock.lastCall?.[1]).toEqual({
      text: 'Bu xona nima?',
      roomId: 'hr-room',
    });
  });

  it('keeps a message that did not arrive and sends it again on request', async () => {
    vi.mocked(api.sendMessage).mockRejectedValueOnce(new api.ApiError('RATE_LIMITED'));
    await chat().send('Savol');
    expect(chat().entries.at(-1)).toMatchObject({ text: 'Savol', failed: 'too-many' });
    vi.mocked(api.sendMessage).mockResolvedValue(turn('Javob'));
    chat().retry(chat().entries.at(-1)!.id);
    await vi.waitFor(() => expect(chat().entries.at(-1)?.text).toBe('Javob'));
    expect(chat().entries.filter((e) => e.text === 'Savol')).toHaveLength(1);
  });

  it('gives up a question for a newer one and answers only that', async () => {
    let answer!: (value: AssistantTurn) => void;
    vi.mocked(api.sendMessage).mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    const first = chat().send('Bir');
    vi.mocked(api.sendMessage).mockResolvedValueOnce(turn('Ikkinchi javob'));
    await chat().send('Ikki');
    expect(vi.mocked(api.sendMessage).mock.calls[0]![2]!.aborted).toBe(true);
    // It arrives all the same, too late.
    answer(turn('Birinchi javob'));
    await first;
    expect(chat().entries.map((e) => e.text)).toEqual(['Salom', 'Bir', 'Ikki', 'Ikkinchi javob']);
    expect(playSpeech).toHaveBeenCalledTimes(1);
  });

  it('says so when a prepared answer replaces the model', async () => {
    expect(answeredBy(chat())).toBe('guided');
    useReceptionistStore.setState((s) => ({ config: { ...s.config!, mode: 'ai' } }));
    expect(answeredBy(chat())).toBe('ai');
    vi.mocked(api.sendMessage).mockResolvedValueOnce(turn('Tayyor javob'));
    await chat().send('Savol');
    expect(answeredBy(chat())).toBe('ai-failed');
    vi.mocked(api.sendMessage).mockResolvedValueOnce({ ...turn('Model javobi'), mode: 'ai' });
    await chat().send('Savol');
    expect(answeredBy(chat())).toBe('ai');
  });

  it('tells the server when the visitor chooses a language', () => {
    tour().setLocale('ru');
    expect(api.setConversationLocale).toHaveBeenCalledWith(id, 'ru');
    tour().setLocale('uz');
  });

  it('shows everything in the language of the answer, without fixing it for the visitor', async () => {
    const answer = turn('Здравствуйте');
    answer.actions[0] = { type: 'SPEAK', text: 'Здравствуйте', locale: 'ru' };
    vi.mocked(api.sendMessage).mockResolvedValue(answer);
    await chat().send('Здравствуйте');
    expect(tour().locale).toBe('ru');
    expect(api.setConversationLocale).not.toHaveBeenCalled();
    tour().setLocale('uz');
    expect(api.setConversationLocale).toHaveBeenCalledWith(id, 'uz');
  });
});

describe('voice', () => {
  const recording = { stop: vi.fn(() => Promise.resolve(new Blob())), cancel: vi.fn(), loudness: () => 0.5 };

  it('does not touch the microphone until its button is pressed', async () => {
    vi.mocked(api.sendMessage).mockResolvedValue(turn('Javob'));
    await chat().send('Savol');
    expect(startRecording).not.toHaveBeenCalled();
  });

  it('puts recognised speech into the text field without sending it', async () => {
    vi.mocked(startRecording).mockResolvedValue(recording);
    vi.mocked(api.transcribe).mockResolvedValue('Kurslar bormi?');
    await chat().toggleMicrophone();
    expect(chat().receptionist.status).toBe('listening');
    await chat().toggleMicrophone();
    expect(chat()).toMatchObject({ input: 'Kurslar bormi?', microphone: 'off' });
    expect(chat().receptionist.status).toBe('idle');
    expect(api.sendMessage).not.toHaveBeenCalled();
  });

  it('releases the microphone when the panel is closed', async () => {
    vi.mocked(startRecording).mockResolvedValue(recording);
    await chat().toggleMicrophone();
    chat().hide();
    expect(recording.cancel).toHaveBeenCalled();
    expect(chat().microphone).toBe('off');
  });

  it('gives up a recording when the visitor writes instead, and drops words that come too late', async () => {
    vi.mocked(startRecording).mockResolvedValue(recording);
    vi.mocked(api.sendMessage).mockResolvedValue(turn('Javob'));
    await chat().toggleMicrophone();
    await chat().send('Yozma savol');
    expect(recording.cancel).toHaveBeenCalled();
    expect(chat().microphone).toBe('off');

    let hear!: (text: string) => void;
    vi.mocked(api.transcribe).mockReturnValue(new Promise((resolve) => (hear = resolve)));
    await chat().toggleMicrophone();
    const recognised = chat().toggleMicrophone();
    await vi.waitFor(() => expect(api.transcribe).toHaveBeenCalled());
    chat().hide();
    hear('Kech matn');
    await recognised;
    expect(chat()).toMatchObject({ input: '', microphone: 'off' });
  });

  it('explains a refused microphone and a failed recognition, and text still works', async () => {
    vi.mocked(startRecording).mockRejectedValueOnce(new MicrophoneError('denied'));
    await chat().toggleMicrophone();
    expect(chat()).toMatchObject({ voiceProblem: 'denied', microphone: 'off' });
    vi.mocked(startRecording).mockResolvedValue(recording);
    vi.mocked(api.transcribe).mockRejectedValue(new api.ApiError('UPSTREAM_UNAVAILABLE'));
    await chat().toggleMicrophone();
    await chat().toggleMicrophone();
    expect(chat()).toMatchObject({ voiceProblem: 'not-understood', microphone: 'off' });
    await vi.waitFor(() => expect(api.fetchNotice).toHaveBeenCalledWith('not-understood', 'uz'));
    vi.mocked(api.sendMessage).mockResolvedValue(turn('Javob'));
    await chat().send('Savol');
    expect(chat().entries.at(-1)?.text).toBe('Javob');
  });

  it('starts to speak with the sound, not with the text, and stops when it ends', async () => {
    let begin!: () => void;
    vi.mocked(playSpeech).mockImplementation((_data, onStart) => {
      begin = onStart;
      return new Promise((resolve) => (end = () => resolve(true)));
    });
    vi.mocked(api.sendMessage).mockResolvedValue(turn('Javob'));
    await chat().send('Savol');
    await vi.waitFor(() => expect(playSpeech).toHaveBeenCalled());
    expect(chat().receptionist).toMatchObject({ status: 'preparing', audible: false });
    begin();
    expect(chat().receptionist).toMatchObject({ status: 'speaking', audible: true });
    end();
    await vi.waitFor(() => expect(chat().receptionist.status).toBe('idle'));
  });

  it('is silent and listens when the visitor interrupts, even if the sound arrives later', async () => {
    let deliver!: (data: Sound) => void;
    vi.mocked(api.fetchSpeech).mockReturnValue(new Promise((resolve) => (deliver = resolve)));
    vi.mocked(api.sendMessage).mockResolvedValue(turn('Javob'));
    await chat().send('Savol');
    vi.mocked(startRecording).mockResolvedValue(recording);
    await chat().toggleMicrophone();
    expect(vi.mocked(api.fetchSpeech).mock.lastCall![3].aborted).toBe(true);
    deliver(SOUND);
    await Promise.resolve();
    await Promise.resolve();
    expect(playSpeech).not.toHaveBeenCalled();
    expect(chat().receptionist.status).toBe('listening');
  });

  it('keeps the written answer when the spoken one fails', async () => {
    vi.mocked(api.fetchSpeech).mockRejectedValue(new api.ApiError('UPSTREAM_UNAVAILABLE'));
    vi.mocked(api.sendMessage).mockResolvedValue(turn('Javob'));
    await chat().send('Savol');
    await vi.waitFor(() => expect(chat().voiceProblem).toBe('speech-failed'));
    expect(chat().entries.at(-1)?.text).toBe('Javob');
    expect(chat().receptionist).toMatchObject({ status: 'explaining', audible: false });
    expect(playSpeech).not.toHaveBeenCalled();
  });

  it('says every answer by itself, and nothing in text-only mode', async () => {
    vi.mocked(api.sendMessage).mockImplementation(() => Promise.resolve(turn('Javob')));
    await chat().send('Savol');
    await vi.waitFor(() => expect(chat().receptionist.status).toBe('speaking'));
    chat().toggleSound();
    expect(chat().receptionist.status).toBe('idle');
    await chat().send('Savol');
    expect(chat().receptionist).toMatchObject({ status: 'explaining', audible: false });
    expect(api.fetchSpeech).toHaveBeenCalledTimes(1);
  });

  it('stops the old answer when a new question is sent', async () => {
    vi.mocked(api.sendMessage).mockResolvedValue(turn('Javob'));
    await chat().send('Savol');
    await vi.waitFor(() => expect(chat().receptionist.status).toBe('speaking'));
    const endOld = end;
    vi.mocked(stopSpeech).mockClear();
    vi.mocked(api.sendMessage).mockReturnValue(new Promise(() => undefined));
    void chat().send('Yangi savol');
    expect(stopSpeech).toHaveBeenCalled();
    endOld();
    await Promise.resolve();
    await Promise.resolve();
    expect(chat().receptionist.status).toBe('processing');
  });

  it('pauses, goes on and says an answer again without asking the server twice', async () => {
    vi.mocked(api.sendMessage).mockResolvedValue(turn('Javob'));
    await chat().send('Savol');
    await vi.waitFor(() => expect(chat().receptionist.status).toBe('speaking'));
    chat().pauseSpeaking();
    expect(chat().receptionist).toMatchObject({ status: 'paused', audible: false });
    chat().resumeSpeaking();
    expect(resumeSpeech).toHaveBeenCalled();
    expect(chat().receptionist.status).toBe('speaking');
    end();
    await vi.waitFor(() => expect(chat().receptionist.status).toBe('idle'));
    chat().replay(chat().entries.at(-1)!.id);
    await vi.waitFor(() => expect(playSpeech).toHaveBeenCalledTimes(2));
    expect(api.fetchSpeech).toHaveBeenCalledTimes(1);
  });

  it('tells a blocked sound from a failed voice', async () => {
    vi.mocked(playSpeech).mockRejectedValueOnce(new SoundBlockedError());
    vi.mocked(api.sendMessage).mockResolvedValue(turn('Javob'));
    await chat().send('Savol');
    await vi.waitFor(() => expect(chat().voiceProblem).toBe('sound-blocked'));
    chat().replay(chat().entries.at(-1)!.id);
    expect(unlockSound).toHaveBeenCalled();
    await vi.waitFor(() => expect(chat().receptionist.status).toBe('speaking'));
    expect(chat().voiceProblem).toBeNull();
  });

  it('says that a message did not arrive, with a sentence fetched before', async () => {
    expect(api.fetchNotice).toHaveBeenCalledExactlyOnceWith('not-sent', 'uz');
    vi.mocked(api.sendMessage).mockRejectedValueOnce(new api.ApiError('NETWORK'));
    await chat().send('Savol');
    await vi.waitFor(() => expect(chat().receptionist.status).toBe('speaking'));
    expect(api.fetchNotice).toHaveBeenCalledTimes(1);
    end();
    await vi.waitFor(() => expect(chat().receptionist.status).toBe('idle'));
  });

  it('gives everything back when the visitor leaves', () => {
    chat().leave();
    expect(releaseSound).toHaveBeenCalled();
    expect(chat().receptionist.status).toBe('idle');
  });
});
