import type { CharacterAnimationId } from '@itla/shared-types';

/**
 * One place that knows what the receptionist is doing. Panel, voice and 3D figure all read it, so they can never show
 * different things. Pure: no timers, no network, no 3D.
 */
export type ReceptionistStatus =
  | 'idle'
  | 'greeting'
  | 'listening'
  | 'processing'
  /** The answer is being heard. */
  | 'speaking'
  /** The answer is only written; the figure presents it with its hands and keeps its mouth shut. */
  | 'explaining'
  | 'guiding'
  | 'goodbye'
  | 'error';

export interface ReceptionistState {
  status: ReceptionistStatus;
  /** The visitor is being led through the building; the receptionist returns to it after every answer. */
  guiding: boolean;
  /** Gesture that belongs to the current answer. */
  gesture: CharacterAnimationId;
  /** A voice is audible right now. */
  audible: boolean;
}

export type ReceptionistEvent =
  | { type: 'GREETED'; gesture: CharacterAnimationId; audible: boolean }
  | { type: 'VISITOR_STARTED_SPEAKING' }
  /** Recording ended without a message, e.g. cancelled or nothing understood. */
  | { type: 'VISITOR_STOPPED_SPEAKING' }
  | { type: 'PROCESSING_STARTED' }
  /** The answer is on the screen and its sound is on the way. Nothing is said yet, so the figure does not talk yet. */
  | { type: 'ANSWER_PREPARED' }
  /** With sound: sent at the moment the sound starts. Without: when the text appears. */
  | { type: 'ANSWER_STARTED'; gesture: CharacterAnimationId; audible: boolean }
  | { type: 'ANSWER_FINISHED' }
  | { type: 'GUIDING_STARTED' }
  | { type: 'GUIDING_ENDED' }
  | { type: 'FAILED' }
  /** The visitor has seen the error; she is ready for the next question. */
  | { type: 'RECOVERED' }
  | { type: 'CLOSED' };

export const INITIAL_STATE: ReceptionistState = {
  status: 'idle',
  guiding: false,
  gesture: 'idle',
  audible: false,
};

const ANSWERING: readonly ReceptionistStatus[] = ['greeting', 'speaking', 'explaining', 'goodbye'];
export const isAnswering = ({ status }: ReceptionistState) => ANSWERING.includes(status);

export function reduceReceptionist(state: ReceptionistState, event: ReceptionistEvent): ReceptionistState {
  const rest = (guiding: boolean): ReceptionistState => ({
    status: guiding ? 'guiding' : 'idle',
    guiding,
    gesture: 'idle',
    audible: false,
  });
  const resting = state.status === 'idle' || state.status === 'guiding';
  switch (event.type) {
    case 'GREETED':
      return { ...state, status: 'greeting', gesture: event.gesture, audible: event.audible };
    case 'VISITOR_STARTED_SPEAKING':
      // Talking to somebody who is still thinking about the last question would lose one of the two.
      return state.status === 'processing'
        ? state
        : { ...state, status: 'listening', gesture: 'listening', audible: false };
    case 'VISITOR_STOPPED_SPEAKING':
      return state.status === 'listening' ? rest(state.guiding) : state;
    case 'PROCESSING_STARTED':
      return { ...state, status: 'processing', gesture: 'thinking', audible: false };
    case 'ANSWER_PREPARED':
      return rest(state.guiding);
    case 'ANSWER_STARTED':
      return {
        ...state,
        status: event.gesture === 'goodbye' ? 'goodbye' : event.audible ? 'speaking' : 'explaining',
        gesture: event.gesture,
        audible: event.audible,
      };
    case 'ANSWER_FINISHED':
      return isAnswering(state) ? rest(state.guiding) : state;
    case 'GUIDING_STARTED':
      return resting ? rest(true) : { ...state, guiding: true };
    case 'GUIDING_ENDED':
      return resting ? rest(false) : { ...state, guiding: false };
    case 'FAILED':
      return { ...state, status: 'error', gesture: 'idle', audible: false };
    case 'RECOVERED':
      return state.status === 'error' ? rest(state.guiding) : state;
    case 'CLOSED':
      // An answer that is still on its way keeps the next question waiting, also with the panel closed.
      return state.status === 'processing' ? state : rest(state.guiding);
  }
}

/** Animation of the 3D figure for a state. */
export function animationFor({ status, gesture }: ReceptionistState): CharacterAnimationId {
  switch (status) {
    case 'greeting':
    case 'speaking':
    case 'goodbye':
      return gesture;
    case 'explaining':
      // Talking without a voice would look like a broken loudspeaker.
      return gesture === 'talking' ? 'explaining' : gesture;
    case 'listening':
      return 'listening';
    case 'processing':
      return 'thinking';
    default:
      return 'idle';
  }
}

/** What follows when a gesture that plays once is over but the answer is not. */
export const animationAfterGesture = ({ audible }: ReceptionistState): CharacterAnimationId =>
  audible ? 'talking' : 'idle';
