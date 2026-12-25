import { useEffect, useLayoutEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { PerspectiveCamera } from 'three';
import { SCENE_REGISTRY, findWalkRoute, getScene, resolveWalk } from '@itla/scene-config';
import { findObject, useExperienceStore } from '../../state/experience-store';
import { doorways } from '../academy/door-motion';
import { followingSpeed, guideLead } from '../guide/following';
import { guide } from '../guide/guide';
import { Passing } from '../guide/passing';
import { directionTo } from '../interaction/pick';
import { applyGravity } from './body';
import { includeInView } from './guide-view';
import { RouteFollower, nearestTurn } from './route-follower';
import { visitor } from './visitor';
import { onWalkInput, walkInput } from './walk-input';

const RAD = Math.PI / 180;
const MAX_PITCH = 65 * RAD;
const DRAG_SPEED = 0.0034;
const TOUCH_LOOK_SPEED = 0.0052;
const LOCKED_LOOK_SPEED = 0.0021;
const TURN_SPEED = 1.7;
const WALK_SPEED = { exterior: 3, interior: 1.9 } as const;
const GUIDED_SPEED = { exterior: 3.2, interior: 1.8 } as const;
const RUN_FACTOR = 1.8;
/** Two people do not stand in each other. */
const PERSONAL_M = 0.42;
/** Free floor beside the visitor that the guide needs to get past. */
const PASSING_M = 0.65;
/** Nobody waits this close to the middle of a doorway. */
const DOORWAY_M = 1.2;
/** Movements shorter than this are a click, not a drag. */
const CLICK_PX = 6;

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

const clampPitch = (pitch: number) => Math.min(MAX_PITCH, Math.max(-MAX_PITCH, pitch));
/** Share of the remaining way covered in `dt` when approaching a target smoothly. */
const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

interface Props {
  /** False while the welcome screen is open or rooms are still loading. */
  active: boolean;
  /** Click or tap without dragging, in canvas pixels. */
  onClick: (x: number, y: number) => void;
}

interface Spot {
  x: number;
  y: number;
  z: number;
}

/** The visitor may wait here: out of the guide's way, or with room for her on one side. */
function canBePassed(at: Spot, yaw: number, sceneId: Parameters<typeof resolveWalk>[4]): boolean {
  if (!guide.comesBy(at.x, at.z)) return true;
  for (const door of doorways.values()) {
    if (Math.hypot(door.x - at.x, door.z - at.z) < DOORWAY_M) return false;
  }
  return [-PASSING_M, PASSING_M].some((side) => {
    const [x, z] = [at.x + Math.cos(yaw) * side, at.z - Math.sin(yaw) * side];
    const floor = resolveWalk(SCENE_REGISTRY, at, x, z, sceneId);
    return floor !== null && Math.hypot(floor.x - x, floor.z - z) < 0.1;
  });
}

/** How far an opened object stands above the middle, as a share of the picture height. */
const OBJECT_RISE = 0.15;

/** Zoom on the opened object. Narrow (portrait) screens see less to the sides, so they zoom in less. */
function focusFov(object: ReturnType<typeof findObject>, normalDeg: number, aspect: number): number {
  if (object?.interaction?.type !== 'inspect') return normalDeg;
  const { fovDeg } = object.interaction;
  return aspect < 1 ? (fovDeg + normalDeg) / 2 : fovDeg;
}

/**
 * First-person visitor: keyboard, mouse, touch and joystick, or led along a route. Collisions come from the registry's
 * walk areas, which academy-model.test.ts checks against the exported geometry; gravity keeps the feet on the floor.
 */
export function WalkControls({ active, onClick }: Props) {
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  const travel = useExperienceStore((s) => s.travel);
  const openObjectId = useExperienceStore((s) => s.openObjectId);
  const pressed = useRef(new Set<string>());
  const clicked = useRef(onClick);
  const body = useRef({
    position: { x: 0, y: 0, z: 0 },
    fallSpeed: 0,
    /** Smoothed height of the eyes above sea level, without the eye height. */
    eyeY: 0,
    yaw: 0,
    pitch: 0,
    /** Direction the visitor turns to; the mouse moves this one, the camera follows. */
    targetYaw: 0,
    targetPitch: 0,
    /** Set while the view turns by itself (object, end of a walk). */
    slowTurn: false,
    velocityX: 0,
    velocityZ: 0,
    fov: 60,
    sceneId: travel.to.sceneId,
    route: null as RouteFollower | null,
    travelId: -1,
    aside: new Passing(),
    /** The visitor has turned the view at this stop; from now on it is theirs. */
    looksAround: false,
  });

  useEffect(() => {
    clicked.current = onClick;
  }, [onClick]);

  // A new journey: start walking, or stand there at once.
  useLayoutEffect(() => {
    const b = body.current;
    const [x, y, z] = travel.to.position;
    const route = travel.style === 'walk' ? findWalkRoute(SCENE_REGISTRY, b.position, { x, y, z }) : null;
    b.travelId = travel.id;
    b.looksAround = false;
    b.route = route && new RouteFollower(route);
    b.aside.reset();
    // Never through walls and never secretly: the visitor is told and may choose to be taken there at once.
    if (!b.route && travel.style === 'walk') useExperienceStore.getState().reportNoWay();
    else if (!b.route) {
      b.position = { x, y, z };
      b.eyeY = y;
      b.fallSpeed = 0;
      b.yaw = b.targetYaw = travel.to.yaw;
      b.pitch = b.targetPitch = travel.to.pitch;
      b.velocityX = b.velocityZ = 0;
      b.sceneId = travel.to.sceneId;
    }
    invalidate();
  }, [travel, invalidate]);

  // Turn to the object whose card is open.
  useEffect(() => {
    const b = body.current;
    const object = findObject(b.sceneId, openObjectId);
    if (object) {
      const { yaw, pitch } = directionTo(
        { x: b.position.x, y: b.position.y + getScene(b.sceneId).camera.eyeHeightM, z: b.position.z },
        object.position,
      );
      b.targetYaw = nearestTurn(yaw, b.yaw);
      // The card covers the lower part of the picture, so the object moves above the middle.
      const { fovDeg } = getScene(b.sceneId).camera;
      const fov = focusFov(object, fovDeg, gl.domElement.clientWidth / gl.domElement.clientHeight);
      b.targetPitch = clampPitch(pitch - (OBJECT_RISE * fov * Math.PI) / 180);
      b.slowTurn = true;
    }
    invalidate();
  }, [openObjectId, gl, invalidate]);

  useEffect(() => {
    const keys = pressed.current;
    if (!active) return;
    const down = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || !KEYS[event.code]) return;
      if (
        event.target instanceof HTMLElement &&
        event.target.closest('input, textarea, select, [role=dialog]')
      )
        return;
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
  }, [active, invalidate]);

  useEffect(() => {
    if (!active) return;
    const element = gl.domElement;
    let pointer: number | null = null;
    let lastX = 0;
    let lastY = 0;
    let dragged = 0;

    const look = (yaw: number, pitch: number) => {
      const b = body.current;
      // While the visitor is led, looking around by hand is allowed only at the stops.
      if (b.route) return;
      b.looksAround = true;
      if (b.slowTurn) {
        b.slowTurn = false;
        b.targetYaw = b.yaw;
        b.targetPitch = b.pitch;
      }
      b.targetYaw += yaw;
      b.targetPitch = clampPitch(b.targetPitch + pitch);
      invalidate();
    };
    const down = (event: PointerEvent) => {
      if (pointer !== null || event.button !== 0 || document.pointerLockElement === element) return;
      pointer = event.pointerId;
      lastX = event.clientX;
      lastY = event.clientY;
      dragged = 0;
      element.setPointerCapture(event.pointerId);
    };
    const move = (event: PointerEvent) => {
      if (document.pointerLockElement === element) {
        look(-event.movementX * LOCKED_LOOK_SPEED, -event.movementY * LOCKED_LOOK_SPEED);
        return;
      }
      if (event.pointerId !== pointer) return;
      const dx = event.clientX - lastX;
      const dy = event.clientY - lastY;
      lastX = event.clientX;
      lastY = event.clientY;
      dragged += Math.abs(dx) + Math.abs(dy);
      const speed = event.pointerType === 'touch' ? TOUCH_LOOK_SPEED : DRAG_SPEED;
      look(dx * speed, dy * speed);
    };
    const up = (event: PointerEvent) => {
      if (event.pointerId !== pointer) return;
      pointer = null;
      if (event.type === 'pointerup' && dragged < CLICK_PX) {
        const rect = element.getBoundingClientRect();
        clicked.current(event.clientX - rect.left, event.clientY - rect.top);
      }
    };
    const lockedClick = () => {
      if (document.pointerLockElement === element) {
        clicked.current(element.clientWidth / 2, element.clientHeight / 2);
      }
    };
    element.addEventListener('pointerdown', down);
    element.addEventListener('pointermove', move);
    element.addEventListener('pointerup', up);
    element.addEventListener('pointercancel', up);
    element.addEventListener('mousedown', lockedClick);
    return () => {
      element.removeEventListener('pointerdown', down);
      element.removeEventListener('pointermove', move);
      element.removeEventListener('pointerup', up);
      element.removeEventListener('pointercancel', up);
      element.removeEventListener('mousedown', lockedClick);
    };
  }, [active, gl, invalidate]);

  useFrame((state, frameTime) => {
    const b = body.current;
    const camera = state.camera as PerspectiveCamera;
    const store = useExperienceStore.getState();
    // After an idle period the first frame reports the whole pause; never move further than one slow frame.
    const dt = Math.min(frameTime, 0.05);
    const { kind, camera: view } = getScene(b.sceneId);

    const held = { forward: 0, back: 0, left: 0, right: 0, turnLeft: 0, turnRight: 0, run: 0 };
    pressed.current.forEach((code) => {
      const action = KEYS[code];
      if (action) held[action] = 1;
    });
    const forward = active ? Math.max(-1, Math.min(1, held.forward - held.back + walkInput.forward)) : 0;
    const side = active ? Math.max(-1, Math.min(1, held.right - held.left + walkInput.side)) : 0;
    const steering = Math.hypot(forward, side) > 0;

    // The visitor's own steps always win over a journey and over an open card.
    if (steering || held.turnLeft || held.turnRight) b.looksAround = true;
    if (steering) {
      if (b.route) {
        b.route = null;
        b.targetYaw = b.yaw;
        b.targetPitch = b.pitch;
        store.interruptTravel();
      }
      store.closeObject();
      b.slowTurn = false;
    }

    let toX = b.position.x;
    let toZ = b.position.z;
    let arrived = false;
    // Paused, ended or given up from outside, e.g. by a button.
    if (b.route && !store.travelling) {
      b.route = null;
      b.targetYaw = b.yaw;
      b.targetPitch = b.pitch;
    }
    if (b.route && active) {
      const isLed = store.tour?.status === 'moving';
      const toGuide = Math.hypot(guide.x - toX, guide.y - b.position.y, guide.z - toZ);
      const share = isLed
        ? followingSpeed({
            distance: toGuide,
            lead: guideLead(b.route.remaining, guide.remaining, guide.extra),
            guideRemaining: guide.remaining,
            canBePassed: canBePassed(b.position, b.yaw, b.sceneId),
          })
        : 1;
      const step = b.route.advance(GUIDED_SPEED[kind] * share, dt);
      b.velocityX = dt > 0 ? (step.x - toX) / dt : 0;
      b.velocityZ = dt > 0 ? (step.z - toZ) / dt : 0;
      // Around her where she stands and explains; behind her while she walks.
      b.aside.update(
        {
          here: step,
          heading: step.yaw + Math.PI,
          remaining: step.remaining,
          speed: b.route.currentSpeed,
          position: b.position,
          sceneId: b.sceneId,
          other: guide.present && guide.remaining === 0 && toGuide < 3 ? guide : null,
        },
        dt,
      );
      toX = step.x + b.aside.x;
      toZ = step.z + b.aside.z;
      // Turns to the final view during the last steps.
      const ending = step.remaining < 1.2;
      const isWaiting = share < 0.1 && toGuide > 0.5;
      const yaw = isWaiting
        ? directionTo(b.position, [guide.x, 0, guide.z]).yaw
        : ending
          ? travel.to.yaw
          : step.yaw;
      b.targetYaw = nearestTurn(yaw, b.yaw);
      b.targetPitch = isWaiting ? 0 : ending ? travel.to.pitch : step.pitch;
      b.slowTurn = true;
      arrived = step.remaining < 0.005;
    } else if (!b.route) {
      if (store.tour?.status === 'at-stop' && !store.openObjectId && !b.looksAround) {
        // Look where she points, then at her again.
        const { yaw, pitch } = guide.showing
          ? includeInView(travel.to, guide.showing, camera.aspect)
          : travel.to;
        b.targetYaw = nearestTurn(yaw, b.yaw);
        b.targetPitch = pitch;
        b.slowTurn = true;
      }
      if (held.turnLeft !== held.turnRight) {
        b.targetYaw += (held.turnLeft - held.turnRight) * TURN_SPEED * dt;
        b.slowTurn = false;
      }
      const length = Math.max(1, Math.hypot(forward, side));
      const speed = WALK_SPEED[kind] * (held.run ? RUN_FACTOR : 1);
      const sin = Math.sin(b.yaw);
      const cos = Math.cos(b.yaw);
      const share = ease(12, dt);
      b.velocityX += (((-sin * forward + cos * side) / length) * speed - b.velocityX) * share;
      b.velocityZ += (((-cos * forward - sin * side) / length) * speed - b.velocityZ) * share;
      if (Math.hypot(b.velocityX, b.velocityZ) < 0.01) b.velocityX = b.velocityZ = 0;
      toX += b.velocityX * dt;
      toZ += b.velocityZ * dt;
    }

    // Everybody else walks around her, and is moved aside when she comes past.
    const apart = Math.hypot(toX - guide.x, toZ - guide.z);
    if (guide.present && !b.route && apart < PERSONAL_M && Math.abs(guide.y - b.position.y) < 1) {
      const [dx, dz] = apart > 0.01 ? [(toX - guide.x) / apart, (toZ - guide.z) / apart] : [1, 0];
      toX = guide.x + dx * PERSONAL_M;
      toZ = guide.z + dz * PERSONAL_M;
    }

    const moving = toX !== b.position.x || toZ !== b.position.z;
    let floorY = b.position.y;
    const ground = resolveWalk(SCENE_REGISTRY, b.position, toX, toZ, b.sceneId);
    if (ground) {
      floorY = ground.y;
      b.position.x = ground.x;
      b.position.z = ground.z;
      if (ground.sceneId !== b.sceneId) {
        b.sceneId = ground.sceneId;
        store.enterScene(ground.sceneId);
      }
    }
    const fall = applyGravity({ y: b.position.y, speed: b.fallSpeed }, floorY, dt);
    b.position.y = fall.y;
    b.fallSpeed = fall.speed;
    b.eyeY += (b.position.y - b.eyeY) * ease(12, dt);

    const turn = ease(b.slowTurn ? 4 : 28, dt);
    b.yaw += (b.targetYaw - b.yaw) * turn;
    b.pitch += (b.targetPitch - b.pitch) * turn;

    const object = findObject(b.sceneId, store.openObjectId);
    const targetFov = focusFov(object, view.fovDeg, camera.aspect);
    b.fov += (targetFov - b.fov) * ease(5, dt);
    if (Math.abs(camera.fov - b.fov) > 0.001) {
      camera.fov = b.fov;
      camera.updateProjectionMatrix();
    }

    camera.position.set(b.position.x, b.eyeY + view.eyeHeightM, b.position.z);
    camera.rotation.set(b.pitch, b.yaw, 0, 'YXZ');
    visitor.sceneId = b.sceneId;
    visitor.x = camera.position.x;
    visitor.y = camera.position.y;
    visitor.z = camera.position.z;
    visitor.yaw = b.yaw;
    visitor.pitch = b.pitch;
    visitor.velocityX = b.velocityX;
    visitor.velocityZ = b.velocityZ;

    if (arrived) b.route = null;
    visitor.remaining = b.route?.remaining ?? (store.tour?.status === 'moving' ? 0 : null);
    if (!b.route && store.travelling && !store.noWay && b.travelId === store.travel.id)
      store.arrive(b.travelId);

    const settling =
      Math.abs(b.position.y - b.eyeY) > 0.001 ||
      Math.abs(b.targetYaw - b.yaw) > 0.0005 ||
      Math.abs(b.targetPitch - b.pitch) > 0.0005 ||
      Math.abs(targetFov - b.fov) > 0.02 ||
      b.position.y > floorY;
    if (moving || settling || steering || (b.route && active) || held.turnLeft || held.turnRight) {
      state.invalidate();
    }
  }, -1);

  return null;
}
