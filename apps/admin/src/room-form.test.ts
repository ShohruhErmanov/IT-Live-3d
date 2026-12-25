import { describe, expect, it } from 'vitest';
import type { AdminRoom, LocalizedText } from '@itla/shared-types';
import { fromForm, moveStop, toForm } from './room-form';

const text = (uz: string): LocalizedText => ({ uz, ru: `${uz} ru`, en: `${uz} en` });
const room: AdminRoom = {
  id: 'apple-room',
  name: null,
  description: null,
  explanation: null,
  guideAt: null,
  tour: { position: 4, included: true },
  standard: {
    name: text('Apple xonasi'),
    description: text('Tavsif'),
    explanation: [text('Birinchi'), text('Ikkinchi')],
    guideAt: { x: 8.75, z: 4 },
  },
};

describe('the form of a room', () => {
  it('stores nothing while nothing differs from the checked texts', () => {
    expect(fromForm(toForm(room), room)).toEqual({
      input: { name: null, description: null, explanation: null, guideAt: null },
    });
  });

  it('stores only the changed field and shows it again', () => {
    const form = { ...toForm(room), name: text('  Olma xonasi ') };
    const result = fromForm(form, room);
    expect(result).toMatchObject({ input: { name: { uz: 'Olma xonasi' }, description: null } });
    expect(toForm({ ...room, name: text('Olma') }).name.uz).toBe('Olma');
  });

  it('reads the place with a comma or a point and names a half-filled one', () => {
    const form = toForm(room);
    expect(fromForm({ ...form, guideX: '8,5', guideZ: '4.1' }, room)).toMatchObject({
      input: { guideAt: { x: 8.5, z: 4.1 } },
    });
    expect(fromForm({ ...form, guideX: '8,5' }, room)).toEqual({ wrong: ['guideAt'] });
  });

  it('names a text that is missing in one language, and an empty explanation', () => {
    const form = toForm(room);
    expect(fromForm({ ...form, name: { ...form.name, ru: ' ' } }, room)).toEqual({ wrong: ['name'] });
    expect(fromForm({ ...form, explanation: [] }, room)).toEqual({ wrong: ['explanation'] });
  });

  it('sends no explanation for a room without a stop', () => {
    const passage = { ...room, tour: null, standard: { ...room.standard, explanation: [], guideAt: null } };
    expect(fromForm(toForm(passage), passage)).toMatchObject({ input: { explanation: null, guideAt: null } });
  });
});

it('moves a stop and stays inside the list', () => {
  const stops = (['entrance', 'reception', 'hall'] as const).map((roomId) => ({ roomId, included: true }));
  expect(moveStop(stops, 2, -1).map((s) => s.roomId)).toEqual(['entrance', 'hall', 'reception']);
  expect(moveStop(stops, 0, -1)).toBe(stops);
  expect(moveStop(stops, 2, 1)).toBe(stops);
});
