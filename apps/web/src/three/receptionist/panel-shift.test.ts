import { expect, it } from 'vitest';
import { freeAspect, panelShift } from './panel-shift';

it('moves the picture out from under what covers it', () => {
  expect(panelShift(1440, 900, { chat: false, card: false })).toEqual({ x: 0, y: 0 });
  expect(panelShift(1440, 900, { chat: true, card: false })).toEqual({ x: 208, y: 0 });
  expect(panelShift(1440, 900, { chat: false, card: true })).toEqual({ x: 0, y: 162 });
  const phone = panelShift(390, 800, { chat: true, card: true });
  expect(phone).toEqual({ x: 0, y: 248 });
});

it('counts on the conversation beside the picture, except on phones', () => {
  expect(freeAspect(1440, 1024)).toBe(1);
  expect(freeAspect(816, 800)).toBe(0.5);
  expect(freeAspect(400, 800)).toBe(0.5);
});
