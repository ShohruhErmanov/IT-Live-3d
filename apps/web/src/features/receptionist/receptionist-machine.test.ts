import { describe, expect, it } from 'vitest';
import {
  activityOf,
  animationAfterGesture,
  animationFor,
  INITIAL_STATE,
  reduceReceptionist,
  variedAnimation,
  type ReceptionistEvent,
} from './receptionist-machine';

const after = (...events: ReceptionistEvent[]) => events.reduce(reduceReceptionist, INITIAL_STATE);

describe('receptionist state machine', () => {
  it('goes through a spoken question and back to idle', () => {
    const events: ReceptionistEvent[] = [
      { type: 'VISITOR_STARTED_SPEAKING' },
      { type: 'PROCESSING_STARTED' },
      { type: 'ANSWER_STARTED', gesture: 'explaining', audible: true },
      { type: 'ANSWER_FINISHED' },
    ];
    const animations = events.map((_, i) => animationFor(after(...events.slice(0, i + 1))));
    expect(animations).toEqual(['listening', 'thinking', 'explaining', 'idle']);
  });

  it('returns to guiding after an answer during the tour', () => {
    const state = after(
      { type: 'GUIDING_STARTED' },
      { type: 'PROCESSING_STARTED' },
      { type: 'ANSWER_STARTED', gesture: 'talking', audible: true },
      { type: 'ANSWER_FINISHED' },
    );
    expect(state.status).toBe('guiding');
    expect(reduceReceptionist(state, { type: 'GUIDING_ENDED' }).status).toBe('idle');
  });

  it('does not lose an answer when the tour ends meanwhile', () => {
    const state = after(
      { type: 'GUIDING_STARTED' },
      { type: 'PROCESSING_STARTED' },
      { type: 'GUIDING_ENDED' },
    );
    expect(state).toMatchObject({ status: 'processing', guiding: false });
  });

  it('does not listen while it is thinking, and a late end of speech changes nothing', () => {
    const thinking = after({ type: 'PROCESSING_STARTED' });
    expect(reduceReceptionist(thinking, { type: 'VISITOR_STARTED_SPEAKING' })).toBe(thinking);
    expect(reduceReceptionist(thinking, { type: 'ANSWER_FINISHED' })).toBe(thinking);
  });

  it('does not talk before the sound starts, and not at all without sound', () => {
    const waiting = after({ type: 'PROCESSING_STARTED' }, { type: 'ANSWER_PREPARED' });
    expect(animationFor(waiting)).toBe('idle');
    const heard = reduceReceptionist(waiting, { type: 'ANSWER_STARTED', gesture: 'talking', audible: true });
    expect([heard.status, animationFor(heard)]).toEqual(['speaking', 'talking']);
    const read = reduceReceptionist(waiting, { type: 'ANSWER_STARTED', gesture: 'talking', audible: false });
    expect([read.status, animationFor(read)]).toEqual(['explaining', 'explaining']);
    expect([animationAfterGesture(heard), animationAfterGesture(read)]).toEqual(['talking', 'idle']);
  });

  it('stops speaking when the visitor starts', () => {
    const state = after(
      { type: 'ANSWER_STARTED', gesture: 'talking', audible: true },
      { type: 'VISITOR_STARTED_SPEAKING' },
    );
    expect(state).toMatchObject({ status: 'listening', audible: false });
  });

  it('says goodbye with its own gesture', () => {
    const state = after({ type: 'ANSWER_STARTED', gesture: 'goodbye', audible: false });
    expect([state.status, animationFor(state)]).toEqual(['goodbye', 'goodbye']);
    expect(reduceReceptionist(state, { type: 'ANSWER_FINISHED' }).status).toBe('idle');
  });

  it('names what she is doing, and says SPEAKING only with a voice', () => {
    const at = (...events: ReceptionistEvent[]) => activityOf(after(...events), false);
    const start = (gesture: 'talking' | 'pointing', audible = true, aboutRoom = false) =>
      at({ type: 'ANSWER_STARTED', gesture, audible, aboutRoom });
    expect(at()).toBe('IDLE');
    expect(activityOf(after({ type: 'GUIDING_STARTED' }), true)).toBe('WALKING');
    expect(at({ type: 'GREETED', gesture: 'greeting', audible: true })).toBe('GREETING');
    expect(at({ type: 'VISITOR_WRITES' })).toBe('LISTENING');
    expect(at({ type: 'PROCESSING_STARTED' })).toBe('THINKING');
    expect(at({ type: 'SPEECH_REQUESTED' })).toBe('GENERATING_AUDIO');
    expect(start('talking')).toBe('SPEAKING');
    expect(start('talking', false)).toBe('EXPLAINING');
    expect(start('talking', true, true)).toBe('EXPLAINING');
    expect(start('pointing')).toBe('POINTING');
    expect(at({ type: 'ANSWER_STARTED', gesture: 'goodbye', audible: true })).toBe('GOODBYE');
    expect(at({ type: 'SPEECH_REQUESTED' }, { type: 'ANSWER_PAUSED' })).toBe('PAUSED');
    expect(at({ type: 'FAILED' })).toBe('ERROR');
  });

  it('keeps still while the voice is made or paused, and ends both', () => {
    for (const type of ['SPEECH_REQUESTED', 'ANSWER_PAUSED'] as const) {
      const state = after({ type: 'ANSWER_STARTED', gesture: 'talking', audible: true }, { type });
      expect([animationFor(state), state.audible]).toEqual(['idle', false]);
      expect(reduceReceptionist(state, { type: 'ANSWER_FINISHED' }).status).toBe('idle');
    }
    expect(after({ type: 'ANSWER_PAUSED' }).status).toBe('idle');
  });

  it('listens while the visitor writes, but goes on talking', () => {
    expect(after({ type: 'VISITOR_WRITES' }, { type: 'VISITOR_STOPPED_SPEAKING' }).status).toBe('idle');
    const talking = after({ type: 'ANSWER_STARTED', gesture: 'talking', audible: true });
    expect(reduceReceptionist(talking, { type: 'VISITOR_WRITES' })).toBe(talking);
  });

  it('changes the movement in a long answer', () => {
    expect([0, 6, 8, 15].map((s) => variedAnimation('talking', s))).toEqual([
      'talking',
      'talking',
      'explaining',
      'talking',
    ]);
    expect(variedAnimation('pointing', 8)).toBe('pointing');
  });

  it('recovers from an error with the next question', () => {
    expect(after({ type: 'FAILED' }).status).toBe('error');
    expect(after({ type: 'FAILED' }, { type: 'PROCESSING_STARTED' }).status).toBe('processing');
    expect(after({ type: 'FAILED' }, { type: 'CLOSED' }).status).toBe('idle');
  });
});
