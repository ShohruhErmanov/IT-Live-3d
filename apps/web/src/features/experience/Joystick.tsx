import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { t } from '../../i18n/messages';
import { useExperienceStore } from '../../state/experience-store';
import { joystickToInput, setWalkInput } from '../../three/navigation/walk-input';

/** Distance the knob can move from the middle, in pixels. */
const RANGE = 44;

/** Walking joystick for touch screens. The rest of the picture turns the view, also at the same time. */
export function Joystick() {
  const locale = useExperienceStore((s) => s.locale);
  const pointer = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  useEffect(() => () => setWalkInput(0, 0), []);

  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerId !== pointer.current) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - rect.left - rect.width / 2;
    const y = event.clientY - rect.top - rect.height / 2;
    const limit = Math.min(1, RANGE / Math.max(1, Math.hypot(x, y)));
    setKnob({ x: x * limit, y: y * limit });
    const { forward, side } = joystickToInput((x * limit) / RANGE, (y * limit) / RANGE);
    setWalkInput(forward, side);
  };
  const release = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerId !== pointer.current) return;
    pointer.current = null;
    setKnob({ x: 0, y: 0 });
    setWalkInput(0, 0);
  };

  return (
    <div
      role="group"
      aria-label={t(locale, 'joystick')}
      onPointerDown={(event) => {
        if (pointer.current !== null) return;
        pointer.current = event.pointerId;
        event.currentTarget.setPointerCapture(event.pointerId);
        move(event);
      }}
      onPointerMove={move}
      onPointerUp={release}
      onPointerCancel={release}
      onContextMenu={(event) => event.preventDefault()}
      className="absolute bottom-6 left-6 grid size-32 touch-none place-items-center rounded-full border border-white/20 bg-surface-1/60 select-none"
    >
      <div
        className="size-14 rounded-full border border-white/30 bg-surface-2 shadow-lg"
        style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
      />
    </div>
  );
}
