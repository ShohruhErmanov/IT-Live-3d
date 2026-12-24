import { beforeEach, describe, expect, it } from 'vitest';
import { GUIDED_TOUR, getRoom } from '@itla/scene-config';
import { dispatchExperienceAction } from '../three/experience-actions';
import { onExperienceEvent, type ExperienceEvent } from '../three/experience-events';
import { visitor } from '../three/navigation/visitor';
import { useExperienceStore } from './experience-store';

const store = () => useExperienceStore.getState();
/** What WalkControls does at the end of a journey. */
const walkToTheEnd = () => {
  const { travel, enterScene, arrive } = store();
  const [x, y, z] = travel.to.position;
  Object.assign(visitor, { x, y: y + 1.6, z });
  enterScene(travel.to.sceneId);
  arrive(travel.id);
};

describe('experience store', () => {
  beforeEach(() => {
    store().reset();
    Object.assign(visitor, { x: -5.6, y: 1.1, z: 22 });
  });

  it('guided tour visits every stop in order and ends in free mode', () => {
    const events: ExperienceEvent[] = [];
    const stop = onExperienceEvent((event) => events.push(event));
    store().start('guided');
    for (const { roomId } of GUIDED_TOUR) {
      expect(store().tour?.status).toBe('moving');
      walkToTheEnd();
      expect(store().tour?.status).toBe('at-stop');
      expect(store().sceneId).toBe(getRoom(roomId).sceneId);
      store().nextStop();
    }
    stop();
    expect(store()).toMatchObject({ tour: null, navigationMode: 'free' });
    const stops = events.filter((e) => e.type === 'TOUR_STOP_REACHED').map((e) => e.stopId);
    expect(stops).toEqual(GUIDED_TOUR.map((s) => s.id));
    expect(events.at(-1)).toEqual({ type: 'TOUR_ENDED', completed: true });
  });

  it('taking over the controls pauses the tour, which can be continued at the same stop', () => {
    store().start('guided');
    walkToTheEnd();
    store().nextStop();
    store().interruptTravel();
    expect(store()).toMatchObject({ travelling: false, tour: { stop: 1, status: 'paused' } });
    store().resumeTour();
    expect(store()).toMatchObject({ travelling: true, tour: { stop: 1, status: 'moving' } });
  });

  it('opens an object in reach at once and walks to one that is not', () => {
    store().start('free');
    store().activateObject('academy-sign');
    expect(store()).toMatchObject({ openObjectId: null, travelling: true });
    walkToTheEnd();
    expect(store().openObjectId).toBe('academy-sign');
    store().closeObject();
    store().activateObject('academy-sign');
    expect(store()).toMatchObject({ openObjectId: 'academy-sign', travelling: false });
  });

  it('ignores arrivals of a journey that was replaced', () => {
    store().start('free');
    store().takeExit('main-entrance');
    const old = store().travel.id;
    store().goTo({ sceneId: 'kitchen', entryPointId: 'from-hall' });
    store().arrive(old);
    expect(store().travelling).toBe(true);
  });

  it('skipping a walk keeps the tour and the object to open', () => {
    store().start('guided');
    store().skipWalk();
    expect(store()).toMatchObject({ travel: { style: 'cut' }, tour: { status: 'moving' } });
    store().focusObject('kitchen', 'counter');
    store().skipWalk();
    walkToTheEnd();
    expect(store()).toMatchObject({ sceneId: 'kitchen', openObjectId: 'counter' });
  });

  it('starts from the street again after leaving', () => {
    store().start('free');
    store().goTo({ sceneId: 'kitchen', entryPointId: 'from-hall' });
    walkToTheEnd();
    store().reset();
    expect(store()).toMatchObject({ started: false, sceneId: 'academy-exterior', tour: null });
  });
});

describe('assistant actions', () => {
  beforeEach(() => {
    store().reset();
    store().start('free');
  });

  it('move the visitor to rooms and objects', () => {
    expect(dispatchExperienceAction({ type: 'NAVIGATE_TO_ROOM', roomId: 'study-room' }).handled).toBe(true);
    expect(store().travel.to.sceneId).toBe('study-room');
    const focus = { type: 'FOCUS_OBJECT', sceneId: 'hall', objectId: 'scratch-room-door' } as const;
    expect(dispatchExperienceAction(focus).handled).toBe(true);
    expect(store().travel).toMatchObject({ to: { sceneId: 'hall' }, thenOpen: 'scratch-room-door' });
  });

  it('run the tour and lead back to reception', () => {
    expect(dispatchExperienceAction({ type: 'START_TOUR' }).handled).toBe(true);
    expect(store().tour).toEqual({ stop: 0, status: 'moving' });
    expect(dispatchExperienceAction({ type: 'END_TOUR' }).handled).toBe(true);
    expect(store().tour).toBeNull();
    dispatchExperienceAction({ type: 'RETURN_TO_RECEPTION' });
    expect(store().travel.to.sceneId).toBe('hall');
  });

  it('do nothing before the visitor has entered the building', () => {
    store().reset();
    const { travel } = store();
    expect(dispatchExperienceAction({ type: 'START_TOUR' })).toEqual({
      handled: false,
      reason: 'not-available',
    });
    expect(store().travel).toBe(travel);
  });

  it('open the conversation at the place of the receptionist', () => {
    const events: ExperienceEvent[] = [];
    const stop = onExperienceEvent((event) => events.push(event));
    store().focusObject('hall', 'salesperson-anchor');
    walkToTheEnd();
    stop();
    expect(events).toContainEqual({ type: 'RECEPTIONIST_CALLED' });
    expect(store().openObjectId).toBeNull();
  });

  it('are refused when the target or the feature does not exist', () => {
    const rejected: ExperienceEvent[] = [];
    const stop = onExperienceEvent((event) => rejected.push(event));
    const missing = { type: 'FOCUS_OBJECT', sceneId: 'hall', objectId: 'project-gallery' } as const;
    expect(dispatchExperienceAction(missing)).toEqual({ handled: false, reason: 'unknown-target' });
    const project = { type: 'SHOW_PROJECT', projectId: '00000000-0000-4000-8000-000000000000' } as const;
    expect(dispatchExperienceAction(project)).toEqual({ handled: false, reason: 'not-available' });
    stop();
    expect(rejected).toHaveLength(2);
  });
});
