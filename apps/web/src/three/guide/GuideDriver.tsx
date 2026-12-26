import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  GUIDED_TOUR,
  POINTING_ANGLE,
  RECEPTIONIST_CHARACTER,
  SCENE_REGISTRY,
  findWalkRoute,
  getRoom,
  getScene,
  resolveWalk,
  type WalkPosition,
} from '@itla/scene-config';
import { tourRoom, useExperienceStore } from '../../state/experience-store';
import { tourStop } from '../../state/tour-content';
import { doorways } from '../academy/door-motion';
import { getEntryPoint } from '../navigation/scene-graph';
import { RouteFollower } from '../navigation/route-follower';
import { visitor } from '../navigation/visitor';
import { guideLead } from './following';
import { guide } from './guide';
import { GuideWalker } from './guide-walker';
import { isWithinHearing, unseenStart } from './shortcut';

type Point = readonly [number, number, number];
const toPosition = ([x, y, z]: Point): WalkPosition => ({ x, y, z });
const direction = (from: { x: number; z: number }, x: number, z: number) =>
  Math.atan2(x - from.x, z - from.z);

/** Her usual place in the hall, and the direction from which visitors come. */
function homePlace(): { at: WalkPosition; facing: number } {
  const { sceneId, anchorId } = RECEPTIONIST_CHARACTER;
  const { position, interaction } = getScene(sceneId).interactiveObjects.find((o) => o.id === anchorId)!;
  if (interaction?.type !== 'receptionist') throw new Error(`"${anchorId}" is not the receptionist's place`);
  const [x, y, z] = interaction.standAt;
  const at = { x: position[0], y, z: position[2] };
  return { at, facing: direction(at, x, z) };
}

/** Length of the visitor's way to a place; null without one. */
function visitorsWay(to: WalkPosition): number | null {
  const at = { x: visitor.x, y: visitor.y - 1.6, z: visitor.z };
  const floor = resolveWalk(SCENE_REGISTRY, at, at.x, at.z, visitor.sceneId);
  const route = floor && findWalkRoute(SCENE_REGISTRY, floor, to);
  return route && new RouteFollower(route).length;
}

/** Within this distance she turns to the visitor while standing. */
const COMPANY_M = 5;
/** How long she keeps pointing before she turns back to the visitor. */
const POINTING_S = 3;
/** She pauses for a moment before she walks back, so that a new wish does not find her on the way. */
const HOME_AFTER_S = 2;

/**
 * Decides where the receptionist goes: with the visitor to the stop of the tour, otherwise back to her place. Independent
 * of the 3D model, so that the tour also works while the figure is loading or cannot be loaded.
 */
export function GuideDriver({ active }: { active: boolean }) {
  const state = useRef<{
    walker: GuideWalker;
    /** Journey she is on: number of the visitor's journey, or her way home. */
    task: number | 'home' | 'waiting';
    started: boolean;
    facing: number;
    idleFor: number;
    pointedFor: number;
    pointAt: Point | null;
  } | null>(null);

  useFrame((frame, frameTime) => {
    const dt = Math.min(frameTime, 0.05);
    const store = useExperienceStore.getState();
    const { tour, travel, started } = store;
    if (!state.current || (state.current.started && !started)) {
      const { at, facing } = homePlace();
      const walker = new GuideWalker(at, RECEPTIONIST_CHARACTER.sceneId);
      walker.place(at, facing);
      state.current = {
        walker,
        task: 'home',
        started: false,
        facing,
        idleFor: 0,
        pointedFor: 0,
        pointAt: null,
      };
    }
    const s = state.current;
    const { walker } = s;
    if (!active) return;

    if (!s.started) {
      s.started = true;
      // The tour from the street begins with her at the entrance; nobody has seen her elsewhere yet.
      const { guideAt } = GUIDED_TOUR.find((stop) => stop.roomId === 'entrance')!;
      if (tour && !tour.single) walker.place(toPosition(guideAt), 0);
    }

    if (tour) {
      const stop = tourStop(tourRoom(tour));
      const entry = toPosition(
        getEntryPoint({ sceneId: getRoom(stop.roomId).sceneId, entryPointId: stop.entryPointId }).position,
      );
      s.idleFor = 0;
      if (tour.status === 'moving' && s.task !== travel.id) {
        s.task = travel.id;
        const target = toPosition(stop.guideAt);
        s.facing = direction(target, entry.x, entry.z);
        guide.extra = (visitorsWay(target) ?? 0) - (visitorsWay(entry) ?? 0);
        // Only when the visitor has chosen to skip the way; otherwise she walks or says that she cannot.
        if (travel.style === 'cut') walker.place(target, s.facing);
        else {
          const start = unseenStart(walker.position, target, visitor.sceneId);
          if (start) walker.place(start.at, start.facing);
          if (!walker.goTo(target)) store.reportNoWay();
        }
      } else if (tour.status === 'paused' && s.task !== 'waiting') {
        s.task = 'waiting';
        if (!tour.guideThere) walker.halt();
      }
    } else if (s.task !== 'home') {
      if (s.idleFor === 0) walker.halt();
      s.idleFor += dt;
      if (s.idleFor > HOME_AFTER_S) {
        const { at, facing } = homePlace();
        s.task = 'home';
        s.facing = facing;
        // Without a way back she simply stays where she is.
        walker.goTo(at);
      }
    }

    const distance = Math.hypot(
      visitor.x - walker.position.x,
      visitor.y - 1.6 - walker.position.y,
      visitor.z - walker.position.z,
    );
    // Pointing first, then back to the listener.
    if (guide.pointAt !== s.pointAt) {
      s.pointAt = guide.pointAt;
      s.pointedFor = 0;
    }
    const isPointing = s.pointAt !== null && s.pointedFor < POINTING_S;
    if (isPointing && walker.status === 'standing') s.pointedFor += dt;
    const { position } = walker;
    const angle = isPointing
      ? direction(position, s.pointAt![0], s.pointAt![2]) - POINTING_ANGLE
      : distance < COMPANY_M && distance > 0.3
        ? direction(position, visitor.x, visitor.z)
        : s.facing;

    const isFollowed =
      visitor.remaining !== null && guideLead(visitor.remaining, walker.remaining, guide.extra) > 0;
    walker.update(dt, {
      visitor,
      doors: doorways.values(),
      followerDistance: tour?.status === 'moving' && isFollowed ? distance : null,
      face: { angle, exact: isPointing },
    });

    const { x, y, z } = walker.position;
    guide.velocityX = dt > 0 ? (x - guide.x) / dt : 0;
    guide.velocityZ = dt > 0 ? (z - guide.z) / dt : 0;
    Object.assign(guide, {
      present: true,
      sceneId: walker.sceneId,
      x,
      y,
      z,
      facing: walker.facing,
      speed: walker.speed,
      status: walker.status,
      clip: walker.clip,
      phase: walker.phase,
      stairsAhead: walker.stairsAhead,
      heading: walker.lookAhead,
      remaining: walker.remaining,
      needsDoor: walker.needsDoor,
      comesBy: walker.comesBy,
      showing: isPointing ? s.pointAt : null,
    });
    if (
      tour?.status === 'moving' &&
      s.task === travel.id &&
      isWithinHearing(tourRoom(tour), walker.remaining)
    )
      store.guideArrived();
    if (walker.remaining > 0 || walker.status === 'turning' || isPointing || (!tour && s.task !== 'home')) {
      frame.invalidate();
    }
  }, -2);

  return null;
}
