# Phase 03 Report: Interactive 3D Virtual Academy

Date: 24 December 2026. The model comes from [Phase 02](PHASE_02_3D_RECONSTRUCTION_REPORT.md); no geometry was replaced or
invented. The [roadmap](DEVELOPMENT_ROADMAP.md) calls this work "Phase 04 — Interactive 3D Experience".

## 1. Result

A visitor opens the site, enters the reconstructed academy, walks from the street up the stairs through the hall into the study
room and the kitchen, opens objects, and can take a guided tour of five stops. It works with mouse and keyboard and with touch.

**Not built, because the building or the content is not documented:**

| Requested                                | State                                                                                               |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Cybersecurity learning environment       | No such room in the photos or on the door signs. No tour stop.                                      |
| Student projects, project gallery        | No gallery in the photos and no approved projects. No tour stop, no object.                         |
| Parent consultation area                 | Not in the photos. No tour stop.                                                                    |
| Reception desk with academy facts        | Only the reception **door** (0) was photographed. The door has a card; the desk is not modelled.    |
| Display screen with lesson demonstration | No screen in the photos and no lesson video.                                                        |
| Computer that shows student projects     | The laptops are real objects from the photo. Their card describes the workplace, not projects.      |
| Entering rooms 0, 1, 2, 5 and 7          | Interiors were never photographed. The visitor stops at the door; the card says what the sign says. |

Each needs a photo or approved content. A new stop is one entry in `tour.ts`, a new object one entry in `registry.ts`.

## 2. Architecture

| Concern                | Where (`apps/web/src/` unless noted)                                                                      |
| ---------------------- | --------------------------------------------------------------------------------------------------------- |
| Places, objects, rooms | `packages/scene-config`: `registry.ts`, `rooms.ts`, `tour.ts`, `route.ts` (walking routes), `validate.ts` |
| Asset pipeline         | `scripts/optimize-web-assets.mjs` → `blender/exports/web`; `apps/web/vite-academy-assets.ts` serves it    |
| Asset loading          | `three/assets/asset-store.ts` (progress, one retry, errors), `modules.ts` (versioned addresses)           |
| Scene                  | `three/academy/`: modules, lightmaps, shared textures, moving doors                                       |
| Player and camera      | `three/navigation/`: `WalkControls`, `body` (gravity), `route-follower`, `walk-input`                     |
| Interaction            | `three/interaction/`: `pick`, `ObjectMarkers`, `VisitorInteraction`                                       |
| Performance            | `three/performance/`: lowers the resolution when frames stay slow                                         |
| State                  | `state/experience-store.ts`: place, journey, open object, tour. Never per-frame values                    |
| UI                     | `features/experience/` (HTML over the canvas), `features/landing/`                                        |
| AI receptionist        | `three/experience-actions.ts` takes the validated `AssistantAction`s; `experience-events.ts` reports back |

`NAVIGATE_TO_ROOM` and `FOCUS_OBJECT` work now. All other assistant actions are refused with `not-available` until their feature
exists. The anchor `salesperson-anchor` in the hall stays reserved.

Drei was not added: nothing in this phase needed it.

## 3. Controls

| Action        | Desktop                                                      | Touch                    |
| ------------- | ------------------------------------------------------------ | ------------------------ |
| Walk          | W A S D or ↑ ↓, Shift for faster                             | Joystick on the left     |
| Look          | Drag, or click once to lock the mouse (Esc releases it), ← → | Swipe                    |
| Use an object | E, or click its marker                                       | Button or tap the marker |
| Go to a place | Room panel, top left                                         | Same                     |
| Leave         | "Exit" button                                                | Same                     |

- **Collision** uses the walk areas of the registry. A test compares them with the exported geometry: floor under every point,
  nothing solid within 15 cm.
- **Gravity** keeps the visitor on the floor, the steps and the stairs.
- **Doors** at the entrance and the kitchen swing open for someone who walks towards them. The study room leaf is open, as photographed.
- Any own step ends a led walk and pauses the tour. With reduced motion, walks become cuts.
- The room panel lists all rooms and objects as normal buttons, for keyboard and screen reader use.

## 4. Rooms

Ten rooms with id, name, description, category, entry and exit points and objects (uz, ru, en):

