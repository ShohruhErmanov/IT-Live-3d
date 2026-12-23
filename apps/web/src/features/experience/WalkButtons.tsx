import { useEffect } from 'react';
import { t, type MessageKey } from '../../i18n/messages';
import { useExperienceStore } from '../../state/experience-store';
import { setButtonForward } from '../../three/navigation/walk-input';

const DIRECTIONS: { key: MessageKey; value: number; symbol: string }[] = [
  { key: 'walkForward', value: 1, symbol: '↑' },
  { key: 'walkBack', value: -1, symbol: '↓' },
];

/** Hold-to-walk buttons for touch screens; swiping the picture turns the view. */
export function WalkButtons() {
  const locale = useExperienceStore((s) => s.locale);
  useEffect(() => () => setButtonForward(0), []);

  return (
    <div className="absolute right-4 bottom-6 flex flex-col gap-3">
      {DIRECTIONS.map(({ key, value, symbol }) => (
        <button
          key={key}
          type="button"
          aria-label={t(locale, key)}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            setButtonForward(value);
          }}
          onPointerUp={() => setButtonForward(0)}
          onPointerCancel={() => setButtonForward(0)}
          onContextMenu={(event) => event.preventDefault()}
          className="size-14 touch-none rounded-full bg-surface-1/90 text-2xl shadow-lg select-none active:bg-brand-600"
        >
          {symbol}
        </button>
      ))}
    </div>
  );
}
