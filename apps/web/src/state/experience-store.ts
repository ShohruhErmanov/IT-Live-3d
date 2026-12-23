import { create } from 'zustand';
import { DEFAULT_LOCALE } from '@itla/shared-config';
import type { Locale, SceneId } from '@itla/shared-types';
import { INITIAL_LOCATION, resolveExit, type SceneLocation } from '../three/navigation/scene-graph';

export type NavigationMode = 'guided' | 'free';
export type QualityTier = 'desktop' | 'mobile';

interface ExperienceState {
  locale: Locale;
  navigationMode: NavigationMode;
  qualityTier: QualityTier;
  /** Scene the visitor is in right now; also changes while walking. */
  sceneId: SceneId;
  /** Last place the visitor was moved to by a button. */
  location: SceneLocation;
  /** Counts these moves, so that choosing the same place again works. */
  visit: number;
  setLocale: (locale: Locale) => void;
  setNavigationMode: (mode: NavigationMode) => void;
  /** The visitor walked into another scene; does not move the camera. */
  enterScene: (sceneId: SceneId) => void;
  goTo: (location: SceneLocation) => void;
  takeExit: (exitId: string) => void;
}

/** UI-level experience state. Per-frame 3D state lives in managers/refs, never in this store (docs/FRONTEND_STATE.md). */
export const useExperienceStore = create<ExperienceState>()((set, get) => ({
  locale: DEFAULT_LOCALE,
  navigationMode: 'free',
  qualityTier: window.matchMedia('(pointer: coarse)').matches ? 'mobile' : 'desktop',
  sceneId: INITIAL_LOCATION.sceneId,
  location: INITIAL_LOCATION,
  visit: 0,
  setLocale: (locale) => set({ locale }),
  setNavigationMode: (navigationMode) => set({ navigationMode }),
  enterScene: (sceneId) => set({ sceneId }),
  goTo: (location) => set({ location, sceneId: location.sceneId, visit: get().visit + 1 }),
  takeExit: (exitId) => get().goTo(resolveExit(get().sceneId, exitId)),
}));
