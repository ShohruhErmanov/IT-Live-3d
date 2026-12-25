import { describe, expect, it } from 'vitest';
import {
  GUIDED_TOUR,
  RISER,
  SCENE_REGISTRY,
  STAIR_CLIP,
  getScene,
  getRoom,
  resolveWalk,
  type WalkPosition,
} from '@itla/scene-config';
import { GuideWalker, stairPhase, type Doorway, type Surroundings } from './guide-walker';

const DT = 1 / 60;
const at = ([x, y, z]: readonly [number, number, number]): WalkPosition => ({ x, y, z });
const alone = (over: Partial<Surroundings> = {}): Surroundings => ({
  visitor: { x: 100, y: 1.6, z: 100 },
  doors: [],
  followerDistance: null,
  face: { angle: 0, exact: false },
  ...over,
});
const stops = GUIDED_TOUR.map((stop) => ({
  ...stop,
  guide: at(stop.guideAt),
  sceneId: getRoom(stop.roomId).sceneId,
}));
const start = () => new GuideWalker(stops[0]!.guide, stops[0]!.sceneId);

/** Runs until she stands still; reports every frame. */
function walk(
  walker: GuideWalker,
  around: Surroundings | (() => Surroundings),
  each?: (before: WalkPosition) => void,
  limitS = 120,
): number {
  let t = 0;
  for (; t < limitS && (walker.remaining > 0.005 || t === 0); t += DT) {
    const before = walker.position;
    walker.update(DT, typeof around === 'function' ? around() : around);
    each?.(before);
  }
  return t;
}

describe('the way of the guide', () => {
  it('leads through the whole tour on foot: on the floor, without a jump, to the exact places', () => {
    const walker = start();
    for (const stop of stops.slice(1)) {
      expect(walker.goTo(stop.guide), stop.roomId).toBe(true);
      const seconds = walk(walker, alone(), (before) => {
        const { x, y, z } = walker.position;
        expect(Math.hypot(x - before.x, z - before.z) / DT, stop.roomId).toBeLessThan(1.6);
        expect(Math.abs(y - before.y), stop.roomId).toBeLessThan(0.03);
        expect(
          resolveWalk(SCENE_REGISTRY, walker.position, x, z, walker.sceneId),
          stop.roomId,
        ).not.toBeNull();
      });
      expect(seconds, stop.roomId).toBeLessThan(60);
      const { x, z } = walker.position;
      expect(Math.hypot(x - stop.guide.x, z - stop.guide.z), stop.roomId).toBeLessThan(0.03);
      expect(getScene(walker.sceneId).id, stop.roomId).toBe(stop.sceneId);
    }
  });

  it('looks where she goes', () => {
    const walker = start();
    walker.goTo(stops[1]!.guide);
    walk(walker, alone(), (before) => {
      const [dx, dz] = [walker.position.x - before.x, walker.position.z - before.z];
      if (Math.hypot(dx, dz) / DT < 0.4) return;
      const off = Math.atan2(dx, dz) - walker.facing;
      expect(Math.abs(Math.atan2(Math.sin(off), Math.cos(off)))).toBeLessThan(0.9);
    });
  });

  it('refuses a place that no way leads to and stays where she is', () => {
    const walker = start();
    const before = { ...walker.position };
    expect(walker.goTo({ x: 500, y: 0, z: 500 })).toBe(false);
    walker.update(DT, alone());
    expect(walker.position).toEqual(before);
    expect(walker.clip).toBe('idle');
  });

  it('uses the stairs clips on the staircase only', () => {
    const walker = start();
    walker.goTo(stops[1]!.guide);
    const clips = new Set<string>();
    walk(walker, alone(), () => {
      clips.add(walker.clip);
      if (walker.clip === 'climbing') expect(walker.phase).not.toBeNull();
      else expect(walker.phase).toBeNull();
    });
    expect(clips).toContain('climbing');
    expect(clips).toContain('walking');
    expect(clips).not.toContain('descending');
  });
});

describe('steps on the stairs', () => {
  it.each(['climbing', 'descending'] as const)('put the shoe on the middle of a tread while %s', (way) => {
    const { goingM, reachM, touchDown } = STAIR_CLIP[way];
    const sign = way === 'climbing' ? 1 : -1;
    // The left shoe touches down once in two treads: there it has to be at a whole number of risers.
    for (let height = 0.4; height < 3; height += 0.0005) {
      const now = stairPhase(height, way);
      const next = stairPhase(height + sign * 0.0005, way);
      if (now > touchDown || next < touchDown || next - now > 0.5) continue;
      const shoe = height / RISER + (sign * reachM) / goingM;
      expect(Math.abs(shoe - Math.round(shoe)), String(height)).toBeLessThan(0.02);
    }
  });

  it('runs forward in both directions', () => {
    const step = (a: number, b: number) => (((b - a) % 1) + 1) % 1;
    expect(step(stairPhase(1, 'climbing'), stairPhase(1.01, 'climbing'))).toBeLessThan(0.1);
    expect(step(stairPhase(1, 'descending'), stairPhase(0.99, 'descending'))).toBeLessThan(0.1);
  });
});

