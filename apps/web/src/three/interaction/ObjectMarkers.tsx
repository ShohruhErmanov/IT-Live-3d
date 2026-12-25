import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { CanvasTexture, MathUtils, Sprite, SpriteMaterial, SRGBColorSpace } from 'three';
import { getScene } from '@itla/scene-config';
import { colorTokens } from '@itla/ui';
import { useExperienceStore } from '../../state/experience-store';
import { visitor } from '../navigation/visitor';
import { distanceTo, markerPosition, pickObject } from './pick';

/** Markers become visible from further away than objects can be used, to show that there is something. */
const VISIBLE_FACTOR = 1.7;
/** Marker height as a share of the picture height. */
const SIZE = 0.036;
/** Distance between a marker and the surface behind it. */
const LIFT_M = 0.12;

function createMarkerTexture(): CanvasTexture {
  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d')!;
  const circle = (radius: number) => {
    context.beginPath();
    context.arc(size / 2, size / 2, radius, 0, 2 * Math.PI);
  };
  // A dark rim keeps the marker visible on white walls and on glass.
  circle(43);
  context.fillStyle = 'rgba(11, 16, 32, 0.55)';
  context.fill();
  circle(34);
  context.lineWidth = 7;
  context.strokeStyle = '#ffffff';
  context.stroke();
  circle(17);
  context.fillStyle = colorTokens['accent-500'];
  context.fill();
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** Shows where something can be used and keeps track of the object in front of the visitor. */
export function ObjectMarkers() {
  const sceneId = useExperienceStore((s) => s.sceneId);
  const invalidate = useThree((s) => s.invalidate);
  const objects = useMemo(
    () => getScene(sceneId).interactiveObjects.filter((object) => object.interaction),
    [sceneId],
  );
  const positions = useMemo(() => objects.map(markerPosition), [objects]);
  const texture = useMemo(() => createMarkerTexture(), []);
  const sprites = useMemo(
    () =>
      objects.map(() => {
        const material = new SpriteMaterial({
          map: texture,
          transparent: true,
          opacity: 0,
          sizeAttenuation: false,
          depthWrite: false,
          toneMapped: false,
        });
        const sprite = new Sprite(material);
        sprite.renderOrder = 10;
        return sprite;
      }),
    [objects, texture],
  );
  useEffect(() => {
    invalidate();
    return () => sprites.forEach((sprite) => sprite.material.dispose());
  }, [invalidate, sprites]);
  useEffect(() => () => texture.dispose(), [texture]);

  useFrame((state, frameTime) => {
    const store = useExperienceStore.getState();
    const idle = store.started && !store.travelling && !store.openObjectId;
    const nearby = idle && store.tour?.status !== 'at-stop' ? pickObject(objects, visitor) : null;
    store.setNearbyObject(nearby?.id ?? null);

    const dt = Math.min(frameTime, 0.05);
    objects.forEach((object, i) => {
      const sprite = sprites[i]!;
      const distance = distanceTo(visitor, object.position);
      const shown = idle && distance < object.interaction!.reachM * VISIBLE_FACTOR;
      const opacity = shown ? (object === nearby ? 1 : 0.65) : 0;
      const scale = SIZE * (object === nearby ? 1.45 : 1);
      const settled =
        Math.abs(sprite.material.opacity - opacity) < 0.01 && Math.abs(sprite.scale.x - scale) < 0.0005;
      sprite.material.opacity = settled ? opacity : MathUtils.damp(sprite.material.opacity, opacity, 10, dt);
      sprite.scale.setScalar(settled ? scale : MathUtils.damp(sprite.scale.x, scale, 12, dt));
      // The receptionist is seen without a marker, and it would lie on her face.
      sprite.visible = sprite.material.opacity > 0.01 && object.interaction!.type !== 'receptionist';
      const lift = LIFT_M / Math.max(distance, LIFT_M);
      const [x, y, z] = positions[i]!;
      sprite.position.set(x + (visitor.x - x) * lift, y + (visitor.y - y) * lift, z + (visitor.z - z) * lift);
      if (!settled) state.invalidate();
    });
  });

  return (
    <>
      {sprites.map((sprite, i) => (
        <primitive key={objects[i]!.id} object={sprite} />
      ))}
    </>
  );
}
