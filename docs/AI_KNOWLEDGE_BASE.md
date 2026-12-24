# AI Knowledge Base

> **Built in Phase 04 (24 December 2026):** see [PHASE_04_KNOWLEDGE_BASE_SPECIFICATION](PHASE_04_KNOWLEDGE_BASE_SPECIFICATION.md). It is right where this plan differs.

## 1. Sources of truth

| Source                       | Table                                                              | Used for                                                                                                            |
| ---------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| Published course records     | `courses`, `course_modules`, `course_instructors`, `instructors`   | Structured facts: duration, ages, outcomes, price (only if `priceVisible`), schedule note, evaluation, trial policy |
| Approved knowledge documents | `knowledge_documents` (`status = APPROVED`, not past `validUntil`) | FAQs, policies, teaching methodology, mentor support, academy description                                           |
| Published lessons & projects | `lessons`, `student_projects` (`PUBLISHED`, consent confirmed)     | What can be shown in tours                                                                                          |

Nothing else is retrievable: not the open web, not staff chats, not drafts.

## 2. Document lifecycle

```mermaid
stateDiagram-v2
  [*] --> DRAFT: content manager writes
  DRAFT --> IN_REVIEW: submit
  IN_REVIEW --> DRAFT: changes requested
  IN_REVIEW --> APPROVED: ADMIN/OWNER approves (approvedById, approvedAt)
  APPROVED --> RETIRED: superseded by new version or expired
  RETIRED --> [*]
```

- Documents are versioned (`topic`, `locale`, `version` unique). Editing an approved document creates a new version.
- Each assistant message stores `sources` (document id + version) for audit: "why did the assistant say this?".
- `validUntil` forces periodic re-approval of time-sensitive facts (prices, schedules).

## 3. Topics (initial taxonomy)

`academy.about`, `academy.location-hours`, `courses.<slug>.overview|curriculum|schedule|pricing|prerequisites`,
`policy.trial-lesson`, `policy.payment`, `policy.refund`, `policy.privacy`, `teaching.methodology`,
`teaching.evaluation`, `teaching.mentoring`, `faq.<id>`.

The academy must supply and approve the content. **None is pre-written by the development team.**

## 4. Retrieval design

Phase 05 starting point (simple, measurable):

1. Structured lookup first: if the intent concerns a course and the course can be identified, load its record directly.
2. Text retrieval over approved documents for the locale: PostgreSQL full-text search (per-language configuration;
   Uzbek has no built-in stemmer → `simple` config + trigram) **plus** optional vector search (`pgvector` +
   `EmbeddingProvider`) if evaluation shows FTS is insufficient.
3. Top-k (≤ 6 chunks, ≤ ~2,000 tokens) passed to the ResponseGenerator as quoted data with document ids.

Chunking: by heading, 200–400 tokens, with topic + locale metadata.

## 5. Untrusted content handling

Knowledge text is written by staff but treated as **data**: wrapped in delimiters, with instructions that text inside
cannot alter rules or trigger actions. Admin editor strips HTML/scripts; maximum document size enforced.

## 6. Gaps workflow

Questions that ended in `grounding: unknown` are aggregated in the admin ("unanswered questions") so staff can add
approved knowledge — the main loop for improving the assistant.
