# Frontend Routes

## 1. Visitor app (`apps/web`)

| Path                   | Screen                                                                      | Bundle                                     | Status         |
| ---------------------- | --------------------------------------------------------------------------- | ------------------------------------------ | -------------- |
| `/`                    | Landing: language choice, short intro, "Enter" CTA, 2D alternative link     | main                                       | P01            |
| `/experience`          | 3D experience (current scene from store)                                    | lazy `experience` chunk (+ `three`, `r3f`) | P01 (blockout) |
| `/experience/:sceneId` | Deep link into a scene (validated against `SCENE_IDS`, unknown → reception) | lazy                                       | Phase 04       |
| `/courses`             | 2D course list (also used as non-WebGL fallback and for SEO)                | lazy                                       | Phase 04       |
| `/courses/:slug`       | Course detail (published only)                                              | lazy                                       | Phase 04       |
| `/trial-lesson`        | Booking form (standalone, also opened as a sheet in 3D)                     | lazy                                       | Phase 04/06    |
| `/privacy`             | Privacy notice incl. data retention and contacts                            | main                                       | Phase 04       |
| `*`                    | Not found                                                                   | main                                       | P01            |

Locale is **not** in the path in v1 (single-page experience, locale in store + `localStorage`, `lang` attribute updated).
If SEO for course pages becomes a requirement, `/:locale/courses/...` with pre-rendering is added (decision deferred to
Phase 04, recorded as an ADR when made).

## 2. Admin app (`apps/admin`) — Phase 06

| Path                       | Screen                                       | Roles                                          |
| -------------------------- | -------------------------------------------- | ---------------------------------------------- |
| `/login`                   | Staff login                                  | public                                         |
| `/`                        | Overview                                     | all staff                                      |
| `/courses`, `/courses/:id` | Courses & curriculum                         | OWNER, ADMIN, CONTENT_MANAGER                  |
| `/instructors`             | Instructors                                  | OWNER, ADMIN, CONTENT_MANAGER                  |
| `/rooms`, `/assets`        | Rooms and 3D asset versions                  | OWNER, ADMIN, CONTENT_MANAGER                  |
| `/lessons`, `/projects`    | Lesson videos, student projects              | OWNER, ADMIN, CONTENT_MANAGER                  |
| `/knowledge`               | AI knowledge base (draft → review → approve) | OWNER, ADMIN (approve); CONTENT_MANAGER (edit) |
| `/conversations`           | Conversation review                          | OWNER, ADMIN, SALES_MANAGER                    |
| `/leads`, `/bookings`      | Lead & booking handling                      | OWNER, ADMIN, SALES_MANAGER                    |
| `/analytics`               | Aggregated analytics                         | all staff                                      |
| `/settings`                | Users, roles, retention, integrations        | OWNER, ADMIN                                   |

Route guards in the admin are UX only; authorization is always enforced by the API.
