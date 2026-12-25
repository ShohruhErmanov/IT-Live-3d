import { z } from 'zod';
import { LocalizedTextSchema, RoomIdSchema, SceneIdSchema, SceneObjectIdSchema } from '@itla/shared-types';

/**
 * Right-handed, Y-up, metres — glTF space after Blender's Z-up → Y-up export conversion. All scenes share the origin of
 * the academy model, so a position means the same place in every scene.
 */
const Vec3Schema = z.tuple([z.number(), z.number(), z.number()]);

/** GLB modules exported by `pnpm academy:3d` to `blender/exports/rooms/<module>.glb`. */
export const ACADEMY_MODULES = [
  'exterior',
  'stairs',
  'hall',
  'study-room',
  'kitchen',
  /** Claude, Apple */
  'rooms-south',
  /** Scratch, Microsoft */
  'rooms-east',
  /** Google, Meta, Director */
  'rooms-north',
  /** Plain volumes behind the glass of rooms that nobody has filmed. */
  'back-rooms',
] as const;
export const AcademyModuleSchema = z.enum(ACADEMY_MODULES);
export type AcademyModule = z.infer<typeof AcademyModuleSchema>;

export const WalkAreaSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('floor'),
    id: SceneObjectIdSchema,
    minX: z.number(),
    maxX: z.number(),
    minZ: z.number(),
    maxZ: z.number(),
    /** Floor height at both Z ends; different values describe a slope (e.g. the porch steps). */
    yAtMinZ: z.number(),
    yAtMaxZ: z.number(),
  }),
  z.object({
    kind: z.literal('stairs'),
    id: SceneObjectIdSchema,
    /** Walking line; heights run through the middle of the treads. */
    path: z.array(Vec3Schema).min(2),
    halfWidthM: z.number().positive(),
  }),
]);
export type WalkArea = z.infer<typeof WalkAreaSchema>;

export const QualityBudgetSchema = z.object({
  /** Rendered triangles for the whole scene including the character. */
  triangles: z.number().int().positive(),
  drawCalls: z.number().int().positive(),
  /** Estimated GPU texture memory after KTX2 transcoding. */
  textureMemoryMB: z.number().positive(),
  /** Compressed transfer size of the scene GLB (excluding the shared character GLB). */
  transferSizeMB: z.number().positive(),
});
export type QualityBudget = z.infer<typeof QualityBudgetSchema>;

export const EntryPointSchema = z.object({
  id: SceneObjectIdSchema,
  position: Vec3Schema,
  /** Initial view direction around the Y axis in degrees (0 = looking towards -Z). */
  yawDeg: z.number().min(-180).max(180),
  /** Initial tilt in degrees, positive = up. */
  pitchDeg: z.number().min(-60).max(60),
});

export const ExitSchema = z.object({
  id: SceneObjectIdSchema,
  toScene: SceneIdSchema,
  toEntryPoint: SceneObjectIdSchema,
});

/** A named place inside the scene that the visitor can jump to. */
export const ViewpointSchema = z.object({
  entryPointId: SceneObjectIdSchema,
  title: LocalizedTextSchema,
  /** `unseen`: a room front whose interior was never photographed; the model shows an empty shell behind the glass. */
  interior: z.enum(['modelled', 'unseen']),
});

export const INTERACTIVE_OBJECT_KINDS = [
  'character-anchor',
  'info-point',
  'video-screen',
  'project-display',
  'course-display',
  'door',
  'booking-desk',
] as const;

/** What happens when the visitor uses an object. Every variant has a real effect; content that does not exist is left out. */
export const InteractionSchema = z.discriminatedUnion('type', [
  /** Turns to the object, zooms in and shows a short text. */
  z.object({
    type: z.literal('inspect'),
    title: LocalizedTextSchema,
    text: LocalizedTextSchema,
    /** Distance from which the object can be used. */
    reachM: z.number().positive(),
    /** Field of view while looking at it. */
    fovDeg: z.number().min(10).max(60),
    /** Good place to stand, for visitors who choose the object from the list. */
    standAt: Vec3Schema,
  }),
  /** Shows the card of a room (its texts are in ROOM_REGISTRY). */
  z.object({
    type: z.literal('room'),
    roomId: SceneObjectIdSchema,
    reachM: z.number().positive(),
    fovDeg: z.number().min(10).max(60),
  }),
  /** Walks through an exit of the scene. */
  z.object({
    type: z.literal('exit'),
    exitId: SceneObjectIdSchema,
    reachM: z.number().positive(),
  }),
  /** Opens the conversation with the virtual receptionist. */
  z.object({
    type: z.literal('receptionist'),
    reachM: z.number().positive(),
    standAt: Vec3Schema,
  }),
]);
export type Interaction = z.infer<typeof InteractionSchema>;

