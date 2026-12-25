import { useEffect, useRef, type ReactNode } from 'react';

const PATHS = {
  close: 'm5 5 10 10M15 5 5 15',
  send: 'M3.5 10h12m-5-5.5 5.5 5.5-5.5 5.5',
  microphone:
    'M10 2.5a2.5 2.5 0 0 1 2.5 2.5v5a2.5 2.5 0 0 1-5 0V5A2.5 2.5 0 0 1 10 2.5ZM4.5 9.5a5.5 5.5 0 0 0 11 0M10 15v2.5',
  stop: 'M5.5 5.5h9v9h-9z',
  soundOn: 'M3 8v4h3l4 3.5v-11L6 8H3Zm10-.5a3.5 3.5 0 0 1 0 5m2-7.5a7 7 0 0 1 0 10',
  soundOff: 'M3 8v4h3l4 3.5v-11L6 8H3Zm10 0 4 4m0-4-4 4',
  pause: 'M7 4.5v11M13 4.5v11',
  play: 'm6.5 4 9 6-9 6z',
  repeat: 'M4 10a6 6 0 1 0 2-4.5M4 3.5v3.5h3.5',
  previous: 'M14.5 4.5 7 10l7.5 5.5zM5 4.5v11',
  next: 'M5.5 4.5 13 10l-7.5 5.5zM15 4.5v11',
  text: 'M4 5.5h12M4 10h12M4 14.5h7',
  chat: 'M3.5 4.5h13v9H9L5.5 16.5v-3h-2z',
} as const;

export function Icon({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      className="size-5 shrink-0 fill-none stroke-current stroke-[1.75]"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}

interface IconButtonProps {
  label: string;
  icon: keyof typeof PATHS;
  onClick?: () => void;
  type?: 'button' | 'submit';
  pressed?: boolean;
  disabled?: boolean;
  className?: string;
}

export function IconButton({
  label,
  icon,
  type = 'button',
  pressed,
  className = '',
  ...rest
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      className={`grid size-11 shrink-0 place-items-center rounded-control transition-colors duration-(--duration-fast) hover:bg-surface-2 disabled:opacity-40 ${className}`}
      {...rest}
    >
      <Icon name={icon} />
    </button>
  );
}

const BARS = [0.55, 1, 0.75, 0.9, 0.6];

/** Shows a real sound level, of the microphone or of the voice that is playing. */
export function LevelMeter({ level }: { level: () => number }) {
  const bars = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let frame = requestAnimationFrame(function draw() {
      const value = level();
      [...(bars.current?.children ?? [])].forEach((bar, i) => {
        (bar as HTMLElement).style.transform = `scaleY(${0.15 + 0.85 * value * BARS[i]!})`;
      });
      frame = requestAnimationFrame(draw);
    });
    return () => cancelAnimationFrame(frame);
  }, [level]);
  return (
    <span ref={bars} aria-hidden="true" className="flex h-5 items-center gap-0.5">
      {BARS.map((_, i) => (
        <span key={i} className="h-full w-0.75 rounded-full bg-accent-500" />
      ))}
    </span>
  );
}

export function Notice({ children, role = 'status' }: { children: ReactNode; role?: 'status' | 'alert' }) {
  return (
    <p role={role} className="text-sm text-on-surface-muted">
      {children}
    </p>
  );
}
