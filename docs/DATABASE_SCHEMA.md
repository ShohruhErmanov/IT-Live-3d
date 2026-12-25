# Database Schema

Source of truth: `apps/api/prisma/schema.prisma` (validated with `prisma validate`). No migration has been applied and
**no data is seeded** — no fabricated academy or visitor records exist anywhere.

## 1. Design principles

| Principle         | Application                                                                                                                                                                                               |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| UUID primary keys | `@db.Uuid` everywhere; safe to expose, no enumeration                                                                                                                                                     |
| Timestamps        | `createdAt` on all, `updatedAt` on mutable entities                                                                                                                                                       |
| Localized content | JSONB `{uz, ru, en}` validated by `LocalizedTextSchema` at the API boundary (3 fixed locales → simpler than translation tables; trade-off: no per-locale DB constraints, search needs expression indexes) |
| Roles             | `StaffRole` enum on `User` instead of a `Role` table — five fixed roles, permissions mapped in code. A table is introduced only if custom roles are required                                              |
| Publication       | `status` (`DRAFT/PUBLISHED/ARCHIVED`) instead of soft delete for content; public queries filter `PUBLISHED`                                                                                               |
| Soft deletion     | **Not used** for personal data (it must really be deleted); content uses `ARCHIVED`                                                                                                                       |
| Retention         | `expiresAt` on `Visitor`, `Conversation`, `Lead`; nightly job deletes expired rows (cascade to sessions, events, messages)                                                                                |
| Consent           | `consentText` + `consentAt` on `Lead`; `consentAt` on `Instructor`; `consentConfirmed` on `Lesson`, `StudentProject`                                                                                      |
| Minimization      | Booking stores child **age only**; no IP addresses, no full user agents, no birth dates                                                                                                                   |

## 2. Entity evaluation

| Proposed entity                  | Decision                                                                                   |
| -------------------------------- | ------------------------------------------------------------------------------------------ |
| User                             | ✔ staff only (visitors are not users)                                                      |
| Role                             | ✔ as enum `StaffRole` (see above)                                                          |
| Visitor, VisitorSession          | ✔ anonymous                                                                                |
| Course, CourseModule, Instructor | ✔ + join `CourseInstructor` (many-to-many)                                                 |
| Room, RoomAsset                  | ✔ `Room.sceneId` ↔ `SCENE_IDS`; `RoomAsset` versioned, `roomId` nullable for shared assets |
| Lesson, StudentProject           | ✔ with consent flags                                                                       |
| Conversation, Message            | ✔ messages store validated actions, grounding, sources, provider id                        |
| Booking, Lead                    | ✔ every booking belongs to a lead (single place for contact data)                          |
| AnalyticsEvent                   | ✔ per session, whitelisted names, no PII                                                   |
| **Added:** KnowledgeDocument     | Approved, versioned knowledge for the AI (AI_KNOWLEDGE_BASE)                               |
| **Added:** AuditLog              | Staff actions on sensitive data (exports, publish, role changes)                           |

## 3. ERD

```mermaid
erDiagram
  User ||--o{ Lead : "assigned"
  User ||--o{ Booking : "handles"
  User ||--o{ KnowledgeDocument : "approves"
  User ||--o{ AuditLog : "acts"

  Course ||--o{ CourseModule : has
  Course ||--o{ CourseInstructor : ""
  Instructor ||--o{ CourseInstructor : ""
  Course ||--o{ Lesson : has
  Course ||--o{ StudentProject : has
  Course ||--o{ Room : "featured in"
  Course ||--o{ Booking : "requested for"

  Room ||--o{ RoomAsset : has
  Room ||--o{ Lesson : "shown in"

  Visitor ||--o{ VisitorSession : has
  VisitorSession ||--o{ AnalyticsEvent : emits
  Visitor ||--o{ Conversation : has
  Conversation ||--o{ Message : contains
  Visitor ||--o{ Lead : "may become"
  Conversation ||--o{ Lead : "handoff"
  Lead ||--o{ Booking : has
  Visitor ||--o{ Booking : ""

  User {
    uuid id PK
    string email UK
    StaffRole role
    bool isActive
  }
  Course {
    uuid id PK
    string slug UK
    PublicationStatus status
    json title
    int priceMinor
    bool priceVisible
  }
  CourseModule {
    uuid id PK
    uuid courseId FK
    int position
  }
  Instructor {
    uuid id PK
    string fullName
    datetime consentAt
  }
  Room {
    uuid id PK
    string sceneId UK
    uuid courseId FK
  }
  RoomAsset {
    uuid id PK
    string key
    QualityTier tier
    int version
    string storageKey UK
    bool isActive
  }
  Lesson {
    uuid id PK
    uuid courseId FK
    string videoAssetKey
    bool consentConfirmed
  }
  StudentProject {
    uuid id PK
    string authorDisplayName
    bool consentConfirmed
  }
  KnowledgeDocument {
    uuid id PK
    string topic
    string locale
    int version
    KnowledgeStatus status
  }
  Visitor {
    uuid id PK
    string anonymousId UK
    VisitorType visitorType
    datetime expiresAt
  }
  VisitorSession {
    uuid id PK
    uuid visitorId FK
    DeviceClass deviceClass
  }
  AnalyticsEvent {
    uuid id PK
    uuid sessionId FK
    string name
  }
  Conversation {
    uuid id PK
    uuid visitorId FK
    ConversationStatus status
    datetime expiresAt
  }
  Message {
    uuid id PK
    uuid conversationId FK
    MessageRole role
    json actions
  }
  Lead {
    uuid id PK
    string contactName
    string phone
    string email
    datetime consentAt
    datetime expiresAt
  }
  Booking {
    uuid id PK
    uuid leadId FK
    BookingStatus status
    int studentAge
  }
  AuditLog {
    uuid id PK
    uuid actorId FK
    string action
  }
```

