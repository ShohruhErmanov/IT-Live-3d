import { describe, expect, it } from 'vitest';
import type { Locale } from '@itla/shared-types';
import { SILENT_MOUTH, type MouthShape } from './mouth-shape';
import { mouthTrack, shapeAt } from './mouth-track';

/** Every letter takes 100 ms, a space is a pause. */
const speak = (text: string, locale: Locale = 'uz') => {
  const letters = [...text];
  const track = mouthTrack(
    { letters, starts: letters.map((_, i) => i * 100), ends: letters.map((_, i) => (i + 1) * 100) },
    locale,
  );
  return (letter: number, loudness = 0.6) => shapeAt(track, letter * 100 + 50, loudness);
};
const strongest = (mouth: MouthShape) => Object.entries(mouth).sort(([, a], [, b]) => b - a)[0]![0];
const shapes = (text: string, locale?: Locale) => {
  const at = speak(text, locale);
  return [...text].map((_, i) => strongest(at(i)));
};

describe('mouth from the times of the letters', () => {
  it('gives Uzbek vowels and lips their own positions', () => {
    expect(shapes('amufise')).toEqual(['open', 'closed', 'narrow', 'bite', 'wide', 'hiss', 'half']);
  });

  it('tells o‘ from o, in every spelling of the apostrophe', () => {
    for (const mark of ['‘', "'", 'ʻ', '`']) {
      const at = speak(`o${mark}`);
      expect(strongest(at(0))).toBe('round');
      // One sound of two letters, not two sounds.
      expect(strongest(at(1))).toBe('round');
    }
    expect(strongest(speak('o')(0))).toBe('open');
  });

  it('treats sh and ch as one sound', () => {
    const at = speak('sh');
    const [s, h] = [at(0), at(1)];
    expect(h.hiss).toBeGreaterThan(0.2);
    expect(s.narrow).toBeCloseTo(h.narrow);
  });

  it('reads Russian, and English words in an Uzbek sentence', () => {
    expect(shapes('мафу', 'ru')).toEqual(['closed', 'open', 'bite', 'narrow']);
    expect(strongest(speak('ы', 'uz')(0))).toBe('wide');
    expect(strongest(speak('th', 'en')(1))).toBe('half');
  });

  it('closes the mouth in a pause, whatever the times say', () => {
    expect(speak('a')(0, 0)).toEqual(SILENT_MOUTH);
    expect(speak('a  a')(1.4)).toEqual(SILENT_MOUTH);
  });

  it('closes the lips fully also in quiet speech, and never leaves the limits', () => {
    const at = speak('abamapava');
    expect(at(1, 0.05).closed).toBeCloseTo(1);
    for (let ms = 0; ms < 900; ms += 7)
      for (const value of Object.values(at(ms / 100, 1))) {
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThanOrEqual(1);
      }
  });

  it('moves without jumps', () => {
    const at = speak('assalomu alaykum');
    for (let ms = 0; ms < 1600; ms += 8) {
      const [now, next] = [at(ms / 100), at((ms + 8) / 100)];
      for (const key of Object.keys(now) as (keyof MouthShape)[])
        expect(Math.abs(now[key] - next[key])).toBeLessThan(0.25);
    }
  });
});
