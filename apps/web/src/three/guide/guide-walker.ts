import {
  CORNER_SLACK_M,
  RISER,
  SCENE_REGISTRY,
  STAIR_CLIP,
  findWalkRoute,
  resolveWalk,
  roundCorners,
  type WalkPosition,
} from '@itla/scene-config';
import type { SceneId } from '@itla/shared-types';
import { RouteFollower, nearestTurn } from '../navigation/route-follower';
import type { GuideClip, GuideStatus } from './guide';
import { PERSONAL_M, Passing } from './passing';

const WALK_SPEED = 1.2;
/** Along the floor plan; about one and a half treads per second. */
const STAIR_SPEED = 0.62;
/** Radians per second while turning on the spot, and while following a curve. */
const TURN_SPEED = 2.6;
const CURVE_RATE = 9;
/** She turns on the spot before she sets off in a very different direction. */
const START_TURN = 0.5;
/** Somebody who moves a little is followed by the head only. */
const FACE_TURN = 0.6;

/** The visitor may be this far behind before she slows down, and before she stops. */
const BEHIND = { slow: 3, stop: 4.5 } as const;
/** Nobody jumps around furniture: the body follows its place on the route at most this fast, and the route waits. */
const BODY_SPEED = 2;
const BEHIND_ROUTE_M = 0.15;
/** Somebody stands in the way: she waits politely, then squeezes past. */
const PATIENCE_S = 3;
const DOOR_OPEN = 0.7;

export interface Doorway {
  x: number;
  z: number;
  /** 0 = closed, 1 = open. */
  open: number;
}

export interface Surroundings {
  /** Eyes of the visitor. */
  visitor: { x: number; y: number; z: number };
  doors: Iterable<Doorway>;
  /** How far behind her the visitor is; null while nobody follows. */
  followerDistance: number | null;
  /** Direction she should face while standing. `exact`: for pointing at something. */
  face: { angle: number; exact: boolean };
}

const STOREY_M = 2;

/**
 * Body of the receptionist: walks along the same checked routes as the visitor, turns, waits for doors and people. Pure
 * movement without three.js; what she says and which gesture she makes is decided elsewhere.
 */
export class GuideWalker {
  position: WalkPosition;
  sceneId: SceneId;
  facing = 0;
  status: GuideStatus = 'standing';
  clip: GuideClip = 'idle';
  phase: number | null = null;
  speed = 0;
  private route: RouteFollower | null = null;
  /** Step to the side for the visitor, in addition to the place on the route. */
  private readonly aside = new Passing();
  private lag = 0;
  private turning = false;
  private blockedFor = 0;

  constructor(at: WalkPosition, sceneId: SceneId) {
    this.position = { ...at };
    this.sceneId = sceneId;
  }

  get remaining(): number {
    return this.route?.remaining ?? 0;
  }

  /** Stands at a place at once. Only for the start and for a walk that the visitor skips. */
  place(at: WalkPosition, facing: number): void {
    this.halt();
    this.position = { ...at };
    this.facing = facing;
    this.locate();
  }

  /** Sets off. False = no way leads there; she then stays where she is. */
  goTo(to: WalkPosition): boolean {
    // In a curve or beside somebody she can be a few centimetres off the walk areas.
    const { x, z } = this.position;
    const floor = resolveWalk(SCENE_REGISTRY, this.position, x, z, this.sceneId);
    const route = floor && findWalkRoute(SCENE_REGISTRY, floor, to);
    if (!route) return false;
    this.route = new RouteFollower([this.position, ...roundCorners(SCENE_REGISTRY, route)]);
    this.aside.reset();
    this.lag = 0;
    this.turning = Math.abs(this.turnTo(this.heading())) > START_TURN && this.route.length > 0.3;
    return true;
  }

  halt(): void {
    this.route = null;
    this.turning = false;
    this.speed = 0;
    this.blockedFor = 0;
  }

  update(dt: number, around: Surroundings): void {
    this.phase = null;
    this.clip = 'idle';
    this.status = 'standing';
    const before = this.position;
    if (this.route && this.route.remaining > 0.005) this.walk(this.route, dt, around);
    else {
      this.route = null;
      this.stand(dt, around);
    }
    const moved = Math.hypot(this.position.x - before.x, this.position.z - before.z);
    this.speed = dt > 0 ? moved / dt : 0;
  }

  private walk(route: RouteFollower, dt: number, around: Surroundings): void {
    if (this.turning) {
      this.turnBody(this.heading(), dt);
      if (this.turning) return;
    }
    const slope = (route.ahead(0.06).y - route.ahead(-0.06).y) / 0.12;
    const stairs = Math.abs(slope) > 0.2;
    let top = stairs ? STAIR_SPEED : WALK_SPEED;

    if (around.followerDistance !== null) {
      const behind = around.followerDistance;
      top *= 1 - Math.min(1, Math.max(0, (behind - BEHIND.slow) / (BEHIND.stop - BEHIND.slow)));
      if (top < 0.05) this.status = 'waiting-visitor';
    }
    if (this.isDoorInTheWay(route, around.doors)) {
      top = 0;
      this.status = 'waiting-door';
    }
    const { visitor } = around;
    const isBlocked = this.aside.update(
      {
        here: route.ahead(0),
        heading: this.heading(),
        remaining: route.remaining,
        speed: route.currentSpeed,
        position: this.position,
        sceneId: this.sceneId,
        other: this.isOnThisStorey(visitor) ? visitor : null,
      },
      dt,
    );
    if (isBlocked) {
      this.blockedFor += dt;
      if (this.blockedFor < PATIENCE_S) {
        top = 0;
        this.status = 'waiting-visitor';
      } else top = Math.min(top, 0.4);
    } else this.blockedFor = Math.max(0, this.blockedFor - dt);

    if (this.lag > BEHIND_ROUTE_M) top = Math.min(top, 0.2);
    const step = route.advance(top, dt);
    this.moveTo({ x: step.x + this.aside.x, y: route.ahead(0).y, z: step.z + this.aside.z }, dt);
    this.facing += this.turnTo(this.heading()) * (1 - Math.exp(-CURVE_RATE * dt));
    if (route.currentSpeed < 0.08) return;
    if (this.status === 'standing') this.status = 'walking';
    if (!stairs) this.clip = 'walking';
    else {
      this.clip = slope > 0 ? 'climbing' : 'descending';
      this.phase = stairPhase(this.position.y, this.clip);
    }
  }

