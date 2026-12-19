# Scene Management

The authoritative scene data is code: `packages/scene-config/src/registry.ts` (validated by `validateSceneRegistry` in
unit tests). This document explains it; if they disagree, the registry wins and this document must be fixed.

> **All dimensions are provisional** blockout values, not measurements of the real academy. Budgets are provisional
> targets until measured on target devices (Phase 04/07).

## 1. Topology

Hub-and-spoke: `academy-exterior → reception`, and `reception ↔` every interior room. Every room is reachable from every
other in ≤ 2 transitions (tested).

```mermaid
flowchart LR
  EXT[academy-exterior] -->|main-entrance| REC[reception]
  REC --> EXT
  REC <--> FE[frontend-lab]
  REC <--> BE[backend-lab]
  REC <--> CY[cybersecurity-lab]
  REC <--> PG[project-gallery]
  REC <--> CR[consultation-room]
  REC <--> SZ[student-zone]
```

The real academy may not be laid out like this; the topology is a navigation model, not architecture. If the floor plan
connects rooms directly, exits are added to the registry — no code changes.

## 2. Scenes

Common interior defaults: first-person camera, FOV 60°, eye height 1.6 m, baked lightmaps, `on-enter` loading with
reception prefetched, budgets desktop 500k tris / 150 draw calls / 256 MB textures / 25 MB transfer, mobile 150k / 60 /
96 MB / 10 MB.

| Scene id            | Purpose                                                    | Provisional size (W×D×H m) | Entry points                                 | Exits                       | Interactive objects                                                               | Loading                                           | Lighting                                                      |
| ------------------- | ---------------------------------------------------------- | -------------------------- | -------------------------------------------- | --------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------- | ------------------------------------------------------------- |
| `academy-exterior`  | First impression, entrance                                 | 40×40×15                   | `street`                                     | `main-entrance` → reception | `main-entrance` (door), `academy-sign`                                            | preload; prefetch reception                       | dynamic sun, realtime key shadow; orbit-limited camera FOV 50 |
| `reception`         | Hub: greeting, visitor type, needs assessment, room access | 12×10×3.2                  | `main-entrance` + one `from-<room>` per room | exterior + 6 room doors     | `salesperson-anchor`, `reception-desk` (booking), `course-wall`, `room-directory` | preload; prefetch frontend-lab, consultation-room | baked + dynamic key, contact shadows                          |
| `frontend-lab`      | How frontend lessons run                                   | 9×8×3.2                    | `from-reception`                             | `door-reception`            | `lesson-screen` (video), `student-workstation` (project)                          | on-enter                                          | baked                                                         |
| `backend-lab`       | How backend lessons run                                    | 9×8×3.2                    | `from-reception`                             | `door-reception`            | `lesson-screen`, `student-workstation`                                            | on-enter                                          | baked                                                         |
| `cybersecurity-lab` | Cybersecurity lessons, ethics-first framing                | 9×8×3.2                    | `from-reception`                             | `door-reception`            | `lesson-screen`, `lab-wall`                                                       | on-enter                                          | baked                                                         |
| `project-gallery`   | Consent-cleared student projects                           | 12×8×3.2                   | `from-reception`                             | `door-reception`            | `project-wall-a`, `project-wall-b`                                                | on-enter                                          | baked                                                         |
| `consultation-room` | Detailed explanation to parents, booking                   | 5×4×3.2                    | `from-reception`                             | `door-reception`            | `presentation-screen`, `booking-table`                                            | on-enter                                          | baked                                                         |
| `student-zone`      | Student life / community                                   | 10×8×3.2                   | `from-reception`                             | `door-reception`            | `community-board`                                                                 | on-enter                                          | baked                                                         |

Every interior also has `door-reception` and `salesperson-anchor` objects.

## 3. Required assets per scene

- Scene GLB: `scenes/<scene-id>/<scene-id>.glb` (desktop and mobile variants resolved by the manifest).
- Shared: `character/salesperson` (all interiors), `env/interior-neutral` (interiors) or `env/exterior-sky`.
- Media referenced by interactive objects (videos, project images) are **not** in the GLB; they are loaded on demand
  from the API/CDN when the object is activated.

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

Keyboard-only and screen-reader path: the room panel lists exits and interactive objects as buttons (implemented in the
Phase 01 shell for exits). Selecting one moves the camera to it.

## 6. Adding a scene

1. Add the id to `SCENE_IDS` in `@itla/shared-types` (contract change → frontend + backend review).
2. Add the registry entry; run `pnpm test` (registry validation).
3. Create `blender/rooms/<scene-id>.blend` following BLENDER_SCENE_STANDARDS.
4. Seed a `Room` row with the same `sceneId` via the admin.
