import { create } from 'zustand';
import { GUIDED_TOUR, getRoom, guidePoint, type TourStop } from '@itla/scene-config';
import type { LocalizedText, PublicTour, RoomId } from '@itla/shared-types';
import { fetchTour } from '../features/receptionist/api';

interface TourContent {
  /** What the academy has set; null = the checked texts of the registry, also when the server cannot be reached. */
  data: PublicTour | null;
  load: () => Promise<PublicTour | null>;
}

/** Names, explanations and order of the tour. Changes made in the admin app arrive here without a new version of the site. */
export const useTourContent = create<TourContent>()((set) => ({
  data: null,
  load: async () => {
    try {
      const data = await fetchTour();
      set({ data });
      return data;
    } catch {
      // The site carries the same texts itself, only without a voice and without later changes.
      return null;
    }
  },
}));

const standardOf = (roomId: RoomId): TourStop | undefined => GUIDED_TOUR.find((s) => s.roomId === roomId);

export function roomTexts(
  id: RoomId,
  data: PublicTour | null = useTourContent.getState().data,
): { name: LocalizedText; description: LocalizedText } {
  return data?.rooms.find((room) => room.id === id) ?? getRoom(id);
}

/** Rooms in the order in which they are shown. */
export function tourOrder(data: PublicTour | null = useTourContent.getState().data): RoomId[] {
  const known = data?.stops.map((stop) => stop.roomId).filter(standardOf);
  return known?.length ? known : GUIDED_TOUR.map((stop) => stop.roomId);
}

/** The guide has something to say about this room. */
export const hasExplanation = (id: RoomId): boolean => standardOf(id) !== undefined;

/** One stop, with the texts and the place that staff may have changed. What she points at belongs to the registry. */
export function tourStop(id: RoomId, data: PublicTour | null = useTourContent.getState().data): TourStop {
  const standard = standardOf(id);
  if (!standard) throw new Error(`Room "${id}" has no stop in the tour`);
  const changed = data?.stops.find((stop) => stop.roomId === id);
  if (!changed) return standard;
  const place = changed.guideAt && guidePoint(id, changed.guideAt.x, changed.guideAt.z);
  return {
    ...standard,
    guideAt: place && typeof place !== 'string' ? [place.x, place.y, place.z] : standard.guideAt,
    parts: changed.parts.map((text, i) => ({ text, pointAt: standard.parts[i]?.pointAt })),
  };
}

export const useRoomTexts = (id: RoomId): ReturnType<typeof roomTexts> =>
  roomTexts(
    id,
    useTourContent((s) => s.data),
  );