| Room              | Id             | Category       | Interior                    |
| ----------------- | -------------- | -------------- | --------------------------- |
| Entrance          | `entrance`     | entrance       | Walkable                    |
| Stairs            | `staircase`    | circulation    | Walkable                    |
| Hall              | `hall`         | circulation    | Walkable                    |
| Study, co-working | `study-room`   | coworking      | Walkable                    |
| Kitchen           | `kitchen`      | service        | Walkable                    |
| Reception (0)     | `reception`    | reception      | Not photographed, door only |
| HR (1)            | `hr-room`      | administration | Not photographed, door only |
| Claude (2)        | `claude-room`  | classroom      | Not photographed, door only |
| Scratch (5)       | `scratch-room` | classroom      | Not photographed, door only |
| Room 7            | `room-7`       | unspecified    | Not photographed, door only |

## 5. Interactions

- **Look closer** (walks there, zooms, shows a card): iTlive sign, opening hours, street pylon, workplace with laptop, bookshelf,
  street window, kitchen counter.
- **About the room:** doors 0, 1, 2, 5 and 7.
- **Go through:** entrance, stairs, study room, kitchen.
- **Guided tour:** entrance → reception → Scratch room → Claude room → study room. "Next", "Stay here", "End tour", "Skip" the walk.

Objects can be used only from the front and within reach. A test checks that every object is visible and reachable.

## 6. Performance

**Files.** Same triangle counts as the Blender exports (tested):

| Set     | Download, whole building | Textures on the GPU (uncompressed, calculated) |
| ------- | ------------------------ | ---------------------------------------------- |
| Before  | about 20 MB              | –                                              |
| Desktop | 6.53 MB                  | 208 MB                                         |
| Mobile  | 3.34 MB                  | 53 MB                                          |

Meshopt geometry, WebP textures shared between modules, meshes joined by material. The street and stairs load first, the rest in the
background. The landing page loads no 3D code.

**Measured** on the development laptop:

| Where                                                       | Result                                                       |
| ----------------------------------------------------------- | ------------------------------------------------------------ |
| Desktop, AMD integrated graphics, turning in the kitchen    | 7.0 ms per frame (median), 7.2 ms (p95)                      |
| Desktop, same, one frame incl. GPU, five places, 1280 × 960 | 2.8–5.1 ms, 42–108 draw calls                                |
| Phone emulation, Chrome, CPU slowed 4×, five places         | 9–10 ms per frame (median), 15–16 ms (p95), 28–65 draw calls |

**Limits:**

- No real phone was tested. The emulation slows the processor, not the graphics chip.
- The mobile target of 50 (street) and 60 (interior) draw calls is exceeded in the street (52) and the hall (65).
- KTX2 is not used, because the `toktx` tool is not installed. WebP saves download, not graphics memory. Mobile stays within its
  limits (64 MB street, 96 MB interior); desktop stays within 256 MB.
- Shadows are baked. Moving door leaves therefore keep the light of the closed position.
- JavaScript: 139 KB (landing) and 277 KB (3D) gzipped. The landing target is 120 KB.

## 7. Test results (24 December 2026)

| Check                                                                                | Result                                              |
| ------------------------------------------------------------------------------------ | --------------------------------------------------- |
| Unit tests                                                                           | 117 of 117 passed                                   |
| TypeScript (all workspaces), ESLint, Prettier, structure, environment, Prisma        | Passed                                              |
| glTF-Validator, web and source files                                                 | 0 errors; warnings only for generated tangents      |
| Production build                                                                     | Passed; Vite warns that the 3D chunk is over 500 KB |
| API build and smoke test                                                             | Passed                                              |
| Guided tour, all 5 stops, twice (development server)                                 | Passed                                              |
| Walking by key through the open entrance door, stopped by the brick wall             | Passed                                              |
| Object cards, room panel, three languages, exit and entering again                   | Passed                                              |
| Mouse lock, look, walk, release by script (production build, Edge and Chrome engine) | Passed                                              |
| Joystick and look at the same time with touch events, all rooms (production build)   | Passed in Chrome                                    |
| Model file missing → message → retry works                                           | Passed                                              |
| Graphics context lost → message with reload                                          | Passed                                              |
| No WebGL → text list of the rooms                                                    | Passed                                              |

**Notes.** The mouse lock is refused inside the Claude app's browser pane; dragging works there. In headless Edge the phone run did not
finish, because Edge marked the test window as hidden and stopped drawing; the page itself kept answering. The same run passed in Chrome.

**Not tested:** real phones and tablets, Safari and Firefox, screen readers, slow networks.

## 8. Assumptions

- All sizes are estimates until one real measurement arrives (see the Phase 02 report).
- Co-working on the right and the kitchen on the left were confirmed by the academy on 23 December 2026.
- Claude and Scratch are taken as classrooms because of their door signs.
- The opening hours plate is copied from a photo. The card asks visitors to confirm the hours with the academy.
