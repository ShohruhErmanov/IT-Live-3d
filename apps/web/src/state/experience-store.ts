import { create } from 'zustand';
import { DEFAULT_LOCALE } from '@itla/shared-config';
import type { Locale, RoomId, SceneId } from '@itla/shared-types';
import { getRoom, getScene, type InteractiveObject } from '@itla/scene-config';
import { freeAspect } from '../three/receptionist/panel-shift';
import { includeInView } from '../three/navigation/guide-view';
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
import { tourOrder, tourStop } from './tour-content';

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
  /** Rooms of this tour in their order. */
  order: readonly RoomId[];
  index: number;
  /** The visitor asked about one room only. */
  single: boolean;
  /** `at-stop`: visitor and guide have both arrived. */
  status: 'moving' | 'at-stop' | 'paused';
  visitorThere: boolean;
  guideThere: boolean;
}

/** Room of the current stop. */
export const tourRoom = ({ order, index }: Pick<TourState, 'order' | 'index'>): RoomId => order[index]!;

interface ExperienceState {
  locale: Locale;
  /** Set by the visitor, so the default language of the academy no longer applies. */
  localeChosen: boolean;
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
  /** No way leads to the destination of the last journey. Nobody is moved there without being asked. */
  noWay: boolean;
  /** Object in front of the visitor that E or a tap would use. */
  nearbyObjectId: string | null;
  /** Object whose card is open; the view is zoomed on it. */
  openObjectId: string | null;
  tour: TourState | null;

  setLocale: (locale: Locale) => void;
  setDefaultLocale: (locale: Locale) => void;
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
  /** The visitor or the guide found no way. */
  reportNoWay: () => void;
  /** Goes to the destination of the last journey at once, because the visitor pressed that button. */
  goDirectly: () => void;
  dismissNoWay: () => void;
  setNearbyObject: (id: string | null) => void;
  /** Opens an object of the current scene; walks there first if it is out of reach. */
  activateObject: (id: string) => void;
  /** The same for an object of any scene; doors are walked through. */
  focusObject: (sceneId: SceneId, id: string) => void;
  closeObject: () => void;
  startTour: () => void;
  /** Leads to one room and explains it. During a full tour it jumps to that stop. */
  explainRoom: (roomId: RoomId) => void;
  /** The guide stands at the current stop. */
  guideArrived: () => void;
  nextStop: () => void;
  previousStop: () => void;
  pauseTour: () => void;
  resumeTour: () => void;
  endTour: () => void;
}

export const media = (query: string) => typeof window !== 'undefined' && window.matchMedia(query).matches;

const INITIAL_VISIT = {
  started: false,
  navigationMode: 'free',
  sceneId: INITIAL_LOCATION.sceneId,
  travelling: false,
  noWay: false,
  nearbyObjectId: null,
  openObjectId: null,
  tour: null,
} as const;

/** Anybody this high is upstairs already; the tour then leaves out the entrance. */
const UPSTAIRS_EYES_M = 4.5;
/** Still at the stop, although the visitor looked around a little. */
const STILL_THERE_M = 2.5;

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
      noWay: false,
      openObjectId: null,
      nearbyObjectId: null,
      // A cut shows the destination at once, so its modules have to be the visible ones.
      ...(chosen === 'cut' && { sceneId: to.sceneId }),
    });
  };
  const goToStop = (index: number, { order, single }: Pick<TourState, 'order' | 'single'> = get().tour!) => {
    const { roomId, entryPointId, guideAt } = tourStop(order[index]!);
    const { sceneId } = getRoom(roomId);
    const aspect = typeof window === 'undefined' ? 1 : freeAspect(window.innerWidth, window.innerHeight);
    set({
      tour: { order, single, index, status: 'moving', visitorThere: false, guideThere: false },
      navigationMode: 'guided',
    });
    travelTo(includeInView(destinationOf({ sceneId, entryPointId }), guideAt, aspect));
  };
  /** The explanation begins when both stand at their places. */
  const checkStop = () => {
    const { tour } = get();
    if (tour?.status !== 'moving' || !tour.visitorThere || !tour.guideThere) return;
    set({ tour: { ...tour, status: 'at-stop' } });
    emitExperienceEvent({ type: 'TOUR_STOP_REACHED', roomId: tourRoom(tour), index: tour.index });
  };
  const finishTour = (completed: boolean) => {
    set({ tour: null, navigationMode: 'free', travelling: false, noWay: false });
    emitExperienceEvent({ type: 'TOUR_ENDED', completed });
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
    localeChosen: false,
    qualityTier: media('(pointer: coarse)') ? 'mobile' : 'desktop',
    touch: media('(pointer: coarse)'),
    ...INITIAL_VISIT,
    travel: { id: 0, to: destinationOf(INITIAL_LOCATION), style: 'cut', thenOpen: null },

    setLocale: (locale) => set({ locale, localeChosen: true }),
    setDefaultLocale: (locale) => {
      if (!get().localeChosen) set({ locale });
    },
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
        set({ tour: { ...tour, visitorThere: true } });
        checkStop();
      }
      if (travel.thenOpen) open(travel.thenOpen);
    },
    interruptTravel: () => {
      if (!get().travelling) return;
      set({ travelling: false });
      pauseIfGuided();
    },
    reportNoWay: () => {
      pauseIfGuided();
      set({ travelling: false, noWay: true });
    },
    goDirectly: () => {
      const { travel, tour } = get();
      if (tour) set({ tour: { ...tour, status: 'moving', visitorThere: false, guideThere: false } });
      travelTo(travel.to, travel.thenOpen, 'cut');
    },
    dismissNoWay: () => set({ noWay: false }),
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
    startTour: () => {
      const order = tourOrder();
      const skipped = order[0] === 'entrance' && order.length > 1 && visitor.y > UPSTAIRS_EYES_M ? 1 : 0;
      goToStop(skipped, { order, single: false });
    },
    explainRoom: (roomId) => {
      const { tour } = get();
      const index = tour && !tour.single ? tour.order.indexOf(roomId) : -1;
      if (index >= 0) goToStop(index);
      else goToStop(0, { order: [roomId], single: true });
    },
    guideArrived: () => {
      const { tour } = get();
      if (tour?.status !== 'moving' || tour.guideThere) return;
      set({ tour: { ...tour, guideThere: true } });
      checkStop();
    },
    nextStop: () => {
      const { tour } = get();
      if (!tour) return;
      if (tour.index + 1 < tour.order.length) goToStop(tour.index + 1);
      else finishTour(true);
    },
    previousStop: () => {
      const { tour } = get();
      if (tour) goToStop(Math.max(0, tour.index - 1));
    },
    pauseTour: () => {
      pauseIfGuided();
      set({ travelling: false });
    },
    resumeTour: () => {
      const { tour, travel } = get();
      if (tour?.status !== 'paused') return;
      const [x, , z] = travel.to.position;
      const stayed = Math.hypot(visitor.x - x, visitor.z - z) < STILL_THERE_M;
      if (tour.visitorThere && tour.guideThere && stayed) {
        set({ tour: { ...tour, status: 'at-stop' }, navigationMode: 'guided' });
      } else goToStop(tour.index);
    },
    endTour: () => {
      if (get().tour) finishTour(false);
    },
  };
});
