import { useEffect, useLayoutEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { SceneId } from '@itla/shared-types';
import { SCENE_REGISTRY, getScene, resolveWalk } from '@itla/scene-config';
import { getEntryPoint, type SceneLocation } from './scene-graph';
import { onWalkInput, walkInput } from './walk-input';

const RAD = Math.PI / 180;
const MAX_PITCH = 65 * RAD;
const LOOK_SPEED = 0.0034;
const TURN_SPEED = 1.7;
const WALK_SPEED = { exterior: 3, interior: 1.9 } as const;
const RUN_FACTOR = 1.8;

const KEYS: Record<string, 'forward' | 'back' | 'left' | 'right' | 'turnLeft' | 'turnRight' | 'run'> = {
  KeyW: 'forward',
  KeyS: 'back',
  KeyA: 'left',
  KeyD: 'right',
  ArrowUp: 'forward',
  ArrowDown: 'back',
  ArrowLeft: 'turnLeft',
  ArrowRight: 'turnRight',
  ShiftLeft: 'run',
  ShiftRight: 'run',
};

interface Props {
  /** Where to stand; a new `visit` number moves the visitor there even if the place is the same. */
  location: SceneLocation;
  visit: number;
  onSceneEntered: (sceneId: SceneId) => void;
}

/** First-person walking: drag to look, WASD / arrows to move. The visitor stays on the registry's walk areas. */
export function WalkControls({ location, visit, onSceneEntered }: Props) {
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  const body = useRef({
    position: { x: 0, y: 0, z: 0 },
    eyeY: 0,
    yaw: 0,
    pitch: 0,
    velocityX: 0,
    velocityZ: 0,
    sceneId: location.sceneId,
  });
  const pressed = useRef(new Set<string>());

  useLayoutEffect(() => {
    const entry = getEntryPoint(location);
    const [x, y, z] = entry.position;
    const b = body.current;
    b.position = { x, y, z };
    b.eyeY = y;
    b.yaw = entry.yawDeg * RAD;
    b.pitch = entry.pitchDeg * RAD;
    b.velocityX = b.velocityZ = 0;
    b.sceneId = location.sceneId;
    invalidate();
  }, [location, visit, invalidate]);

  useEffect(() => {
    const keys = pressed.current;
    const down = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || !KEYS[event.code]) return;
      if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select')) return;
      event.preventDefault();
      keys.add(event.code);
      invalidate();
    };
    const up = (event: KeyboardEvent) => keys.delete(event.code);
    const release = () => keys.clear();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', release);
    const stopListening = onWalkInput(() => invalidate());
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', release);
      stopListening();
      keys.clear();
    };
  }, [invalidate]);

  useEffect(() => {
    const element = gl.domElement;
    let pointer: number | null = null;
    let lastX = 0;
    let lastY = 0;
    const down = (event: PointerEvent) => {
      if (pointer !== null || event.button !== 0) return;
      pointer = event.pointerId;
      lastX = event.clientX;
      lastY = event.clientY;
      element.setPointerCapture(event.pointerId);
    };
    const move = (event: PointerEvent) => {
      if (event.pointerId !== pointer) return;
      const b = body.current;
      b.yaw += (event.clientX - lastX) * LOOK_SPEED;
      b.pitch += (event.clientY - lastY) * LOOK_SPEED;
      b.pitch = Math.min(MAX_PITCH, Math.max(-MAX_PITCH, b.pitch));
      lastX = event.clientX;
      lastY = event.clientY;
      invalidate();
    };
    const up = (event: PointerEvent) => {
      if (event.pointerId === pointer) pointer = null;
    };
    element.addEventListener('pointerdown', down);
    element.addEventListener('pointermove', move);
    element.addEventListener('pointerup', up);
    element.addEventListener('pointercancel', up);
    return () => {
      element.removeEventListener('pointerdown', down);
      element.removeEventListener('pointermove', move);
      element.removeEventListener('pointerup', up);
      element.removeEventListener('pointercancel', up);
    };
  }, [gl, invalidate]);

  useFrame((_, frameTime) => {
    const b = body.current;
    // After an idle period the first frame reports the whole pause; never move further than one slow frame.
    const dt = Math.min(frameTime, 0.05);
    const held = { forward: 0, back: 0, left: 0, right: 0, turnLeft: 0, turnRight: 0, run: 0 };
    pressed.current.forEach((code) => {
      const action = KEYS[code];
      if (action) held[action] = 1;
    });

    b.yaw += (held.turnLeft - held.turnRight) * TURN_SPEED * dt;
    const forward = Math.max(-1, Math.min(1, held.forward - held.back + walkInput.buttonForward));
    const side = held.right - held.left;
    const length = Math.max(1, Math.hypot(forward, side));
    const { kind, camera: view } = getScene(b.sceneId);
    const speed = WALK_SPEED[kind] * (held.run ? RUN_FACTOR : 1);
    const sin = Math.sin(b.yaw);
    const cos = Math.cos(b.yaw);
    const targetX = ((-sin * forward + cos * side) / length) * speed;
    const targetZ = ((-cos * forward - sin * side) / length) * speed;
    const ease = 1 - Math.exp(-12 * dt);
    b.velocityX += (targetX - b.velocityX) * ease;
    b.velocityZ += (targetZ - b.velocityZ) * ease;

    const moving = Math.hypot(b.velocityX, b.velocityZ) > 0.01;
    if (moving) {
      const next = resolveWalk(
        SCENE_REGISTRY,
        b.position,
        b.position.x + b.velocityX * dt,
        b.position.z + b.velocityZ * dt,
        b.sceneId,
      );
      if (next) {
        b.position = next;
        if (next.sceneId !== b.sceneId) {
          b.sceneId = next.sceneId;
          onSceneEntered(next.sceneId);
        }
      }
    }
    b.eyeY += (b.position.y - b.eyeY) * ease;

    camera.position.set(b.position.x, b.eyeY + view.eyeHeightM, b.position.z);
    camera.rotation.set(b.pitch, b.yaw, 0, 'YXZ');

    const settling = Math.abs(b.position.y - b.eyeY) > 0.001;
    if (moving || settling || held.turnLeft || held.turnRight || forward || side) invalidate();
  });

  return null;
}
