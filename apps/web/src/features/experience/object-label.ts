import type { Locale, SceneId } from '@itla/shared-types';
import { getRoom, getScene, type InteractiveObject } from '@itla/scene-config';
import { t } from '../../i18n/messages';
import { roomTexts } from '../../state/tour-content';

/** What using the object does, e.g. "Go to: Kitchen". */
export function objectLabel(
  sceneId: SceneId,
  { id, interaction }: InteractiveObject,
  locale: Locale,
): string {
  switch (interaction?.type) {
    case 'exit': {
      const exit = getScene(sceneId).exits.find((e) => e.id === interaction.exitId)!;
      return `${t(locale, 'goTo')}: ${getScene(exit.toScene).title[locale]}`;
    }
    case 'room':
      return `${t(locale, 'about')}: ${roomTexts(getRoom(interaction.roomId).id).name[locale]}`;
    case 'inspect':
      return `${t(locale, 'look')}: ${interaction.title[locale]}`;
    case 'receptionist':
      return t(locale, 'receptionist');
    default:
      return id;
  }
}
