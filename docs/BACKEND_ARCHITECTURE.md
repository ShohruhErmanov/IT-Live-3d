# Backend Architecture (`apps/api`)

> **Built in Phase 04 (24 December 2026):** modules `ai`, `conversations`, `knowledge`, `courses`, `leads`, `voice`, `visitors`, `receptionist`, `auth`, `admin`,
> `database`. Retention runs at start and once a day without `@nestjs/schedule`; the rate limiter is our own (`common/rate-limiter.ts`).

## 1. Style

**Modular monolith** on NestJS 12: one deployable, strict module boundaries, each module owning its tables. Splitting a
module into a service later (e.g. `voice`) is possible because modules communicate through exported services and
domain events, not shared repositories.

Cross-cutting (global): zod validation pipe, `AllExceptionsFilter` (implemented), request-id + structured logging,
rate limiting (`@nestjs/throttler`, Phase 06), CORS allow-list (implemented), security headers (helmet, Phase 06),
`/api/v1` prefix (implemented).

## 2. Layout

```
apps/api/src/
├── main.ts                bootstrap (implemented)
├── app.module.ts          root module (implemented: HealthController only)
├── config/                env schema (implemented)
├── common/                filters (implemented), guards, pipes, interceptors, decorators
├── health/                liveness endpoint (implemented)
├── prisma/                PrismaService (Phase 06)
├── auth/  users/  visitors/  courses/  instructors/  rooms/  projects/  lessons/
├── ai-assistant/  conversations/  voice/  bookings/  leads/  notifications/
├── analytics/  uploads/  admin/
└── generated/prisma       Prisma client output (git-ignored)
```

Each module: `<name>.module.ts`, `<name>.controller.ts` (HTTP only, thin), `<name>.service.ts` (business logic),
`dto/` (zod schemas, mostly re-exported from `@itla/shared-types`), `<name>.repository.ts` when queries are non-trivial.

## 3. Modules

Roles: `OWNER`, `ADMIN`, `CONTENT_MANAGER`, `SALES_MANAGER`, `VIEWER` (staff); `visitor` = anonymous cookie session.

