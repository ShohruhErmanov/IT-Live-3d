import { Suspense, useEffect, useMemo } from 'react';
import { useLoader } from '@react-three/fiber';
import { Mesh, TextureLoader, type MeshStandardMaterial } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { AcademyModule } from '@itla/scene-config';
import { lightmapUrl, moduleUrl } from '../assets/modules';
import { applyLightmap, isBaked, prepareLightmap } from './lightmap';

interface ModuleProps {
  id: AcademyModule;
  visible: boolean;
  onReady: (id: AcademyModule) => void;
}

function ModuleMesh({ id, visible, onReady }: ModuleProps) {
  const gltf = useLoader(GLTFLoader, moduleUrl(id));
  const lightMap = useLoader(TextureLoader, lightmapUrl(id));

  const model = useMemo(() => {
    prepareLightmap(lightMap);
    gltf.scene.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      object.matrixAutoUpdate = false;
      const material = object.material as MeshStandardMaterial;
      if (isBaked(material)) {
        // Meshes with several materials are loaded as a group that carries the extras.
        const extras = { ...object.parent?.userData, ...object.userData };
        applyLightmap(material, lightMap, extras.itla_light_scale as number);
      }
      // Thin panes need no separate back pass; drawing them once halves their cost.
      if (material.transparent) material.forceSinglePass = true;
    });
    return gltf.scene;
  }, [gltf, lightMap]);

  useEffect(() => onReady(id), [id, onReady]);

  return <primitive object={model} visible={visible} />;
}

interface Props {
  /** Modules that should be in memory. */
  mounted: readonly AcademyModule[];
  /** Modules that can be seen from the active scene. */
  visible: readonly AcademyModule[];
  onReady: (id: AcademyModule) => void;
}

/** The academy building. All modules share one origin, so they need no placement. */
export function AcademyModel({ mounted, visible, onReady }: Props) {
  return mounted.map((id) => (
    <Suspense key={id} fallback={null}>
      <ModuleMesh id={id} visible={visible.includes(id)} onReady={onReady} />
    </Suspense>
  ));
}
