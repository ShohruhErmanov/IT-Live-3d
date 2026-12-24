/** Vertical movement of the visitor (pure, no three.js): gravity pulls the feet to the floor, steps lift them. */
export interface Fall {
  /** Height of the feet. */
  y: number;
  /** Vertical speed, negative = down. */
  speed: number;
}

const GRAVITY = 9.81;
const MAX_FALL_SPEED = 20;
/** Speed at which a step lifts the visitor; faster than any flight of the academy rises while walking. */
const CLIMB_SPEED = 2.6;

/** One time step above the floor height `floorY`. Never ends below the floor. */
export function applyGravity(body: Fall, floorY: number, dt: number): Fall {
  if (body.y < floorY) {
    const y = Math.min(floorY, body.y + CLIMB_SPEED * dt);
    // More than a step below the floor means that the floor was missed: never let the visitor sink in.
    return { y: Math.max(y, floorY - 0.2), speed: 0 };
  }
  const speed = Math.max(-MAX_FALL_SPEED, body.speed - GRAVITY * dt);
  const y = body.y + speed * dt;
  if (y > floorY) return { y, speed };
  // Keeps the speed of a downward flight, so that walking down the stairs is one even movement.
  return { y: floorY, speed: dt > 0 ? Math.max(speed, (floorY - body.y) / dt) : 0 };
}
