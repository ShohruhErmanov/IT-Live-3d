import { create } from 'zustand';
import { DEFAULT_LOCALE } from '@itla/shared-config';
import type { Locale, SceneId } from '@itla/shared-types';
import { GUIDED_TOUR, getRoom, getScene, type InteractiveObject } from '@itla/scene-config';
import { freeAspect } from '../three/receptionist/panel-shift';
import { includeGuide } from '../three/navigation/guide-view';
import { emitExperienceEvent } from '../three/experience-events';
import { isUsableFrom } from '../three/interaction/pick';
import {
  INITIAL_LOCATION,
  destinationOf,
  placeForObject,
  resolveExit,
  type Destination,
  type SceneLocation,
} from '../three/navigation/scene-graph';
import { visitor } from '../three/navigation/visitor';

export type NavigationMode = 'guided' | 'free';
export type QualityTier = 'desktop' | 'mobile';

export interface Travel {
  /** Counts the journeys, so that choosing the same place again works. */
  id: number;
  to: Destination;
  /** `walk`: the visitor is led along the real way. `cut`: short fade, used for reduced motion and "skip". */
  style: 'walk' | 'cut';
  /** Object to open on arrival. */
  thenOpen: string | null;
}

export interface TourState {
  /** Index in GUIDED_TOUR. */
  stop: number;
  status: 'moving' | 'at-stop' | 'paused';
}

interface ExperienceState {
  locale: Locale;
  qualityTier: QualityTier;
  /** The visitor uses fingers: joystick instead of keyboard hints. */
  touch: boolean;
  /** False while the welcome screen is shown. */
  started: boolean;
  navigationMode: NavigationMode;
  /** Scene the visitor is in right now; also changes while walking. */
  sceneId: SceneId;
  travel: Travel;
  travelling: boolean;
  /** Object in front of the visitor that E or a tap would use. */
  nearbyObjectId: string | null;
  /** Object whose card is open; the view is zoomed on it. */
  openObjectId: string | null;
  tour: TourState | null;

  setLocale: (locale: Locale) => void;
  start: (mode: NavigationMode) => void;
  /** Back to the welcome screen state; called when the visitor leaves the academy. */
  reset: () => void;
  /** The visitor walked into another scene; does not move the camera. */
  enterScene: (sceneId: SceneId) => void;
  goTo: (location: SceneLocation) => void;
  takeExit: (exitId: string) => void;
  /** Ends the journey at its destination without walking the rest. */
  skipWalk: () => void;
  arrive: (travelId: number) => void;
  /** The visitor took over the controls on the way. */
  interruptTravel: () => void;
  setNearbyObject: (id: string | null) => void;
  /** Opens an object of the current scene; walks there first if it is out of reach. */
  activateObject: (id: string) => void;
  /** The same for an object of any scene; doors are walked through. */
  focusObject: (sceneId: SceneId, id: string) => void;
  closeObject: () => void;
  startTour: () => void;
  nextStop: () => void;
  pauseTour: () => void;
  resumeTour: () => void;
  endTour: () => void;
}

const media = (query: string) => typeof window !== 'undefined' && window.matchMedia(query).matches;

const INITIAL_VISIT = {
  started: false,
  navigationMode: 'free',
  sceneId: INITIAL_LOCATION.sceneId,
  travelling: false,
  nearbyObjectId: null,
  openObjectId: null,
  tour: null,
} as const;

export function findObject(sceneId: SceneId, id: string | null): InteractiveObject | null {
  return (
    getScene(sceneId).interactiveObjects.find((object) => object.id === id && object.interaction) ?? null
  );
}

