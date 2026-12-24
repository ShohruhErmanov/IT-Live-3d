# API Contract (v1)

> **Built in Phase 04 (24 December 2026):** conversations, voice, requests, courses, knowledge and staff login. The routes that exist are in
> [PHASE_04_API_CONTRACTS](PHASE_04_API_CONTRACTS.md); where the tables below differ, that document is right. Differences: list data is
> in `meta`, not `page`; events instead of Socket.IO ([ADR-013](adr/ADR-013-conversation-transport.md)); a staff cookie instead of a JWT
> ([ADR-014](adr/ADR-014-staff-sessions.md)); `POST /leads` instead of `/bookings` and `/leads/handoff`. Everything else is still a plan.

## 1. Conventions

- Base URL: `/api/v1` (versioned in the path; breaking changes → `/api/v2`, old version supported ≥ 6 months).
- JSON only, UTF-8, `camelCase` fields, ISO-8601 UTC timestamps, UUID ids.
- Lists: cursor pagination `?cursor=&limit=` (limit 1–100, default 20) → `{ data: T[], page: { nextCursor, limit } }`.
- Single resources: `{ data: T }`.
- Localized fields returned for the requested locale: `?locale=uz|ru|en` (default `uz`) → plain strings; admin endpoints
  return full `{uz, ru, en}` objects.
- Auth: **visitor** = HttpOnly `itla_vid` cookie (anonymous session, `SameSite=Lax`, `Secure`); **staff** = `Authorization:
Bearer <access JWT>` + HttpOnly refresh cookie on `/api/v1/auth/refresh` only.
- Idempotency: `POST /bookings` and `POST /leads/handoff` accept `Idempotency-Key` header (UUID).
- Schemas below reference `@itla/shared-types` names where they exist; others are added there when implemented.

## 2. Error format (implemented)

Every non-2xx response:

```json
{
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "Human-readable summary",
    "requestId": "uuid",
    "details": [{ "path": "phone", "issue": "Invalid E.164 number" }]
  }
}
```

| HTTP    | `code`                                              |
| ------- | --------------------------------------------------- |
| 400     | `VALIDATION_FAILED`                                 |
| 401     | `UNAUTHENTICATED`                                   |
| 403     | `FORBIDDEN`                                         |
| 404     | `NOT_FOUND`                                         |
| 409     | `CONFLICT`                                          |
| 413     | `PAYLOAD_TOO_LARGE`                                 |
| 429     | `RATE_LIMITED` (+ `Retry-After`)                    |
| 502/503 | `UPSTREAM_UNAVAILABLE`                              |
| 500     | `INTERNAL_ERROR` (message never contains internals) |

## 3. Endpoints

Auth column: `public` (no session needed), `visitor` (anonymous session cookie), `staff:<roles>`.

### Health (implemented)

| Method | Path      | Auth   | Response                                                              |
| ------ | --------- | ------ | --------------------------------------------------------------------- |
| GET    | `/health` | public | `HealthResponse { status: 'ok', service: 'itla-api', version, time }` |

### Visitor sessions

| Method | Path                    | Auth          | Request                                   | Response            |
| ------ | ----------------------- | ------------- | ----------------------------------------- | ------------------- |
| POST   | `/visitor-sessions`     | public        | `{ locale, deviceClass: 'DESKTOP'         | 'MOBILE'            | 'TABLET', qualityTier, visitorType? }` | `{ data: { sessionId, visitorId } }` + sets `itla_vid` |
| PATCH  | `/visitor-sessions/:id` | visitor (own) | `{ visitorType?, locale?, ended?: true }` | `{ data: Session }` |

### Courses & modules

| Method | Path                         | Auth                              | Request                                                                    | Response                                                                                                |
| ------ | ---------------------------- | --------------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| GET    | `/courses`                   | public                            | `?locale&audience&age&cursor&limit`                                        | `{ data: CourseSummary[], page }` — only `PUBLISHED`                                                    |
| GET    | `/courses/:slug`             | public                            | `?locale`                                                                  | `{ data: CourseDetail }` incl. `modules[]`, `instructors[]`; `price` only if `priceVisible` else `null` |
| GET    | `/admin/courses`             | staff:any                         | filters                                                                    | full records incl. drafts                                                                               |
| POST   | `/admin/courses`             | staff:OWNER,ADMIN,CONTENT_MANAGER | `CourseInput` (localized fields required for all 3 locales before publish) | `{ data: Course }`                                                                                      |
| PATCH  | `/admin/courses/:id`         | same                              | partial `CourseInput`                                                      | `{ data: Course }`                                                                                      |
| POST   | `/admin/courses/:id/publish` | staff:OWNER,ADMIN                 | —                                                                          | `{ data: Course }` (validation: all locales, consent of listed instructors)                             |
| PUT    | `/admin/courses/:id/modules` | staff:OWNER,ADMIN,CONTENT_MANAGER | `CourseModuleInput[]` (ordered)                                            | `{ data: CourseModule[] }`                                                                              |

`CourseSummary = { id, slug, title, summary, audiences, minAge, maxAge, durationWeeks }`

### Instructors

| Method | Path                       | Auth                              | Request           | Response                           |
| ------ | -------------------------- | --------------------------------- | ----------------- | ---------------------------------- |
| GET    | `/instructors`             | public                            | `?locale`         | published instructors with consent |
| CRUD   | `/admin/instructors[/:id]` | staff:OWNER,ADMIN,CONTENT_MANAGER | `InstructorInput` | `Instructor`                       |

### Rooms & assets

