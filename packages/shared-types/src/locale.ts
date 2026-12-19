import { z } from 'zod';
import { SUPPORTED_LOCALES } from '@itla/shared-config';

export const LocaleSchema = z.enum(SUPPORTED_LOCALES);
export type Locale = z.infer<typeof LocaleSchema>;

/** A string that must be provided for every supported locale (used for admin-managed content). */
export const LocalizedTextSchema = z.object({
  uz: z.string().min(1),
  ru: z.string().min(1),
  en: z.string().min(1),
});
export type LocalizedText = z.infer<typeof LocalizedTextSchema>;
