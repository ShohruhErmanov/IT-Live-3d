# Guided tour: how it works

The receptionist walks through the building with the visitor and explains every room. Nothing is teleported: if no way is found, both
stay where they are and the visitor is asked.

## 1. Data

| What                                         | Where                                                                              |
| -------------------------------------------- | ---------------------------------------------------------------------------------- |
| Stops, order, standing place, texts, objects | `GUIDED_TOUR` in `packages/scene-config/src/tour.ts`                               |
| Names and descriptions of rooms              | `ROOM_REGISTRY` in `packages/scene-config/src/rooms.ts`                            |
| Changes made by staff                        | table `rooms`; every field is optional, null = checked text of the registry        |
| What the browser gets                        | `GET /api/v1/tour` (`PublicTourSchema`); without a connection the registry is used |
| Floor, doors and stairs that can be walked   | `walkAreas` of each scene (`registry.ts`), tested against the exported geometry    |

A stop has a room id, an entry point (place and view of the visitor), `guideAt` (place of the guide) and one to six parts. A part is one or
two sentences in three languages and, where it speaks about something, the id of an interactive object (`pointAt`).

Order: entrance, reception (0), HR (1), Claude (2), Apple (3), co-working, Scratch (5), Microsoft (6), Director (7), room 8, Meta (9), hall,
Google (10), OpenAI (11), kitchen (12). Reception, HR, room 8 and OpenAI were not filmed inside; they are explained at their door.

## 2. Walking

- **Way:** `findWalkRoute` (`route.ts`) finds the shortest way over the walk areas. There is no way through walls or furniture, because
  those are not part of any walk area. Doors open for both (`swingDoors`).
- **Guide:** `three/guide/guide-walker.ts` moves her along the way with soft starts and stops, slower in sharp curves and before stairs. The
  steps follow the distance she really covered, and `foot-planter.ts` holds each standing shoe in its place, so her feet do not slide. How
  the movements were made: [BLENDER_CHARACTER_PIPELINE](BLENDER_CHARACTER_PIPELINE.md), "Motion".
- **Called from outdoors:** if she is upstairs and the visitor is outdoors, she begins her way on the upper flight of the stairs, behind the
  wall that hides it (`three/guide/shortcut.ts`). The visitor sees her come down; she says hello
  as soon as she is on the porch.
- **Visitor:** `three/guide/following.ts`. The guide goes first; the visitor keeps 1.1 m behind her and waits only where she can get
  past. `three/guide/passing.ts` lets each step around the other.
- **No way:** `reportNoWay` stops the tour and shows a card. The visitor can choose to be taken there directly; nobody decides that
  silently.
- `prefers-reduced-motion`: the visitor is taken from stop to stop with a cut, and the tour does not go on by itself.

## 3. Explaining

`features/tour/narrator.ts` is the only place that decides what is being said. Voice, subtitle, gesture and direction all follow from the
same part, so they cannot run apart.

| Situation                               | Behaviour                                                                                                  |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Voice ready                             | Subtitle and gesture start when the sound really starts; the next part is already being loaded             |
| Voice missing, broken or later than 7 s | Text only, for a fitting reading time, with a notice; tried again at the next stop and in another language |
| Pause, question, open conversation      | The sound stops at once; "continue" says the same sentence from its beginning                              |
| Mute                                    | Sound off, everything else goes on                                                                         |
| End of a room                           | 8 seconds for questions, then on to the next stop, unless the visitor looks around or stays                |
| Click on a room in the list             | She walks there and explains only that room; a second click on "finish" sends her back                     |

The mouth follows loudness and frequencies of the sound. That is plausible movement, **not** phoneme-exact lip sync.

## 4. Voice

`GET /api/v1/tour/:roomId/speech/:part?locale=uz&v=<version>` returns the sound. The address names a room and a part, never a text, so
nobody can use the paid voice for something else. Each sentence is made once and kept in `SPEECH_CACHE_DIR`; the version changes with
every text and voice setting. The key stays on the server. Set-up:

1. `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID` in `.env`; `ELEVENLABS_MODEL_ID` can stay empty (`eleven_v4_turbo`).
2. `pnpm voice:test` speaks eleven difficult sentences (O‘, G‘, Sh, Ch, Ng, names, terms, numbers, a question, a long text) into
   `apps/api/.cache/voice-test` and writes a page to listen and judge. `pnpm voice:test --voice <id>` does the same with another voice.
3. Restart the API.

According to the documentation of ElevenLabs (read on 25 December 2026) Uzbek is supported by `eleven_v4`, `eleven_v4_turbo` and
`eleven_v3`, not by `eleven_multilingual_v2` or the flash models. How good it sounds has **not** been tested here, because there is no key.
Alternative without a code change: `AI_TTS_PROVIDER=azure` (voice `uz-UZ-MadinaNeural`).

## 5. Admin app

"Xonalar va sayohat": names, descriptions, explanation parts in three languages, order, rooms to leave out, place of the guide, listening to
the saved text. `editContent` may read, `publishContent` (owner, admin) may change; every change is in the audit log. The server refuses a
place that is not free floor or is less than 0.9 m or more than 4 m from the visitor. "Sozlamalar": default language, voice id, speed, steadiness.
There is no field for a key.

Pointing belongs to the number of the part: part 2 points at the object of part 2 in the registry. Who rewrites a part has to keep that in
mind.

## 6. Adding a room

1. Model it (`plan.py`, `create_architecture.py`), export, add walk areas, entry point and objects to the scene.
2. Add the room to `ROOM_IDS` and `ROOM_REGISTRY`, and a stop to `GUIDED_TOUR`.
3. `pnpm test` checks that a way exists, that both have room, that she does not cover what she shows, and that texts exist in all languages.
