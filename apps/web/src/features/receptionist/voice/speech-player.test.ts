import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  pauseSpeech,
  playSpeech,
  releaseSound,
  resumeSpeech,
  SoundBlockedError,
  speechMouthShape,
  speechPosition,
  stopSpeech,
  type Sound,
} from './speech-player';

/** Audio output of a browser with a clock that only the test moves. */
class FakeSource extends EventTarget {
  buffer: unknown;
  offset = -1;
  stopped = false;
  connect = vi.fn();
  disconnect = vi.fn();
  start(_: number, offset: number) {
    this.offset = offset;
    sources.push(this);
  }
  stop() {
    this.stopped = true;
    // Browsers report a stop as an end, a moment later.
    queueMicrotask(() => this.end());
  }
  end() {
    this.dispatchEvent(new Event('ended'));
  }
}
let sources: FakeSource[];
let decode: () => Promise<unknown>;
let context: FakeContext;
class FakeContext {
  state = 'running';
  currentTime = 10;
  outputLatency = 0;
  sampleRate = 48_000;
  destination = {};
  resume = vi.fn(() => Promise.resolve());
  close = vi.fn(() => Promise.resolve());
  constructor() {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    context = this;
  }
  createAnalyser = () => ({
    fftSize: 1024,
    frequencyBinCount: 512,
    connect: (next: unknown) => next,
    getByteTimeDomainData: (data: Uint8Array) => data.forEach((_, i) => (data[i] = i % 2 ? 160 : 96)),
    getByteFrequencyData: (data: Uint8Array) => data.fill(0),
  });
  createGain = () => ({ gain: { value: 1 }, connect: vi.fn() });
  createBufferSource = () => new FakeSource();
  decodeAudioData = () => decode();
}

const sound = (timing: Sound['timing'] = null): Sound => ({
  audio: new ArrayBuffer(4),
  timing,
  locale: 'uz',
});
const playing = () => sources.filter((s) => !s.stopped);

beforeEach(() => {
  sources = [];
  decode = () => Promise.resolve({ duration: 5 });
  vi.stubGlobal('AudioContext', FakeContext);
});
afterEach(() => {
  releaseSound();
  vi.unstubAllGlobals();
});

describe('one voice', () => {
  it('tells the beginning and whether it was heard to its end', async () => {
    const onStart = vi.fn();
    const heard = playSpeech(sound(), onStart);
    expect(onStart).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(onStart).toHaveBeenCalledOnce());
    sources[0]!.end();
    await expect(heard).resolves.toBe(true);
  });

  it('never starts what was stopped while it was still being prepared', async () => {
    let ready!: (buffer: unknown) => void;
    decode = () => new Promise((resolve) => (ready = resolve));
    const onStart = vi.fn();
    const heard = playSpeech(sound(), onStart);
    stopSpeech();
    ready({ duration: 5 });
    await expect(heard).resolves.toBe(false);
    expect(onStart).not.toHaveBeenCalled();
    expect(sources).toHaveLength(0);
  });

  it('ends the old sentence when a new one begins, so that two are never heard', async () => {
    const first = playSpeech(sound(), vi.fn());
    await vi.waitFor(() => expect(sources).toHaveLength(1));
    void playSpeech(sound(), vi.fn());
    await expect(first).resolves.toBe(false);
    await vi.waitFor(() => expect(sources).toHaveLength(2));
    expect(playing()).toHaveLength(1);
  });

  it('plays only the last of two that are prepared at the same time', async () => {
    const ready: ((buffer: unknown) => void)[] = [];
    decode = () => new Promise((resolve) => ready.push(resolve));
    const first = playSpeech(sound(), vi.fn());
    void playSpeech(sound(), vi.fn());
    ready.reverse().forEach((done) => done({ duration: 5 }));
    await expect(first).resolves.toBe(false);
    await vi.waitFor(() => expect(sources).toHaveLength(1));
  });

  it('goes on after a pause where it stopped, and a pause is not its end', async () => {
    const ended = vi.fn();
    void playSpeech(sound(), vi.fn()).then(ended);
    await vi.waitFor(() => expect(sources).toHaveLength(1));
    context.currentTime += 2;
    expect(pauseSpeech()).toBe(true);
    expect(pauseSpeech()).toBe(false);
    await Promise.resolve();
    expect(ended).not.toHaveBeenCalled();
    context.currentTime += 60;
    expect(speechPosition()).toBe(0);
    expect(resumeSpeech()).toBe(true);
    expect(sources[1]!.offset).toBe(2);
    expect(speechPosition()).toBe(2000);
    sources[1]!.end();
    await vi.waitFor(() => expect(ended).toHaveBeenCalledWith(true));
    expect(resumeSpeech()).toBe(false);
  });

  it('says that the browser blocks the sound instead of waiting forever', async () => {
    vi.useFakeTimers();
    const blocked = playSpeech(sound(), vi.fn());
    releaseSound();
    await blocked.catch(() => undefined);
    vi.stubGlobal(
      'AudioContext',
      class extends FakeContext {
        override state = 'suspended';
        override resume = vi.fn(() => new Promise<void>(() => undefined));
      },
    );
    const waiting = expect(playSpeech(sound(), vi.fn())).rejects.toBeInstanceOf(SoundBlockedError);
    await vi.advanceTimersByTimeAsync(2000);
    await waiting;
    vi.useRealTimers();
  });

  it('gives the sound output back', async () => {
    const heard = playSpeech(sound(), vi.fn());
    await vi.waitFor(() => expect(sources).toHaveLength(1));
    releaseSound();
    await expect(heard).resolves.toBe(false);
    expect(context.close).toHaveBeenCalledOnce();
  });
});

describe('mouth', () => {
  it('follows the times of the letters, as late as the loudspeaker is', async () => {
    void playSpeech(sound({ letters: ['a', 'm'], starts: [0, 500], ends: [500, 1000] }), vi.fn());
    expect(speechMouthShape().open).toBe(0);
    await vi.waitFor(() => expect(sources).toHaveLength(1));
    context.currentTime += 0.25;
    expect(speechMouthShape().open).toBeGreaterThan(0.5);
    context.currentTime += 0.5;
    expect(speechMouthShape().closed).toBeGreaterThan(0.9);
    context.outputLatency = 0.5;
    expect(speechMouthShape().closed).toBe(0);
    stopSpeech();
    expect(speechMouthShape().open).toBe(0);
  });
});
