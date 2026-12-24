export const SAMPLE_RATE = 16_000;

/** Mono samples (−1 … 1) as the 16-bit WAV file the API accepts. */
export function encodeWav(samples: Float32Array): Blob {
  const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const text = (at: number, value: string) => {
    for (let i = 0; i < value.length; i += 1) view.setUint8(at + i, value.charCodeAt(i));
  };
  text(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((sample, i) => {
    const value = Math.max(-1, Math.min(1, sample));
    view.setInt16(44 + i * 2, Math.round(value * (value < 0 ? 0x8000 : 0x7fff)), true);
  });
  return new Blob([view], { type: 'audio/wav' });
}

/** Loudness of a time-domain signal from an AnalyserNode, scaled so that normal speech is about 0.5. */
export function loudnessOf(signal: Uint8Array): number {
  if (signal.length === 0) return 0;
  const sum = signal.reduce((total, value) => total + ((value - 128) / 128) ** 2, 0);
  return Math.min(1, Math.sqrt(sum / signal.length) * 4);
}
