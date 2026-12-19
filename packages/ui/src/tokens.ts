/**
 * TypeScript mirror of the colour tokens in theme.css, for places CSS cannot reach (Three.js materials, canvas UI,
 * scene highlight colours). Keep in sync — tokens.test.ts fails when they drift.
 */
export const colorTokens = {
  'brand-500': '#2563eb',
  'brand-600': '#1d4ed8',
  'brand-700': '#1e40af',
  'accent-500': '#06b6d4',
  'surface-0': '#0b1020',
  'surface-1': '#121a2e',
  'surface-2': '#1b2540',
  'on-surface': '#f1f5f9',
  'on-surface-muted': '#a8b3c7',
  'success-500': '#16a34a',
  'warning-500': '#d97706',
  'danger-500': '#dc2626',
  'focus-ring': '#fbbf24',
} as const;

export type ColorToken = keyof typeof colorTokens;

/** Minimum interactive target size in CSS pixels (WCAG 2.2 SC 2.5.8 AA is 24; we use 44 for touch comfort). */
export const MIN_TOUCH_TARGET_PX = 44;

/** WCAG relative luminance contrast ratio between two #rrggbb colours. */
export function contrastRatio(a: string, b: string): number {
  const lum = (hex: string): number => {
    const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    const [r = 0, g = 0, bl = 0] = channels.map((c) =>
      c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
    );
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}
