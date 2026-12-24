# Frontend Components

Status legend: **P01** exists now · later phases are planned.

## 1. App & layout

| Component            | Responsibility                                        | Status      |
| -------------------- | ----------------------------------------------------- | ----------- |
| `App`                | Router creation, lazy experience route                | P01         |
| `AppErrorBoundary`   | Global fallback UI                                    | P01         |
| `SceneErrorBoundary` | Canvas-only fallback with a reload button             | Implemented |
| `ExperienceLayout`   | Layout zones (DESIGN_SYSTEM §5), responsive switching | Phase 04    |

## 2. Experience (3D host)

| Component        | Responsibility                                                                               | Status      |
| ---------------- | -------------------------------------------------------------------------------------------- | ----------- |
| `ExperiencePage` | Hosts `<Canvas>`, decides which modules are loaded and visible                               | Implemented |
| `WelcomeScreen`  | Loading progress, controls, choice between free walk and tour                                | Implemented |
| `RoomPanel`      | Current place, all rooms, interactive objects as buttons (accessible mirror of the 3D world) | Implemented |
| `BottomPanel`    | Object card, tour card, led walk with "Skip", prompt for the object in view                  | Implemented |
| `Joystick`       | Walking on touch screens                                                                     | Implemented |
| `RoomDirectory`  | Text list of the rooms when WebGL is missing                                                 | Implemented |
| `ErrorScreen`    | Load error with retry, lost graphics with reload                                             | Implemented |
| `MiniMap`        | Floor map with rooms, current position                                                       | Planned     |
| `QualityToggle`  | Desktop/mobile tier override, shows downgrade notices                                        | Phase 04    |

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
