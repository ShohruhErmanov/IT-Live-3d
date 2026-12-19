import { create } from 'zustand';
import { DEFAULT_LOCALE } from '@itla/shared-config';
import type { Locale } from '@itla/shared-types';
import { INITIAL_LOCATION, resolveExit, type SceneLocation } from '../three/navigation/scene-graph';

export type NavigationMode = 'guided' | 'free';
export type QualityTier = 'desktop' | 'mobile';

interface ExperienceState {
  locale: Locale;
  navigationMode: NavigationMode;
  qualityTier: QualityTier;
  location: SceneLocation;
  setLocale: (locale: Locale) => void;
  setNavigationMode: (mode: NavigationMode) => void;
  takeExit: (exitId: string) => void;
}

/** UI-level experience state. Per-frame 3D state lives in managers/refs, never in this store (docs/FRONTEND_STATE.md). */
export const useExperienceStore = create<ExperienceState>()((set, get) => ({
  locale: DEFAULT_LOCALE,
  navigationMode: 'free',
  qualityTier: window.matchMedia('(pointer: coarse)').matches ? 'mobile' : 'desktop',
  location: INITIAL_LOCATION,
  setLocale: (locale) => set({ locale }),
  setNavigationMode: (navigationMode) => set({ navigationMode }),
  takeExit: (exitId) => set({ location: resolveExit(get().location.sceneId, exitId) }),
}));
