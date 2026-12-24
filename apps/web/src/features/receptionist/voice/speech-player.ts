import { loudnessOf } from './wav';

let output: { context: AudioContext; analyser: AnalyserNode; signal: Uint8Array<ArrayBuffer> } | null = null;
let playing: AudioBufferSourceNode | null = null;

function open() {
  if (!output) {
    const context = new AudioContext();
    const analyser = context.createAnalyser();
    analyser.fftSize = 512;
    analyser.connect(context.destination);
    output = { context, analyser, signal: new Uint8Array(analyser.fftSize) };
  }
  return output;
}

/** Has to be called from a click once; browsers do not let a page make sound on its own. */
export function unlockSound(): void {
  const { context } = open();
  if (context.state === 'suspended') void context.resume();
}

/** Plays a spoken answer. Resolves when it ends or is stopped. */
export async function playSpeech(data: ArrayBuffer): Promise<void> {
  const { context, analyser } = open();
  const audio = await context.decodeAudioData(data);
  stopSpeech();
  const source = context.createBufferSource();
  source.buffer = audio;
  source.connect(analyser);
  playing = source;
  await new Promise<void>((resolve) => {
    source.addEventListener('ended', () => resolve());
    source.start();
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
