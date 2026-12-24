import { describe, expect, it } from 'vitest';
import { encodeWav, loudnessOf, SAMPLE_RATE } from './wav';

describe('WAV encoder', () => {
  it('writes 16 kHz mono PCM and limits loud samples', async () => {
    const view = new DataView(await encodeWav(new Float32Array([0, 1, -1, 2])).arrayBuffer());
    const ascii = (at: number) => String.fromCharCode(...new Uint8Array(view.buffer, at, 4));
    expect([ascii(0), ascii(8), ascii(36)]).toEqual(['RIFF', 'WAVE', 'data']);
    expect([view.getUint16(20, true), view.getUint16(22, true), view.getUint32(24, true)]).toEqual([
      1,
      1,
      SAMPLE_RATE,
    ]);
    expect(view.getUint32(4, true)).toBe(view.byteLength - 8);
    expect([0, 1, 2, 3].map((i) => view.getInt16(44 + i * 2, true))).toEqual([0, 32767, -32768, 32767]);
  });
});

describe('loudness', () => {
  it('is 0 for silence and stays within 0 and 1', () => {
    expect(loudnessOf(new Uint8Array(8).fill(128))).toBe(0);
    expect(loudnessOf(new Uint8Array([0, 255, 0, 255]))).toBe(1);
  });
});
