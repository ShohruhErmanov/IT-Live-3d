import type { CharacterAnimationId } from '@itla/shared-types';

/**
 * One place that knows what the receptionist is doing. Panel, voice and 3D figure all read it, so they can never show
 * different things. Pure: no timers, no network, no 3D.
 */
export type ReceptionistStatus =
  | 'idle'
  | 'greeting'
  /** The visitor speaks or writes. */
  | 'listening'
  | 'processing'
  /** The answer is on the screen and its sound is being made. She does not talk yet. */
  | 'preparing'
  /** The answer is being heard. */
  | 'speaking'
  /** The answer is only written; the figure presents it with its hands and keeps its mouth shut. */
  | 'explaining'
  /** Stopped in the middle of a sentence, to go on with it. */
  | 'paused'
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
  /** She explains the room in which both stand. */
  aboutRoom: boolean;
}

interface Speaking {
  gesture: CharacterAnimationId;
  audible: boolean;
}

export type ReceptionistEvent =
  | ({ type: 'GREETED' } & Speaking)
  | { type: 'VISITOR_STARTED_SPEAKING' }
  /** Recording ended without a message, e.g. cancelled or nothing understood; or the text field is empty again. */
  | { type: 'VISITOR_STOPPED_SPEAKING' }
  | { type: 'VISITOR_WRITES' }
  | { type: 'PROCESSING_STARTED' }
  /** The answer waits in the conversation; nobody says it. */
  | { type: 'ANSWER_PREPARED' }
  | { type: 'SPEECH_REQUESTED' }
  /** With sound: sent at the moment the sound starts. Without: when the text appears. */
  | ({ type: 'ANSWER_STARTED'; aboutRoom?: boolean } & Speaking)
  | { type: 'ANSWER_PAUSED' }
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
  aboutRoom: false,
};

const ANSWERING: readonly ReceptionistStatus[] = ['greeting', 'speaking', 'explaining', 'goodbye'];
export const isAnswering = ({ status }: ReceptionistState) => ANSWERING.includes(status);
/** Has something to say: she says it, is about to, or stopped in the middle. */
export const isBusyAnswering = (state: ReceptionistState) =>
  isAnswering(state) || state.status === 'preparing' || state.status === 'paused';

export function reduceReceptionist(state: ReceptionistState, event: ReceptionistEvent): ReceptionistState {
  const rest = (guiding: boolean): ReceptionistState => ({
    ...INITIAL_STATE,
    status: guiding ? 'guiding' : 'idle',
    guiding,
  });
  const silent = (status: ReceptionistStatus, gesture: CharacterAnimationId): ReceptionistState => ({
    ...rest(state.guiding),
    status,
    gesture,
  });
  const resting = state.status === 'idle' || state.status === 'guiding';
  switch (event.type) {
    case 'GREETED':
      return { ...silent('greeting', event.gesture), audible: event.audible };
    case 'VISITOR_STARTED_SPEAKING':
      // Talking to somebody who is still thinking about the last question would lose one of the two.
      return state.status === 'processing' ? state : silent('listening', 'listening');
    case 'VISITOR_WRITES':
      // Writing does not interrupt her; only sending does.
      return resting ? silent('listening', 'listening') : state;
    case 'VISITOR_STOPPED_SPEAKING':
      return state.status === 'listening' ? rest(state.guiding) : state;
    case 'PROCESSING_STARTED':
      return silent('processing', 'thinking');
    case 'ANSWER_PREPARED':
      return rest(state.guiding);
    case 'SPEECH_REQUESTED':
      return silent('preparing', 'idle');
    case 'ANSWER_STARTED':
      return {
        status: event.gesture === 'goodbye' ? 'goodbye' : event.audible ? 'speaking' : 'explaining',
        guiding: state.guiding,
        gesture: event.gesture,
        audible: event.audible,
        aboutRoom: event.aboutRoom ?? false,
      };
    case 'ANSWER_PAUSED':
      return isBusyAnswering(state) ? silent('paused', 'idle') : state;
    case 'ANSWER_FINISHED':
      return isBusyAnswering(state) ? rest(state.guiding) : state;
    case 'GUIDING_STARTED':
      return resting ? rest(true) : { ...state, guiding: true };
    case 'GUIDING_ENDED':
      return resting ? rest(false) : { ...state, guiding: false };
    case 'FAILED':
      return silent('error', 'idle');
    case 'RECOVERED':
      return state.status === 'error' ? rest(state.guiding) : state;
    case 'CLOSED':
      // An answer that is still on its way keeps its place, also with the panel closed.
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

/** Nobody makes the same movement for half a minute. */
const VARY_S = 7;

/** In a long answer the two ways of talking take turns. */
export function variedAnimation(id: CharacterAnimationId, seconds: number): CharacterAnimationId {
  if (id !== 'talking' && id !== 'explaining') return id;
  const other = id === 'talking' ? 'explaining' : 'talking';
  return Math.floor(seconds / VARY_S) % 2 === 0 ? id : other;
}

export type Activity =
  | 'IDLE'
  | 'GREETING'
  | 'LISTENING'
  | 'THINKING'
  | 'GENERATING_AUDIO'
  | 'SPEAKING'
  | 'EXPLAINING'
  | 'POINTING'
  | 'WALKING'
  | 'PAUSED'
  | 'GOODBYE'
  | 'ERROR';

/** What a person who watches her would say she is doing. SPEAKING, and only that, promises that a voice can be heard. */
export function activityOf(state: ReceptionistState, walks: boolean): Activity {
  switch (state.status) {
    case 'greeting':
      return 'GREETING';
    case 'goodbye':
      return 'GOODBYE';
    case 'listening':
      return 'LISTENING';
    case 'processing':
      return 'THINKING';
    case 'preparing':
      return 'GENERATING_AUDIO';
    case 'paused':
      return 'PAUSED';
    case 'error':
      return 'ERROR';
    case 'speaking':
    case 'explaining':
      if (state.gesture === 'pointing') return 'POINTING';
      return state.aboutRoom || !state.audible ? 'EXPLAINING' : 'SPEAKING';
    case 'idle':
    case 'guiding':
      return walks ? 'WALKING' : 'IDLE';
  }
}
