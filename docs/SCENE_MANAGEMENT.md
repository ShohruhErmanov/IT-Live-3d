# Scene Management

The authoritative scene data is code: `packages/scene-config/src/registry.ts` (validated by `validateSceneRegistry` in
unit tests). This document explains it; if they disagree, the registry wins and this document must be fixed.

> **All dimensions are provisional**: estimated from photos, never measured on site. Budgets are provisional targets until
> measured on target devices (Phase 07).

## 1. Topology

The scenes are the places of the real academy that photos document. They are parts of **one** building model with a
shared origin, so the visitor walks from the street to the kitchen without a cut; exits only add a faster way (tested:
every place is reachable, every exit has a way back).

```mermaid
flowchart LR
  EXT[academy-exterior] <--> ST[staircase]
  ST <--> H[hall]
  H <--> SR[study-room]
  H <--> K[kitchen]
```

Rooms 0 (Reception), 1 (HR), 2 (Claude), 5 (Scratch) and 7 are **viewpoints** of the hall, not scenes: only their fronts
were photographed, behind the glass is an empty shell. The Phase 01 rooms (frontend / backend / cybersecurity lab,
project gallery, consultation room, student zone) were planning placeholders and have been removed. When one of them gets
a real place, add it as described in §6.

## 2. Scenes

Common defaults: first-person camera, FOV 60°, eye height 1.6 m, interior budgets desktop 500k tris / 150 draw calls /
256 MB textures / 25 MB transfer, mobile 150k / 60 / 96 MB / 10 MB.

| Scene id           | Visible modules                                         | Viewpoints                       | Exits                          |
| ------------------ | ------------------------------------------------------- | -------------------------------- | ------------------------------ |
| `academy-exterior` | exterior, stairs                                        | street, in front of the entrance | staircase                      |
| `staircase`        | exterior, stairs, hall, back-rooms                      | –                                | hall, exterior                 |
| `hall`             | hall, stairs, back-rooms, study-room, kitchen, exterior | doors of rooms 0, 1, 2, 5, 7     | staircase, study-room, kitchen |
| `study-room`       | study-room, hall, back-rooms, exterior                  | door, window                     | hall                           |
| `kitchen`          | kitchen, hall, back-rooms, stairs                       | –                                | hall                           |

Measured on 24 December 2026: 42–108 draw calls per frame on desktop, 28–65 in phone emulation. The mobile limits of 50 (street)
and 60 (interior) draw calls are still slightly exceeded in the street and in the hall.

## 3. Modules and walk areas

- Modules are the files `<tier>/<module>.glb` of the asset root. In development and in the build they come from
  `blender/exports/web` (`apps/web/vite-academy-assets.ts`), made by `pnpm academy:web`; set `VITE_ASSET_BASE_URL` to load them from a CDN instead.
- `walkAreas` describe where the visitor's centre may be (wall clearance included): flat or sloped rectangles plus one
  walking line for the stairs. `academy-model.test.ts` checks them against the exported GLBs: floor under every point,
  nothing solid within 15 cm, everything connected. Closed glass doors are passed through.
- After a change in `blender/scripts/itla_lib/plan.py`, run `pnpm academy:3d`, `pnpm academy:web` and `pnpm test`; the test names the areas
  that no longer fit.

## 4. Lifecycle

```mermaid
stateDiagram-v2
  [*] --> Idle
  Idle --> Loading: enter(sceneId)
  Loading --> Ready: assets loaded & compiled (renderer.compileAsync)
  Loading --> Failed: error / timeout
  Failed --> Fallback2D
  Ready --> Active: fade in, camera at entry point
  Active --> Leaving: exit selected / NAVIGATE_TO_ROOM
  Leaving --> Idle: fade out, release assets (keep prefetched)
```

Transition UX: fade-to-black ≤ 400 ms, reduced to a cut with `prefers-reduced-motion`. The next scene's GLB is usually
already prefetched so the perceived wait is the shader compile only.

## 5. Navigation modes

| Mode                 | Behaviour                                                                                                   | Desktop                                                                                                     | Mobile                                                                                                                        |
| -------------------- | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| **Guided tour**      | Salesperson leads; camera moves to curated viewpoints; visitor can interrupt anytime ("let me look around") | Click "Next"/speak; mouse look allowed within limits                                                        | Tap "Next"; swipe to look                                                                                                     |
| **Free exploration** | Visitor moves anywhere; salesperson stays reachable via panel                                               | WASD/arrow keys move, mouse drag looks, click floor to walk, click `IO_` objects to interact, `M` opens map | Left virtual joystick moves, right-half swipe looks, tap floor to walk, tap objects (≥ 44 px hit area via screen-space proxy) |

Implemented: both modes. Free exploration with WASD / arrows (left / right arrows turn), Shift to go faster, mouse drag, optional
mouse lock, joystick and swipe, E or a click for objects. The guided tour (`tour.ts`) walks real routes (`route.ts`). The
receptionist walks ahead ([PHASE_05_GUIDED_TOUR](PHASE_05_GUIDED_TOUR.md)). Click-to-walk and the map are not built.

Keyboard-only and screen-reader path: the room panel lists all rooms and the objects of the current place as
buttons. Selecting one walks the visitor there.

## 6. Adding a scene

1. Add the id to `SCENE_IDS` in `@itla/shared-types` (contract change → frontend + backend review).
2. Add the registry entry; run `pnpm test` (registry validation).
3. Model it as a zone of the generated master scene and export its module (GLB_EXPORT_SPECIFICATION); give it walk areas.
4. Seed a `Room` row with the same `sceneId` via the admin.
