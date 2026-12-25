import { expect, it } from 'vitest';
import { freeAspect, panelShift } from './panel-shift';

it('moves the picture out from under what covers it', () => {
  expect(panelShift(1440, 900, { chat: false, card: null })).toEqual({ x: 0, y: 0 });
  expect(panelShift(1440, 900, { chat: true, card: null })).toEqual({ x: 208, y: 0 });
  expect(panelShift(1440, 900, { chat: false, card: 'stop' })).toEqual({ x: 0, y: 162 });
  expect(panelShift(1440, 900, { chat: false, card: 'way' })).toEqual({ x: 0, y: 90 });
  const phone = panelShift(390, 800, { chat: true, card: 'stop' });
  expect(phone).toEqual({ x: 0, y: 248 });
});

it('counts on the conversation beside the picture, except on phones', () => {
  expect(freeAspect(1440, 1024)).toBe(1);
  expect(freeAspect(816, 800)).toBe(0.5);
  expect(freeAspect(400, 800)).toBe(0.5);
});
