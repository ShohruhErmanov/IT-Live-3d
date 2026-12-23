import { useCallback, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { NeutralToneMapping } from 'three';
import { Link } from 'react-router';
import { getScene, type AcademyModule } from '@itla/scene-config';
import { t } from '../../i18n/messages';
import { useExperienceStore } from '../../state/experience-store';
import { AcademyLighting } from '../../three/academy/AcademyLighting';
import { AcademyModel } from '../../three/academy/AcademyModel';
import { WalkControls } from '../../three/navigation/WalkControls';
import { PlacesPanel } from './PlacesPanel';
import { WalkButtons } from './WalkButtons';

/**
 * Walk through the reconstructed academy. The active scene decides which modules are visible; its neighbours are loaded
 * in the background once everything needed right now is on screen.
 */
export default function ExperiencePage() {
  const locale = useExperienceStore((s) => s.locale);
  const sceneId = useExperienceStore((s) => s.sceneId);
  const location = useExperienceStore((s) => s.location);
  const visit = useExperienceStore((s) => s.visit);
  const qualityTier = useExperienceStore((s) => s.qualityTier);
  const enterScene = useExperienceStore((s) => s.enterScene);

  const [ready, setReady] = useState<readonly AcademyModule[]>([]);
  const markReady = useCallback((id: AcademyModule) => {
    setReady((current) => (current.includes(id) ? current : [...current, id]));
  }, []);

  const scene = getScene(sceneId);
  const loaded = scene.modules.filter((id) => ready.includes(id)).length;
  const complete = loaded === scene.modules.length;
  const neighbours = complete ? scene.loading.prefetch.flatMap((id) => getScene(id).modules) : [];
  const mounted = [...new Set([...ready, ...scene.modules, ...neighbours])];
  const mobile = qualityTier === 'mobile';

  return (
    <div className="relative h-full overflow-hidden">
      <Canvas
        className="cursor-grab touch-none active:cursor-grabbing"
        frameloop="demand"
        dpr={mobile ? [1, 1.5] : [1, 2]}
        gl={{ toneMapping: NeutralToneMapping }}
        camera={{ fov: scene.camera.fovDeg, near: scene.camera.near, far: scene.camera.far }}
        role="img"
        aria-label={scene.title[locale]}
      >
        <AcademyLighting kind={scene.kind} />
        <AcademyModel mounted={mounted} visible={scene.modules} onReady={markReady} />
        <WalkControls location={location} visit={visit} onSceneEntered={enterScene} />
      </Canvas>

      {complete ? (
        <div
          key={visit}
          className="pointer-events-none absolute inset-0 animate-[fade-out_350ms_ease-out_forwards] bg-surface-0 motion-reduce:hidden"
        />
      ) : (
        <div
          role="status"
          className="absolute inset-0 grid place-items-center bg-surface-0/85 text-on-surface-muted"
        >
          {t(locale, 'loading')} {loaded}/{scene.modules.length}
        </div>
      )}

      <PlacesPanel />
      {mobile && <WalkButtons />}

      <Link
        to="/"
        className="absolute top-4 right-4 inline-flex min-h-11 items-center rounded-control bg-surface-1/90 px-4 text-sm hover:bg-surface-2"
      >
        {t(locale, 'backHome')}
      </Link>
    </div>
  );
}
