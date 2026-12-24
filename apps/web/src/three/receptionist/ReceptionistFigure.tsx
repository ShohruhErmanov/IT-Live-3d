import { useEffect, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { AnimationClip, Group } from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { getScene, RECEPTIONIST_CHARACTER } from '@itla/scene-config';
import { animationFor } from '../../features/receptionist/receptionist-machine';
import { useReceptionistStore } from '../../features/receptionist/receptionist-store';
import { speechLoudness } from '../../features/receptionist/voice/speech-player';
import { useExperienceStore } from '../../state/experience-store';
import { characterUrl } from '../assets/modules';
import { visitor } from '../navigation/visitor';
import { CharacterAnimator } from './character-animator';

const { sceneId, anchorId, files } = RECEPTIONIST_CHARACTER;

interface Figure {
  model: Group;
  animator: CharacterAnimator;
}

async function loadFigure(url: string): Promise<Figure> {
  const { scene, animations } = (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url)) as {
    scene: Group;
    animations: AnimationClip[];
  };
  return { model: scene, animator: new CharacterAnimator(scene, animations) };
}

function Figure() {
  const tier = useExperienceStore((s) => s.qualityTier);
  const here = useExperienceStore((s) => s.sceneId === sceneId);
  const invalidate = useThree((s) => s.invalidate);
  const [figure, setFigure] = useState<Figure | null>(null);

  useEffect(() => {
    let current = true;
    loadFigure(characterUrl(tier)).then(
      (loaded) => (current ? setFigure(loaded) : loaded.animator.dispose()),
      // The conversation works without a figure, so a broken file must not stop the tour.
      (error: unknown) => console.error('The receptionist figure could not be loaded', error),
    );
    return () => {
      current = false;
    };
  }, [tier]);
  useEffect(() => () => figure?.animator.dispose(), [figure]);
  useEffect(() => {
    if (here && figure) invalidate();
  }, [figure, here, invalidate]);

  const anchor = getScene(sceneId).interactiveObjects.find((object) => object.id === anchorId)!;
  const floor = anchor.interaction?.type === 'receptionist' ? anchor.interaction.standAt[1] : 0;
  const [x, , z] = anchor.position;

  useFrame((state, dt) => {
    if (!here || !figure) return;
    figure.animator.play(animationFor(useReceptionistStore.getState().receptionist));
    // The figure faces +Z, towards the hall.
    figure.animator.update(Math.min(dt, 0.05), speechLoudness(), Math.atan2(visitor.x - x, visitor.z - z));
    state.invalidate();
  });

  return here && figure && <primitive object={figure.model} position={[x, floor, z]} />;
}

/** The receptionist in the hall. Draws nothing while the project has no approved character model. */
export function ReceptionistFigure() {
  return files && <Figure />;
}
