import { SCENE_REGISTRY, resolveWalk, type WalkPosition } from '@itla/scene-config';
import type { SceneId } from '@itla/shared-types';

/** People pass each other with this distance between their middles. */
export const PERSONAL_M = 0.6;
const TOUCHING_M = 0.42;
/** The way past somebody is planned from here on. */
const PASS_AHEAD_M = 1.6;

interface Walk {
  /** Place on the route, and the direction in which it goes on. */
  here: { x: number; z: number };
  heading: number;
  remaining: number;
  speed: number;
  /** Where the body is now, for the free floor around it. */
  position: WalkPosition;
  sceneId: SceneId;
  /** Who stands there; null = nobody on this storey. */
  other: { x: number; z: number } | null;
}

/** A step to the side of the route, past somebody, on the side with more room. */
export class Passing {
  x = 0;
  z = 0;
  private side = 0;

  reset(): void {
    this.x = this.z = this.side = 0;
  }

  /** True = there is no way past. */
  update({ here, heading, remaining, speed, position, sceneId, other }: Walk, dt: number): boolean {
    const right = { x: Math.cos(heading), z: -Math.sin(heading) };
    const forward = { x: Math.sin(heading), z: Math.cos(heading) };
    const [dx, dz] = other ? [other.x - here.x, other.z - here.z] : [Infinity, 0];
    const along = dx * forward.x + dz * forward.z;
    const across = dx * right.x + dz * right.z;
    let offset = 0;
    let blocked = false;
    if (
      other &&
      along > -PERSONAL_M &&
      along < Math.min(PASS_AHEAD_M, remaining + PERSONAL_M) &&
      Math.abs(across) < PERSONAL_M
    ) {
      const sides = [-1, 1].map((side) => {
        const wanted = across + side * PERSONAL_M;
        const beside = Math.max(0, along);
        const x = here.x + forward.x * beside + right.x * wanted;
        const z = here.z + forward.z * beside + right.z * wanted;
        const floor = resolveWalk(SCENE_REGISTRY, position, x, z, sceneId);
        const missing = floor ? Math.hypot(floor.x - x, floor.z - z) : PERSONAL_M;
        // Once decided for a side, nobody hesitates between both.
        const change = side === this.side ? 0 : 0.25;
        return { side, wanted, missing, cost: Math.abs(wanted) + 4 * missing + change };
      });
      const best = sides[0]!.cost <= sides[1]!.cost ? sides[0]! : sides[1]!;
      this.side = best.side;
      offset = best.wanted;
      blocked = along > 0.1 && best.missing > PERSONAL_M - TOUCHING_M;
    }
    // Only while walking, never sliding on the spot.
    const rate = 1 - Math.exp(-4 * Math.min(1, speed / 0.6) * dt);
    this.x += (right.x * offset - this.x) * rate;
    this.z += (right.z * offset - this.z) * rate;
    return blocked;
  }
}
