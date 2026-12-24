import { t, type MessageKey } from '../../i18n/messages';
import { useExperienceStore } from '../../state/experience-store';

const KEYBOARD: { keys: string[]; text: MessageKey }[] = [
  { keys: ['W', 'A', 'S', 'D'], text: 'keysWalk' },
  { keys: ['mouse'], text: 'keysLook' },
  { keys: ['E'], text: 'keysUse' },
  { keys: ['Shift'], text: 'keysRun' },
  { keys: ['Esc'], text: 'keysRelease' },
];
const TOUCH: MessageKey[] = ['touchWalk', 'touchLook', 'touchUse'];

export function ControlsHelp() {
  const locale = useExperienceStore((s) => s.locale);
  const touch = useExperienceStore((s) => s.touch);
  if (touch) {
    return (
      <ul className="space-y-1 text-sm text-on-surface-muted">
        {TOUCH.map((key) => (
          <li key={key}>{t(locale, key)}</li>
        ))}
      </ul>
    );
  }
  return (
    <dl className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2 text-sm">
      {KEYBOARD.map(({ keys, text }) => (
        <div key={text} className="contents">
          <dt className="flex gap-1">
            {keys.map((key) => (
              <kbd
                key={key}
                className="rounded-[0.3rem] border border-white/20 bg-surface-2 px-1.5 py-0.5 font-sans text-xs"
              >
                {key === 'mouse' ? t(locale, 'mouse') : key}
              </kbd>
            ))}
          </dt>
          <dd className="text-on-surface-muted">{t(locale, text)}</dd>
        </div>
      ))}
    </dl>
  );
}
