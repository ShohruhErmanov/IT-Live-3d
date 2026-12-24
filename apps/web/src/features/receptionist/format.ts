import type { Locale, PublicCourse } from '@itla/shared-types';

/** Browsers often have no Uzbek number format and fall back to English; Russian groups digits the same way as Uzbek. */
const NUMBER_LOCALE: Record<Locale, string> = { uz: 'ru-RU', ru: 'ru-RU', en: 'en-US' };

export function formatPrice(
  { amountMinor, currency }: NonNullable<PublicCourse['price']>,
  locale: Locale,
): string {
  return new Intl.NumberFormat(NUMBER_LOCALE[locale], {
    style: 'currency',
    currency,
    currencyDisplay: 'code',
    minimumFractionDigits: amountMinor % 100 === 0 ? 0 : 2,
  }).format(amountMinor / 100);
}
