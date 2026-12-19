import type { Locale } from '@itla/shared-types';

/**
 * Minimal UI dictionary for the Phase 01 shell. Phase 04 replaces this with a proper i18n layer (ICU messages,
 * lazy-loaded per locale). Academy content (courses, prices …) never lives here — it comes from the API.
 */
const messages = {
  uz: {
    enter: 'Virtual akademiyaga kirish',
    tagline: 'Interaktiv 3D akademiya — Phase 01 poydevori',
    exits: "O'tish joylari",
    provisional: "Xona o'lchamlari taxminiy (haqiqiy reja hali taqdim etilmagan)",
    backHome: 'Bosh sahifa',
  },
  ru: {
    enter: 'Войти в виртуальную академию',
    tagline: 'Интерактивная 3D-академия — фундамент Phase 01',
    exits: 'Переходы',
    provisional: 'Размеры помещений предварительные (реальный план ещё не предоставлен)',
    backHome: 'На главную',
  },
  en: {
    enter: 'Enter the virtual academy',
    tagline: 'Interactive 3D academy — Phase 01 foundation',
    exits: 'Exits',
    provisional: 'Room dimensions are provisional (real floor plan not yet provided)',
    backHome: 'Home',
  },
} as const satisfies Record<Locale, Record<string, string>>;

export type MessageKey = keyof (typeof messages)['en'];

export function t(locale: Locale, key: MessageKey): string {
  return messages[locale][key];
}
