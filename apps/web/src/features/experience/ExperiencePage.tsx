import { Canvas } from '@react-three/fiber';
import { Link } from 'react-router';
import { getScene } from '@itla/scene-config';
import { t } from '../../i18n/messages';
import { useExperienceStore } from '../../state/experience-store';
import { getEntryPoint } from '../../three/navigation/scene-graph';
import { BlockoutScene } from './BlockoutScene';

/**
 * Phase 01 experience shell: renders the active scene's provisional blockout and exposes registry exits as accessible
 * buttons (keyboard/screen-reader path that the final 3D navigation must keep — docs/UX_FLOWS.md §6).
 */
export default function ExperiencePage() {
  const locale = useExperienceStore((s) => s.locale);
  const location = useExperienceStore((s) => s.location);
  const qualityTier = useExperienceStore((s) => s.qualityTier);
  const takeExit = useExperienceStore((s) => s.takeExit);

  const scene = getScene(location.sceneId);
  const entry = getEntryPoint(location);

  return (
    <div className="relative h-full">
      <Canvas
        dpr={qualityTier === 'mobile' ? [1, 1.5] : [1, 2]}
        camera={{ fov: scene.camera.fovDeg, near: scene.camera.near, far: scene.camera.far }}
        aria-label={scene.title[locale]}
      >
        <BlockoutScene scene={scene} entry={entry} />
      </Canvas>

      <aside className="absolute top-4 left-4 max-w-sm space-y-3 rounded-panel bg-surface-1/90 p-4 shadow-lg">
        <h1 className="text-xl font-semibold">{scene.title[locale]}</h1>
        <p className="text-sm text-on-surface-muted">{t(locale, 'provisional')}</p>
        <nav aria-label={t(locale, 'exits')}>
          <h2 className="mb-2 text-sm font-semibold uppercase">{t(locale, 'exits')}</h2>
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
        <Link to="/" className="inline-block min-h-11 py-2 text-sm underline">
          {t(locale, 'backHome')}
        </Link>
      </aside>
    </div>
  );
}
