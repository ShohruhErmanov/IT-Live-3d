import { describe, expect, it } from 'vitest';
import { getScene, type InteractiveObject } from '@itla/scene-config';
import { directionTo, isUsableFrom, pickObject } from './pick';

const object = (id: string, position: [number, number, number], reachM = 3): InteractiveObject => ({
  id,
  kind: 'info-point',
  description: id,
  position,
  interaction: { type: 'exit', exitId: 'x', reachM },
});
const eye = { x: 0, y: 1.6, z: 0, yaw: 0, pitch: 0 };

describe('picking objects', () => {
  it('takes the object closest to the middle of the view', () => {
    const picked = pickObject([object('side', [1, 1.6, -2]), object('front', [0.1, 1.6, -2])], eye);
    expect(picked?.id).toBe('front');
  });

  it('ignores objects behind the visitor, out of reach or without a use', () => {
    expect(pickObject([object('behind', [0, 1.6, 2])], eye)).toBeNull();
    expect(pickObject([object('far', [0, 1.6, -3.5])], eye)).toBeNull();
    const { interaction: _, ...reserved } = object('reserved', [0, 1.6, -1]);
    expect(pickObject([reserved], eye)).toBeNull();
  });

  it('a sign cannot be used from behind or from right below', () => {
    const sign = getScene('academy-exterior').interactiveObjects.find((o) => o.id === 'academy-sign')!;
    expect(isUsableFrom({ x: -2.6, y: 1.1, z: 15.5 }, sign)).toBe(true);
    expect(isUsableFrom({ x: -2.45, y: 1.6, z: 9.7 }, sign)).toBe(false);
    expect(isUsableFrom({ x: -2, y: 1.6, z: 10.3 }, sign)).toBe(false);
  });

  it('looking in the direction of an object picks it, for every object of the hall', () => {
    for (const target of getScene('hall').interactiveObjects) {
      if (!target.interaction) continue;
      const [x, y, z] = target.position;
      const from = { x: x + 1, y: y + 0.2, z: z + 1 };
      expect(pickObject([target], { ...from, ...directionTo(from, target.position) })?.id).toBe(target.id);
    }
  });
});
