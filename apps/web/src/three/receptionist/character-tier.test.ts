import { expect, it } from 'vitest';
import { characterTier } from './character-tier';

it('takes the light model on slow and metered connections', () => {
  expect(characterTier('desktop', undefined)).toBe('desktop');
  expect(characterTier('desktop', { effectiveType: '4g' })).toBe('desktop');
  expect(characterTier('desktop', { effectiveType: '3g' })).toBe('mobile');
  expect(characterTier('desktop', { effectiveType: '4g', saveData: true })).toBe('mobile');
  expect(characterTier('mobile', undefined)).toBe('mobile');
});
