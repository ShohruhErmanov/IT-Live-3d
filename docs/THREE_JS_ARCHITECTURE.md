# Three.js Architecture

## 1. Principle: React declares, managers run

React Three Fiber is used to **mount** scenes and UI-linked objects. Anything that runs every frame or holds GPU resources
lives in plain TypeScript managers outside React state. This prevents re-render storms, keeps logic testable without a
DOM, and lets the AI action dispatcher drive the world without touching React internals.

```mermaid
flowchart LR
  subgraph React
    EP[ExperiencePage] --> CV[Canvas]
    CV --> SR[SceneRoot]
    HUD[HUD / Assistant UI]
  end
  subgraph Runtime["three/ runtime (plain TS)"]
    SM[SceneManager]
    AM[AssetManager]
    CM[CameraManager]
    LM[LightingManager]
    NM[NavigationManager]
    IM[InteractionManager]
    CH[CharacterManager]
    PM[PerformanceManager]
    BUS((ExperienceEventBus))
  end
  ST[(Zustand experience store)]
  SR -- registers renderer/scene --> SM
  HUD -- commands --> BUS
  BUS --> SM & NM & CH & CM
  SM --> AM & LM & CM
  NM --> CM
  IM --> BUS
  PM --> AM & LM
  SM -- coarse state (sceneId, loading %) --> ST
  ST --> HUD
```

## 2. Managers

| Manager                | Owns                                                                                          | Key API (Phase 04)                                           | Talks to                                            |
| ---------------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | --------------------------------------------------- |
| **SceneManager**       | Active scene lifecycle: load → mount → enter → exit → dispose                                 | `enter(sceneId, entryPointId)`, `getActive()`                | AssetManager, LightingManager, CameraManager, store |
| **AssetManager**       | GLTFLoader + KTX2Loader + MeshoptDecoder singletons, cache with reference counting, prefetch  | `load(key, tier)`, `prefetch(keys)`, `release(key)`          | PerformanceManager (budgets), API asset manifest    |
| **CameraManager**      | Camera rig, transitions (fade/cut or eased move), limits per scene                            | `placeAt(entryPoint)`, `transitionTo(target, mode)`          | NavigationManager                                   |
| **LightingManager**    | Environment map, lightmaps assignment, optional dynamic key light, tone mapping               | `apply(scene.lighting, tier)`                                | PerformanceManager                                  |
| **NavigationManager**  | Movement model: keyboard/WASD, click-to-move on navmesh, joystick input, collision with walls | `setMode('guided'                                            | 'free')`, `moveTo(point)`                           | CameraManager, InteractionManager |
| **InteractionManager** | Raycasting against `IO_*` objects, hover/focus/selection, DOM mirror list                     | `onSelect(cb)`, `focus(objectId)`                            | EventBus                                            |
| **CharacterManager**   | Salesperson instance: AnimationMixer, state machine, blendshapes, lip-sync track, look-at     | `play(animationId)`, `setExpression()`, `speak(visemeTrack)` | AI action dispatcher via EventBus                   |
| **PerformanceManager** | Frame-time sampling, adaptive DPR, quality tier downgrades, `renderer.info` stats             | `sample()`, `onDowngrade(cb)`                                | AssetManager, LightingManager                       |

Communication:

- **Commands** flow through a typed `ExperienceEventBus` (discriminated union of events, mirroring `AssistantAction` where
  applicable). Managers do not call each other's internals except through documented methods above.
- **Coarse state** that UI needs (active scene, loading progress, selected object) is published to the Zustand store.
  Per-frame values (positions, mixer time) never enter the store.

## 3. Frame loop

Single `useFrame` subscriber in `SceneRoot` calls, in order: input → navigation → character mixer → interaction raycast
(throttled to 20 Hz) → performance sample. On-demand rendering (`frameloop="demand"`) is used when the visitor is idle in
a static scene and no animation plays, to save mobile battery.

## 4. Resource disposal

Leaving a scene releases its asset references; the AssetManager disposes geometries, materials and textures when the
reference count reaches zero, except for the shared character and environment maps. Memory is checked with
`renderer.info.memory` in tests/perf runs (PERFORMANCE_STRATEGY).

## 5. Coordinate conventions

glTF space: right-handed, **Y-up, metres**, −Z forward. All academy modules share **one** origin, so they are added at
`(0, 0, 0)`. Entry points and walk areas in `@itla/scene-config` use this space. Blender authoring is Z-up; the exporter
converts (verified by the diagnostic: Blender `(x, y, z)` → glTF `(x, z, −y)`).

## 6. Current state

Implemented (`apps/web/src/three/`):

- `academy/AcademyModel.tsx`: loads the modules of the active scene, then those of its neighbours, and shows only what the
  scene lists.
- `academy/AcademyLighting.tsx`: procedural sky and room environment for reflections. There are no lamps or shadow maps.
- `academy/lightmap.ts`: applies the baked lightmap of each module, which holds all diffuse light.
- `navigation/WalkControls.tsx`: first-person walking on the registry's walk areas (`resolveWalk` in
  `@itla/scene-config`); the canvas renders on demand, so a still picture costs nothing.
- `navigation/scene-graph.ts`: pure navigation logic over the registry.

The managers above, asset disposal, KTX2 / Meshopt and adaptive quality are **design only** and follow in Phase 04.
