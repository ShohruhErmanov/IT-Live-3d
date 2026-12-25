import type { AssistantActionType, RoomId, SceneId } from '@itla/shared-types';

/**
 * Facts about the visit, for parts that react to the visitor without being part of the 3D view: the assistant
 * character, analytics (after consent). Commands go the other way, through dispatchExperienceAction.
 */
export type ExperienceEvent =
  | { type: 'EXPERIENCE_STARTED'; mode: 'free' | 'guided' }
  | { type: 'SCENE_ENTERED'; sceneId: SceneId }
  | { type: 'OBJECT_OPENED'; sceneId: SceneId; objectId: string }
  /** The visitor used the place of the receptionist in the hall. */
  | { type: 'RECEPTIONIST_CALLED' }
  | { type: 'TOUR_STOP_REACHED'; roomId: RoomId; index: number }
  | { type: 'TOUR_ENDED'; completed: boolean }
  | { type: 'ACTION_REJECTED'; action: AssistantActionType; reason: string };

type Listener = (event: ExperienceEvent) => void;

const listeners = new Set<Listener>();

export function emitExperienceEvent(event: ExperienceEvent): void {
  listeners.forEach((listener) => listener(event));
}

/** Returns the function that ends the subscription. */
export function onExperienceEvent(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
