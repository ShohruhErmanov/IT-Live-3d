import type { Locale } from '@itla/shared-types';

/**
 * Wording a visitor agrees to before contact data is stored. The version and the exact text are saved with every
 * request. Change the version whenever a word changes. A lawyer of the academy still has to approve it
 * (docs/PHASE_04_SECURITY_AND_PRIVACY.md).
 */
export const CONSENT_VERSION = '2026-12-draft-1';

export function consentText(retentionDays: number): Record<Locale, string> {
  return {
    uz: `Ismim va aloqa ma'lumotlarim IT LIVE akademiyasi administratori men bilan so'rovim bo'yicha bog'lanishi uchun saqlanishiga roziman. Ma'lumotlar ko'pi bilan ${retentionDays} kun saqlanadi, istalgan vaqtda o'chirishni so'rashim mumkin.`,
    ru: `Я согласен(на), что моё имя и контактные данные сохраняются, чтобы администратор академии IT LIVE связался со мной по моей заявке. Данные хранятся не более ${retentionDays} дней, я могу в любой момент попросить их удалить.`,
    en: `I agree that my name and contact details are stored so that an administrator of IT LIVE academy can contact me about my request. The data is kept for at most ${retentionDays} days, and I can ask for its deletion at any time.`,
  };
}
