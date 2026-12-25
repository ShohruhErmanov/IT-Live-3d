import { describe, expect, it } from 'vitest';
import { mouthShapeOf, SILENT_MOUTH } from './mouth-shape';

const HZ = 48_000 / 1024;
/** Spectrum with peaks at the given frequencies. */
const sound = (...peaks: [hz: number, level: number][]) => {
  const spectrum = new Uint8Array(512);
  for (const [hz, level] of peaks) {
    const center = Math.round(hz / HZ);
    for (let i = -6; i <= 6; i += 1) spectrum[center + i] = level * (1 - Math.abs(i) / 8);
  }
  return spectrum;
};

describe('mouth shape', () => {
  it('stays closed in silence', () => {
    expect(mouthShapeOf(new Uint8Array(512), HZ, 0.5)).toEqual(SILENT_MOUTH);
    expect(mouthShapeOf(sound([500, 200]), HZ, 0)).toEqual(SILENT_MOUTH);
  });

  it('tells wide, round and hissing sounds apart', () => {
    const i = mouthShapeOf(sound([350, 220], [2400, 200]), HZ, 0.8);
    const u = mouthShapeOf(sound([350, 230], [800, 180]), HZ, 0.8);
    const s = mouthShapeOf(sound([5500, 200], [7000, 200]), HZ, 0.8);
    expect(i.wide).toBeGreaterThan(0.3);
    expect(i.round).toBe(0);
    expect(u.round).toBeGreaterThan(0.3);
    expect(u.wide).toBe(0);
    expect(s.hiss).toBeGreaterThan(0.5);
    expect(s.open).toBeLessThan(0.3);
  });

  it('opens further the louder it is and never beyond the limit', () => {
    const vowel = sound([700, 220], [1700, 120]);
    expect(mouthShapeOf(vowel, HZ, 0.9).open).toBeGreaterThan(mouthShapeOf(vowel, HZ, 0.3).open);
    for (const value of Object.values(mouthShapeOf(vowel, HZ, 5))) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(1);
    }
  });
});
