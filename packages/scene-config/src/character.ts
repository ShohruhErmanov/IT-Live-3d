import type { CharacterAnimationId } from '@itla/shared-types';

/**
 * Contract between the receptionist's 3D model and the web app (docs/BLENDER_CHARACTER_PIPELINE.md). The model is made by
 * `blender/scripts/build_receptionist.py`, `pnpm academy:character` writes the files the browser loads.
 */
export const RECEPTIONIST_CHARACTER: ReceptionistCharacter = {
  sceneId: 'hall',
  /** Interactive object at whose place the figure stands, feet on the floor. */
  anchorId: 'salesperson-anchor',
};

/**
 * Two ways of walking on the level, mixed according to the speed: slow steps are also shorter ones. `speed` is what the clip covers in
 * metres per second, `cycle` its length in seconds, `stance` the share of the cycle a foot is on the floor. The same numbers are in
 * blender/scripts/receptionist_motion.py; the test next to this file measures the exported clips.
 */
export const WALK_CLIPS = {
  strolling: { name: 'ACT_strolling', speed: 0.55, cycle: 1.42, stance: 0.66 },
  walking: { name: 'ACT_walking', speed: 1.15, cycle: 1.08, stance: 0.63 },
} as const;
/** Moment of all step clips at which the left heel touches the floor; the right one follows half a cycle later. */
export const LEFT_TOUCH_DOWN = 0.25;
/**
 * Two treads of the straight flights in one cycle. The left shoe touches down at `touchDown` (share of the cycle), and its
 * middle is then `reachM` ahead of the figure.
 */
export const STAIR_CLIP = {
  climbing: { name: 'ACT_climbing', goingM: 0.28, reachM: 0.153, touchDown: LEFT_TOUCH_DOWN, stance: 0.62 },
  descending: {
    name: 'ACT_descending',
    goingM: 0.28,
    reachM: 0.153,
    touchDown: LEFT_TOUCH_DOWN,
    stance: 0.62,
  },
} as const;
/** The gesture `pointing` shows to her left: radians between the direction she faces and her arm. */
export const POINTING_ANGLE = Math.PI / 4;

export interface ReceptionistCharacter {
  sceneId: 'hall';
  anchorId: string;
}

/** Actions are exported as `ACT_<id>`. */
export const characterClipName = (id: CharacterAnimationId) => `ACT_${id}`;

/** Without this clip a model cannot be used at all; every other missing clip falls back to a similar one. */
export const REQUIRED_CLIP: CharacterAnimationId = 'idle';

/** What to play instead of a clip the model does not have. Chains end at `idle`. */
export const CLIP_FALLBACK: Record<CharacterAnimationId, CharacterAnimationId> = {
  idle: 'idle',
  greeting: 'waving',
  waving: 'talking',
  goodbye: 'waving',
  talking: 'idle',
  explaining: 'talking',
  pointing: 'explaining',
  listening: 'idle',
  thinking: 'listening',
  walking: 'idle',
};

/** Clips that run until the next state; the others are gestures that play once and return to the state behind them. */
export const LOOPING_CLIPS: readonly CharacterAnimationId[] = [
  'idle',
  'talking',
  'explaining',
  'listening',
  'thinking',
  'walking',
];

/** Mouth positions driven by the voice. A model without them falls back to MOUTH_MORPHS. */
export const VISEME_MORPHS = {
  open: 'viseme_aa',
  half: 'viseme_E',
  wide: 'viseme_I',
  round: 'viseme_O',
  narrow: 'viseme_U',
  hiss: 'viseme_SS',
  closed: 'viseme_PP',
  bite: 'viseme_FF',
} as const;
/** Morph targets that can open the mouth, best first. A model with none of them speaks with gestures only. */
export const MOUTH_MORPHS = ['jawOpen', 'viseme_aa'] as const;
export const BLINK_MORPHS = ['eyeBlinkLeft', 'eyeBlinkRight'] as const;
/** Expressions, mixed in according to what the receptionist is doing. */
export const EXPRESSION_MORPHS = {
  smile: ['mouthSmileLeft', 'mouthSmileRight'],
  attention: ['browInnerUp'],
} as const;
/** Bone that turns towards the visitor. A model without it simply looks ahead. */
export const HEAD_BONE = 'Head';
/** End of the heel of the shoe, seen from the ankle of the standing figure, in metres. */
export const HEEL_FROM_ANKLE = { down: 0.066, back: 0.037 } as const;
/** Bones that take part when she looks to the side, with their share of the turn. */
export const LOOK_BONES = { spine_03: 0.18, neck_01: 0.32, [HEAD_BONE]: 0.5 } as const;

/** Limits a model must keep; checked by `scripts/validate-character.mjs`. */
export const CHARACTER_LIMITS = {
  maxBones: 75,
  maxMorphTargets: 32,
  maxMaterials: 3,
  maxTriangles: { desktop: 50_000, mobile: 20_000 },
  heightM: [1.55, 1.9],
} as const;
