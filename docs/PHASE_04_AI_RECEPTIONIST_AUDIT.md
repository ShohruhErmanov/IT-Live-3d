# Phase 04 Audit: before the AI receptionist

Date: 24 December 2026. Made before any Phase 04 code was written. The [roadmap](DEVELOPMENT_ROADMAP.md) numbers phases
differently: this work covers its phases 03 (character), 05 (AI and voice) and part of 06 (backend and admin).

## 1. What exists

| Area                       | Found                                                                                                                                                                                     | Use in Phase 04                    |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| Monorepo                   | pnpm, `apps/{web,admin,api}`, `packages/{shared-types,shared-config,scene-config,ui}`, structure and environment validators, 117 passing tests                                            | Kept                               |
| 3D academy                 | Six GLB modules rebuilt from photos, free walk, guided tour of five stops, object cards                                                                                                   | Kept, unchanged                    |
| Assistant hooks in the web | `dispatchExperienceAction` runs `NAVIGATE_TO_ROOM` and `FOCUS_OBJECT`, refuses the rest; `experience-events` reports back                                                                 | Extended                           |
| Action contract            | `packages/shared-types/src/assistant-actions.ts`: zod union, allowlisted ids, at most 8 actions a turn, "grounded" needs a source                                                         | Extended                           |
| Rooms                      | `ROOM_REGISTRY`: 10 real rooms. Interiors of rooms 0, 1, 2, 5, 7 were never photographed                                                                                                  | Source of the navigation allowlist |
| API                        | NestJS bootstrap, environment check, error envelope, CORS allowlist, `GET /health`. **Nothing else**                                                                                      | Extended                           |
| Database                   | Prisma schema for staff, courses, instructors, knowledge documents, conversations, messages, leads, bookings, audit log. **No migration, no client, no running database, not one record** | First migration in this phase      |
| Admin                      | One page that says "Not implemented yet"                                                                                                                                                  | Built in this phase                |
| Design documents           | AI, knowledge base, behaviour, recommendation, API, security, character pipeline, ADR-006 to ADR-010                                                                                      | Followed; deviations in section 5  |

## 2. What is missing

| Missing                                                                                              | Effect                                                        | Decision                                                                                                                                                           |
| ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Receptionist character.** `blender/characters/` holds only a README: no mesh, rig, clip or FBX     | No visible receptionist, no gestures, eye contact or lip sync | Integration contract, GLB validator and state machine are built; the interface shows the state without pretending to be a character                                |
| **Photo of the reception interior.** Only door 0 was photographed                                    | A character cannot be placed "inside the reception"           | The reserved place `salesperson-anchor`, next to the reception door in the hall, is used                                                                           |
| **AI provider and key.** `AI_LLM_PROVIDER=none`, no key anywhere                                     | Model answers cannot be checked in this phase                 | One real adapter (Anthropic) behind a provider-independent interface, tested against a stub; without a key the receptionist works in _guided mode_ (section 4)     |
| **Speech provider and key**                                                                          | Voice cannot be checked with real speech                      | One real adapter (Azure Speech) behind an interface; without a key the microphone is not offered                                                                   |
| **Embedding provider and key**                                                                       | No semantic search on real data                               | pgvector column, interface and one adapter (Voyage AI); text search works without it                                                                               |
| **Academy content**: courses, ages, prices, schedules, teachers, certificates, trial rules, contacts | The receptionist has nothing to say about them                | Nothing is invented. It says that an administrator needs to confirm it, records the question and offers a consultation request. Staff add the content in the admin |
| **Staff login and roles**                                                                            | No safe way to edit knowledge or see leads                    | Prerequisite, built in this phase                                                                                                                                  |
| **Scheduling system**                                                                                | A lesson cannot be reserved                                   | Only a _consultation request_ is stored; the interface never says "booked"                                                                                         |
| **Course projects, lessons, gallery**                                                                | `SHOW_PROJECT` and `PLAY_LESSON_VIDEO` have nothing to show   | They stay in the contract and are not offered to the model                                                                                                         |

## 3. Environment

- Docker runs. Containers of other projects exist on this machine and are not touched.
- Port 5432 belongs to a PostgreSQL 18 service of this computer. This project uses its own container on port 5433, as planned.
- `postgres:18-alpine` has no pgvector. The compose file changes to `pgvector/pgvector:pg18` (same PostgreSQL version). No data
  existed, so nothing had to be migrated.
- Node 26 has argon2id built in (`crypto.argon2`, since 24.7), so no native password library is needed. `engines` rises to 24.7.

## 4. Main decision: useful without a key, honest about it

| Mode     | When                                                                      | Answers come from                                                                                                              |
| -------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `ai`     | Provider configured, switched on by staff, below the daily limit          | The language model, limited to retrieved approved text, then checked by the server                                             |
| `guided` | No provider, switched off, limit reached, or the provider fails on a turn | Fixed rules: greeting, courses from the database, literal excerpts of approved documents, tour, consultation request, handover |

Both modes use the same knowledge, the same actions and the same checks. The interface tells the visitor which one is active.

## 5. Deviations from the Phase 01 design

| Design                                   | Now                                                                            | Reason                                                                                                                                |
| ---------------------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| Socket.IO for conversations and audio    | HTTP with server-sent events; audio as one upload                              | Push-to-talk needs no open socket. One transport less to secure, no new dependency ([ADR-013](adr/ADR-013-conversation-transport.md)) |
| Staff JWT plus refresh cookie            | Random session token in an HttpOnly cookie, its hash in the database           | Can be ended at once, no signing secret, nothing readable by scripts ([ADR-014](adr/ADR-014-staff-sessions.md))                       |
| `modules/ai/...` in the Phase 04 request | `apps/api/src/{ai,conversations,knowledge,courses,leads,voice,receptionist,…}` | Phase 01 fixed a flat module layout (BACKEND_ARCHITECTURE section 2)                                                                  |
| `@nestjs/throttler`                      | Small limiter of our own                                                       | Limits per visitor _and_ per address, 60 lines, fully tested. Replace it with a shared store when more than one API process runs      |
| Token-by-token answers                   | Progress events, then the checked answer                                       | An invented price must not be visible for a second before the check removes it                                                        |
| Eight fixed speech visemes for lip sync  | Loudness-driven mouth for Uzbek                                                | Azure documents that its Uzbek voices do not deliver visemes                                                                          |

## 6. Risks

1. Quality of Uzbek answers, recognition and speech is **unverified** until keys exist. It must be tested with real questions
   before launch.
2. Without approved content most answers are "an administrator needs to confirm it". That is correct behaviour, not a defect.
3. Consent wording, retention periods and sending text to providers abroad need legal approval by the academy.
