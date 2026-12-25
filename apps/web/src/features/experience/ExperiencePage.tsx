import { useEffect, useMemo, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { NeutralToneMapping } from 'three';
import { Link } from 'react-router';
import { ACADEMY_MODULES, getScene } from '@itla/scene-config';
import { t } from '../../i18n/messages';
import { useExperienceStore } from '../../state/experience-store';
import { useTourContent } from '../../state/tour-content';
import { AcademyLighting } from '../../three/academy/AcademyLighting';
import { AcademyModel } from '../../three/academy/AcademyModel';
import { requestModules, retryFailedModules, useAssetStore } from '../../three/assets/asset-store';
import { GuideDriver } from '../../three/guide/GuideDriver';
import { VisitorInteraction } from '../../three/interaction/VisitorInteraction';
import { PanelViewShift } from '../../three/receptionist/PanelViewShift';
import { ReceptionistFigure } from '../../three/receptionist/ReceptionistFigure';
import { AdaptiveResolution } from '../../three/performance/AdaptiveResolution';
import { Receptionist } from '../receptionist/Receptionist';
import { connectNarrator, useIsLed } from '../tour/narrator';
import { BottomPanel } from './BottomPanel';
import { SECONDARY } from './controls';
import { DisplayErrorScreen, ErrorScreen, SceneErrorBoundary } from './ErrorScreen';
import { Joystick } from './Joystick';
import { LanguageSwitch } from './LanguageSwitch';
import { RoomDirectory } from './RoomDirectory';
import { RoomPanel } from './RoomPanel';
import { useExperienceKeys } from './use-experience-keys';
import { isWebGLSupported } from './webgl-support';
import { WelcomeScreen } from './WelcomeScreen';

/** Loading state of the active scene. Once it is complete, the rest of the building follows in the background. */
function useSceneModules() {
  const sceneId = useExperienceStore((s) => s.sceneId);
  const tier = useExperienceStore((s) => s.qualityTier);
  const modules = useAssetStore((s) => s.modules);
  const needed = getScene(sceneId).modules;
  const states = needed.map((id) => modules[id]);
  const complete = states.every((state) => state?.status === 'ready');
  const failed = states.some((state) => state?.status === 'error');

  useEffect(() => {
    requestModules(complete ? ACADEMY_MODULES : needed, tier);
  }, [complete, needed, tier]);

  const total = states.reduce((sum, state) => sum + (state?.totalBytes ?? 0), 0);
  const loaded = states.reduce((sum, state) => sum + (state?.loadedBytes ?? 0), 0);
  return { needed, complete, failed, progress: total > 0 ? Math.min(1, loaded / total) : 0 };
}

function AcademyView({ onDisplayLost }: { onDisplayLost: () => void }) {
  const locale = useExperienceStore((s) => s.locale);
  const sceneId = useExperienceStore((s) => s.sceneId);
  const started = useExperienceStore((s) => s.started);
  const touch = useExperienceStore((s) => s.touch);
  const travel = useExperienceStore((s) => s.travel);
  const tier = useExperienceStore((s) => s.qualityTier);
  const [locked, setLocked] = useState(false);
  const { needed, complete, failed, progress } = useSceneModules();
  const isLed = useIsLed();
  const scene = getScene(sceneId);
  const mobile = tier === 'mobile';
  const active = started && complete;
  useExperienceKeys(active);

  useEffect(() => {
    const onChange = () => setLocked(document.pointerLockElement !== null);
    document.addEventListener('pointerlockchange', onChange);
    return () => {
      document.removeEventListener('pointerlockchange', onChange);
      if (document.pointerLockElement) document.exitPointerLock();
    };
  }, []);

  // Only the first values count: the camera belongs to WalkControls afterwards.
  const camera = useMemo(() => ({ fov: 60, near: 0.05, far: 300 }), []);

  return (
    <>
      <Canvas
        className="cursor-grab touch-none active:cursor-grabbing"
        frameloop="demand"
        dpr={mobile ? [1, 1.5] : [1, 2]}
        gl={{ toneMapping: NeutralToneMapping, powerPreference: 'high-performance' }}
        camera={camera}
        role="img"
        aria-label={scene.title[locale]}
        onCreated={({ gl }) => gl.domElement.addEventListener('webglcontextlost', onDisplayLost)}
      >
        <AcademyLighting kind={scene.kind} />
        <AcademyModel visible={needed} />
        <GuideDriver active={active} />
        <ReceptionistFigure />
        <PanelViewShift />
        <VisitorInteraction active={active} />
        <AdaptiveResolution targetFps={mobile ? 28 : 45} minDpr={0.75} />
      </Canvas>

      {started && complete && travel.style === 'cut' && (
        <div
          key={travel.id}
          className="pointer-events-none absolute inset-0 animate-[fade-out_350ms_ease-out_forwards] bg-surface-0 motion-reduce:hidden"
        />
      )}
      {locked && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-1/2 size-1.5 -translate-1/2 rounded-full bg-white/80 ring-1 ring-black/40"
        />
      )}
      {!started && !failed && <WelcomeScreen ready={complete} progress={progress} />}
      {started && !complete && !failed && (
        <div
          role="status"
          className="absolute inset-0 grid place-items-center bg-surface-0/80 text-on-surface-muted"
        >
          {t(locale, 'loadingRoom')} {Math.round(progress * 100)}%
        </div>
      )}
      {active && (
        <>
          <BottomPanel />
          {touch && !isLed && <Joystick />}
          <RoomPanel />
        </>
      )}
      {failed && <ErrorScreen message="loadError" action="retry" onAction={() => retryFailedModules(tier)} />}
    </>
  );
}

/** Interactive academy: welcome screen, free walk and guided tour through the reconstructed building. */
export default function ExperiencePage() {
  const locale = useExperienceStore((s) => s.locale);
  const started = useExperienceStore((s) => s.started);
  const reset = useExperienceStore((s) => s.reset);
  const [displayLost, setDisplayLost] = useState(false);
  const webGL = isWebGLSupported();
  useEffect(() => reset, [reset]);
  const loadTour = useTourContent((s) => s.load);
  useEffect(() => {
    void loadTour().then((tour) => {
      if (tour) useExperienceStore.getState().setDefaultLocale(tour.defaultLocale);
    });
  }, [loadTour]);
  useEffect(connectNarrator, []);
  // Screen readers and hyphenation follow the language of the page.
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  return (
    <div className="relative h-full overflow-hidden">
      {!webGL ? (
        <RoomDirectory />
      ) : displayLost ? (
        <DisplayErrorScreen />
      ) : (
        <SceneErrorBoundary>
          <AcademyView onDisplayLost={() => setDisplayLost(true)} />
        </SceneErrorBoundary>
      )}
      <div className="absolute top-4 right-4 flex gap-2">
        {/* On a phone there is no room next to the room panel; the switch is inside the panel then. */}
        <div className={`rounded-control bg-surface-1/90 ${started ? 'max-sm:hidden' : ''}`}>
          <LanguageSwitch />
        </div>
        <Link to="/" className={`${SECONDARY} bg-surface-1/90`}>
          {t(locale, 'exit')}
        </Link>
      </div>
      {/* Without a 3D view the conversation is still there, only the walking buttons are left out. */}
      {(started || !webGL || displayLost) && <Receptionist />}
    </div>
  );
}
