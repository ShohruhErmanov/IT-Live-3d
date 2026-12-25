import { useEffect, useRef, useState } from 'react';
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
import { getScene, RECEPTIONIST_CHARACTER } from '@itla/scene-config';
import type { SceneId } from '@itla/shared-types';
import {
  animationAfterGesture,
  animationFor,
  variedAnimation,
  type ReceptionistStatus,
} from '../../features/receptionist/receptionist-machine';
import { useReceptionistStore } from '../../features/receptionist/receptionist-store';
import { speechMouthShape } from '../../features/receptionist/voice/speech-player';
import { useExperienceStore } from '../../state/experience-store';
import { characterUrl } from '../assets/modules';
import { guide } from '../guide/guide';
import { nearestTurn } from '../navigation/route-follower';
import { visitor } from '../navigation/visitor';
import { CharacterAnimator, type Expression } from './character-animator';
import { characterTier } from './character-tier';

/** The hall can be seen from here, so the figure is fetched before the visitor arrives, but not before that. */
const FETCH_FROM: readonly SceneId[] = [RECEPTIONIST_CHARACTER.sceneId, 'staircase'];
/** Glass walls let the visitor see her from other rooms; behind that and on another storey she is not drawn. */
const VISIBLE_M = 25;
const SAME_STOREY_M = 3.4;
/** So close she would only be a cut through clothes. */
const TOO_CLOSE_M = 0.35;

const EXPRESSION: Partial<Record<ReceptionistStatus, Expression>> = {
  greeting: { smile: 0.32, attention: 0.15 },
  goodbye: { smile: 0.32, attention: 0.1 },
  listening: { smile: 0.15, attention: 0.35 },
  processing: { smile: 0, attention: 0.3 },
  preparing: { smile: 0.12, attention: 0.2 },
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

/** On the way she looks where she goes and now and then over her shoulder, whether the visitor is still there. */
const GLANCE = { first: 2.2, every: 6, seconds: 1.3 } as const;

function lookingAt(walks: boolean, walkedFor: number, toVisitor: number): number {
  if (walks) {
    const glances = walkedFor > GLANCE.first && (walkedFor - GLANCE.first) % GLANCE.every < GLANCE.seconds;
    // Not on the stairs: there she watches the treads.
    if (glances && guide.clip === 'walking' && Math.abs(toVisitor) < 2.9)
      return Math.sign(toVisitor) * Math.min(Math.abs(toVisitor), 1.1);
    return nearestTurn(guide.heading, guide.facing) - guide.facing;
  }
  // What she points at is to her left; the gesture itself turns the head the rest of the way.
  return guide.showing ? 0.2 : toVisitor;
}

/** The body of the receptionist. Where she is and how she walks is decided by GuideDriver, what she does by the store. */
export function ReceptionistFigure() {
  const tier = useExperienceStore((s) => s.qualityTier);
  const near = useExperienceStore(
    (s) =>
      s.started && (s.tour !== null || s.sceneId !== 'academy-exterior' || FETCH_FROM.includes(s.sceneId)),
  );
  const invalidate = useThree((s) => s.invalidate);
  const [wanted, setWanted] = useState(false);
  const [figure, setFigure] = useState<Figure | null>(null);
  const body = useRef<Group>(null);
  const walkedFor = useRef(0);
  /** What she does at the moment, and for how many seconds. */
  const doing = useRef({ id: 'idle', since: 0 });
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
    if (figure) invalidate();
  }, [figure, invalidate]);

  useFrame((state, dt) => {
    const place = body.current;
    if (!place || !figure) return;
    const { x, y, z } = guide;
    const distance = Math.hypot(visitor.x - x, visitor.z - z);
    const height = Math.abs(visitor.y - 1.6 - y);
    place.visible = guide.present && distance < VISIBLE_M && distance > TOO_CLOSE_M && height < SAME_STOREY_M;
    const { animator } = figure;
    if (!place.visible) return animator.reset();
    place.position.set(x, y, z);
    place.rotation.y = guide.facing;
    const { receptionist } = useReceptionistStore.getState();
    lightFigure(figure, state.scene.environment, getScene(guide.sceneId).kind);
    const step = Math.min(dt, 0.05);
    const { clip, speed, phase } = guide;
    const walks = animator.step(
      clip === 'idle'
        ? null
        : {
            metres: speed * step,
            speed,
            stairs: clip !== 'walking' && phase !== null ? { clip, phase } : null,
            ahead: guide.stairsAhead,
          },
    );
    const id = animationFor(receptionist);
    doing.current = { id, since: id === doing.current.id ? doing.current.since + step : 0 };
    if (!walks) animator.play(variedAnimation(id, doing.current.since), animationAfterGesture(receptionist));
    walkedFor.current = walks ? walkedFor.current + step : 0;
    const toVisitor = nearestTurn(Math.atan2(visitor.x - x, visitor.z - z), guide.facing) - guide.facing;
    animator.update(
      step,
      speechMouthShape(),
      lookingAt(walks, walkedFor.current, toVisitor),
      EXPRESSION[receptionist.status] ?? NEUTRAL,
    );
    state.invalidate();
  });

  return (
    figure && (
      <group ref={body} visible={false}>
        <primitive object={figure.model} />
        <FloorShadow />
      </group>
    )
  );
}
