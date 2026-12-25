import { describe, expect, it } from 'vitest';
import {
  animationAfterGesture,
  animationFor,
  INITIAL_STATE,
  reduceReceptionist,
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

  it('recovers from an error with the next question', () => {
    expect(after({ type: 'FAILED' }).status).toBe('error');
    expect(after({ type: 'FAILED' }, { type: 'PROCESSING_STARTED' }).status).toBe('processing');
    expect(after({ type: 'FAILED' }, { type: 'CLOSED' }).status).toBe('idle');
  });
});