| Method | Path                           | Auth                              | Request                         | Response                                                               |
| ------ | ------------------------------ | --------------------------------- | ------------------------------- | ---------------------------------------------------------------------- |
| GET    | `/rooms`                       | public                            | `?locale`                       | `{ data: { sceneId, title, description, courseId }[] }` (enabled only) |
| GET    | `/rooms/:sceneId`              | public                            | `?locale`                       | room incl. linked lessons/projects ids                                 |
| GET    | `/assets/manifest`             | public                            | `?tier=desktop                  | mobile`                                                                | `{ data: { key, url, contentHash, byteSize }[] }` — active versions |
| POST   | `/admin/rooms/:sceneId/assets` | staff:OWNER,ADMIN,CONTENT_MANAGER | `{ uploadId, key, kind, tier }` | `RoomAsset` (inactive until validated)                                 |
| POST   | `/admin/assets/:id/activate`   | staff:OWNER,ADMIN                 | —                               | activates version, deactivates previous                                |

### Lessons & projects

| Method | Path                                | Auth                              | Request                         | Response                                                    |
| ------ | ----------------------------------- | --------------------------------- | ------------------------------- | ----------------------------------------------------------- |
| GET    | `/lessons`                          | public                            | `?courseId&roomId&locale`       | published + consent-confirmed lessons with signed video URL |
| GET    | `/lessons/:id`                      | public                            | `?locale`                       | lesson                                                      |
| GET    | `/projects`                         | public                            | `?courseId&locale&cursor`       | published + consent-confirmed projects                      |
| GET    | `/projects/:id`                     | public                            | `?locale`                       | project                                                     |
| CRUD   | `/admin/lessons`, `/admin/projects` | staff:OWNER,ADMIN,CONTENT_MANAGER | inputs incl. `consentConfirmed` | records                                                     |

### AI conversations & assistant actions

| Method | Path                                      | Auth                            | Request                        | Response                                                |
| ------ | ----------------------------------------- | ------------------------------- | ------------------------------ | ------------------------------------------------------- |
| POST   | `/conversations`                          | visitor                         | `{ locale, sceneId? }`         | `{ data: { conversationId, greeting: AssistantTurn } }` |
| POST   | `/conversations/:id/messages`             | visitor (own)                   | `{ text (1..1000), sceneId? }` | `{ data: AssistantTurn }` (non-streaming fallback)      |
| WS     | `/ws/conversations` (Socket.IO namespace) | visitor cookie on handshake     | events below                   | —                                                       |
| GET    | `/admin/conversations`                    | staff:OWNER,ADMIN,SALES_MANAGER | filters                        | conversations (PII-redacted view by default)            |

Socket.IO events (Phase 05): client → `visitor:text {conversationId, text}`, `visitor:audio-start/chunk/end`
(≤ 30 s, ≤ 1 MB, opus/webm); server → `assistant:status {thinking|speaking}`, `assistant:turn AssistantTurn`,
`assistant:audio {turnId, chunk, timings}`, `error ApiErrorResponse`.

Assistant actions are **only** delivered inside `AssistantTurn` (validated by `AssistantTurnSchema`); there is no endpoint
that lets a client submit actions for execution.

### Trial lesson bookings

| Method | Path                  | Auth                            | Request                                                                                                                                                                                                                        | Response                                           |
| ------ | --------------------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------- |
| POST   | `/bookings`           | visitor                         | `{ courseId?, contactName (1..100), phone? (E.164), email?, preferredLocale, studentAge? (5..80), preferredSlots? (≤3 free-text ≤100), note? (≤500), consent: { accepted: true, textVersion } }` — at least one of phone/email | `201 { data: { bookingId, status: 'REQUESTED' } }` |
| GET    | `/admin/bookings`     | staff:OWNER,ADMIN,SALES_MANAGER | filters                                                                                                                                                                                                                        | bookings                                           |
| PATCH  | `/admin/bookings/:id` | same                            | `{ status, scheduledFor?, handledById? }`                                                                                                                                                                                      | booking                                            |

### Leads

| Method | Path                  | Auth                            | Request                                                                             | Response                   |
| ------ | --------------------- | ------------------------------- | ----------------------------------------------------------------------------------- | -------------------------- |
| POST   | `/leads/handoff`      | visitor                         | `{ conversationId?, contactName, phone?, email?, preferredLocale, note?, consent }` | `201 { data: { leadId } }` |
| GET    | `/admin/leads`        | staff:OWNER,ADMIN,SALES_MANAGER | filters                                                                             | leads                      |
| PATCH  | `/admin/leads/:id`    | same                            | `{ status, assigneeId? }`                                                           | lead                       |
| POST   | `/admin/leads/export` | staff:OWNER,ADMIN               | filters                                                                             | CSV (audit-logged)         |

### Visitor analytics

| Method | Path                      | Auth      | Request                                                                                  | Response                                                         |
| ------ | ------------------------- | --------- | ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| POST   | `/analytics/events`       | visitor   | `{ events: { name (whitelist), sceneId?, properties?, occurredAt }[] }` (≤ 50 per batch) | `202`                                                            |
| GET    | `/admin/analytics/funnel` | staff:any | `?from&to`                                                                               | aggregated funnel (enter → reception → recommendation → booking) |

Whitelisted event names (initial): `experience_entered`, `scene_entered`, `object_activated`, `assistant_opened`,
`course_viewed`, `lesson_video_played`, `project_viewed`, `booking_opened`, `booking_submitted`, `handoff_requested`,
`quality_downgraded`, `webgl_unavailable`.

## 4. Rate limits (initial, per visitor/IP)

| Endpoint group           | Limit                                                  |
| ------------------------ | ------------------------------------------------------ |
| Conversation messages    | 20 / min, 200 / day                                    |
| Audio turns              | 10 / min                                               |
| Bookings & handoff leads | 5 / hour                                               |
| Analytics                | 60 batches / min                                       |
| Auth login               | 5 / 15 min per account + IP, then lockout with backoff |
