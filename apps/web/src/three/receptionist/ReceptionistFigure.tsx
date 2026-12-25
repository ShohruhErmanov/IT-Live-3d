import { useEffect, useMemo, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  CanvasTexture,
  Mesh,
  MeshStandardMaterial,
  type AnimationClip,
  type BufferGeometry,
  type Group,
  type Texture,
} from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { getRoom, getScene, GUIDED_TOUR, RECEPTIONIST_CHARACTER } from '@itla/scene-config';
import type { SceneId } from '@itla/shared-types';
import {
  animationAfterGesture,
  animationFor,
  type ReceptionistStatus,
} from '../../features/receptionist/receptionist-machine';
import { useReceptionistStore } from '../../features/receptionist/receptionist-store';
import { speechMouthShape } from '../../features/receptionist/voice/speech-player';
import { useExperienceStore } from '../../state/experience-store';
import { characterUrl } from '../assets/modules';
import { nearestTurn } from '../navigation/route-follower';
import { visitor } from '../navigation/visitor';
import { CharacterAnimator, type Expression } from './character-animator';
import { characterTier } from './character-tier';

const { sceneId, anchorId } = RECEPTIONIST_CHARACTER;
/** The hall can be seen from here, so the figure is fetched before the visitor arrives, but not before that. */
const FETCH_FROM: readonly SceneId[] = [sceneId, 'staircase'];

const EXPRESSION: Partial<Record<ReceptionistStatus, Expression>> = {
  greeting: { smile: 0.32, attention: 0.15 },
  goodbye: { smile: 0.32, attention: 0.1 },
  listening: { smile: 0.15, attention: 0.35 },
  processing: { smile: 0, attention: 0.3 },
  error: { smile: 0, attention: 0.4 },
};
const NEUTRAL: Expression = { smile: 0.12, attention: 0.05 };

/** Reflections light the figure alone, while the building also has baked light; outdoors that is not enough. */
const LIGHT = { exterior: 2.1, interior: 0.7 } as const;

interface Figure {
  model: Group;
  materials: ReadonlySet<MeshStandardMaterial>;
  animator: CharacterAnimator;
}

async function loadFigure(url: string): Promise<Figure> {
  const { scene, animations } = (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url)) as {
    scene: Group;
    animations: AnimationClip[];
  };
  const materials = new Set<MeshStandardMaterial>();
  forEachMesh(scene, (mesh, material) => {
    materials.add(material);
    // Arms move out of the box that was measured for the rest pose, and the figure would vanish at the edge of the view.
    mesh.frustumCulled = false;
    if (material.alphaTest > 0) material.alphaToCoverage = true;
  });
  return { model: scene, materials, animator: new CharacterAnimator(scene, animations) };
}

function forEachMesh(
  root: Group,
  visit: (mesh: Mesh<BufferGeometry, MeshStandardMaterial>, material: MeshStandardMaterial) => void,
) {
  root.traverse((object) => {
    if (object instanceof Mesh && object.material instanceof MeshStandardMaterial)
      visit(object as Mesh<BufferGeometry, MeshStandardMaterial>, object.material);
  });
}

function lightFigure({ materials }: Figure, environment: Texture | null, kind: keyof typeof LIGHT) {
  for (const material of materials) {
    material.envMap = environment;
    material.envMapIntensity = LIGHT[kind];
  }
}

function disposeFigure({ model, materials, animator }: Figure) {
  animator.dispose();
  forEachMesh(model, (mesh) => mesh.geometry.dispose());
  materials.forEach((material) => {
    material.map?.dispose();
    material.normalMap?.dispose();
    material.dispose();
  });
}

