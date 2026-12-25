import { z } from 'zod';

/**
 * Stable identifiers for 3D scenes: the places of the real academy that photos document. They are part of the public
 * contract between the AI action layer, the scene registry (`@itla/scene-config`) and the database (`Room.sceneId`). Renaming one is a breaking change.
 */
export const SCENE_IDS = [
  'academy-exterior',
  'staircase',
  'hall',
  'study-room',
  'kitchen',
  'claude-room',
  'apple-room',
  'scratch-room',
  'microsoft-room',
  'google-room',
  'meta-room',
  'director-room',
] as const;
export const SceneIdSchema = z.enum(SCENE_IDS);
export type SceneId = z.infer<typeof SceneIdSchema>;

/**
 * Rooms as visitors know them; several rooms can share one scene. Allowlist for every navigation the assistant may
 * propose. `ROOM_REGISTRY` in `@itla/scene-config` must describe exactly these rooms (tested there).
 */
export const ROOM_IDS = [
  'entrance',
  'staircase',
  'hall',
  'reception',
  'hr-room',
  'claude-room',
  'apple-room',
  'study-room',
  'scratch-room',
  'microsoft-room',
  /** Room of the director. The id is older than the video that shows the name on the door. */
  'room-7',
  'room-8',
  'meta-room',
  'google-room',
  'openai-room',
  'kitchen',
] as const;
export const RoomIdSchema = z.enum(ROOM_IDS);
export type RoomId = z.infer<typeof RoomIdSchema>;

/**
 * Animation clips the salesperson character is required to ship (docs/BLENDER_CHARACTER_PIPELINE.md).
 * The AI may only request clips from this list — never free-form names.
 */
export const CHARACTER_ANIMATION_IDS = [
  'idle',
  'greeting',
  'waving',
  'talking',
  'explaining',
  'listening',
  'thinking',
  'walking',
  'pointing',
  'goodbye',
] as const;
export const CharacterAnimationIdSchema = z.enum(CHARACTER_ANIMATION_IDS);
export type CharacterAnimationId = z.infer<typeof CharacterAnimationIdSchema>;

export const FACIAL_EXPRESSION_IDS = ['neutral', 'friendly', 'attentive', 'thinking', 'apologetic'] as const;
export const FacialExpressionIdSchema = z.enum(FACIAL_EXPRESSION_IDS);
export type FacialExpressionId = z.infer<typeof FacialExpressionIdSchema>;

/** Database entities use UUID primary keys (docs/DATABASE_SCHEMA.md). */
export const EntityIdSchema = z.uuid();
export type EntityId = z.infer<typeof EntityIdSchema>;

/** Scene-local object identifier as authored in Blender (`IO_<name>` objects, see BLENDER_SCENE_STANDARDS.md). */
export const SceneObjectIdSchema = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'kebab-case object id expected')
  .max(64);
export type SceneObjectId = z.infer<typeof SceneObjectIdSchema>;