| Module            | Responsibility                                                                                   | Main services                                                 | Models                           | Depends on                        | Endpoints (prefix `/api/v1`)                                                      | Permissions                                     |
| ----------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------- | -------------------------------- | --------------------------------- | --------------------------------------------------------------------------------- | ----------------------------------------------- |
| **auth**          | Staff login, JWT access (15 min) + rotating refresh cookie, password hashing (argon2id), lockout | `AuthService`, `TokenService`                                 | `User`                           | users                             | `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me`     | public / staff                                  |
| **users**         | Staff accounts & roles                                                                           | `UsersService`                                                | `User`, `AuditLog`               | —                                 | `GET/POST /admin/users`, `PATCH /admin/users/:id`                                 | OWNER, ADMIN                                    |
| **visitors**      | Anonymous visitor & session lifecycle, retention                                                 | `VisitorsService`                                             | `Visitor`, `VisitorSession`      | —                                 | `POST /visitor-sessions`, `PATCH /visitor-sessions/:id`                           | visitor                                         |
| **courses**       | Course & module CRUD, publication workflow                                                       | `CoursesService`                                              | `Course`, `CourseModule`         | instructors                       | `GET /courses`, `GET /courses/:slug`; admin CRUD                                  | public read (published); CONTENT_MANAGER+ write |
| **instructors**   | Instructor profiles with consent                                                                 | `InstructorsService`                                          | `Instructor`, `CourseInstructor` | —                                 | `GET /instructors` (published); admin CRUD                                        | public read; CONTENT_MANAGER+                   |
| **rooms**         | Room metadata ↔ scene ids, asset manifest                                                        | `RoomsService`, `AssetManifestService`                        | `Room`, `RoomAsset`              | uploads                           | `GET /rooms`, `GET /rooms/:sceneId`, `GET /assets/manifest?tier=`                 | public read; CONTENT_MANAGER+                   |
| **lessons**       | Lesson demonstration videos                                                                      | `LessonsService`                                              | `Lesson`                         | uploads                           | `GET /lessons?courseId=`, `GET /lessons/:id`                                      | public read (published + consent)               |
| **projects**      | Student projects                                                                                 | `ProjectsService`                                             | `StudentProject`                 | uploads                           | `GET /projects`, `GET /projects/:id`                                              | public read (published + consent)               |
| **ai-assistant**  | Intent, context, retrieval, generation, action authorization, provider adapters                  | `ResponseGenerator`, `KnowledgeRetriever`, `ActionAuthorizer` | `KnowledgeDocument`              | courses, lessons, projects, rooms | admin: `GET/POST /admin/knowledge`, `POST /admin/knowledge/:id/approve`           | ADMIN/OWNER approve                             |
| **conversations** | Conversation persistence & orchestration, Socket.IO gateway                                      | `ConversationManager`, `ConversationsGateway`                 | `Conversation`, `Message`        | ai-assistant, voice, visitors     | `POST /conversations`, `POST /conversations/:id/messages`, WS `/ws/conversations` | visitor (own only); SALES_MANAGER+ read         |
| **voice**         | STT/TTS adapters, audio limits, TTS cache                                                        | `SpeechToTextService`, `TextToSpeechService`                  | —                                | uploads (cache)                   | (via conversations gateway)                                                       | visitor                                         |
| **bookings**      | Trial-lesson requests & status                                                                   | `BookingsService`                                             | `Booking`                        | leads, courses, notifications     | `POST /bookings`; admin list/update                                               | visitor create; SALES_MANAGER+                  |
| **leads**         | Leads from handoff/booking, assignment, retention                                                | `LeadsService`                                                | `Lead`                           | notifications                     | `POST /leads/handoff`; admin list/update/export                                   | visitor create (consent); SALES_MANAGER+        |
| **notifications** | Notify staff of new leads/bookings (e-mail / Telegram adapter)                                   | `NotificationService` + adapters                              | —                                | —                                 | internal only                                                                     | —                                               |
| **analytics**     | Whitelisted event ingestion, aggregates                                                          | `AnalyticsService`                                            | `AnalyticsEvent`                 | visitors                          | `POST /analytics/events` (batched); `GET /admin/analytics/*`                      | visitor write; staff read                       |
| **uploads**       | Signed upload URLs, file validation, object storage adapter                                      | `StorageService`, `UploadValidator`                           | `RoomAsset` metadata             | —                                 | `POST /admin/uploads` (presign), `POST /admin/uploads/:id/complete`               | CONTENT_MANAGER+                                |
| **admin**         | Admin-only aggregation endpoints (overview, unanswered questions)                                | `AdminOverviewService`                                        | read models                      | all                               | `GET /admin/overview`, `GET /admin/unanswered-questions`                          | staff                                           |

Validation rules per module are expressed as zod DTOs; common rules: strings trimmed and length-bounded, UUIDs
validated, enums closed, pagination `limit ≤ 100`, phone numbers E.164, e-mails RFC-valid & lowercased, free-text ≤ 2,000
chars, unknown fields rejected (`strict()`).

## 4. Domain events (in-process, Phase 06)

`booking.requested`, `lead.created`, `conversation.handed_off`, `course.published`, `knowledge.approved`. Consumers:
notifications, analytics, audit log. In-process event emitter now; a queue only if processing must survive restarts
(e.g. notification retries) — then BullMQ + Redis (deferred, ADR-011).

## 5. Background jobs

Nightly retention job: delete/anonymize `visitors`, `conversations`, `leads` past `expiresAt`; expire knowledge past
`validUntil`. Implemented with `@nestjs/schedule` in a single instance (lock via PostgreSQL advisory lock when scaled).

## 6. Phase 01 state

Implemented and tested: bootstrap, env validation (fail-fast), global prefix `/api/v1`, CORS allow-list, error envelope
filter, `GET /api/v1/health`. Everything else in this document is design for Phase 05/06.
