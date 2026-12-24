import { create } from 'zustand';
import { LoadingManager, TextureLoader, type Group } from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { AcademyModule } from '@itla/scene-config';
import type { QualityTier } from '../../state/experience-store';
import { prepareModule, type DoorLeaf } from '../academy/prepare-module';
import { lightmapUrl, moduleFiles, moduleUrl } from './modules';

export interface LoadedModule {
  model: Group;
  doors: DoorLeaf[];
}

export interface ModuleState {
  status: 'loading' | 'ready' | 'error';
  loadedBytes: number;
  totalBytes: number;
  loaded?: LoadedModule;
}

interface AssetState {
  modules: Partial<Record<AcademyModule, ModuleState>>;
}

/**
 * Loads each academy module once and keeps it: all files together are about 6.5 MB, so nothing is
 * thrown away while the visitor walks. The store only holds loading states, never per-frame data.
 */
export const useAssetStore = create<AssetState>()(() => ({ modules: {} }));

const RETRY_DELAY_MS = 1000;

function patch(id: AcademyModule, state: Partial<ModuleState>): void {
  useAssetStore.setState(({ modules }) => ({
    modules: { ...modules, [id]: { ...modules[id], ...state } as ModuleState },
  }));
}

async function download(id: AcademyModule, tier: QualityTier): Promise<LoadedModule> {
  const files = moduleFiles(id, tier);
  const finished: Record<string, number> = {};
  const report = () => patch(id, { loadedBytes: Object.values(finished).reduce((a, b) => a + b, 0) });
  const nameOf = (url: string) => url.split('/').pop() ?? '';

  const manager = new LoadingManager();
  const missing: string[] = [];
  manager.onError = (url) => missing.push(nameOf(url));
  manager.onProgress = (url) => {
    const size = files[nameOf(url)];
    if (size === undefined) return;
    finished[nameOf(url)] = size;
    report();
  };
  const model = moduleUrl(id, tier);
  const [gltf, lightMap] = await Promise.all([
    new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder).loadAsync(model, ({ loaded }) => {
      finished[nameOf(model)] = Math.min(loaded, files[nameOf(model)]!);
      report();
    }),
    new TextureLoader(manager).loadAsync(lightmapUrl(id, tier)),
  ]);
  // GLTFLoader only warns about missing textures; a white wall is an error here, not a detail.
  if (missing.length > 0) throw new Error(`Missing files: ${missing.join(', ')}`);
  return prepareModule(gltf.scene, lightMap);
}

async function load(id: AcademyModule, tier: QualityTier): Promise<void> {
  const totalBytes = Object.values(moduleFiles(id, tier)).reduce((a, b) => a + b, 0);
  patch(id, { status: 'loading', loadedBytes: 0, totalBytes });
  for (let attempt = 0; ; attempt++) {
    try {
      const loaded = await download(id, tier);
      patch(id, { status: 'ready', loadedBytes: totalBytes, loaded });
      return;
    } catch (error) {
      if (attempt > 0) {
        console.error(`Module "${id}" could not be loaded`, error);
        patch(id, { status: 'error' });
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
    }
  }
}

/** Starts loading what is not there yet. Safe to call as often as needed. */
export function requestModules(ids: readonly AcademyModule[], tier: QualityTier): void {
  for (const id of ids) if (!useAssetStore.getState().modules[id]) void load(id, tier);
}

export function retryFailedModules(tier: QualityTier): void {
  for (const [id, state] of Object.entries(useAssetStore.getState().modules)) {
    if (state.status === 'error') void load(id as AcademyModule, tier);
  }
}
