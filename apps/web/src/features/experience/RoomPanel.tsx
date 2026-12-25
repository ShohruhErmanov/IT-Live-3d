import { useRef, useState } from 'react';
import { ROOM_REGISTRY, getScene } from '@itla/scene-config';
import { t } from '../../i18n/messages';
import { useExperienceStore } from '../../state/experience-store';
import { hasExplanation, roomTexts, useTourContent } from '../../state/tour-content';
import { IconButton } from '../receptionist/controls';
import { useReceptionistStore } from '../receptionist/receptionist-store';
import { ControlsHelp } from './ControlsHelp';
import { PANEL, PRIMARY } from './controls';
import { LanguageSwitch } from './LanguageSwitch';
import { objectLabel } from './object-label';

const ROW =
  'flex min-h-11 w-full items-center rounded-control px-3 py-2 text-left text-sm hover:bg-surface-2';

/**
 * Where am I, where can I go, what is here. The same places and objects as in the picture, as plain buttons: this is
 * the keyboard and screen-reader path that the 3D navigation must always keep (docs/UX_FLOWS.md §6).
 */
export function RoomPanel() {
  const locale = useExperienceStore((s) => s.locale);
  const sceneId = useExperienceStore((s) => s.sceneId);
  const goTo = useExperienceStore((s) => s.goTo);
  const activateObject = useExperienceStore((s) => s.activateObject);
  const hasTour = useExperienceStore((s) => s.tour !== null && !s.tour.single);
  const data = useTourContent((s) => s.data);
  const { startTour, explainRoom } = useExperienceStore.getState();
  const { startSound } = useReceptionistStore.getState();
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);

  const scene = getScene(sceneId);
  const objects = scene.interactiveObjects.filter((object) => object.interaction);
  // The list would cover what was chosen, so it closes; the keyboard focus goes back to its button.
  const choose = (action: () => void) => () => {
    action();
    setOpen(false);
    toggle.current?.focus();
  };

  return (
    <aside
      className={`${PANEL} absolute top-4 left-4 flex max-h-[calc(100%-2rem)] w-72 max-w-[calc(100%-8.5rem)] flex-col`}
    >
      <h1>
        <button
          ref={toggle}
          type="button"
          aria-expanded={open}
          title={t(locale, 'showPanel')}
          onClick={() => setOpen(!open)}
          className="flex min-h-12 w-full items-center justify-between gap-3 px-4 text-left font-semibold"
        >
          <span aria-live="polite">{scene.title[locale]}</span>
          <svg
            aria-hidden="true"
            viewBox="0 0 20 20"
            className={`size-4 shrink-0 fill-none stroke-current stroke-2 transition-transform duration-(--duration-fast) ${open ? 'rotate-180' : ''}`}
          >
            <path d="m5 7.5 5 5 5-5" />
          </svg>
        </button>
      </h1>
      {open && (
        <div className="space-y-4 overflow-y-auto border-t border-white/10 p-2 pb-4">
          <nav aria-label={t(locale, 'rooms')}>
            {!hasTour && (
              <button
                type="button"
                className={`${PRIMARY} mt-1 w-full`}
                onClick={choose(() => {
                  startSound();
                  startTour();
                })}
              >
                {t(locale, 'startFullTour')}
              </button>
            )}
            <h2 className="px-3 py-2 text-sm font-semibold">{t(locale, 'rooms')}</h2>
            <ul>
              {ROOM_REGISTRY.map((room) => {
                const here = room.sceneId === sceneId && room.interior === 'modelled';
                return (
                  <li key={room.id} className="flex items-center">
                    <button
                      type="button"
                      aria-current={here ? 'location' : undefined}
                      onClick={choose(() => goTo({ sceneId: room.sceneId, entryPointId: room.entryPointId }))}
                      className={`${ROW} justify-between gap-2 aria-[current]:bg-surface-2`}
                    >
                      {roomTexts(room.id, data).name[locale]}
                      {here && (
                        <span className="text-xs text-on-surface-muted">{t(locale, 'youAreHere')}</span>
                      )}
                    </button>
                    {hasExplanation(room.id) && (
                      <IconButton
                        label={`${t(locale, 'explainRoom')}: ${roomTexts(room.id, data).name[locale]}`}
                        icon="chat"
                        onClick={choose(() => {
                          startSound();
                          explainRoom(room.id);
                        })}
                      />
                    )}
                  </li>
                );
              })}
            </ul>
          </nav>
          {objects.length > 0 && (
            <section aria-label={t(locale, 'objects')}>
              <h2 className="px-3 py-2 text-sm font-semibold">{t(locale, 'objects')}</h2>
              <ul>
                {objects.map((object) => (
                  <li key={object.id}>
                    <button type="button" className={ROW} onClick={choose(() => activateObject(object.id))}>
                      {objectLabel(sceneId, object, locale)}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section className="px-3">
            <h2 className="py-2 text-sm font-semibold">{t(locale, 'controls')}</h2>
            <ControlsHelp />
          </section>
          <div className="px-3 sm:hidden">
            <LanguageSwitch />
          </div>
          <p className="px-3 text-xs text-on-surface-muted">{t(locale, 'provisional')}</p>
        </div>
      )}
    </aside>
  );
}
