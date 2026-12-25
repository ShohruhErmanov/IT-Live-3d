# Phase 04 AI receptionist: implementation audit

Date: 2026-12-25. Audited state: commit `8b08dec`, clean working tree, before any change of the implementation round
described in [PHASE_04_AI_RECEPTIONIST_FINAL_REPORT.md](PHASE_04_AI_RECEPTIONIST_FINAL_REPORT.md).

## How it was checked

A file that exists is not evidence. The code was read, the project was started with `start.cmd`, and these checks were run:

| Check                                                                 | Result on 2026-12-25                                               |
| --------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `pnpm build:packages`                                                 | exit 0                                                             |
| Unit tests, 30 files                                                  | 226 of 226 passed                                                  |
| API end-to-end tests against a real PostgreSQL (`itla_test`), 3 files | 55 of 55 passed                                                    |
| Lint, typecheck                                                       | exit 0                                                             |
| Database of the development system                                    | 1 staff account (`SALES_MANAGER`), 0 courses, 0 documents, 0 leads |
| `.env`                                                                | every AI provider is `none`, every key is empty                    |

The end-to-end tests of the AI path use a fake model (`apps/api/test/harness.ts`). They prove the code around the model. They
prove nothing about a real provider, and no real provider has ever been called from this project.

## Status words

`ALREADY IMPLEMENTED`: runs, and a test or a browser check has shown it. `PARTIALLY IMPLEMENTED`: the useful core runs, a part
is missing. `NOT IMPLEMENTED`: no code. `BROKEN`: code exists and does the wrong thing. `BLOCKED BY CREDENTIALS`: complete code
that nobody can verify without a key. `REQUIRES HUMAN INPUT`: only the academy can supply it.

## Conversation and AI

| Feature                                                   | Status                 | Finding                                                                                                         |
| --------------------------------------------------------- | ---------------------- | --------------------------------------------------------------------------------------------------------------- |
| Provider ports (model, embeddings, speech in, speech out) | ALREADY IMPLEMENTED    | `apps/api/src/ai/ai.types.ts`; business code never names a provider                                             |
| Anthropic adapter                                         | BLOCKED BY CREDENTIALS | Tested against a fake HTTP server only                                                                          |
| Second language model provider                            | NOT IMPLEMENTED        | Provider independence is claimed but only one adapter exists                                                    |
| Sessions, history, context limit                          | ALREADY IMPLEMENTED    | `conversations.service.ts`                                                                                      |
| Language detection and manual choice                      | ALREADY IMPLEMENTED    | uz, ru, en                                                                                                      |
| Structured actions with an allowlist                      | ALREADY IMPLEMENTED    | The model may only return listed actions; ids are checked by the server                                         |
| Streaming                                                 | PARTIALLY IMPLEMENTED  | Status events are streamed. The text is sent whole on purpose: it is checked for invented facts first (ADR-013) |
| Timeouts, rate limits, daily cap, usage records           | ALREADY IMPLEMENTED    |                                                                                                                 |
| Fallback without a model                                  | ALREADY IMPLEMENTED    | Approved texts only; the header of the panel says that the AI is not active                                     |
| Warning for administrators about missing credentials      | PARTIALLY IMPLEMENTED  | "Ulanmagan" is shown, but not what is missing or how to add it                                                  |

## Knowledge

| Feature                                           | Status                | Finding                                                              |
| ------------------------------------------------- | --------------------- | -------------------------------------------------------------------- |
| Documents, versions, approval, retiring           | ALREADY IMPLEMENTED   | Only approved, still valid texts reach visitors                      |
| Chunks, text search, vector search                | ALREADY IMPLEMENTED   | Vector part: BLOCKED BY CREDENTIALS                                  |
| Attribution and check for unsupported claims      | ALREADY IMPLEMENTED   | `answer-check.ts`, with tests                                        |
| Upload of a document file with text extraction    | NOT IMPLEMENTED       | Text has to be pasted                                                |
| View of missing information                       | NOT IMPLEMENTED       | Nothing tells the academy what to enter first                        |
| Re-index                                          | PARTIALLY IMPLEMENTED | One document at a time, not after a change of the embedding provider |
| Courses, prices, schedules, publish and unpublish | ALREADY IMPLEMENTED   |                                                                      |
| Real academy content                              | REQUIRES HUMAN INPUT  | The database is empty; nothing may be invented                       |

## 3D receptionist, voice, animation

| Feature                                                | Status                 | Finding                                                                            |
| ------------------------------------------------------ | ---------------------- | ---------------------------------------------------------------------------------- |
| 3D human receptionist                                  | NOT IMPLEMENTED        | `RECEPTIONIST_CHARACTER.files` is `null`: visitors see no figure at all            |
| Loader, cross-fades, blinking, head turning            | PARTIALLY IMPLEMENTED  | Unit-tested, never seen with a real character                                      |
| Lip sync                                               | PARTIALLY IMPLEMENTED  | One mouth shape driven by loudness; no visemes, no expressions                     |
| Azure speech adapter                                   | BLOCKED BY CREDENTIALS | Voices are fixed in the code                                                       |
| ElevenLabs adapter, voice per language in the settings | NOT IMPLEMENTED        |                                                                                    |
| Microphone, stop, transcript, mute, text fallback      | ALREADY IMPLEMENTED    | Explicit start only                                                                |
| Speaking animation starts with the sound               | BROKEN                 | `receptionist-store.ts` enters `speaking` before the audio has even been requested |
| States `EXPLAINING` and `GOODBYE`                      | NOT IMPLEMENTED        |                                                                                    |
| Interruption                                           | ALREADY IMPLEMENTED    | Pressing the microphone stops the voice                                            |

## Tour, leads, administration

| Feature                                                                | Status                | Finding                                                                                     |
| ---------------------------------------------------------------------- | --------------------- | ------------------------------------------------------------------------------------------- |
| Tour with 5 stops, 10 rooms, validated ids, confirmation before moving | ALREADY IMPLEMENTED   |                                                                                             |
| Receptionist explains each room of the tour                            | NOT IMPLEMENTED       | The texts are shown by the tour panel only                                                  |
| Highlight an object on request                                         | NOT IMPLEMENTED       | `FOCUS_OBJECT` exists as a type; the model cannot ask for it                                |
| Consultation, one question at a time, published courses only           | ALREADY IMPLEMENTED   |                                                                                             |
| Requests with consent, validation, duplicate protection                | ALREADY IMPLEMENTED   | Always called a request, never a booking                                                    |
| Notification of a new request                                          | NOT IMPLEMENTED       |                                                                                             |
| Admin: courses, documents, requests, conversations, questions, usage   | ALREADY IMPLEMENTED   |                                                                                             |
| Admin: error log                                                       | PARTIALLY IMPLEMENTED | The last ten provider errors only                                                           |
| Roles, sessions, first administrator by command line                   | ALREADY IMPLEMENTED   | The one account cannot edit content or settings; an `OWNER` is needed: REQUIRES HUMAN INPUT |

## Testing

| Feature                 | Status               | Finding                                          |
| ----------------------- | -------------------- | ------------------------------------------------ |
| Unit and API tests      | ALREADY IMPLEMENTED  |                                                  |
| Automated browser tests | NOT IMPLEMENTED      | Earlier phases were checked by hand in a browser |
| Physical phone          | REQUIRES HUMAN INPUT | Only emulated so far                             |

## What is protected

No existing system is replaced. The model of the building, the 5 stops, the 10 rooms, the anchors, the role system, the knowledge
tables and the checks of the answers stay as they are; new work attaches to them.
