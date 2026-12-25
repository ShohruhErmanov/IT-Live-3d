import type { AssistantAction, RoomId } from '@itla/shared-types';
import { getRoom, RECEPTIONIST_CHARACTER } from '@itla/scene-config';
import { findObject, useExperienceStore } from '../state/experience-store';
import { hasExplanation } from '../state/tour-content';
import { emitExperienceEvent } from './experience-events';

export type ActionResult = { handled: true } | { handled: false; reason: 'unknown-target' | 'not-available' };

/**
 * The only door through which the receptionist can act on the 3D view (docs/AI_CHARACTER_INTEGRATION.md). Movements are
 * called from the button the visitor pressed, never directly from an answer. Everything unknown is refused.
 */
export function dispatchExperienceAction(action: AssistantAction): ActionResult {
  const result = run(action);
  if (!result.handled) {
    emitExperienceEvent({ type: 'ACTION_REJECTED', action: action.type, reason: result.reason });
  }
  return result;
}

/** The receptionist leads the visitor and tells about the room; where she has nothing to say, the visitor just goes there. */
function goToRoom(id: RoomId): ActionResult {
  const { sceneId, entryPointId } = getRoom(id);
  const store = useExperienceStore.getState();
  if (hasExplanation(id)) store.explainRoom(id);
  else store.goTo({ sceneId, entryPointId });
  return { handled: true };
}

function run(action: AssistantAction): ActionResult {
  const store = useExperienceStore.getState();
  // Nobody is in the building yet, or the browser cannot show it.
  if (!store.started) return { handled: false, reason: 'not-available' };
  switch (action.type) {
    case 'NAVIGATE_TO_ROOM':
      return goToRoom(action.roomId);
    case 'RETURN_TO_RECEPTION':
      store.focusObject(RECEPTIONIST_CHARACTER.sceneId, RECEPTIONIST_CHARACTER.anchorId);
      return { handled: true };
    case 'START_TOUR':
      store.startTour();
      return { handled: true };
    case 'END_TOUR':
      store.endTour();
      return { handled: true };
    case 'FOCUS_OBJECT': {
      const object = findObject(action.sceneId, action.objectId);
      if (!object) return { handled: false, reason: 'unknown-target' };
      store.focusObject(action.sceneId, action.objectId);
      return { handled: true };
    }
    default:
      return { handled: false, reason: 'not-available' };
  }
}
