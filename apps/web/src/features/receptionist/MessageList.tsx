import { useEffect, useRef } from 'react';
import { SPOKEN_NOTICES } from '@itla/shared-types';
import { t, type MessageKey } from '../../i18n/messages';
import { useExperienceStore } from '../../state/experience-store';
import { SECONDARY } from '../experience/controls';
import { IconButton, Notice } from './controls';
import { useReceptionistStore, type Entry } from './receptionist-store';
import { TurnActions } from './TurnActions';

const FIRST_QUESTIONS: MessageKey[] = ['ask1', 'ask2', 'ask3', 'ask4', 'ask5', 'ask6'];

function Answer({ entry }: { entry: Entry }) {
  const locale = useExperienceStore((s) => s.locale);
  const canSpeak = useReceptionistStore((s) => s.config?.voice.output === true);
  const replay = useReceptionistStore((s) => s.replay);
  const turn = entry.turn!;
  const spoken = turn.actions.find((a) => a.type === 'SPEAK')?.locale;
  const titles = [...new Set(turn.sources.map((source) => source.title).filter(Boolean))];
  return (
    <div className="space-y-2">
      <div className="flex items-end gap-1">
        <p
          lang={spoken}
          className="min-w-0 flex-1 rounded-panel rounded-tl-none bg-surface-2 px-4 py-3 text-sm whitespace-pre-line"
        >
          {entry.text}
        </p>
        {canSpeak && (
          <IconButton label={t(locale, 'replay')} icon="repeat" onClick={() => replay(entry.id)} />
        )}
      </div>
      {(turn.grounding === 'unknown' || turn.grounding === 'partial') && (
        <p className="text-xs text-amber-200">{t(locale, 'unconfirmed')}</p>
      )}
      {titles.length > 0 && (
        <p className="text-xs text-on-surface-muted">
          {t(locale, 'source')}: {titles.join(', ')}
        </p>
      )}
      <div className="flex flex-col items-start gap-2 empty:hidden">
        <TurnActions turn={turn} />
      </div>
    </div>
  );
}

function Question({ entry }: { entry: Entry }) {
  const locale = useExperienceStore((s) => s.locale);
  const retry = useReceptionistStore((s) => s.retry);
  return (
    <div className="flex flex-col items-end gap-2 pl-10">
      <p className="rounded-panel rounded-tr-none bg-brand-600 px-4 py-3 text-sm whitespace-pre-line text-white [overflow-wrap:anywhere]">
        {entry.text}
      </p>
      {entry.failed && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-end gap-2 text-sm text-on-surface-muted"
        >
          {SPOKEN_NOTICES[entry.failed][locale]}
          <button type="button" className={SECONDARY} onClick={() => retry(entry.id)}>
            {t(locale, 'retry')}
          </button>
        </div>
      )}
    </div>
  );
}

export function MessageList() {
  const locale = useExperienceStore((s) => s.locale);
  const entries = useReceptionistStore((s) => s.entries);
  const processing = useReceptionistStore((s) => s.receptionist.status === 'processing');
  const send = useReceptionistStore((s) => s.send);
  const list = useRef<HTMLDivElement>(null);

  // Shows the end of the conversation, but never less than the beginning of the latest message. Cards arrive later than
  // the text, so the place is kept until the visitor scrolls.
  useEffect(() => {
    const box = list.current!;
    let follow = true;
    const align = () => {
      const latest = box.querySelector<HTMLElement>('[data-latest]');
      if (follow && latest) {
        box.scrollTop += latest.getBoundingClientRect().top - box.getBoundingClientRect().top - 16;
      }
    };
    const release = () => {
      follow = false;
    };
    const observer = new ResizeObserver(align);
    [...box.children].forEach((child) => observer.observe(child));
    const inputs = ['wheel', 'touchmove', 'keydown', 'pointerdown'] as const;
    inputs.forEach((type) => box.addEventListener(type, release, { passive: true }));
    return () => {
      observer.disconnect();
      inputs.forEach((type) => box.removeEventListener(type, release));
    };
  }, [entries.length, processing]);

  const last = entries.at(-1);
  const isFirst = entries.length === 1;
  const suggestions = isFirst
    ? FIRST_QUESTIONS.map((key) => t(locale, key))
    : (last?.from === 'receptionist' && last.turn?.suggestions) || [];

  return (
    <div
      ref={list}
      className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 [scrollbar-width:thin]"
    >
      <div role="log" aria-label={t(locale, 'chatLog')} className="space-y-4">
        {entries.map((entry) => (
          <div key={entry.id} data-latest={entry === last || undefined}>
            {entry.from === 'visitor' ? <Question entry={entry} /> : <Answer entry={entry} />}
          </div>
        ))}
      </div>
      {processing && <Notice>{t(locale, 'statusProcessing')}…</Notice>}
      {suggestions.length > 0 && !processing && (
        <ul aria-label={t(locale, 'suggestions')} className="flex flex-wrap gap-2">
          {suggestions.map((text) => (
            <li key={text}>
              <button type="button" className={`${SECONDARY} py-2 text-left`} onClick={() => void send(text)}>
                {text}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
