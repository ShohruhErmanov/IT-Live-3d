# Phase 04: completion report

Date: 24 December 2026. **Superseded by the [final report](PHASE_04_AI_RECEPTIONIST_FINAL_REPORT.md) of 25 December 2026.**

**In short:** the receptionist works in the 3D academy by text, in three languages, with an admin app behind it. It has **never been run
with a real language model, a real speech provider or real academy content**, because no keys and no content exist yet. It has no 3D body.

## 1. Completed

"Browser" means a scripted run in headless Chrome against the real API and the test database.

| Part                                                                                                       | Evidence                                     |
| ---------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| Audit before the code, architecture, ADR-013 and ADR-014                                                   | Documents                                    |
| Conversation: sessions, history, context, languages, limits, progress events, errors                       | API tests, browser                           |
| Guided mode without a provider                                                                             | API tests, browser                           |
| Answer check: invented numbers and promises are blocked                                                    | Unit tests, API tests with a simulated model |
| Knowledge base: versions, approval, indexing, text search, sources, open questions                         | API tests, browser                           |
| Chat panel on desktop, tablet and phone sizes, keyboard focus, retry without network                       | Browser                                      |
| Tour and navigation through the allowlist, movement only after a click                                     | Unit tests, browser                          |
| Parent consultation, one question at a time, recommendation by published requirements                      | API tests, browser                           |
| Consultation request with consent, duplicate protection, retention                                         | API tests, browser                           |
| Admin app: login, roles, overview, usage, settings, courses, knowledge, requests, conversations, questions | API tests, browser                           |

## 2. Partially completed

| Part                   | Works                                                                               | Missing                                                             |
| ---------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| AI answers             | Adapter for Claude, prompt, schema, check, fallback, usage; simulated model only    | A run with a real key; quality in three languages; cost and latency |
| Voice                  | Recording, transcript preview, playback, stop, mute; simulated provider only        | A run with Azure; quality of Uzbek speech is unknown                |
| Semantic search        | pgvector column and index, adapter for Voyage, fusion; simulated only               | A run with a real key; quality for Uzbek                            |
| Character integration  | State machine, animator, contract, file validator; tested with a generated skeleton | The character itself                                                |
| Provider configuration | Staff switch model and voice on and off and see what is connected                   | Choosing a provider is done by the operator in `.env`               |
| `HIGHLIGHT_OBJECT`     | In the contract as `FOCUS_OBJECT` and in the browser                                | The model is not offered it                                         |

## 3. Blocked: needed from the academy

1. Approved content: courses, ages, prices, schedules, teachers, trial rules, contacts, FAQ.
2. Accounts and keys: Anthropic; Azure Speech for voice; Voyage AI for semantic search.
3. A receptionist model with approval of its appearance.
4. Legal approval of the consent text, the retention periods and the transfer of data abroad.
5. The first staff account, created by a person in the terminal.

## 4. Not implemented

- Notification of new requests by e-mail or Telegram. Staff have to look in the admin app.
- Lesson scheduling and confirmed bookings. Only requests exist, and the interface says so.
- Second factor for staff, user management in the admin app, export of requests.
- Shared rate limits for more than one API process.
- Hands-free voice conversation, interruption by speech.
- Admin app in Russian and English.
- Test on real phones.

## 5. Checks run on 24 December 2026

| Check                                          | Result                                                            |
| ---------------------------------------------- | ----------------------------------------------------------------- |
| Unit tests                                     | 226 of 226, 30 files                                              |
| API tests with PostgreSQL                      | 55 of 55, 3 files                                                 |
| ESLint, Prettier, TypeScript                   | No errors                                                         |
| Structure, environment, Prisma schema          | Passed                                                            |
| Smoke test of the built API                    | Passed                                                            |
| Production build of web, admin and API         | Passed; Vite warns that the 3D chunk is over 500 kB (324 kB gzip) |
| Browser: visitor on desktop, tablet, phone     | All steps, no console errors                                      |
| Browser: admin as OWNER and CONTENT_MANAGER    | All steps, no console errors                                      |
| Search for key names and hashes in the bundles | Nothing found                                                     |

The prompt injection tests use a simulated model. They prove that a bad answer is stopped, not how often a real model gives one.

## 6. Decisions to know about

- Default model: Claude Opus 5.6. The provider keeps requests for 30 days. If it declines a request, the provider repeats it on another
  model (`fallbacks`).
- `engines.node` is now 24.7, for the built-in argon2id.
- The database image changed to `pgvector/pgvector:pg18`.
- The place of the receptionist moved in front of the reception wall in the hall. The academy GLB files were not exported again.

## 7. Next steps

1. Create the staff account, enter and approve the content.
2. Connect the language model in a test environment and ask at least 100 real questions per language, including attempts to mislead it.
3. Test Uzbek speech with real voices, then decide about voice.
4. Order or model the character according to [BLENDER_CHARACTER_PIPELINE](BLENDER_CHARACTER_PIPELINE.md).
5. Legal approval, second factor, notifications, then production.
