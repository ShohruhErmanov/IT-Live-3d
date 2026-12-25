import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GUIDED_TOUR } from '@itla/scene-config';
import type { PublicTour, RoomId } from '@itla/shared-types';
import { useExperienceStore } from '../../state/experience-store';
import { useTourContent } from '../../state/tour-content';
import { guide } from '../../three/guide/guide';
import { visitor } from '../../three/navigation/visitor';
import * as api from '../receptionist/api';
import { connectToExperience, useReceptionistStore } from '../receptionist/receptionist-store';
import { playSpeech, SoundBlockedError, stopSpeech } from '../receptionist/voice/speech-player';
import { connectNarrator, subtitleTime, useNarrator } from './narrator';

vi.mock('../receptionist/api', async (original) => ({
  ...(await original<typeof api>()),
  fetchTourSpeech: vi.fn(),
}));
vi.mock('../receptionist/voice/speech-player', () => ({
  playSpeech: vi.fn(),
  stopSpeech: vi.fn(),
  releaseSound: vi.fn(),
  unlockSound: vi.fn(),
  setMuted: vi.fn(),
  SoundBlockedError: class extends Error {},
  speechLoudness: () => 0,
}));

const narrator = useNarrator.getState;
const tour = useExperienceStore.getState;
const chat = useReceptionistStore.getState;
const partsOf = (id: RoomId) => GUIDED_TOUR.find((s) => s.roomId === id)!.parts;
const content = (over: Partial<PublicTour> = {}): PublicTour => ({
  version: 'v1',
  voice: true,
  speech: 'auto',
  subtitles: true,
  defaultLocale: 'uz',
  locales: ['uz', 'ru', 'en'],
  rooms: [],
  stops: GUIDED_TOUR.map(({ roomId, parts }) => ({ roomId, parts: parts.map((p) => p.text), guideAt: null })),
  ...over,
});
const arrive = () => {
  const { travel, enterScene } = tour();
  const [x, y, z] = travel.to.position;
  Object.assign(visitor, { x, y: y + 1.6, z });
  enterScene(travel.to.sceneId);
  tour().arrive(travel.id);
  tour().guideArrived();
};
const SOUND = { audio: new ArrayBuffer(4), timing: null, locale: 'uz' } as const;
/** The sound that is playing now. */
let end: (heard?: boolean) => void;
let disconnect: () => void;
const settle = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('document', { pointerLockElement: null, hidden: false });
  Object.assign(visitor, { x: -5.6, y: 1.1, z: 22 });
  tour().reset();
  useTourContent.setState({ data: content() });
  useReceptionistStore.setState({ soundOn: true, open: false, connection: 'ready' });
  vi.mocked(api.fetchTourSpeech).mockResolvedValue(SOUND);
  vi.mocked(playSpeech).mockImplementation((_, onStart) => {
    onStart();
    return new Promise((resolve) => (end = (heard = true) => resolve(heard)));
  });
  const ends = [connectToExperience(), connectNarrator()];
  disconnect = () => ends.forEach((stop) => stop());
  tour().start('free');
});
afterEach(() => {
  disconnect();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('explanation of a room', () => {
  it('goes sentence by sentence: voice, subtitle and pointing belong together', async () => {
    tour().explainRoom('claude-room');
    await settle();
    // Fetched on the way, but not a word before both are there.
    expect(api.fetchTourSpeech).toHaveBeenCalledWith('claude-room', 0, 'uz', 'v1');
    expect(playSpeech).not.toHaveBeenCalled();
    arrive();
    await settle();
    expect(narrator()).toMatchObject({ part: 0, status: 'playing' });
    expect(chat().receptionist).toMatchObject({ status: 'speaking', gesture: 'explaining', audible: true });
    expect(guide.pointAt).toBeNull();
    end();
    await settle();
    expect(narrator()).toMatchObject({ part: 1, status: 'playing' });
    expect(chat().receptionist.gesture).toBe('pointing');
    expect(guide.pointAt).toHaveLength(3);
    end();
    await settle();
    end();
    await settle();
    expect(narrator().status).toBe('finished');
    expect(chat().receptionist.status).toBe('guiding');
    expect(guide.pointAt).toBeNull();
    expect(playSpeech).toHaveBeenCalledTimes(3);
  });

  it('is read as text for a fitting time without a voice', async () => {
    useTourContent.setState({ data: null });
    tour().explainRoom('hall');
    arrive();
    await settle();
    expect(chat().receptionist).toMatchObject({ status: 'explaining', audible: false });
    const [first] = partsOf('hall');
    await vi.advanceTimersByTimeAsync(subtitleTime(first!.text.uz) - 10);
    expect(narrator().part).toBe(0);
    await vi.advanceTimersByTimeAsync(20);
    expect(narrator().part).toBe(1);
    expect(api.fetchTourSpeech).not.toHaveBeenCalled();
  });

  it('goes on as text when the voice fails or does not come in time', async () => {
    vi.mocked(api.fetchTourSpeech).mockRejectedValue(new api.ApiError('UPSTREAM_UNAVAILABLE'));
    tour().explainRoom('hall');
    arrive();
    await settle();
    expect(narrator()).toMatchObject({ voiceFailed: true, status: 'playing', part: 0 });

    vi.mocked(api.fetchTourSpeech).mockReturnValue(new Promise(() => undefined));
    narrator().repeat();
    await settle();
    expect(narrator()).toMatchObject({ voiceFailed: false, status: 'loading' });
    await vi.advanceTimersByTimeAsync(7100);
    expect(narrator()).toMatchObject({ voiceFailed: true, status: 'playing' });
  });

  it('says a sentence again after a pause and never two at once', async () => {
    tour().explainRoom('claude-room');
    arrive();
    await settle();
    end();
    await settle();
    const interrupted = end;
    narrator().pause();
    expect(stopSpeech).toHaveBeenCalled();
    expect(chat().receptionist).toMatchObject({ status: 'paused', audible: false });
    interrupted();
    await settle();
    expect(narrator()).toMatchObject({ part: 1, status: 'paused' });
    narrator().resume();
    await settle();
    expect(narrator()).toMatchObject({ part: 1, status: 'playing' });
    expect(playSpeech).toHaveBeenCalledTimes(3);
  });

  it('shows that the voice is being made, but not for a breath between two sentences', async () => {
    let deliver!: (sound: typeof SOUND) => void;
    vi.mocked(api.fetchTourSpeech).mockReturnValue(new Promise((resolve) => (deliver = resolve)));
    tour().explainRoom('claude-room');
    arrive();
    await vi.advanceTimersByTimeAsync(200);
    expect(chat().receptionist.status).toBe('guiding');
    await vi.advanceTimersByTimeAsync(100);
    expect(chat().receptionist).toMatchObject({ status: 'preparing', audible: false });
    deliver(SOUND);
    await settle();
    expect(chat().receptionist).toMatchObject({ status: 'speaking', aboutRoom: true });
  });

  it('leaves no pause behind when the visitor goes on', async () => {
    tour().explainRoom('claude-room');
    arrive();
    await settle();
    narrator().pause();
    tour().endTour();
    expect(chat().receptionist.status).toBe('idle');
  });

  it('tells a blocked sound from a missing voice', async () => {
    vi.mocked(playSpeech).mockRejectedValueOnce(new SoundBlockedError());
    tour().explainRoom('hall');
    arrive();
    await settle();
    expect(narrator()).toMatchObject({ voiceFailed: true, soundBlocked: true, status: 'playing' });
    narrator().repeat();
    await settle();
    expect(narrator()).toMatchObject({ voiceFailed: false, soundBlocked: false });
    expect(chat().receptionist.audible).toBe(true);
  });

  it('changes the language in the middle of a sentence', async () => {
    tour().explainRoom('hall');
    arrive();
    await settle();
    tour().setLocale('ru');
    await settle();
    expect(api.fetchTourSpeech).toHaveBeenCalledWith('hall', 0, 'ru', 'v1');
    expect(narrator()).toMatchObject({ part: 0, status: 'playing' });
    tour().setLocale('uz');
  });

  it('tries the voice again in another language after it failed in one', async () => {
    vi.mocked(playSpeech).mockRejectedValueOnce(new Error('Unable to decode audio data'));
    tour().start('guided');
    arrive();
    await settle();
    expect(narrator()).toMatchObject({ status: 'playing', voiceFailed: true });
    tour().setLocale('en');
    await settle();
    expect(narrator()).toMatchObject({ status: 'playing', part: 0, voiceFailed: false });
    expect(playSpeech).toHaveBeenCalledTimes(2);
    tour().setLocale('uz');
  });

  it('switches between voice and text only at once', async () => {
    tour().explainRoom('hall');
    arrive();
    await settle();
    chat().toggleSound();
    await settle();
    expect(narrator().status).toBe('playing');
    expect(chat().receptionist).toMatchObject({ status: 'explaining', audible: false });
    chat().toggleSound();
    await settle();
    expect(chat().receptionist).toMatchObject({ status: 'speaking', audible: true });
  });
});

describe('questions during the tour', () => {
  it('interrupt the explanation, which goes on after the conversation is closed', async () => {
    tour().explainRoom('claude-room');
    arrive();
    await settle();
    chat().show();
    expect(narrator()).toMatchObject({ status: 'paused', pausedBy: 'question', part: 0 });
    chat().hide();
    await settle();
    expect(narrator()).toMatchObject({ status: 'playing', part: 0 });
  });

  it('do not end a pause that the visitor has made', async () => {
    tour().explainRoom('claude-room');
    arrive();
    await settle();
    narrator().pause();
    chat().show();
    chat().hide();
    await settle();
    expect(narrator().status).toBe('paused');
  });

  it('come first when both arrive in the middle of an answer', async () => {
    tour().explainRoom('claude-room');
    useReceptionistStore.setState({
      open: true,
      receptionist: {
        status: 'speaking',
        guiding: true,
        gesture: 'talking',
        audible: true,
        aboutRoom: false,
      },
    });
    arrive();
    await settle();
    expect(narrator()).toMatchObject({ status: 'paused', part: 0 });
    expect(chat().receptionist.status).toBe('speaking');
    expect(playSpeech).not.toHaveBeenCalled();
  });
});

describe('the whole tour', () => {
  const begin = async () => {
    tour().startTour();
    arrive();
    await settle();
  };

  it('greets at the beginning and falls silent when the visitor goes on', async () => {
    await begin();
    expect(chat().receptionist.gesture).toBe('greeting');
    tour().nextStop();
    expect(narrator()).toMatchObject({ status: 'silent', roomId: null });
    expect(chat().receptionist.status).toBe('guiding');
  });

  it('goes on by itself after a pause for questions', async () => {
    await begin();
    narrator().skip();
    expect(narrator()).toMatchObject({ status: 'finished', autoIn: 8 });
    await vi.advanceTimersByTimeAsync(7000);
    expect(tour().tour).toMatchObject({ index: 0, status: 'at-stop' });
    await vi.advanceTimersByTimeAsync(1100);
    expect(tour().tour).toMatchObject({ index: 1, status: 'moving' });
  });

  it('does not go on by itself when the academy does not want that', async () => {
    useTourContent.setState({ data: content({ speech: 'wait' }) });
    await begin();
    narrator().skip();
    expect(narrator()).toMatchObject({ status: 'finished', autoIn: null });
  });

  it('waits for a visitor who looks around, asks something or wants to stay', async () => {
    await begin();
    narrator().skip();
    visitor.x += 1;
    await vi.advanceTimersByTimeAsync(20_000);
    expect(tour().tour).toMatchObject({ index: 0, status: 'at-stop' });
    narrator().skip();
    chat().show();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(tour().tour?.index).toBe(0);
  });

  it('can be paused and continued with the same sentence', async () => {
    await begin();
    tour().pauseTour();
    expect(narrator().status).toBe('paused');
    tour().resumeTour();
    await settle();
    expect(narrator()).toMatchObject({ status: 'playing', part: 0 });
  });

  it('uses the texts and the order of the academy', async () => {
    const text = { uz: 'Yangi matn', ru: 'Новый текст', en: 'New text' };
    const stops: PublicTour['stops'] = [
      { roomId: 'kitchen', parts: [text], guideAt: { x: -0.6, z: 1.3 } },
      { roomId: 'hall', parts: [text], guideAt: null },
    ];
    useTourContent.setState({ data: content({ stops, version: 'v2' }) });
    await begin();
    expect(tour().tour?.order).toEqual(['kitchen', 'hall']);
    expect(narrator().parts.map((p) => p.text.uz)).toEqual(['Yangi matn']);
    expect(api.fetchTourSpeech).toHaveBeenCalledWith('kitchen', 0, 'uz', 'v2');
  });
});
