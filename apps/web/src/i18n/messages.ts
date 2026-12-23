import type { Locale } from '@itla/shared-types';

/**
 * Minimal UI dictionary. Phase 04 replaces this with a proper i18n layer (ICU messages,
 * lazy-loaded per locale). Academy content (courses, prices …) never lives here — it comes from the API.
 */
const messages = {
  uz: {
    enter: 'Virtual akademiyaga kirish',
    tagline: "Akademiyani ko'chadan o'quv xonasigacha aylanib chiqing",
    exits: "O'tish joylari",
    provisional: "O'lchamlar fotolardan olingan va taxminiy.",
    viewpoints: "Ko'rish nuqtalari",
    unseenRooms: "Raqamli xonalarning ichi hali suratga olinmagan, shuning uchun ular bo'sh ko'rinadi.",
    howToDesktop:
      'Yurish: W A S D yoki strelkalar. Atrofga qarash: sichqonchani bosib torting. Tezroq: Shift.',
    howToTouch: 'Atrofga qarash: ekranni suring. Yurish: pastdagi tugmalarni bosib turing.',
    walkForward: 'Oldinga yurish',
    walkBack: 'Orqaga yurish',
    loading: 'Model yuklanmoqda',
    backHome: 'Bosh sahifa',
  },
  ru: {
    enter: 'Войти в виртуальную академию',
    tagline: 'Пройдите по академии: от улицы до учебной комнаты',
    exits: 'Переходы',
    provisional: 'Размеры определены по фотографиям и приблизительны.',
    viewpoints: 'Точки обзора',
    unseenRooms: 'Комнаты с номерами ещё не сняты внутри, поэтому показаны пустыми.',
    howToDesktop: 'Ходьба: W A S D или стрелки. Осмотр: перетаскивайте мышью. Быстрее: Shift.',
    howToTouch: 'Осмотр: проведите по экрану. Ходьба: удерживайте кнопки внизу.',
    walkForward: 'Идти вперёд',
    walkBack: 'Идти назад',
    loading: 'Загрузка модели',
    backHome: 'На главную',
  },
  en: {
    enter: 'Enter the virtual academy',
    tagline: 'Walk through the academy, from the street to the study room',
    exits: 'Exits',
    provisional: 'Sizes are estimated from photos.',
    viewpoints: 'Viewpoints',
    unseenRooms: 'The numbered rooms have not been photographed inside yet, so they appear empty.',
    howToDesktop: 'Walk: W A S D or arrow keys. Look around: drag with the mouse. Faster: Shift.',
    howToTouch: 'Look around: swipe the picture. Walk: hold the buttons below.',
    walkForward: 'Walk forward',
    walkBack: 'Walk back',
    loading: 'Loading the model',
    backHome: 'Home',
  },
} as const satisfies Record<Locale, Record<string, string>>;

export type MessageKey = keyof (typeof messages)['en'];

export function t(locale: Locale, key: MessageKey): string {
  return messages[locale][key];
}
