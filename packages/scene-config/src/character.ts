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

/** What the clip `walking` covers at its normal speed: metres per second. Slower or faster steps play it slower or faster. */
export const WALK_CLIP_SPEED = 1.1;
/** Small steps on the spot. Not in CHARACTER_ANIMATION_IDS, because only the way of the figure decides when it is played. */
export const TURNING_CLIP = 'ACT_turning';
/**
 * Two treads of the straight flights in one cycle. The left shoe touches down at `touchDown` (share of the cycle), and its
 * middle is then `reachM` ahead of the figure.
 */
export const STAIR_CLIP = {
  climbing: { name: 'ACT_climbing', goingM: 0.28, reachM: 0.153, touchDown: 0.25 },
  descending: { name: 'ACT_descending', goingM: 0.28, reachM: 0.153, touchDown: 0.25 },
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

/** Mouth positions driven by the sound of the voice. A model without them falls back to MOUTH_MORPHS. */
export const VISEME_MORPHS = {
  open: 'viseme_aa',
  wide: 'viseme_I',
  round: 'viseme_O',
  hiss: 'viseme_SS',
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

/** Limits a model must keep; checked by `scripts/validate-character.mjs`. */
export const CHARACTER_LIMITS = {
  maxBones: 75,
  maxMorphTargets: 32,
  maxMaterials: 3,
  maxTriangles: { desktop: 50_000, mobile: 20_000 },
  heightM: [1.55, 1.9],
} as const;
