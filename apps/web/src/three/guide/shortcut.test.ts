import { describe, expect, it } from 'vitest';
import { GUIDED_TOUR, RECEPTIONIST_CHARACTER, getScene, type WalkPosition } from '@itla/scene-config';
import { GuideWalker } from './guide-walker';
import { isWithinHearing, unseenStart } from './shortcut';

const at = ([x, y, z]: readonly [number, number, number]): WalkPosition => ({ x, y, z });
const entrance = at(GUIDED_TOUR.find((stop) => stop.roomId === 'entrance')!.guideAt);
const reception = at(GUIDED_TOUR.find((stop) => stop.roomId === 'reception')!.guideAt);
const { position, interaction } = getScene('hall').interactiveObjects.find(
  (o) => o.id === RECEPTIONIST_CHARACTER.anchorId,
)!;
const standAt = interaction?.type === 'receptionist' ? interaction.standAt : position;
const home: WalkPosition = { x: position[0], y: standAt[1], z: position[2] };

function secondsTo(target: WalkPosition, walker: GuideWalker): number {
  expect(walker.goTo(target)).toBe(true);
  let t = 0;
  for (; t < 60 && walker.remaining > 0.005; t += 1 / 60)
    walker.update(1 / 60, {
      visitor: { x: -3.3, y: 1.1, z: 14.2 },
      doors: [],
      followerDistance: null,
      face: { angle: 0, exact: false },
    });
  return t;
}

describe('the way down to a visitor outdoors', () => {
  it('begins behind the wall of the stairs and saves the way through the hall', () => {
    const start = unseenStart(home, entrance, 'academy-exterior')!;
    const walker = new GuideWalker(home, 'hall');
    const whole = secondsTo(entrance, walker);
    walker.place(start.at, start.facing);
    expect(walker.sceneId).toBe('staircase');
    expect(start.at.y).toBeCloseTo(2.7, 1);
    const short = secondsTo(entrance, walker);
    expect(short).toBeLessThan(whole - 8);
  });

  it('says hello on the porch, but explains every other stop standing', () => {
    expect(isWithinHearing('entrance', 5)).toBe(false);
    expect(isWithinHearing('entrance', 3.9)).toBe(true);
    expect(isWithinHearing('reception', 0.5)).toBe(false);
    expect(isWithinHearing('reception', 0)).toBe(true);
  });

  it('is never used where the visitor could see it, or when she is already further down', () => {
    expect(unseenStart(home, entrance, 'staircase')).toBeNull();
    expect(unseenStart(home, entrance, 'hall')).toBeNull();
    expect(unseenStart(home, reception, 'academy-exterior')).toBeNull();
    expect(unseenStart({ x: -3.6, y: 1.38, z: 4.5 }, entrance, 'academy-exterior')).toBeNull();
    expect(unseenStart(entrance, entrance, 'academy-exterior')).toBeNull();
  });
});
