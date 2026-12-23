import { useLayoutEffect, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import {
  BackSide,
  Color,
  Mesh,
  PMREMGenerator,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  type WebGLRenderTarget,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { SceneDefinition } from '@itla/scene-config';

/** Neutral winter daylight: the photos show a low sun and light cloud (refs 12 and 15). */
function createSky(): Mesh<SphereGeometry, ShaderMaterial> {
  return new Mesh(
    new SphereGeometry(150, 32, 16),
    new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      uniforms: {
        zenith: { value: new Color('#5f8fc4') },
        horizon: { value: new Color('#dfe7ee') },
        ground: { value: new Color('#6f6d69') },
      },
      vertexShader: `varying vec3 vDirection;
        void main() {
          vDirection = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `varying vec3 vDirection;
        uniform vec3 zenith; uniform vec3 horizon; uniform vec3 ground;
        void main() {
          float h = normalize(vDirection).y;
          vec3 sky = mix(horizon, zenith, pow(clamp(h, 0.0, 1.0), 0.55));
          gl_FragColor = vec4(mix(ground, sky, smoothstep(-0.04, 0.02, h)), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  );
}

/** Camera exposure per kind of place, matched to the Blender renders. */
const EXPOSURE = { exterior: 0.95, interior: 1.15 } as const;

interface Props {
  kind: SceneDefinition['kind'];
}

/**
 * Sky and reflections. The light itself is baked into the lightmaps (blender/scripts/bake_lightmaps.py), so there are no
 * lamps or shadow maps to compute here.
 */
export function AcademyLighting({ kind }: Props) {
  const gl = useThree((s) => s.gl);
  const getState = useThree((s) => s.get);
  const invalidate = useThree((s) => s.invalidate);
  const environments = useRef<Record<SceneDefinition['kind'], WebGLRenderTarget> | null>(null);

  useLayoutEffect(() => {
    const { scene } = getState();
    const generator = new PMREMGenerator(gl);
    const sky = createSky();
    const skyScene = new Scene();
    skyScene.add(sky);
    const room = new RoomEnvironment();
    const targets = {
      exterior: generator.fromScene(skyScene, 0, 0.1, 300),
      interior: generator.fromScene(room, 0.04),
    };
    environments.current = targets;
    const backdrop = createSky();
    scene.add(backdrop);
    generator.dispose();
    room.dispose();
    sky.geometry.dispose();
    sky.material.dispose();
    return () => {
      scene.remove(backdrop);
      backdrop.geometry.dispose();
      backdrop.material.dispose();
      targets.exterior.dispose();
      targets.interior.dispose();
      environments.current = null;
    };
  }, [gl, getState]);

  useLayoutEffect(() => {
    const { scene, gl: renderer } = getState();
    renderer.toneMappingExposure = EXPOSURE[kind];
    scene.environment = environments.current?.[kind].texture ?? null;
    scene.environmentIntensity = kind === 'exterior' ? 1 : 0.62;
    invalidate();
  }, [getState, kind, invalidate]);

  return null;
}
