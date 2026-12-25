import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { MathUtils, PerspectiveCamera } from 'three';
import { useReceptionistStore } from '../../features/receptionist/receptionist-store';
import { useExperienceStore } from '../../state/experience-store';
import { panelShift, type TourCard } from './panel-shift';

/**
 * Moves the picture into the part of the screen that the conversation leaves free, so that the receptionist can be seen
 * while talking to her. Only the projection moves: the visitor stays where they are.
 */
export function PanelViewShift() {
  const chat = useReceptionistStore((s) => s.open);
  const card = useExperienceStore((s): TourCard => {
    if (!s.tour || s.tour.status === 'paused') return null;
    return s.tour.status === 'at-stop' ? 'stop' : 'way';
  });
  const { width, height } = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const shift = useRef({ x: 0, y: 0 });
  useEffect(() => invalidate(), [chat, card, width, height, invalidate]);

  useFrame(({ camera }, dt) => {
    if (!(camera instanceof PerspectiveCamera)) return;
    const target = panelShift(width, height, { chat, card });
    const now = shift.current;
    const step = Math.min(dt, 0.05);
    now.x = MathUtils.damp(now.x, target.x, 7, step);
    now.y = MathUtils.damp(now.y, target.y, 7, step);
    const moving = Math.abs(target.x - now.x) > 0.5 || Math.abs(target.y - now.y) > 0.5;
    if (!moving) Object.assign(now, target);
    if (now.x === 0 && now.y === 0) {
      if (camera.view?.enabled) camera.clearViewOffset();
    } else if (moving || !camera.view?.enabled || camera.view.fullWidth !== width) {
      camera.setViewOffset(width, height, now.x, now.y, width, height);
    }
    if (moving) invalidate();
  });
  return null;
}
