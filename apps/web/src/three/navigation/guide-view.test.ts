import { GUIDED_TOUR, getRoom } from '@itla/scene-config';
import { describe, expect, it } from 'vitest';
import { directionTo } from '../interaction/pick';
import { includeInView } from './guide-view';
import { nearestTurn } from './route-follower';
import { destinationOf } from './scene-graph';

describe('includeInView', () => {
  it.each([
    ['desktop', 16 / 9],
    ['phone', 390 / 800],
  ])('keeps the receptionist in the picture at every stop on a %s', (_, aspect) => {
    const half = Math.atan(Math.tan(Math.PI / 6) * aspect);
    for (const { roomId: id, entryPointId, guideAt } of GUIDED_TOUR) {
      const { sceneId } = getRoom(id);
      const from = destinationOf({ sceneId, entryPointId });
      const { yaw, position } = includeInView(from, guideAt, aspect);
      const [x, y, z] = position;
      const off = nearestTurn(directionTo({ x, y, z }, guideAt).yaw, yaw) - yaw;
      expect(Math.abs(off), id).toBeLessThan(half * 0.61);
      // What the stop is about stays the subject of the picture.
      expect(Math.abs(yaw - from.yaw), id).toBeLessThan((30 * Math.PI) / 180);
    }
  });

  it('does not turn a view that already shows her', () => {
    const { sceneId, entryPointId } = getRoom('reception');
    const from = destinationOf({ sceneId, entryPointId });
    const [x, y, z] = from.position;
    const ahead = [x - 2 * Math.sin(from.yaw), y, z - 2 * Math.cos(from.yaw)] as const;
    expect(includeInView(from, ahead, 2)).toBe(from);
  });
});
