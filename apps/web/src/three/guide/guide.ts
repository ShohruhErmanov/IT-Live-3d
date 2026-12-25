import type { SceneId } from '@itla/shared-types';

export type GuideStatus =
  | 'standing'
  | 'turning'
  | 'walking'
  /** A door in front of her is still opening. */
  | 'waiting-door'
  /** The visitor has fallen behind or stands in the way. */
  | 'waiting-visitor';

/** Turning on the spot is no clip: her feet follow the body in small steps (FootPlanter). */
export type GuideClip = 'idle' | 'walking' | 'climbing' | 'descending';

/**
 * Where the receptionist really is. Written once per frame by GuideDriver, read by the figure, the doors and the visitor's
 * own steps, in the same way as `visitor`.
 */
export const guide = {
  /** False until she has a place. */
  present: false,
  sceneId: 'hall' as SceneId,
  /** Feet. */
  x: 0,
  y: 0,
  z: 0,
  /** Turn around the vertical axis; 0 looks along +Z. */
  facing: 0,
  velocityX: 0,
  velocityZ: 0,
  speed: 0,
  status: 'standing' as GuideStatus,
  clip: 'idle' as GuideClip,
  /** Share of the step cycle, where the feet have to meet the treads of the stairs. */
  phase: null as number | null,
  /** Stairs that begin a few steps ahead, and the moment of the step cycle that fits their first tread. */
  stairsAhead: null as { metres: number; phase: number } | null,
  /** Direction of her way a few steps ahead: she looks where she goes. */
  heading: 0,
  /** Metres to her destination; 0 = she is there. */
  remaining: 0,
  /** How much longer the way to her place at the stop is than the visitor's way, see `guideLead`. */
  extra: 0,
  /** Doors on the next metres of her way. */
  needsDoor: (() => false) as (x: number, z: number) => boolean,
  /** Somebody who stands there would be in her way. */
  comesBy: (() => false) as (x: number, z: number) => boolean,
  /** What the narrator is talking about; she turns to it and points. */
  pointAt: null as readonly [number, number, number] | null,
  /** The same while she is pointing; afterwards she looks at the visitor again. */
  showing: null as readonly [number, number, number] | null,
};
