# Phase 05: final report

Date: 25 December 2026. State before this phase: [initial audit](PHASE_05_INITIAL_AUDIT.md). Base commit `32604c7`; phase 05 is not committed yet.

**In short.** All twelve signed rooms and the hall now exist where the videos show them. The receptionist walks ahead of the visitor
through 15 stops, on foot, up the stairs and through the doors, and explains every room with voice, subtitle and gestures. Staff can change
rooms, texts and order without code. **ElevenLabs is built in but has never been called with a real key, so nobody knows yet how its Uzbek
sounds**; the same is true for a real language model. The model of the building is a reconstruction by eye and by tile grid, not a
measurement, and it is **not photorealistic**.

| Part                                                       | Status                                                                             |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| 1. Analysis of all ten videos (picture)                    | COMPLETED AND VERIFIED                                                             |
| 1. Sound of the videos                                     | NOT STARTED: needs a speech model of about 1.5 GB                                  |
| 2. Reconstruction of the filmed rooms                      | COMPLETED AND VERIFIED against frames; sizes estimated                             |
| 2. Inside of reception, HR, room 8, OpenAI                 | BLOCKED: not filmed; empty behind frosted glass                                    |
| 3. Visual quality                                          | PARTIALLY COMPLETED: recognisable and consistent, not photorealistic               |
| 4. Defects of the AI administrator, regression tests       | COMPLETED AND VERIFIED in guided mode                                              |
| 4. Answers of a real language model                        | BLOCKED: no key                                                                    |
| 5. Figure: walking, turning, stairs, gestures              | COMPLETED AND VERIFIED; stylised, not photorealistic                               |
| 6. ElevenLabs on the server, cache, limits, error handling | IMPLEMENTED BUT NOT VERIFIED: tested against a stand-in, not against ElevenLabs    |
| 6. Quality of the Uzbek voice                              | BLOCKED: no key; `pnpm voice:test` is ready                                        |
| 7. Room-by-room guide with all controls                    | COMPLETED AND VERIFIED in a browser, with a Windows voice                          |
| 8. Voice, subtitle, gesture and pointing together          | COMPLETED AND VERIFIED; the mouth follows the sound, **no** phoneme-exact lip sync |
| 9. Admin app: rooms, tour, voice, default language         | COMPLETED AND VERIFIED                                                             |
| 10. Phone                                                  | PARTIALLY COMPLETED: phone size in a desktop browser verified, no physical phone   |
| Telegram notification (phase 04)                           | IMPLEMENTED BUT NOT VERIFIED: no token                                             |

## 1. Videos

Ten videos, 709 s, 720 × 1280. Every one was looked at over its whole length as frames (every 2 s, transitions every 0.5 s, about 45 frames in
full size). [Inventory](3D_RECONSTRUCTION/VIDEO_INVENTORY.md) · [analysis](3D_RECONSTRUCTION/VIDEO_ANALYSIS.md) ·
[rooms](3D_RECONSTRUCTION/ROOM_REFERENCE_MAP.md) · [materials](3D_RECONSTRUCTION/MATERIAL_REFERENCE.md) ·
[furniture](3D_RECONSTRUCTION/FURNITURE_REFERENCE.md) · [light](3D_RECONSTRUCTION/LIGHTING_REFERENCE.md) ·
[uncertainties](3D_RECONSTRUCTION/UNCERTAINTIES.md).

## 2. Rooms

| Room                                            | Before                         | Now                                          |
| ----------------------------------------------- | ------------------------------ | -------------------------------------------- |
| Hall with values wall, benches, moss            | did not exist                  | after v01, v10                               |
| Claude (2), Scratch (5), Director (7)           | closed front, wrong neighbours | furnished, can be entered                    |
| Apple (3), Microsoft (6), Meta (9), Google (10) | did not exist                  | furnished, can be entered                    |
| Room 8, OpenAI (11)                             | did not exist                  | front only                                   |
| Reception (0), HR (1)                           | front only                     | front only, new place in the lobby           |
| Co-working, kitchen                             | furnished                      | furniture kept, moved to their real place    |
| Stairs, entrance, facade                        | matched to photos              | unchanged shape; the videos do not show them |

