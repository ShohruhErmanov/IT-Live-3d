import { describe, expect, it } from 'vitest';
import { FrameRateWatch } from './frame-rate-watch';

const feed = (watch: FrameRateWatch, time: number, count: number) =>
  Array.from({ length: count }, () => watch.isTooSlow(time)).filter(Boolean).length;

describe('frame rate watch', () => {
  it('reports a slow device once per window', () => {
    expect(feed(new FrameRateWatch(45), 1 / 25, 100)).toBe(2);
  });

  it('is content with a fast device and with single slow frames', () => {
    const watch = new FrameRateWatch(45);
    const times = Array.from({ length: 90 }, (_, i) => (i % 9 === 0 ? 0.1 : 1 / 60));
    expect(times.some((time) => watch.isTooSlow(time))).toBe(false);
  });

  it('does not count idle pauses as slow frames', () => {
    const watch = new FrameRateWatch(45);
    for (let i = 0; i < 20; i++) {
      expect(feed(watch, 1 / 25, 20)).toBe(0);
      expect(watch.isTooSlow(3)).toBe(false);
    }
  });
});