describe('a visitor at the place of the stop', () => {
  const entries = stops.map((stop) =>
    at(getScene(stop.sceneId).entryPoints.find((entry) => entry.id === stop.entryPointId)!.position),
  );

  it.each(stops.slice(1).map((stop, i) => [stop.roomId, i] as const))(
    'does not make her jump, walk through them or give up on the way to %s',
    (_, i) => {
      const walker = new GuideWalker(stops[i]!.guide, stops[i]!.sceneId);
      const { x, y, z } = entries[i]!;
      expect(walker.goTo(stops[i + 1]!.guide)).toBe(true);
      const seconds = walk(walker, alone({ visitor: { x, y: y + 1.6, z } }), (before) => {
        const { position } = walker;
        expect(Math.hypot(position.x - before.x, position.z - before.z) / DT).toBeLessThan(2.1);
        if (Math.abs(position.y - y) < 1)
          expect(Math.hypot(position.x - x, position.z - z)).toBeGreaterThan(0.38);
      });
      expect(seconds).toBeLessThan(60);
      const end = stops[i + 1]!.guide;
      expect(Math.hypot(walker.position.x - end.x, walker.position.z - end.z)).toBeLessThan(0.16);
    },
  );
});

describe('manners of the guide', () => {
  const hall = () => {
    const walker = new GuideWalker(stops.find((s) => s.roomId === 'reception')!.guide, 'hall');
    walker.goTo(stops.find((s) => s.roomId === 'hall')!.guide);
    return walker;
  };
  const straight = () => {
    const walker = hall();
    walk(walker, alone(), undefined, 3);
    return walker;
  };

  it('waits in front of a door until it is open', () => {
    const probe = straight();
    const way: WalkPosition[] = [];
    walk(probe, alone(), () => way.push(probe.position));
    const p = way.find((q) => Math.hypot(q.x - way[0]!.x, q.z - way[0]!.z) > 1.5)!;
    const door: Doorway = { x: p.x, z: p.z, open: 0 };
    const walker = straight();
    walk(walker, alone({ doors: [door] }), undefined, 5);
    expect(walker.status).toBe('waiting-door');
    expect(walker.clip).toBe('idle');
    expect(Math.hypot(walker.position.x - p.x, walker.position.z - p.z)).toBeGreaterThan(0.4);
    expect(walker.needsDoor(p.x, p.z)).toBe(true);
    door.open = 1;
    walk(walker, alone({ doors: [door] }));
    expect(walker.remaining).toBeLessThan(0.01);
  });

  it('slows down and waits for a visitor who falls behind', () => {
    const walker = straight();
    walk(walker, alone({ followerDistance: 5 }), undefined, 4);
    expect(walker.status).toBe('waiting-visitor');
    const here = walker.remaining;
    expect(here).toBeGreaterThan(0.3);
    walk(walker, alone({ followerDistance: 2 }));
    expect(walker.remaining).toBeLessThan(0.01);
  });

  it('does not walk through a visitor in her way, and still arrives', () => {
    const probe = straight();
    const way: WalkPosition[] = [];
    walk(probe, alone(), () => way.push(probe.position));
    const p = way.find((q) => Math.hypot(q.x - way[0]!.x, q.z - way[0]!.z) > 1.5)!;
    const visitor = { x: p.x, y: p.y + 1.6, z: p.z };
    const walker = straight();
    let closest = Infinity;
    walk(walker, alone({ visitor }), () => {
      closest = Math.min(closest, Math.hypot(walker.position.x - p.x, walker.position.z - p.z));
    });
    expect(closest).toBeGreaterThan(0.38);
    expect(walker.remaining).toBeLessThan(0.01);
  });

  it('gets past a visitor who stands beside the door of the HR room without sticking to the door frame', () => {
    const [hr, next] = [stops[2]!, stops[3]!];
    const walker = new GuideWalker(hr.guide, hr.sceneId);
    walker.goTo(next.guide);
    let stuck = 0;
    let longest = 0;
    walk(walker, alone({ visitor: { x: 2.16, y: 5.4, z: 3.93 } }), () => {
      stuck = walker.speed < 0.05 && walker.status !== 'turning' ? stuck + DT : 0;
      longest = Math.max(longest, stuck);
      if (stuck > 0.3) expect(walker.clip).toBe('idle');
    });
    expect(walker.remaining).toBeLessThan(0.01);
    expect(longest).toBeLessThan(1);
  });

  it('turns to the visitor with small steps, not for every small movement', () => {
    const walker = new GuideWalker(stops[1]!.guide, 'hall');
    walker.update(DT, alone({ face: { angle: 0.4, exact: false } }));
    expect(walker.clip).toBe('idle');
    let frames = 0;
    do walker.update(DT, alone({ face: { angle: 2, exact: false } }));
    while (walker.status === 'turning' && ++frames < 200);
    expect(frames).toBeGreaterThan(20);
    expect(frames).toBeLessThan(120);
    expect(walker.facing).toBeCloseTo(2, 1);
  });
});
