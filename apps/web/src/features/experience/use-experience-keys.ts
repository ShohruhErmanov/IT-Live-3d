import { useEffect } from 'react';
import { useExperienceStore } from '../../state/experience-store';
import { useNarrator } from '../tour/narrator';

/** E: main button of the tour, close the open card, or use the object in front. Esc: close the card. */
export function useExperienceKeys(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      // Typing to the receptionist is not steering.
      if (
        event.target instanceof HTMLElement &&
        event.target.closest('input, textarea, select, [role=dialog]')
      )
        return;
      const store = useExperienceStore.getState();
      if (event.code === 'Escape') store.closeObject();
      if (event.code !== 'KeyE' || store.travelling) return;
      if (store.openObjectId) store.closeObject();
      else if (store.tour?.status === 'at-stop') {
        const { status, skip } = useNarrator.getState();
        // The same as the main button: first the explanation is skipped, then the tour goes on.
        if (status === 'loading' || status === 'playing') skip();
        else if (store.tour.single) store.endTour();
        else store.nextStop();
      } else if (store.nearbyObjectId) store.activateObject(store.nearbyObjectId);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active]);
}