  private stand(dt: number, { face }: Surroundings): void {
    const off = Math.abs(this.turnTo(face.angle));
    if (!this.turning) this.turning = off > (face.exact ? 0.15 : FACE_TURN);
    if (this.turning) this.turnBody(face.angle, dt);
  }

  /** Turns on the spot with small steps, until she looks in that direction. */
  private turnBody(angle: number, dt: number): void {
    const off = this.turnTo(angle);
    const step = Math.min(Math.abs(off), Math.min(TURN_SPEED, 0.6 + Math.abs(off) * 3) * dt);
    this.facing += Math.sign(off) * step;
    this.turning = Math.abs(this.turnTo(angle)) > 0.04;
    this.status = 'turning';
    this.clip = 'turning';
  }

  private turnTo(angle: number): number {
    return nearestTurn(angle, this.facing) - this.facing;
  }

  /** Direction of the way a short step ahead. */
  private heading(): number {
    const from = this.route!.ahead(0);
    const to = this.route!.ahead(0.35);
    const [dx, dz] = [to.x - from.x, to.z - from.z];
    // The last centimetres have no direction worth turning to.
    return Math.hypot(dx, dz) < 0.12 ? this.facing : Math.atan2(dx, dz);
  }

  /** The next metres of her way lead through this doorway. */
  readonly needsDoor = (x: number, z: number): boolean => {
    // Nobody closes a door on her.
    if (Math.hypot(this.position.x - x, this.position.z - z) < 0.8) return true;
    const { route } = this;
    if (!route) return false;
    for (let metres = 0; metres <= 2.6; metres += 0.2) {
      const p = route.ahead(metres);
      if (Math.hypot(p.x - x, p.z - z) < 0.5) return true;
    }
    return false;
  };

  private isDoorInTheWay(route: RouteFollower, doors: Iterable<Doorway>): boolean {
    const here = route.ahead(0);
    for (const { x, z, open } of doors) {
      if (open >= DOOR_OPEN || Math.hypot(here.x - x, here.z - z) < 0.45) continue;
      for (const metres of [0.3, 0.6, 0.9]) {
        const p = route.ahead(metres);
        if (Math.hypot(p.x - x, p.z - z) < 0.35) return true;
      }
    }
    return false;
  }

  private isOnThisStorey(visitor: Surroundings['visitor']): boolean {
    return Math.abs(visitor.y - 1.6 - this.position.y) < STOREY_M;
  }

  /** The rest of her way leads past this place so closely that somebody there would be in the way. */
  readonly comesBy = (x: number, z: number): boolean => {
    const { route } = this;
    for (let metres = 0; route && metres < route.remaining; metres += 0.25) {
      const p = route.ahead(metres);
      if (Math.hypot(p.x - x, p.z - z) < PERSONAL_M) return true;
    }
    return false;
  };

  private moveTo(target: WalkPosition, dt: number): void {
    const { y } = target;
    const [dx, dz] = [target.x - this.position.x, target.z - this.position.z];
    const share = Math.min(1, (BODY_SPEED * dt) / Math.max(1e-6, Math.hypot(dx, dz)));
    const [x, z] = [this.position.x + dx * share, this.position.z + dz * share];
    const floor = resolveWalk(SCENE_REGISTRY, { ...this.position, y }, x, z, this.sceneId);
    if (!floor) return;
    // Curves around the end of a wall may leave the walk areas by a few centimetres (see roundCorners).
    const isCurve = Math.hypot(floor.x - x, floor.z - z) <= CORNER_SLACK_M + 0.01;
    const to = isCurve ? { x, z } : floor;
    // Back from the curve to the edge of the floor: in steps, too.
    const [sx, sz] = [to.x - this.position.x, to.z - this.position.z];
    const part = Math.min(1, (BODY_SPEED * dt) / Math.max(1e-6, Math.hypot(sx, sz)));
    this.position = { x: this.position.x + sx * part, y: floor.y, z: this.position.z + sz * part };
    this.sceneId = floor.sceneId;
    this.lag = Math.hypot(target.x - this.position.x, target.z - this.position.z);
  }

  private locate(): void {
    const { x, z } = this.position;
    this.sceneId = resolveWalk(SCENE_REGISTRY, this.position, x, z, this.sceneId)?.sceneId ?? this.sceneId;
  }
}

/** Moment of the climbing clip at which a shoe meets the middle of a tread; those lie at whole multiples of the riser. */
export function stairPhase(height: number, way: 'climbing' | 'descending'): number {
  const { goingM, reachM, touchDown } = STAIR_CLIP[way];
  const reach = reachM / goingM;
  const treads = way === 'climbing' ? height / RISER + reach : reach - height / RISER;
  const phase = touchDown + treads / 2;
  return phase - Math.floor(phase);
}