## 4. Constraints & indexes

| Table               | Unique                           | Indexes                           | FK delete behaviour                    |
| ------------------- | -------------------------------- | --------------------------------- | -------------------------------------- |
| users               | email                            | —                                 | —                                      |
| courses             | slug                             | (status, sortOrder)               | —                                      |
| course_modules      | (courseId, position)             | —                                 | cascade from course                    |
| course_instructors  | PK (courseId, instructorId)      | —                                 | cascade both sides                     |
| rooms               | roomKey                          | —                                 | course → set null                      |
| room_assets         | storageKey; (key, tier, version) | (key, tier, isActive)             | room → set null                        |
| lessons             | —                                | (courseId, status)                | course cascade; room set null          |
| knowledge_documents | (topic, locale, version)         | (status, locale)                  | approver set null                      |
| visitors            | anonymousId                      | expiresAt                         | —                                      |
| visitor_sessions    | —                                | (visitorId, startedAt)            | cascade from visitor                   |
| analytics_events    | —                                | (name, occurredAt), sessionId     | cascade from session                   |
| conversations       | —                                | visitorId, expiresAt              | cascade from visitor                   |
| messages            | —                                | (conversationId, createdAt)       | cascade from conversation              |
| leads               | —                                | (status, createdAt), expiresAt    | visitor/conversation/assignee set null |
| bookings            | —                                | (status, createdAt)               | cascade from lead                      |
| audit_logs          | —                                | (entityType, entityId), createdAt | actor set null                         |
| notifications       | leadId                           | see `schema.prisma`               | cascade from lead                      |
| server_errors       | —                                | createdAt                         | —                                      |

Additional DB-level checks to add in the first migration (Prisma doesn't model CHECK constraints; raw SQL in migration):
`minAge <= maxAge`, `priceMinor >= 0`, `currency ~ '^[A-Z]{3}$'`, `studentAge BETWEEN 3 AND 99`,
`lead.phone IS NOT NULL OR lead.email IS NOT NULL`.

## 5. Personal data inventory

| Table.field                                             | Data                              | Protection                                                                      |
| ------------------------------------------------------- | --------------------------------- | ------------------------------------------------------------------------------- |
| users.email, users.displayName                          | Staff identity                    | Access: OWNER/ADMIN; never in logs                                              |
| users.passwordHash                                      | Credential hash                   | argon2id; never returned by API                                                 |
| instructors.fullName, bio, photo                        | Staff public profile              | Published only with `consentAt`                                                 |
| student_projects.authorDisplayName, authorAgeAtCreation | Student (possibly minor)          | Only with guardian consent; display name minimized (e.g. first name + initial)  |
| lessons.videoAssetKey                                   | Recordings may show minors        | Published only with consent; signed URLs                                        |
| leads.contactName, phone, email, note                   | Visitor contact                   | Explicit consent; staff roles only; export audit-logged; deleted at `expiresAt` |
| bookings.studentAge, preferredSlots                     | Child age, preferences            | Minimal; deleted with lead                                                      |
| messages.text                                           | May contain voluntarily typed PII | Retention limit; redaction before analytics/QA export; restricted access        |
| visitors.anonymousId                                    | Pseudonymous identifier           | Random, not linked to identity unless a lead is created; expires                |
| analytics_events.properties                             | Must not contain PII              | Whitelisted keys per event, validated server-side                               |

Encryption: TLS in transit; encrypted storage volumes at rest (managed PostgreSQL). Column-level encryption for
`leads.phone/email` is evaluated in Phase 06 (trade-off: search/dedup becomes harder).

## 6. Retention defaults (configurable, see `.env.example`)

| Data                                  | Default                                                                                               | Rationale                                             |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| Anonymous visitor + sessions + events | 90 days                                                                                               | Funnel analytics; aggregates kept without identifiers |
| Conversations & messages              | 180 days                                                                                              | QA and knowledge-gap analysis                         |
| Leads & bookings                      | 365 days unless converted (then governed by the academy's student records policy outside this system) | Sales follow-up                                       |

The academy must confirm these values against applicable law (e.g. Uzbekistan's personal data law) before launch.
