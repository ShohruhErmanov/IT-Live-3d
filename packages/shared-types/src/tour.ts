import { z } from 'zod';
import { TOUR_SPEECH } from './admin.js';
import { RoomIdSchema } from './ids.js';
import { LocaleSchema, type LocalizedText } from './locale.js';

/**
 * Texts of the rooms and of the guided tour (docs/PHASE_05_GUIDED_TOUR.md). The registry in `@itla/scene-config` holds the
 * texts that were checked against photos and videos; what staff change in the admin app takes their place.
 */
export const TOUR_LIMITS = {
  maxNameChars: 80,
  maxDescriptionChars: 400,
  /** One or two spoken sentences; longer ones could not be interrupted or shown as a subtitle. */
  maxPartChars: 300,
  maxParts: 6,
} as const;

const text = (max: number) => {
  const words = z.string().trim().min(1).max(max);
  return z.strictObject({ uz: words, ru: words, en: words });
};

/** Place on the floor plan in metres, glTF axes. */
export const FloorPointSchema = z.strictObject({
  x: z.number().min(-100).max(100),
  z: z.number().min(-100).max(100),
});
export type FloorPoint = z.infer<typeof FloorPointSchema>;

const NameSchema = text(TOUR_LIMITS.maxNameChars);
const DescriptionSchema = text(TOUR_LIMITS.maxDescriptionChars);
const ExplanationSchema = z.array(text(TOUR_LIMITS.maxPartChars)).min(1).max(TOUR_LIMITS.maxParts);

export const PublicTourSchema = z.object({
  /** Changes with every text and voice setting; part of the address of the sound files, so that no old one is heard. */
  version: z.string(),
  /** The server can speak. */
  voice: z.boolean(),
  speech: z.enum(TOUR_SPEECH),
  /** Shown also while the voice can be heard. */
  subtitles: z.boolean(),
  defaultLocale: LocaleSchema,
  locales: z.array(LocaleSchema).min(1),
  rooms: z.array(z.object({ id: RoomIdSchema, name: NameSchema, description: DescriptionSchema })),
  stops: z.array(
    z.object({ roomId: RoomIdSchema, parts: ExplanationSchema, guideAt: FloorPointSchema.nullable() }),
  ),
});
export type PublicTour = z.infer<typeof PublicTourSchema>;

// ---- Staff -----------------------------------------------------------------------------------------------------------

/** null = the checked text of the registry. */
export const RoomInputSchema = z.strictObject({
  name: NameSchema.nullable(),
  description: DescriptionSchema.nullable(),
  /** Part by part; part 2 is said while the guide points at what belongs to part 2 of the registry. */
  explanation: ExplanationSchema.nullable(),
  /** Where the guide stands while explaining. Has to be free floor near the place of the visitor. */
  guideAt: FloorPointSchema.nullable(),
});
export type RoomInput = z.infer<typeof RoomInputSchema>;

/** Every room of the tour once, in the order in which it is shown. */
export const TourOrderSchema = z.strictObject({
  stops: z.array(z.strictObject({ roomId: RoomIdSchema, included: z.boolean() })).min(1),
});
export type TourOrder = z.infer<typeof TourOrderSchema>;

export interface AdminRoom extends RoomInput {
  id: z.infer<typeof RoomIdSchema>;
  /** Position in the tour; null = the room has no stop (the staircase is only walked through). */
  tour: { position: number; included: boolean } | null;
  /** What applies while the field above is null. */
  standard: {
    name: LocalizedText;
    description: LocalizedText;
    explanation: LocalizedText[];
    guideAt: FloorPoint | null;
  };
}
