import type { CharacterAnimationId } from '@itla/shared-types';

/**
 * One place that knows what the receptionist is doing. Panel, voice and 3D figure all read it, so they can never show
 * different things. Pure: no timers, no network, no 3D.
 */
export type ReceptionistStatus =
  'idle' | 'greeting' | 'listening' | 'processing' | 'speaking' | 'guiding' | 'error';

export interface ReceptionistState {
  status: ReceptionistStatus;
  /** The visitor is being led through the building; the receptionist returns to it after every answer. */
  guiding: boolean;
  /** Gesture that belongs to the current answer. */
  gesture: CharacterAnimationId;
}

export type ReceptionistEvent =
  | { type: 'GREETED'; gesture: CharacterAnimationId }
  | { type: 'VISITOR_STARTED_SPEAKING' }
  /** Recording ended without a message, e.g. cancelled or nothing understood. */
  | { type: 'VISITOR_STOPPED_SPEAKING' }
  | { type: 'PROCESSING_STARTED' }
  | { type: 'ANSWER_STARTED'; gesture: CharacterAnimationId }
  | { type: 'ANSWER_FINISHED' }
  | { type: 'GUIDING_STARTED' }
  | { type: 'GUIDING_ENDED' }
  | { type: 'FAILED' }
  | { type: 'CLOSED' };

export const INITIAL_STATE: ReceptionistState = { status: 'idle', guiding: false, gesture: 'idle' };

export function reduceReceptionist(state: ReceptionistState, event: ReceptionistEvent): ReceptionistState {
  const rest = (guiding: boolean): ReceptionistState => ({
    status: guiding ? 'guiding' : 'idle',
    guiding,
    gesture: 'idle',
  });
  const resting = state.status === 'idle' || state.status === 'guiding';
  switch (event.type) {
    case 'GREETED':
      return { ...state, status: 'greeting', gesture: event.gesture };
    case 'VISITOR_STARTED_SPEAKING':
      // Talking to somebody who is still thinking about the last question would lose one of the two.
      return state.status === 'processing' ? state : { ...state, status: 'listening', gesture: 'listening' };
    case 'VISITOR_STOPPED_SPEAKING':
      return state.status === 'listening' ? rest(state.guiding) : state;
    case 'PROCESSING_STARTED':
      return { ...state, status: 'processing', gesture: 'thinking' };
    case 'ANSWER_STARTED':
      return { ...state, status: 'speaking', gesture: event.gesture };
    case 'ANSWER_FINISHED':
      return state.status === 'speaking' || state.status === 'greeting' ? rest(state.guiding) : state;
    case 'GUIDING_STARTED':
      return resting ? rest(true) : { ...state, guiding: true };
    case 'GUIDING_ENDED':
      return resting ? rest(false) : { ...state, guiding: false };
    case 'FAILED':
      return { ...state, status: 'error', gesture: 'idle' };
    case 'CLOSED':
      return rest(state.guiding);
  }
}

/** Animation of the 3D figure for a state. */
export function animationFor({ status, gesture }: ReceptionistState): CharacterAnimationId {
  switch (status) {
    case 'greeting':
    case 'speaking':
      return gesture;
    case 'listening':
      return 'listening';
    case 'processing':
      return 'thinking';
    default:
      return 'idle';
  }
}
