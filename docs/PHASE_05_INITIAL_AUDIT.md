# Phase 05: initial audit

Date: 25 December 2026, commit `32604c7`, before any change of phase 05. Based on reading the code and on the checks that
were run at the end of phase 04 (unit 300/300, API e2e 72/72, lint, types, structure, env and format clean).

## 1. What works and stays

| Area                | State                                                                                                                                    |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Blender pipeline    | The whole building is generated from code (`blender/scripts`), baked, exported, optimised and tested                                     |
| Exterior, stairs    | Matched to photos 02, 11, 12, 13, 15, 16                                                                                                 |
| Co-working, kitchen | Furnished after photos 08, 10, 17–20; the videos confirm both                                                                            |
| Walking             | Walk areas tested against the exported geometry, route finder over stairs and doors, automatic doors                                     |
| Receptionist figure | Rigged model, 10 clips (idle, greeting, waving, talking, explaining, listening, thinking, walking, pointing, goodbye), visemes, blinking |
| Conversation        | Guided mode without a model, AI mode behind an adapter, sources, answer check, forms, rate limits                                        |
| Speech              | Adapters for ElevenLabs and Azure on the server; the browser never sees a key                                                            |
| Admin app           | Roles, courses, knowledge base, conversations, leads, settings, readiness, errors                                                        |

## 2. Incomplete

- Only 2 of 12 rooms had an interior. Rooms 3, 6, 8, 9, 10 and 11 did not exist in the model at all.
- The guided tour has 5 stops. The figure **appears** at the next stop; she never walks, although a walking clip exists.
- Tour controls: next, stay, end. No previous, repeat, play/pause of the voice or progress over rooms.
- The voice of the tour is bound to an open conversation: who starts the tour without opening the chat hears nothing.
- Spoken answers are generated again on every request (no cache), so every tour of every visitor would be paid again.
- Rooms, their texts and the order of the tour can only be changed in code.
- No subtitles apart from the tour card and the chat.

## 3. Broken

Root causes found by reading; each gets a regression test (results in the final report).

| #   | Defect                                                                                                                                                     | Where                             |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| B1  | Closing the panel during an answer sets the state to idle while the request still runs. A second question then ends in 409 and is shown as "no connection" | `receptionist-store.hide/deliver` |
| B2  | An answer that arrives after the panel was closed is spoken into the room without a visible panel                                                          | `receptionist-store.present`      |
| B3  | Leaving the page while connecting: the late answer creates a ghost conversation and a greeting in a reset store                                            | `receptionist-store.connect`      |
| B4  | After a failed message the state stays `error` for ever; the figure keeps the worried face                                                                 | `receptionist-machine`            |
| B5  | "This room" is always reported as the hall in front of rooms that share the hall scene, so the wrong room is explained                                     | `currentRoom`                     |
| B6  | A question about a course that is called like a room ("Claude kursi haqida") is answered with directions to the room                                       | `intents.ts`                      |
| B7  | The layout of the hall is wrong: rooms 3, 6, 9, 10, 11 are missing, room 7 and the co-working space are in the wrong place                                 | `plan.py`                         |

## 4. Needs improvement

- Loading: every module is needed for the hall, therefore more rooms must come as separate modules with small files.
- `ELEVENLABS_*` variables of the assignment do not exist; the project uses `AI_TTS_*`.
- The figure is placed by React props per stop; walking needs a position that changes every frame.

## 5. Reusable without a rewrite

`findWalkRoute` and `RouteFollower` (path graph and soft start/stop), `resolveWalk` (collision), `swingDoors`, `CharacterAnimator`,
the receptionist state machine, `/tour-stops`, `UsageService` (cost counting), staff roles and audit log.

## 6. Must be rebuilt

- Everything on the upper floor between the stairs, the kitchen and the co-working room (`plan.py`, `create_architecture.py`).
- The registry of rooms, walk areas and tour stops for the new plan.
- The placement of the figure (becomes a walking guide).

## 7. Technical limits

- The videos are hand-held phone recordings (720 × 1280, 30 fps). They give proportions and sizes relative to the 60 cm floor
  tile, which itself is assumed. **Nothing was measured on site**; see `docs/3D_RECONSTRUCTION/UNCERTAINTIES.md`.
- Rooms 0, 1, 8 and 11 were not filmed inside.
- The sound of the videos was not transcribed (it would need a download of about 1.5 GB). No statement in this project relies on it.
- 8.3 GB free on drive D.
- No API key for a language model or for ElevenLabs is configured, so real answers of a model and the real Uzbek voice cannot be
  tested on this machine yet.