/** UI-level experience state. Per-frame 3D state lives in `visitor` and refs, never here (docs/FRONTEND_STATE.md). */
export const useExperienceStore = create<ExperienceState>()((set, get) => {
  const travelTo = (to: Destination, thenOpen: string | null = null, style?: Travel['style']) => {
    const chosen = style ?? (media('(prefers-reduced-motion: reduce)') ? 'cut' : 'walk');
    set({
      travel: { id: get().travel.id + 1, to, style: chosen, thenOpen },
      travelling: true,
      openObjectId: null,
      nearbyObjectId: null,
      // A cut shows the destination at once, so its modules have to be the visible ones.
      ...(chosen === 'cut' && { sceneId: to.sceneId }),
    });
  };
  const goToStop = (stop: number) => {
    const { roomId, guideAt } = GUIDED_TOUR[stop]!;
    const room = getRoom(roomId);
    const aspect = typeof window === 'undefined' ? 1 : freeAspect(window.innerWidth, window.innerHeight);
    set({ tour: { stop, status: 'moving' }, navigationMode: 'guided' });
    const arrival = destinationOf({ sceneId: room.sceneId, entryPointId: room.entryPointId });
    travelTo(includeGuide(arrival, guideAt, aspect));
  };
  const open = (id: string) => {
    if (findObject(get().sceneId, id)?.interaction?.type === 'receptionist') {
      emitExperienceEvent({ type: 'RECEPTIONIST_CALLED' });
      return;
    }
    set({ openObjectId: id });
    emitExperienceEvent({ type: 'OBJECT_OPENED', sceneId: get().sceneId, objectId: id });
  };
  /** Leaving the route of the tour by choice pauses it. */
  const pauseIfGuided = () => {
    const { tour } = get();
    if (tour && tour.status !== 'paused')
      set({ tour: { ...tour, status: 'paused' }, navigationMode: 'free' });
  };

  return {
    locale: DEFAULT_LOCALE,
    qualityTier: media('(pointer: coarse)') ? 'mobile' : 'desktop',
    touch: media('(pointer: coarse)'),
    ...INITIAL_VISIT,
    travel: { id: 0, to: destinationOf(INITIAL_LOCATION), style: 'cut', thenOpen: null },

    setLocale: (locale) => set({ locale }),
    start: (mode) => {
      set({ started: true, navigationMode: mode });
      emitExperienceEvent({ type: 'EXPERIENCE_STARTED', mode });
      if (mode === 'guided') get().startTour();
    },
    reset: () => {
      set({
        ...INITIAL_VISIT,
        travel: {
          id: get().travel.id + 1,
          to: destinationOf(INITIAL_LOCATION),
          style: 'cut',
          thenOpen: null,
        },
      });
    },
    enterScene: (sceneId) => {
      if (sceneId === get().sceneId) return;
      set({ sceneId, nearbyObjectId: null });
      emitExperienceEvent({ type: 'SCENE_ENTERED', sceneId });
    },
    goTo: (location) => {
      pauseIfGuided();
      travelTo(destinationOf(location));
    },
    takeExit: (exitId) => get().goTo(resolveExit(get().sceneId, exitId)),
    skipWalk: () => {
      const { travel, travelling } = get();
      if (travelling) travelTo(travel.to, travel.thenOpen, 'cut');
    },
    arrive: (travelId) => {
      const { travel, tour } = get();
      if (travelId !== travel.id) return;
      set({ travelling: false });
      if (tour?.status === 'moving') {
        set({ tour: { ...tour, status: 'at-stop' } });
        emitExperienceEvent({
          type: 'TOUR_STOP_REACHED',
          stopId: GUIDED_TOUR[tour.stop]!.id,
          index: tour.stop,
        });
      }
      if (travel.thenOpen) open(travel.thenOpen);
    },
    interruptTravel: () => {
      if (!get().travelling) return;
      set({ travelling: false });
      pauseIfGuided();
    },
    setNearbyObject: (nearbyObjectId) => {
      if (nearbyObjectId !== get().nearbyObjectId) set({ nearbyObjectId });
    },
    activateObject: (id) => get().focusObject(get().sceneId, id),
    focusObject: (sceneId, id) => {
      const object = findObject(sceneId, id);
      if (!object?.interaction) return;
      if (object.interaction.type === 'exit') {
        get().goTo(resolveExit(sceneId, object.interaction.exitId));
      } else if (sceneId === get().sceneId && isUsableFrom(visitor, object)) {
        set({ travelling: false });
        open(id);
      } else {
        pauseIfGuided();
        travelTo(placeForObject(sceneId, object), id);
      }
    },
    closeObject: () => {
      if (get().openObjectId) set({ openObjectId: null });
    },
    startTour: () => goToStop(0),
    nextStop: () => {
      const { tour } = get();
      if (!tour) return;
      if (tour.stop + 1 < GUIDED_TOUR.length) goToStop(tour.stop + 1);
      else {
        set({ tour: null, navigationMode: 'free' });
        emitExperienceEvent({ type: 'TOUR_ENDED', completed: true });
      }
    },
    pauseTour: pauseIfGuided,
    resumeTour: () => {
      const { tour } = get();
      if (tour) goToStop(tour.stop);
    },
    endTour: () => {
      if (!get().tour) return;
      set({ tour: null, navigationMode: 'free' });
      emitExperienceEvent({ type: 'TOUR_ENDED', completed: false });
    },
  };
});
