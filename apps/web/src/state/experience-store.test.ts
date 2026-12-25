import { beforeEach, describe, expect, it } from 'vitest';
import { GUIDED_TOUR, getRoom } from '@itla/scene-config';
import { dispatchExperienceAction } from '../three/experience-actions';
import { onExperienceEvent, type ExperienceEvent } from '../three/experience-events';
import { visitor } from '../three/navigation/visitor';
import { tourRoom, useExperienceStore } from './experience-store';

const store = () => useExperienceStore.getState();
/** What WalkControls and GuideDriver do at the end of a journey. */
const walkToTheEnd = () => {
  const { travel, enterScene, arrive } = store();
  const [x, y, z] = travel.to.position;
  Object.assign(visitor, { x, y: y + 1.6, z });
  enterScene(travel.to.sceneId);
  arrive(travel.id);
  store().guideArrived();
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
    const stops = events.filter((e) => e.type === 'TOUR_STOP_REACHED').map((e) => e.roomId);
    expect(stops).toEqual(GUIDED_TOUR.map((s) => s.roomId));
    expect(events.at(-1)).toEqual({ type: 'TOUR_ENDED', completed: true });
  });

  it('taking over the controls pauses the tour, which can be continued at the same stop', () => {
    store().start('guided');
    walkToTheEnd();
    store().nextStop();
    store().interruptTravel();
    expect(store()).toMatchObject({ travelling: false, tour: { index: 1, status: 'paused' } });
    store().resumeTour();
    expect(store()).toMatchObject({ travelling: true, tour: { index: 1, status: 'moving' } });
  });

  it('a stop begins only when the visitor and the guide are both there', () => {
    store().start('guided');
    store().arrive(store().travel.id);
    expect(store()).toMatchObject({ travelling: false, tour: { status: 'moving' } });
    store().guideArrived();
    expect(store().tour?.status).toBe('at-stop');
    store().nextStop();
    store().guideArrived();
    expect(store().tour?.status).toBe('moving');
    store().arrive(store().travel.id);
    expect(store().tour?.status).toBe('at-stop');
  });

  it('a pause at a stop goes on at the same place, after a walk the visitor is led back', () => {
    store().start('guided');
    walkToTheEnd();
    const { id } = store().travel;
    store().pauseTour();
    expect(store()).toMatchObject({ navigationMode: 'free', tour: { status: 'paused' } });
    store().resumeTour();
    expect(store()).toMatchObject({ travel: { id }, tour: { status: 'at-stop' } });
    store().pauseTour();
    visitor.x += 5;
    store().resumeTour();
    expect(store()).toMatchObject({ travelling: true, tour: { index: 0, status: 'moving' } });
  });

  it('goes back a stop, and leaves out the street for visitors who are upstairs', () => {
    visitor.y = 5.4;
    store().start('guided');
    expect(store().tour?.index).toBe(1);
    walkToTheEnd();
    store().nextStop();
    walkToTheEnd();
    store().previousStop();
    expect(tourRoom(store().tour!)).toBe(GUIDED_TOUR[1]!.roomId);
  });

  it('explains one room on request, or jumps to it in the middle of a tour', () => {
    store().start('free');
    store().explainRoom('google-room');
    expect(store().tour).toMatchObject({ order: ['google-room'], single: true, status: 'moving' });
    walkToTheEnd();
    store().nextStop();
    expect(store().tour).toBeNull();
    store().startTour();
    store().explainRoom('meta-room');
    expect(store().tour).toMatchObject({ single: false, index: 10 });
  });

  it('moves nobody without a way unless the visitor wants it', () => {
    store().start('guided');
    const { travel } = store();
    store().reportNoWay();
    expect(store()).toMatchObject({ noWay: true, travelling: false, travel, tour: { status: 'paused' } });
    store().goDirectly();
    expect(store()).toMatchObject({ noWay: false, travel: { style: 'cut', to: travel.to } });
    expect(store().tour?.status).toBe('moving');
  });

  it('uses the default language of the academy only until the visitor chooses one', () => {
    store().setDefaultLocale('en');
    expect(store().locale).toBe('en');
    store().setLocale('uz');
    store().setDefaultLocale('ru');
    expect(store().locale).toBe('uz');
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
    Object.assign(visitor, { x: -5.6, y: 1.1, z: 22 });
    store().start('free');
  });

  it('move the visitor to rooms and objects', () => {
    expect(dispatchExperienceAction({ type: 'NAVIGATE_TO_ROOM', roomId: 'study-room' }).handled).toBe(true);
    expect(store()).toMatchObject({ travel: { to: { sceneId: 'study-room' } }, tour: { single: true } });
    expect(dispatchExperienceAction({ type: 'NAVIGATE_TO_ROOM', roomId: 'staircase' }).handled).toBe(true);
    expect(store().travel.to.sceneId).toBe('staircase');
    const focus = { type: 'FOCUS_OBJECT', sceneId: 'hall', objectId: 'academy-values' } as const;
    expect(dispatchExperienceAction(focus).handled).toBe(true);
    expect(store().travel).toMatchObject({ to: { sceneId: 'hall' }, thenOpen: 'academy-values' });
  });

  it('run the tour and lead back to reception', () => {
    expect(dispatchExperienceAction({ type: 'START_TOUR' }).handled).toBe(true);
    expect(store().tour).toMatchObject({ index: 0, status: 'moving' });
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
