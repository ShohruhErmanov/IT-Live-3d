# Frontend Components

Status legend: **P01** exists now · later phases are planned.

## 1. App & layout

| Component            | Responsibility                                        | Status   |
| -------------------- | ----------------------------------------------------- | -------- |
| `App`                | Router creation, lazy experience route                | P01      |
| `AppErrorBoundary`   | Global fallback UI                                    | P01      |
| `SceneErrorBoundary` | Canvas-only fallback → 2D mode                        | Phase 04 |
| `ExperienceLayout`   | Layout zones (DESIGN_SYSTEM §5), responsive switching | Phase 04 |

## 2. Experience (3D host)

| Component         | Responsibility                                                                 | Status                 |
| ----------------- | ------------------------------------------------------------------------------ | ---------------------- |
| `ExperiencePage`  | Hosts `<Canvas>`, decides which modules are loaded and visible                 | Implemented            |
| `PlacesPanel`     | Current place, exits and viewpoints as buttons                                 | Implemented            |
| `WalkButtons`     | Hold-to-walk buttons on touch screens                                          | Implemented            |
| `SceneRoot`       | Bridges R3F to managers; single frame loop                                     | Phase 04               |
| `LoadingOverlay`  | Asset progress, "continue in 2D" option                                        | Phase 04               |
| `RoomPanel`       | Room title, exits, interactive object list (accessible mirror of the 3D world) | Phase 04 (P01 partial) |
| `MiniMap`         | Floor map with rooms, current position                                         | Phase 04               |
| `VirtualJoystick` | Mobile movement input                                                          | Phase 04               |
| `QualityToggle`   | Desktop/mobile tier override, shows downgrade notices                          | Phase 04               |

## 3. Assistant

| Component                                      | Responsibility                                                      | Status   |
| ---------------------------------------------- | ------------------------------------------------------------------- | -------- |
| `AssistantPanel`                               | Chat transcript, input, suggestions (quick replies)                 | Phase 05 |
| `VoiceButton`                                  | Push-to-talk with clear recording indicator and permission handling | Phase 05 |
| `Captions`                                     | Live captions of assistant speech (on by default)                   | Phase 05 |
| `HandoffNotice`                                | Explains that a human will follow up; links to booking/contact      | Phase 05 |
| `AssistantActionDispatcher` (hook, not visual) | Validates and routes `AssistantAction`s to managers/features        | Phase 05 |

## 4. Content

| Component                                             | Responsibility                                                          | Status      |
| ----------------------------------------------------- | ----------------------------------------------------------------------- | ----------- |
| `CourseCard`, `CourseDetailSheet`, `CourseComparison` | Present admin-published course data; hide price if `priceVisible=false` | Phase 04    |
| `LessonVideoPlayer`                                   | Accessible video with captions, opened from `video-screen` objects      | Phase 04    |
| `ProjectViewer`                                       | Project media, author display name as approved                          | Phase 04    |
| `BookingForm`                                         | Trial-lesson request, explicit consent checkbox, minimal fields         | Phase 04/06 |

## 5. Component rules

- Components receive data via props/hooks; no direct `fetch`.
- No hardcoded academy content; all user-visible strings through i18n.
- Every interactive element is reachable by keyboard and has an accessible name.
- 3D components (`*.tsx` under `features/experience` or `three/`) must not allocate objects inside `useFrame`.
