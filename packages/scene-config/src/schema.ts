import { z } from 'zod';
import { LocalizedTextSchema, SceneIdSchema, SceneObjectIdSchema } from '@itla/shared-types';

/** Right-handed, Y-up, metres — glTF space after Blender's Z-up → Y-up export conversion. */
const Vec3Schema = z.tuple([z.number(), z.number(), z.number()]);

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
});

export const ExitSchema = z.object({
  id: SceneObjectIdSchema,
  toScene: SceneIdSchema,
  toEntryPoint: SceneObjectIdSchema,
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

export const InteractiveObjectSchema = z.object({
  id: SceneObjectIdSchema,
  kind: z.enum(INTERACTIVE_OBJECT_KINDS),
  description: z.string().min(1),
});

export const SceneDefinitionSchema = z.object({
  id: SceneIdSchema,
  title: LocalizedTextSchema,
  purpose: z.string().min(1),
  kind: z.enum(['exterior', 'interior']),
  /** Path relative to the asset CDN base URL. Versioned file names are resolved by the asset manifest (Phase 04). */
  glbPath: z.string().regex(/^scenes\/[a-z0-9-]+\/[a-z0-9-]+\.glb$/),
  /** Logical asset keys this scene depends on besides its own GLB (shared props, character, HDRI …). */
  requiredAssets: z.array(z.string().min(1)),
  /** Provisional until the real floor plan is supplied (docs/BLENDER_SCENE_STANDARDS.md §5). */
  dimensions: z.object({
    widthM: z.number().positive(),
    depthM: z.number().positive(),
    heightM: z.number().positive(),
    provisional: z.boolean(),
  }),
  entryPoints: z.array(EntryPointSchema).min(1),
  exits: z.array(ExitSchema),
  camera: z.object({
    mode: z.enum(['first-person', 'orbit-limited']),
    fovDeg: z.number().min(30).max(90),
    near: z.number().positive(),
    far: z.number().positive(),
    eyeHeightM: z.number().positive(),
  }),
  lighting: z.object({
    strategy: z.enum(['baked-lightmap', 'baked-lightmap+dynamic-key', 'dynamic-sun']),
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
