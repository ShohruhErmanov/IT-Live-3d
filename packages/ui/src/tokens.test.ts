import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { colorTokens, contrastRatio } from './tokens.js';

const css = readFileSync(fileURLToPath(new URL('./theme.css', import.meta.url)), 'utf8');

describe('design tokens', () => {
  it('TypeScript mirror matches theme.css', () => {
    for (const [name, value] of Object.entries(colorTokens)) {
      expect(css).toContain(`--color-${name}: ${value};`);
    }
  });

  it('text on surfaces meets WCAG AA (4.5:1)', () => {
    for (const surface of ['surface-0', 'surface-1', 'surface-2'] as const) {
      expect(contrastRatio(colorTokens['on-surface'], colorTokens[surface])).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(colorTokens['on-surface-muted'], colorTokens[surface])).toBeGreaterThanOrEqual(
        4.5,
      );
    }
  });

  it('white text on primary button meets WCAG AA', () => {
    expect(contrastRatio('#ffffff', colorTokens['brand-600'])).toBeGreaterThanOrEqual(4.5);
  });
});
