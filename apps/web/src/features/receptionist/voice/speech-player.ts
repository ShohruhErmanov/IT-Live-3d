import { mouthShapeOf, SILENT_MOUTH, type MouthShape } from './mouth-shape';
import { loudnessOf } from './wav';

const RESUME_MS = 1500;

interface Output {
  context: AudioContext;
  analyser: AnalyserNode;
  signal: Uint8Array<ArrayBuffer>;
  spectrum: Uint8Array<ArrayBuffer>;
}

let output: Output | null = null;
let playing: AudioBufferSourceNode | null = null;
let volume: GainNode | null = null;
let muted = false;

function open() {
  if (!output) {
    const context = new AudioContext();
    const analyser = context.createAnalyser();
    analyser.fftSize = 1024;
    // The mouth has to follow syllables; the default smooths them away.
    analyser.smoothingTimeConstant = 0.4;
    // Behind the analyser: with the sound muted the figure still speaks, in step with the subtitle.
    volume = context.createGain();
    volume.gain.value = muted ? 0 : 1;
    analyser.connect(volume).connect(context.destination);
    output = {
      context,
      analyser,
      signal: new Uint8Array(analyser.fftSize),
      spectrum: new Uint8Array(analyser.frequencyBinCount),
    };
  }
  return output;
}

/** Has to be called from a click once; browsers do not let a page make sound on its own. */
export function unlockSound(): void {
  const { context } = open();
  if (context.state === 'suspended') void context.resume();
}

export function setMuted(value: boolean): void {
  muted = value;
  if (volume) volume.gain.value = muted ? 0 : 1;
}

/** Plays a spoken answer. `onStart` runs when the sound really begins; resolves when it ends or is stopped. */
export async function playSpeech(data: ArrayBuffer, onStart: () => void): Promise<void> {
  const { context, analyser } = open();
  // A page in the background or a phone call can have paused the sound output. Where the browser wants a click first,
  // the promise stays open forever, so it must not be waited for without a limit.
  if (context.state !== 'running') {
    await Promise.race([context.resume(), new Promise((resolve) => setTimeout(resolve, RESUME_MS))]);
    if ((context.state as AudioContextState) !== 'running') throw new Error('The browser blocks the sound');
  }
  const audio = await context.decodeAudioData(data);
  stopSpeech();
  const source = context.createBufferSource();
  source.buffer = audio;
  source.connect(analyser);
  playing = source;
  await new Promise<void>((resolve) => {
    source.addEventListener('ended', () => resolve());
    source.start();
    onStart();
  });
  if (playing === source) playing = null;
}

export function stopSpeech(): void {
  playing?.stop();
  playing = null;
}

/** 0–1; moves the mouth of the figure and the speaking indicator. 0 while nothing is played. */
export function speechLoudness(): number {
  if (!playing || !output) return 0;
  output.analyser.getByteTimeDomainData(output.signal);
  return loudnessOf(output.signal);
}

/** Shape of the mouth for the sound that is heard at this moment. */
export function speechMouthShape(): MouthShape {
  const loudness = speechLoudness();
  if (!output || loudness === 0) return SILENT_MOUTH;
  output.analyser.getByteFrequencyData(output.spectrum);
  return mouthShapeOf(output.spectrum, output.context.sampleRate / output.analyser.fftSize, loudness);
}
