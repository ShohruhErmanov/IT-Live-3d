# Admin Dashboard Architecture (`apps/admin`)

> **Built in Phase 04 (24 December 2026):** login, overview, usage, settings, courses, knowledge base, requests, conversations and open questions.
> The app needs no router, query or form library for these seven pages, so none was added. Its texts are in Uzbek only. The other
> sections of this document (instructors, rooms, assets, lessons, projects, bookings, export, analytics, user management) are still a plan;
> staff accounts are created with `pnpm --filter @itla/api staff:create`.

## 1. Purpose

Let academy staff manage every piece of content the visitor sees and every lead the system produces **without changing
source code or redeploying**.

## 2. Stack

Same as web (React 19, Vite 8, Tailwind tokens from `@itla/ui`), plus TanStack Query, React Router, a form library
(React Hook Form + zod resolvers using `@itla/shared-types` schemas), an accessible table/data-grid. No 3D runtime except a
lightweight GLB preview on the asset page (lazy-loaded).

## 3. Sections

| Section           | Capabilities                                                                                                                                                       |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Overview          | Funnel KPIs, new leads/bookings, unanswered assistant questions, asset health                                                                                      |
| Courses           | Create/edit localized content (uz/ru/en side-by-side), tags, ages, duration, price + visibility, schedule note, trial policy, evaluation; preview; publish/archive |
| Course curriculum | Ordered modules with skills and project ideas (drag-to-reorder)                                                                                                    |
| Instructors       | Profiles, photos, consent date (required to publish)                                                                                                               |
| Rooms             | Map `sceneId` ↔ title/description/primary course; enable/disable rooms                                                                                             |
| 3D assets         | Upload GLB (validated server-side), view measured budgets, activate/roll back versions per tier                                                                    |
| Lesson videos     | Upload, poster, captions file, consent confirmation, link to course/room                                                                                           |
| Student projects  | Media, display name, consent confirmation, link to course                                                                                                          |
| AI knowledge base | Draft → review → approve workflow per topic & locale, validity dates, version history, "unanswered questions" inbox                                                |
| Conversations     | Search/review (PII-redacted by default; reveal is audit-logged), flag for knowledge improvement                                                                    |
| Bookings          | Status pipeline (requested → confirmed → attended/no-show), assign handler, schedule                                                                               |
| Leads             | Status, assignment, notes, export (OWNER/ADMIN, audit-logged), deletion on request                                                                                 |
| Analytics         | Funnel, scene popularity, device tiers, performance downgrade rate, assistant grounding rate                                                                       |
| Settings          | Staff users & roles, retention periods, consent text versions, notification channels, AI provider selection (ids only — keys stay in secret manager)               |

## 4. Roles & permissions

| Capability                                          | OWNER | ADMIN                  | CONTENT_MANAGER | SALES_MANAGER | VIEWER |
| --------------------------------------------------- | ----- | ---------------------- | --------------- | ------------- | ------ |
| View overview & analytics                           | ✔     | ✔                      | ✔               | ✔             | ✔      |
| Edit courses, instructors, rooms, lessons, projects | ✔     | ✔                      | ✔               | —             | —      |
| Publish courses / activate assets                   | ✔     | ✔                      | —               | —             | —      |
| Edit knowledge drafts                               | ✔     | ✔                      | ✔               | —             | —      |
| Approve knowledge                                   | ✔     | ✔                      | —               | —             | —      |
| View conversations                                  | ✔     | ✔                      | —               | ✔             | —      |
| Manage leads & bookings                             | ✔     | ✔                      | —               | ✔             | —      |
| Export leads                                        | ✔     | ✔                      | —               | —             | —      |
| Manage users & settings                             | ✔     | ✔ (not OWNER accounts) | —               | —             | —      |

Enforced by the API; the UI hides what the role can't do.

## 5. Content workflow

```mermaid
flowchart LR
  D[Draft] -->|preview in staging web app| P[Ready]
  P -->|ADMIN publishes| PUB[Published - visible to visitors and the assistant]
  PUB -->|edit| D2[New draft revision] --> P
  PUB -->|archive| A[Archived]
```

- Publishing validates completeness (all three locales, required consents).
- Price and schedule changes on published courses require ADMIN/OWNER and are audit-logged; the related knowledge
  documents are flagged for re-approval so the assistant does not quote stale data.
- Every change is visible in the web app immediately (cache invalidation via `updatedAt`/ETag); no deploy.

## 6. Security

Separate origin from the visitor app, `noindex`, staff auth with refresh rotation, optional TOTP for OWNER/ADMIN,
session timeout, audit log for sensitive operations, CSP stricter than the visitor app.
