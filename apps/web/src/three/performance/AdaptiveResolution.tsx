import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { FrameRateWatch } from './frame-rate-watch';

interface Props {
  /** Lowest acceptable frame rate. */
  targetFps: number;
  minDpr: number;
}

/** Lowers the resolution step by step when the device cannot keep up. It never goes back up: that would flicker. */
export function AdaptiveResolution({ targetFps, minDpr }: Props) {
  const dpr = useThree((s) => s.viewport.dpr);
  const setDpr = useThree((s) => s.setDpr);
  const watch = useRef<FrameRateWatch>(null);
  useEffect(() => {
    watch.current = new FrameRateWatch(targetFps);
  }, [targetFps]);

  useFrame((_, frameTime) => {
    if (watch.current?.isTooSlow(frameTime) && dpr > minDpr) setDpr(Math.max(minDpr, dpr * 0.8));
  });
  return null;
}
