import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import type { SceneDefinition } from '@itla/scene-config';
import { colorTokens } from '@itla/ui';

interface Props {
  scene: SceneDefinition;
  entry: SceneDefinition['entryPoints'][number];
}

/**
 * DEVELOPMENT BLOCKOUT ONLY — renders the provisional room volume declared in @itla/scene-config so navigation and
 * camera conventions can be exercised before real GLB assets exist (Phase 02). It is not the academy model.
 */
export function BlockoutScene({ scene, entry }: Props) {
  const camera = useThree((s) => s.camera);
  const { widthM, depthM, heightM } = scene.dimensions;

  useEffect(() => {
    const [x, , z] = entry.position;
    camera.position.set(x, scene.camera.eyeHeightM, z);
    camera.rotation.set(0, (entry.yawDeg * Math.PI) / 180, 0, 'YXZ');
  }, [camera, entry, scene.camera.eyeHeightM]);

  return (
    <>
      <ambientLight intensity={0.6} />
      <directionalLight position={[3, 6, 4]} intensity={1.2} />
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[widthM, depthM]} />
        <meshStandardMaterial color={colorTokens['surface-2']} />
      </mesh>
      <mesh position={[0, heightM / 2, 0]}>
        <boxGeometry args={[widthM, heightM, depthM]} />
        <meshBasicMaterial color={colorTokens['brand-500']} wireframe />
      </mesh>
      <gridHelper args={[Math.max(widthM, depthM), Math.max(widthM, depthM)]} position-y={0.001} />
    </>
  );
}
