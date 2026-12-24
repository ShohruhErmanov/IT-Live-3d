import type { AssistantAction } from '@itla/shared-types';
import { getScene } from '@itla/scene-config';
import { findObject, useExperienceStore } from '../state/experience-store';
import { emitExperienceEvent } from './experience-events';

export type ActionResult = { handled: true } | { handled: false; reason: 'unknown-target' | 'not-available' };

/**
 * The door through which the future AI receptionist moves the visitor (docs/AI_CHARACTER_INTEGRATION.md). Takes the same
 * validated actions the API will send. Actions whose feature does not exist yet are refused, never faked.
 */
export function dispatchExperienceAction(action: AssistantAction): ActionResult {
  const result = run(action);
  if (!result.handled) {
    emitExperienceEvent({ type: 'ACTION_REJECTED', action: action.type, reason: result.reason });
  }
  return result;
}

function run(action: AssistantAction): ActionResult {
  const store = useExperienceStore.getState();
  switch (action.type) {
    case 'NAVIGATE_TO_ROOM': {
      const scene = getScene(action.roomId);
      const entryPointId = action.entryPointId ?? scene.entryPoints[0]!.id;
      if (!scene.entryPoints.some((e) => e.id === entryPointId)) {
        return { handled: false, reason: 'unknown-target' };
      }
      store.goTo({ sceneId: scene.id, entryPointId });
      return { handled: true };
    }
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
