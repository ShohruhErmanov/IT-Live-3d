import type { Locale, SpeechTiming } from '@itla/shared-types';
import { mouthShapeOf, SILENT_MOUTH, type MouthShape } from './mouth-shape';
import { mouthTrack, shapeAt, type MouthTrack } from './mouth-track';
import { loudnessOf } from './wav';

/*
 * The only place that makes the receptionist audible, for the conversation and for the tour. There is one voice at a time: whatever
 * begins to play ends what was played before, and what was stopped while it was still being prepared never begins.
 */

/** A finished piece of speech as the server sends it. */
export interface Sound {
  audio: ArrayBuffer;
  timing: SpeechTiming | null;
  locale: Locale;
}

/** The browser wants a click before it plays anything; no failure of the voice. */
export class SoundBlockedError extends Error {
  constructor() {
    super('The browser blocks the sound');
    this.name = 'SoundBlockedError';
  }
}

const RESUME_MS = 1500;

interface Output {
  context: AudioContext;
  analyser: AnalyserNode;
  volume: GainNode;
  signal: Uint8Array<ArrayBuffer>;
  spectrum: Uint8Array<ArrayBuffer>;
}

interface Playback {
  buffer: AudioBuffer;
  mouth: MouthTrack | null;
  /** null while it is paused. */
  source: AudioBufferSourceNode | null;
  /** Time of the audio clock at which the first sample was heard, or would have been. */
  startedAt: number;
  /** Seconds already played when it was paused. */
  position: number;
  finish: (heardToTheEnd: boolean) => void;
}

let output: Output | null = null;
let playing: Playback | null = null;
let muted = false;
/** Counts orders to play or to be silent; an order that is no longer the last one is void. */
let orders = 0;

function open(): Output {
  if (!output) {
    const context = new AudioContext();
    const analyser = context.createAnalyser();
    analyser.fftSize = 1024;
    // The mouth has to follow syllables; the default smooths them away.
    analyser.smoothingTimeConstant = 0.4;
    // Behind the analyser: with the sound muted the figure still speaks, in step with the subtitle.
    const volume = context.createGain();
    volume.gain.value = muted ? 0 : 1;
    analyser.connect(volume).connect(context.destination);
    output = {
      context,
      analyser,
      volume,
      signal: new Uint8Array(analyser.fftSize),
      spectrum: new Uint8Array(analyser.frequencyBinCount),
    };
  }
  return output;
}

/** Has to be called from a click once; browsers do not let a page make sound on its own. */
export function unlockSound(): void {
  const { context } = open();
  if (context.state === 'suspended') void context.resume().catch(() => undefined);
}

export function setMuted(value: boolean): void {
  muted = value;
  if (output) output.volume.gain.value = muted ? 0 : 1;
}

/**
 * Plays a spoken text. `onStart` runs when the sound really begins. Resolves with true when it was heard to its end and with false
 * when it was stopped or replaced, also if that happened before it began.
 */
export async function playSpeech(sound: Sound, onStart: () => void): Promise<boolean> {
  stopSpeech();
  const mine = orders;
  const { context } = open();
  // A page in the background or a phone call can have paused the sound output. Where the browser wants a click first,
  // the promise stays open forever, so it must not be waited for without a limit.
  if (context.state !== 'running') {
    await Promise.race([context.resume(), new Promise((resolve) => setTimeout(resolve, RESUME_MS))]);
    if (mine !== orders) return false;
    if ((context.state as AudioContextState) !== 'running') throw new SoundBlockedError();
  }
  // Decoding empties the data, and the same sentence may be said again.
  const buffer = await context.decodeAudioData(sound.audio.slice(0));
  if (mine !== orders) return false;
  return new Promise<boolean>((resolve) => {
    const mouth = sound.timing && mouthTrack(sound.timing, sound.locale);
    playing = { buffer, mouth, source: null, startedAt: 0, position: 0, finish: resolve };
    start(playing);
    onStart();
  });
}

function start(playback: Playback): void {
  const { context, analyser } = open();
  const source = context.createBufferSource();
  source.buffer = playback.buffer;
  source.connect(analyser);
  source.addEventListener('ended', () => {
    source.disconnect();
    // A pause also ends a source, but not the playback.
    if (playback.source !== source) return;
    playback.source = null;
    if (playing === playback) playing = null;
    playback.finish(true);
  });
  playback.source = source;
  playback.startedAt = context.currentTime - playback.position;
  source.start(0, playback.position);
}

function halt(playback: Playback): void {
  const { source } = playback;
  playback.source = null;
  source?.stop();
}

export function stopSpeech(): void {
  orders += 1;
  if (!playing) return;
  const stopped = playing;
  playing = null;
  halt(stopped);
  stopped.finish(false);
}

/** False = nothing is played at the moment. */
export function pauseSpeech(): boolean {
  if (!playing?.source || !output) return false;
  playing.position = Math.min(output.context.currentTime - playing.startedAt, playing.buffer.duration);
  halt(playing);
  return true;
}

/** Goes on exactly where `pauseSpeech` stopped. False = there is nothing to go on with. */
export function resumeSpeech(): boolean {
  if (!playing || playing.source) return false;
  start(playing);
  return true;
}

/** Gives the sound output back to the system; the next click opens it again. */
export function releaseSound(): void {
  stopSpeech();
  void output?.context.close().catch(() => undefined);
  output = null;
}

/** 0–1; moves the mouth of the figure and the speaking indicator. 0 while nothing is played. */
export function speechLoudness(): number {
  if (!playing?.source || !output) return 0;
  output.analyser.getByteTimeDomainData(output.signal);
  return loudnessOf(output.signal);
}

/** Milliseconds of the sentence that is heard now. The sound needs a moment from the page to the loudspeaker. */
export function speechPosition(): number {
  if (!playing?.source || !output) return 0;
  const { currentTime, outputLatency } = output.context;
  return Math.max(0, currentTime - playing.startedAt - (outputLatency || 0)) * 1000;
}

/** The damped mouth of the figure follows a little late, so it is told a little early what comes. */
const AHEAD_MS = 40;

/** Shape of the mouth for this moment: from the times of the letters where they are known, otherwise from the sound itself. */
export function speechMouthShape(): MouthShape {
  const loudness = speechLoudness();
  if (!output || !playing || loudness === 0) return SILENT_MOUTH;
  if (playing.mouth?.length) return shapeAt(playing.mouth, speechPosition() + AHEAD_MS, loudness);
  output.analyser.getByteFrequencyData(output.spectrum);
  return mouthShapeOf(output.spectrum, output.context.sampleRate / output.analyser.fftSize, loudness);
}