The co-working space stays on the right and the kitchen on the left of somebody who has HR behind them, as the academy confirmed.

## 3. Before and after

- Plan: [now](../blender/renders/interior/overview_plan.jpg); the previous one is the same file at commit `32604c7`.
- `blender/renders/previews/match_*.jpg` repeat the position of 11 photos and 12 video frames. Side by side with the frames they are in
  `blender/references/video/comparison/` on this computer only, because people can be seen in some frames.
- Seen in the comparison: position of doors, signs, partitions, beams, benches, tables, screens and air conditioners agrees.
- Different: the videos were taken in the evening, so the frosted glass looks darker and greener and the curtains almost black, while the model shows
  milky glass, brown curtains and a bright sky; the floor of the model is a little warmer. In Claude, Apple and Google the chairs stood upside
  down on the tables, in the model they stand on the floor. Texts of posters are simplified. Clutter and cables are missing. Balloons, gifts and the
  tree of the season were left out on purpose.

## 4. Blender files

`blender/academy/academy_master.blend`, generated by `blender/scripts` (new: `analyze_video.py`, `rooms_furniture.py`; laid out again:
`plan.py`, `create_architecture.py`). `pnpm academy:3d build bake export validate`: **41 of 41 checks passed**. Final renders of 25
presentation cameras in `blender/renders`.

## 5. GLB files

Nine modules (`exterior`, `stairs`, `hall`, `study-room`, `kitchen`, `back-rooms`, `rooms-south`, `rooms-east`, `rooms-north`) with baked light in two
qualities, loaded by place. All files together: desktop 11.7 MB (before 8.0), phone 6.5 MB (before 4.4), including the
figure (1.6 and 1.2 MB). A place loads only what can be seen from it.

## 6. Defects found and fixed

| Defect                                                                                       | Regression test                         |
| -------------------------------------------------------------------------------------------- | --------------------------------------- |
| Panel closed during an answer: the next question ended in "no connection"                    | `receptionist-store.test.ts`            |
| An answer that came after closing was spoken into the room                                   | same                                    |
| Leaving while connecting created a ghost conversation                                        | same                                    |
| Error state for ever after one failed message                                                | same                                    |
| "This room" was always the hall; "which room are we in?" was not understood                  | same, `guided.e2e.test.ts`              |
| "Claude course" answered with the way to the Claude room                                     | `guided.e2e.test.ts`                    |
| Several first visitors at once: error 500, because each tried to create the settings         | `tour.e2e.test.ts`                      |
| The production build contained the development version of React (`NODE_ENV` from `.env`)     | none; checked in the built files        |
| Visitor walked ahead of the guide, through her and stood in her way                          | `route.test.ts`, `guide-walker.test.ts` |
| After a failed voice the tour stayed silent even in another language                         | `narrator.test.ts`                      |
| A quiet site opened a new database connection for nearly every visitor, which could time out | none; browser run repeated              |
| `start.cmd` did not update the database after a new version                                  | none; the command was run once          |
| The figure appeared at the next stop instead of walking                                      | `guide-walker.test.ts`                  |

## 7. ElevenLabs

Server only: `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID`, `ELEVENLABS_MODEL_ID` in `.env`, all empty now. Each sentence of the tour is paid for
once and then served from a file; requests are limited per visitor address; a failure leaves the text. No key name or key appears in the built
website (searched). Default model `eleven_v4_turbo`: its documentation lists Uzbek, `eleven_multilingual_v2` and the flash models do not.

## 8. Quality of the voice

**No result.** Nothing was synthesised by ElevenLabs. The browser tests used the English voice of Windows, which cannot speak Russian at all and
reads Uzbek like English; they prove timing and control, not sound. Next step: put the key into `.env`, run `pnpm voice:test`, let two native
speakers judge the eleven sentences, compare a second voice and Azure `uz-UZ-MadinaNeural`.