export const InteractiveObjectSchema = z.object({
  id: SceneObjectIdSchema,
  kind: z.enum(INTERACTIVE_OBJECT_KINDS),
  description: z.string().min(1),
  /** Middle of the object, or of the sign that stands for it. */
  position: Vec3Schema,
  /** Moves the marker up (+) or down (-) from the middle, so that it does not cover the lettering of a sign. */
  markerOffsetM: z.number().min(-1).max(1).optional(),
  /** Missing = reserved place that the visitor does not see (e.g. where a future exhibit will stand). */
  interaction: InteractionSchema.optional(),
});
export type InteractiveObject = z.infer<typeof InteractiveObjectSchema>;

export const ROOM_CATEGORIES = [
  'entrance',
  'circulation',
  'reception',
  'administration',
  'classroom',
  'coworking',
  'service',
  /** The purpose is not known to the project. */
  'unspecified',
] as const;

/** A room of the academy as visitors know it. Several rooms can belong to one scene (rooms 0, 1, 8 and 11 are fronts in the hall). */
export const RoomSchema = z.object({
  id: RoomIdSchema,
  name: LocalizedTextSchema,
  description: LocalizedTextSchema,
  category: z.enum(ROOM_CATEGORIES),
  sceneId: SceneIdSchema,
  /** `unseen`: only the front is modelled, the interior was never photographed. */
  interior: z.enum(['modelled', 'unseen']),
  /** Where a visitor arrives. */
  entryPointId: SceneObjectIdSchema,
  /** Exit of the scene through which the visitor leaves; null for fronts, where nobody goes in. */
  exitId: SceneObjectIdSchema.nullable(),
  /** Interactive objects of the scene that belong to the room. */
  interactionPoints: z.array(SceneObjectIdSchema),
});
export type Room = z.infer<typeof RoomSchema>;

/** One or two sentences that are spoken in one go, and what the guide points at meanwhile. */
export const TourPartSchema = z.object({
  text: LocalizedTextSchema,
  /** Usable object of the scene of the stop. */
  pointAt: SceneObjectIdSchema.optional(),
});
export type TourPart = z.infer<typeof TourPartSchema>;

export const TourStopSchema = z.object({
  /** The same as the id of the room: every room is explained once. */
  roomId: RoomIdSchema,
  /** Entry point of the scene from which the visitor looks at the room. */
  entryPointId: SceneObjectIdSchema,
  /** Where the guide stands while explaining, feet on the floor; beside the view, not in front of it. */
  guideAt: Vec3Schema,
  parts: z.array(TourPartSchema).min(1).max(4),
});
export type TourStop = z.infer<typeof TourStopSchema>;

export const SceneDefinitionSchema = z.object({
  id: SceneIdSchema,
  title: LocalizedTextSchema,
  purpose: z.string().min(1),
  kind: z.enum(['exterior', 'interior']),
  /** Modules that can be seen from inside this scene; everything else is hidden. */
  modules: z.array(AcademyModuleSchema).min(1),
  /** Logical asset keys this scene depends on besides its modules (character …). */
  requiredAssets: z.array(z.string().min(1)),
  /** Approximate extent, estimated from photos; provisional until the academy supplies a real measurement. */
  dimensions: z.object({
    widthM: z.number().positive(),
    depthM: z.number().positive(),
    heightM: z.number().positive(),
    provisional: z.boolean(),
  }),
  entryPoints: z.array(EntryPointSchema).min(1),
  exits: z.array(ExitSchema),
  viewpoints: z.array(ViewpointSchema),
  walkAreas: z.array(WalkAreaSchema).min(1),
  camera: z.object({
    mode: z.enum(['first-person', 'orbit-limited']),
    fovDeg: z.number().min(30).max(90),
    near: z.number().positive(),
    far: z.number().positive(),
    eyeHeightM: z.number().positive(),
  }),
  lighting: z.object({
    /** `realtime-unbaked`: image-based light only, until lightmaps are baked. */
    strategy: z.enum(['realtime-unbaked', 'baked-lightmap', 'baked-lightmap+dynamic-key', 'dynamic-sun']),
    environmentMap: z.string().min(1),
    shadows: z.enum(['baked-only', 'contact', 'realtime-key']),
  }),
  interactiveObjects: z.array(InteractiveObjectSchema),
  loading: z.object({
    strategy: z.enum(['preload', 'on-enter']),
    /** Scenes to prefetch (network only, no GPU upload) while this scene is active. */
    prefetch: z.array(SceneIdSchema),
  }),
  budgets: z.object({
    desktop: QualityBudgetSchema,
    mobile: QualityBudgetSchema,
  }),
});
export type SceneDefinition = z.infer<typeof SceneDefinitionSchema>;
