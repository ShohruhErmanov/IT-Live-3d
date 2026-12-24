import { useCallback } from 'react';
import { useThree } from '@react-three/fiber';
import { Vector3 } from 'three';
import { getScene } from '@itla/scene-config';
import { useExperienceStore } from '../../state/experience-store';
import { WalkControls } from '../navigation/WalkControls';
import { visitor } from '../navigation/visitor';
import { ObjectMarkers } from './ObjectMarkers';
import { distanceTo, markerPosition } from './pick';

/** Half the size of a marker's hit area; 44 px targets, more for fingers. */
const HIT_PX = { mouse: 26, touch: 34 };
const HIT_RANGE_FACTOR = 1.7;

const projected = new Vector3();

/** Visitor, object markers and what a click on the picture means. */
export function VisitorInteraction({ active }: { active: boolean }) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const gl = useThree((s) => s.gl);

  const onClick = useCallback(
    (clickX: number, clickY: number) => {
      const store = useExperienceStore.getState();
      if (store.travelling) return;
      if (store.openObjectId) {
        store.closeObject();
        return;
      }
      if (document.pointerLockElement === gl.domElement) {
        if (store.nearbyObjectId) store.activateObject(store.nearbyObjectId);
        return;
      }
      let hit: string | null = null;
      let hitDistance: number = store.touch ? HIT_PX.touch : HIT_PX.mouse;
      for (const object of getScene(store.sceneId).interactiveObjects) {
        const { id, interaction, position } = object;
        if (!interaction || distanceTo(visitor, position) > interaction.reachM * HIT_RANGE_FACTOR) continue;
        projected.set(...markerPosition(object)).project(camera);
        if (projected.z > 1) continue;
        const x = ((projected.x + 1) / 2) * size.width;
        const y = ((1 - projected.y) / 2) * size.height;
        const distance = Math.hypot(x - clickX, y - clickY);
        if (distance < hitDistance) {
          hitDistance = distance;
          hit = id;
        }
      }
      if (hit) store.activateObject(hit);
      else if (!store.touch) {
        // Optional comfort: where the browser refuses it, dragging keeps working.
        void Promise.resolve(gl.domElement.requestPointerLock()).catch(() => undefined);
      }
    },
    [camera, gl, size],
  );

  return (
    <>
      <WalkControls active={active} onClick={onClick} />
      <ObjectMarkers />
    </>
  );
}
