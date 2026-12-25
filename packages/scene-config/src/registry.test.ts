import { describe, expect, it } from 'vitest';
import { ROOM_IDS, SCENE_IDS, type RoomId } from '@itla/shared-types';
import { SCENE_REGISTRY, getScene } from './registry.js';
import { ROOM_REGISTRY, getRoom } from './rooms.js';
import { GUIDED_TOUR } from './tour.js';
import { validateRooms, validateSceneRegistry } from './validate.js';

describe('scene registry', () => {
  it('is structurally valid', () => {
    expect(validateSceneRegistry(SCENE_REGISTRY)).toEqual([]);
  });

  it('registers every scene id exactly once', () => {
    expect(SCENE_REGISTRY.map((s) => s.id).sort()).toEqual([...SCENE_IDS].sort());
  });

  it('registers every room of the navigation allowlist exactly once', () => {
    expect(ROOM_REGISTRY.map((r) => r.id).sort()).toEqual([...ROOM_IDS].sort());
  });

  it('marks all dimensions as provisional until the academy supplies a measurement', () => {
    expect(SCENE_REGISTRY.every((s) => s.dimensions.provisional)).toBe(true);
  });

  it('every exit has a way back', () => {
    for (const scene of SCENE_REGISTRY) {
      for (const exit of scene.exits) {
        expect(getScene(exit.toScene).exits.some((e) => e.toScene === scene.id)).toBe(true);
      }
    }
  });

  it('detects broken exits', () => {
    const hall = getScene('hall');
    const broken = [
      ...SCENE_REGISTRY.filter((s) => s.id !== 'hall'),
      { ...hall, exits: [{ id: 'door-x', toScene: 'kitchen' as const, toEntryPoint: 'nowhere' }] },
    ];
    const issues = validateSceneRegistry(broken);
    expect(issues.some((i) => i.message.includes('missing entry point'))).toBe(true);
  });

  it('detects entry points that float or stand outside the walking space', () => {
    const hall = getScene('hall');
    const [first, ...rest] = hall.entryPoints;
    const broken = [
      ...SCENE_REGISTRY.filter((s) => s.id !== 'hall'),
      { ...hall, entryPoints: [{ ...first!, position: [0, 9, 0] as [number, number, number] }, ...rest] },
    ];
    expect(validateSceneRegistry(broken).some((i) => i.message.includes('walk area'))).toBe(true);
  });
});

describe('rooms and guided tour', () => {
  it('refer only to existing scenes, entry points, exits and objects', () => {
    expect(validateRooms(SCENE_REGISTRY, ROOM_REGISTRY, GUIDED_TOUR)).toEqual([]);
  });

  it('explains every room except the staircase exactly once', () => {
    const rooms = ROOM_REGISTRY.map((room) => room.id).filter((id) => id !== 'staircase');
    expect(GUIDED_TOUR.map((stop) => stop.roomId).sort()).toEqual(rooms.sort());
  });

  it('speaks in short pieces that can be interrupted', () => {
    for (const { roomId, parts } of GUIDED_TOUR) {
      for (const { text } of parts) {
        for (const [locale, words] of Object.entries(text)) {
          expect(words.split(/[.!?](?:\s|$)/).filter(Boolean).length, `${roomId} ${locale}`).toBeLessThan(3);
          expect(words.length, `${roomId} ${locale}`).toBeLessThan(180);
        }
      }
    }
  });

  it('every viewpoint that shows an unseen room has a room entry marked the same way', () => {
    for (const { entryPointId, interior } of getScene('hall').viewpoints) {
      expect(ROOM_REGISTRY.find((r) => r.entryPointId === entryPointId)?.interior).toBe(interior);
    }
  });

  it('puts the receptionist beside the view of every tour stop, on the floor and out of the way', () => {
    for (const stop of GUIDED_TOUR) {
      const room = ROOM_REGISTRY.find((r) => r.id === stop.roomId)!;
      const scene = SCENE_REGISTRY.find((s) => s.id === room.sceneId)!;
      const { position, yawDeg } = scene.entryPoints.find((e) => e.id === stop.entryPointId)!;
      const [dx, dz] = [stop.guideAt[0] - position[0], stop.guideAt[2] - position[2]];
      const distance = Math.hypot(dx, dz);
      const yaw = (yawDeg * Math.PI) / 180;
      const angle = Math.acos((-Math.sin(yaw) * dx - Math.cos(yaw) * dz) / distance) * (180 / Math.PI);
      expect(Math.abs(stop.guideAt[1] - position[1]), stop.roomId).toBeLessThan(0.05);
      expect(distance, stop.roomId).toBeGreaterThan(1.1);
      expect(distance, stop.roomId).toBeLessThan(2.8);
      expect(angle, stop.roomId).toBeLessThan(40);
    }
  });

  it('detects tour stops and objects without a real place', () => {
    const [stop] = GUIDED_TOUR;
    const invented = [{ ...stop!, roomId: 'project-gallery' as RoomId }];
    expect(
      validateRooms(SCENE_REGISTRY, ROOM_REGISTRY, invented).some((i) => i.message.includes('unknown room')),
    ).toBe(true);
    const wrongObject = [
      { ...getRoom('kitchen'), interactionPoints: ['hall-door', 'counter', 'video-wall'] },
    ];
    const rooms = ROOM_REGISTRY.map((r) => (r.id === 'kitchen' ? wrongObject[0]! : r));
    expect(
      validateRooms(SCENE_REGISTRY, rooms, [])
        .map((i) => i.message)
        .join(),
    ).toContain('video-wall');
  });
});
