import { useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { AcademyModule } from '@itla/scene-config';
import { useAssetStore, type LoadedModule } from '../assets/asset-store';
import { forgetDoors, swingDoors } from './door-motion';

function ModuleMesh({ module, visible }: { module: LoadedModule; visible: boolean }) {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const scene = useThree((s) => s.scene);
  const invalidate = useThree((s) => s.invalidate);

  // Prepares shaders while the module is still hidden, so that entering a room does not stop the picture.
  useEffect(() => {
    invalidate();
    gl.compileAsync(module.model, camera, scene).catch((error: unknown) => {
      console.warn('Shaders could not be prepared in advance', error);
    });
  }, [camera, gl, invalidate, module, scene]);

  useFrame((state, frameTime) => {
    if (!visible) forgetDoors(module.doors);
    else if (swingDoors(module.doors, Math.min(frameTime, 0.05))) state.invalidate();
  });
  useEffect(() => () => forgetDoors(module.doors), [module]);

  return <primitive object={module.model} visible={visible} />;
}

interface Props {
  /** Modules that can be seen from the active scene. */
  visible: readonly AcademyModule[];
}

/** The academy building. All modules share one origin, so they need no placement. */
export function AcademyModel({ visible }: Props) {
  const modules = useAssetStore((s) => s.modules);
  return Object.entries(modules).map(
    ([id, { loaded }]) =>
      loaded && <ModuleMesh key={id} module={loaded} visible={visible.includes(id as AcademyModule)} />,
  );
}
