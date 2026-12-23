import { useState } from 'react';
import { getScene } from '@itla/scene-config';
import { t } from '../../i18n/messages';
import { useExperienceStore } from '../../state/experience-store';

/**
 * Where am I, where can I go. Lists every exit and viewpoint of the scene as buttons: this is the keyboard and
 * screen-reader path that the 3D navigation must always keep (docs/UX_FLOWS.md §6).
 */
export function PlacesPanel() {
  const locale = useExperienceStore((s) => s.locale);
  const sceneId = useExperienceStore((s) => s.sceneId);
  const qualityTier = useExperienceStore((s) => s.qualityTier);
  const goTo = useExperienceStore((s) => s.goTo);
  const takeExit = useExperienceStore((s) => s.takeExit);
  const [open, setOpen] = useState(() => window.innerWidth >= 640);

  const scene = getScene(sceneId);
  const mobile = qualityTier === 'mobile';

  return (
    <aside className="absolute top-4 left-4 max-h-[calc(100%-2rem)] w-72 max-w-[calc(100%-9rem)] overflow-y-auto rounded-panel bg-surface-1/90 p-4 shadow-lg">
      <h1>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="flex min-h-11 w-full items-center justify-between gap-3 text-left text-lg font-semibold"
        >
          <span aria-live="polite">{scene.title[locale]}</span>
          <span aria-hidden="true">{open ? '−' : '+'}</span>
        </button>
      </h1>
      {open && (
        <div className="mt-2 space-y-4">
          <nav aria-label={t(locale, 'exits')}>
            <h2 className="mb-2 text-sm font-semibold">{t(locale, 'exits')}</h2>
            <ul className="flex flex-wrap gap-2">
              {scene.exits.map((exit) => (
                <li key={exit.id}>
                  <button
                    type="button"
                    onClick={() => takeExit(exit.id)}
                    className="min-h-11 rounded-control bg-brand-600 px-3 text-sm text-white hover:bg-brand-700"
                  >
                    {getScene(exit.toScene).title[locale]}
                  </button>
                </li>
              ))}
            </ul>
          </nav>
          {scene.viewpoints.length > 0 && (
            <nav aria-label={t(locale, 'viewpoints')}>
              <h2 className="mb-2 text-sm font-semibold">{t(locale, 'viewpoints')}</h2>
              <ul className="flex flex-wrap gap-2">
                {scene.viewpoints.map((viewpoint) => (
                  <li key={viewpoint.entryPointId}>
                    <button
                      type="button"
                      onClick={() => goTo({ sceneId, entryPointId: viewpoint.entryPointId })}
                      className="min-h-11 rounded-control border border-on-surface-muted/40 px-3 text-sm hover:bg-surface-2"
                    >
                      {viewpoint.title[locale]}
                    </button>
                  </li>
                ))}
              </ul>
            </nav>
          )}
          {scene.viewpoints.some((v) => v.interior === 'unseen') && (
            <p className="text-sm text-on-surface-muted">{t(locale, 'unseenRooms')}</p>
          )}
          <p className="text-sm text-on-surface-muted">{t(locale, mobile ? 'howToTouch' : 'howToDesktop')}</p>
          <p className="text-sm text-on-surface-muted">{t(locale, 'provisional')}</p>
        </div>
      )}
    </aside>
  );
}