## 9. Figure and animation

One figure, two qualities, 16 face shapes. Clips: idle, greeting, waving, talking, explaining, pointing, listening, thinking, walking, goodbye, and new
turning, climbing, descending. The clip follows the distance she covers. Measured over the tour: no jump, no sliding while she stands, at most
2.6 m/s. When the visitor turns round on the spot at the start of a leg the two can come as close as 0.44 m.

## 10. Tour

15 stops, described in [PHASE_05_GUIDED_TOUR](PHASE_05_GUIDED_TOUR.md). Start, pause, continue, stop, previous, next, repeat, skip, question, mute,
text only, single room from the list. If no way is found, both stand still and the visitor is asked.

## 11. Phone

390 × 844 with touch in Chrome on this computer: all 15 stops reached, face, text and buttons visible at every stop, no sideways scrolling. The
speed on a real phone is unknown.

## 12. Tests

Run on 25 December 2026 on this computer:

| Check                                                                                               | Result                                                                              |
| --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Unit tests                                                                                          | 473 of 473                                                                          |
| API tests with a real PostgreSQL                                                                    | 84 of 84                                                                            |
| Lint, types, format, structure, environment, Prisma schema, API start                               | clean                                                                               |
| Production builds of website and admin app                                                          | built                                                                               |
| Building in Blender, both files of the figure                                                       | 41 of 41 checks; both valid                                                         |
| Full tour on foot in Chrome, desktop and phone size                                                 | 15 of 15 stops each, no error                                                       |
| Tour controls; single room; question in the middle; broken voice; no voice; no way; three languages | all as expected                                                                     |
| Admin app: change, refuse, listen, order, restore, and the effect on the website                    | all as expected                                                                     |
| Speed in Chrome on this computer, three browsers at once                                            | median 9 to 11 ms per frame, 95 % below 23 ms; one pause of about 1 s while loading |

"Chrome" is a scripted browser without a window against the built website, the real API and a separate test database. The voice was an English voice of
Windows. "No way" was triggered by the test, because no stop of the real building is out of reach. Pictures:
[desktop](screenshots/phase-05/tour-desktop-15-stops.jpg), [phone](screenshots/phase-05/tour-phone-15-stops.jpg),
[question](screenshots/phase-05/question-in-the-tour.jpg), [no way](screenshots/phase-05/no-way.jpg),
[admin](screenshots/phase-05/admin-rooms.jpg).

One run found a lost database connection (the conversation did not open, the panel offered to try again). Connections are now kept open for five
minutes instead of ten seconds. One API test failed now and then because a random id contained the digits it looked for; it was made exact.

## 13. Known limits

- Every size is estimated from a 60 cm floor tile. Depth of Google ± 1 m; room 8 and OpenAI are assumed like their neighbours.
- Hair and clothes do not move on their own; the hands do not touch the handrail.
- Pointing belongs to the number of a sentence; who rewrites a text in the admin app has to keep the order.
- Without a language model she answers by rules and approved texts only.
- The database of the academy holds no courses, prices or contacts; she then says that an administrator will clarify.

## 14. Missing keys and dependencies

ElevenLabs key and voice id · Anthropic or OpenAI key · Voyage key (search by meaning, optional) · Telegram bot token and chat id · an OWNER
account for the admin app (`pnpm --filter @itla/api staff:create`).

## 15. Remaining tasks for people

1. Start `start.cmd` again (close its old window first, if one is open), so that the new API runs. It also updates the local database.
2. Create the ElevenLabs key, choose a voice, run the listening test.
3. Confirm that the Claude room is on the right-hand side of the main corridor when you come from the stairs, as video 8 shows.
4. Enter and approve courses, prices, schedule, address, telephone in the admin app.
5. Film reception, HR, room 8 and OpenAI inside; measure one door or tile.
6. Try the tour on a real phone.
7. Approve the look of the receptionist; let a lawyer check the consent text.
