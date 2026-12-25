import { z } from 'zod';
import type { LocalizedText } from './locale.js';

/**
 * When each letter of a spoken text is heard, in whole milliseconds from the beginning. The letters are those of the text as it was
 * spoken ("o‘n ikki"), not as it is displayed ("12").
 */
export const SpeechTimingSchema = z
  .object({
    letters: z.array(z.string().max(8)).max(10_000),
    starts: z.array(z.number().int().min(0)).max(10_000),
    ends: z.array(z.number().int().min(0)).max(10_000),
  })
  .refine((t) => t.letters.length === t.starts.length && t.letters.length === t.ends.length, {
    message: 'Every letter needs a start and an end.',
  });
export type SpeechTiming = z.infer<typeof SpeechTimingSchema>;

/** Answer of every speech address for `Accept: application/json`. Without that header only the sound is sent. */
export const SpeechSchema = z.object({
  contentType: z.string(),
  /** Base64. */
  audio: z.string().min(1),
  /** null = the voice service does not tell; the mouth then follows the sound. */
  timing: SpeechTimingSchema.nullable(),
});
export type SpokenText = z.infer<typeof SpeechSchema>;

/**
 * What the receptionist says when something did not work. The site shows exactly these words, and only these can be spoken without a
 * conversation, so the server knows them too.
 */
export const SPOKEN_NOTICES = {
  'not-sent': {
    uz: "Kechirasiz, xabaringiz menga yetib kelmadi. Iltimos, qayta yuborib ko'ring.",
    ru: 'Извините, ваше сообщение до меня не дошло. Пожалуйста, отправьте его ещё раз.',
    en: 'Sorry, your message did not reach me. Please send it again.',
  },
  'too-many': {
    uz: "Xabarlar juda ko'p yuborildi. Iltimos, bir daqiqadan keyin qayta urinib ko'ring.",
    ru: 'Слишком много сообщений. Пожалуйста, попробуйте ещё раз через минуту.',
    en: 'That was a lot of messages. Please try again in a minute.',
  },
  'still-answering': {
    uz: 'Oldingi savolingizga hali javob tayyorlayapman. Iltimos, bir ozdan keyin qayta yuboring.',
    ru: 'Я ещё готовлю ответ на прошлый вопрос. Пожалуйста, отправьте этот чуть позже.',
    en: 'I am still working on your previous question. Please send this one again in a moment.',
  },
  'nothing-heard': {
    uz: "Kechirasiz, sizni eshitmadim. Iltimos, qayta gapirib ko'ring yoki savolingizni yozing.",
    ru: 'Извините, я ничего не услышала. Повторите, пожалуйста, или напишите вопрос.',
    en: 'Sorry, I could not hear you. Please try again or type your question.',
  },
  'not-understood': {
    uz: "Kechirasiz, gapingizni tushunolmadim. Iltimos, qayta gapirib ko'ring yoki savolingizni yozing.",
    ru: 'Извините, я не смогла разобрать речь. Повторите, пожалуйста, или напишите вопрос.',
    en: 'Sorry, I could not make out what you said. Please try again or type your question.',
  },
} as const satisfies Record<string, LocalizedText>;
export type NoticeId = keyof typeof SPOKEN_NOTICES;
export const NOTICE_IDS = Object.keys(SPOKEN_NOTICES) as [NoticeId, ...NoticeId[]];
export const NoticeIdSchema = z.enum(NOTICE_IDS);
