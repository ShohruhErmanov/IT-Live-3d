import type { WalkPosition } from '@itla/scene-config';

/** Distance ahead of the visitor that the view turns to; short enough to look into a corner before turning. */
const LOOK_AHEAD_M = 1.4;
/** `gain`: setting off and arriving; `brake`: slowing down for somebody or something in the way. Metres per second squared. */
const VISITOR_PACE = { gain: 2.4, brake: 5 } as const;

export interface RouteStep {
  x: number;
  z: number;
  /** Direction to look in while walking, radians. */
  yaw: number;
  /** Tilt that follows the slope of the stairs, radians. */
  pitch: number;
  /** Metres left. */
  remaining: number;
}

/** Walks along a polyline with a soft start and a soft stop. */
export class RouteFollower {
  readonly length: number;
  private readonly marks: number[] = [0];
  private travelled = 0;
  private speed = 0;

  constructor(
    private readonly points: readonly WalkPosition[],
    private readonly pace: { gain: number; brake: number } = VISITOR_PACE,
  ) {
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1]!, points[i]!];
      this.marks.push(this.marks[i - 1]! + Math.hypot(b.x - a.x, b.z - a.z));
    }
    this.length = this.marks[this.marks.length - 1]!;
  }

  /** Metres left. */
  get remaining(): number {
    return this.length - this.travelled;
  }

  get currentSpeed(): number {
    return this.speed;
  }

  /** Point of the route `metres` ahead of here (behind it if negative). */
  ahead(metres: number): WalkPosition {
    return this.pointAt(this.travelled + metres);
  }

  pointAt(distance: number): WalkPosition {
    const d = Math.min(this.length, Math.max(0, distance));
    let i = 1;
    while (i < this.marks.length - 1 && this.marks[i]! < d) i++;
    const a = this.points[i - 1]!;
    const b = this.points[i] ?? a;
    const span = (this.marks[i] ?? 0) - this.marks[i - 1]!;
    const t = span > 0 ? (d - this.marks[i - 1]!) / span : 1;
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t };
  }

  advance(topSpeed: number, dt: number): RouteStep {
    const { gain, brake } = this.pace;
    const braking = Math.sqrt(2 * gain * Math.max(0, this.length - this.travelled));
    this.speed =
      this.speed > topSpeed
        ? Math.max(topSpeed, this.speed - brake * dt)
        : Math.min(topSpeed, this.speed + gain * dt);
    this.speed = Math.min(this.speed, Math.max(0.15, braking));
    this.travelled = Math.min(this.length, this.travelled + this.speed * dt);
    const here = this.pointAt(this.travelled);
    const from = this.pointAt(Math.min(this.travelled, this.length - 0.3));
    const ahead = this.pointAt(this.travelled + LOOK_AHEAD_M);
    const run = Math.hypot(ahead.x - from.x, ahead.z - from.z);
    return {
      x: here.x,
      z: here.z,
      yaw: Math.atan2(from.x - ahead.x, from.z - ahead.z),
      pitch: run > 0.01 ? Math.atan2(ahead.y - from.y, run) * 0.45 : 0,
      remaining: this.remaining,
    };
  }
}

/** Same direction as `angle`, at most half a turn away from `reference`. */
export function nearestTurn(angle: number, reference: number): number {
  const turn = 2 * Math.PI;
  return angle + Math.round((reference - angle) / turn) * turn;
}