/** Soft shadow under the shoes: the light of the hall is baked, so a figure would seem to float without it. */
function FloorShadow() {
  const [texture] = useState(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const pen = canvas.getContext('2d')!;
    const gradient = pen.createRadialGradient(64, 64, 6, 64, 64, 64);
    gradient.addColorStop(0, 'rgba(0,0,0,0.55)');
    gradient.addColorStop(0.45, 'rgba(0,0,0,0.25)');
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    pen.fillStyle = gradient;
    pen.fillRect(0, 0, 128, 128);
    return new CanvasTexture(canvas);
  });
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <mesh rotation-x={-Math.PI / 2} position-y={0.006} renderOrder={1}>
      <planeGeometry args={[0.85, 0.62]} />
      <meshBasicMaterial map={texture} transparent depthWrite={false} />
    </mesh>
  );
}

interface Place {
  sceneId: SceneId;
  position: readonly [number, number, number];
  /** Turn around the vertical axis; the model itself faces +Z. */
  facing: number;
}

const place = (scene: SceneId, [x, y, z]: Place['position'], visitorAt: Place['position']): Place => ({
  sceneId: scene,
  position: [x, y, z],
  facing: Math.atan2(visitorAt[0] - x, visitorAt[2] - z),
});

/** Her usual place, or beside the current stop of the tour, where she is waiting when the visitor arrives. */
function placeFor(stop: number | null): Place {
  if (stop !== null) {
    const { roomId, guideAt } = GUIDED_TOUR[stop]!;
    const room = getRoom(roomId);
    const arrival = getScene(room.sceneId).entryPoints.find((entry) => entry.id === room.entryPointId)!;
    return place(room.sceneId, guideAt, arrival.position);
  }
  const { position, interaction } = getScene(sceneId).interactiveObjects.find((o) => o.id === anchorId)!;
  if (interaction?.type !== 'receptionist') throw new Error(`"${anchorId}" is not the receptionist's place`);
  const { standAt } = interaction;
  return place(sceneId, [position[0], standAt[1], position[2]], standAt);
}

/** The receptionist in the hall, and on the guided tour at every stop. */
export function ReceptionistFigure() {
  const tier = useExperienceStore((s) => s.qualityTier);
  const stop = useExperienceStore((s) => (s.tour && s.tour.status !== 'paused' ? s.tour.stop : null));
  const { sceneId: scene, position, facing } = useMemo(() => placeFor(stop), [stop]);
  const here = useExperienceStore((s) => s.sceneId === scene);
  const near = useExperienceStore((s) => s.started && (s.tour !== null || FETCH_FROM.includes(s.sceneId)));
  const invalidate = useThree((s) => s.invalidate);
  const [wanted, setWanted] = useState(false);
  const [figure, setFigure] = useState<Figure | null>(null);
  if (near && !wanted) setWanted(true);

  useEffect(() => {
    if (!wanted) return;
    let current = true;
    loadFigure(characterUrl(characterTier(tier))).then(
      (loaded) => (current ? setFigure(loaded) : disposeFigure(loaded)),
      // The conversation works without a figure, so a broken file must not stop the tour.
      (error: unknown) => console.error('The receptionist figure could not be loaded', error),
    );
    return () => {
      current = false;
    };
  }, [tier, wanted]);
  useEffect(() => () => void (figure && disposeFigure(figure)), [figure]);
  useEffect(() => {
    if (here && figure) invalidate();
  }, [figure, here, invalidate]);

  useFrame((state, dt) => {
    if (!here || !figure) return;
    const { receptionist } = useReceptionistStore.getState();
    lightFigure(figure, state.scene.environment, getScene(scene).kind);
    figure.animator.play(animationFor(receptionist), animationAfterGesture(receptionist));
    figure.animator.update(
      Math.min(dt, 0.05),
      speechMouthShape(),
      nearestTurn(Math.atan2(visitor.x - position[0], visitor.z - position[2]), facing) - facing,
      EXPRESSION[receptionist.status] ?? NEUTRAL,
    );
    state.invalidate();
  });

  return (
    here &&
    figure && (
      <group position={position} rotation-y={facing}>
        <primitive object={figure.model} />
        <FloorShadow />
      </group>
    )
  );
}
