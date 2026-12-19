# Course Recommendation Flow

## 1. Principle

Recommendations are **deterministic filtering + ranking over published course records**, explained in natural language by
the LLM. The LLM does not invent courses or criteria; it can only reference course ids returned by the recommender.

## 2. Inputs (structured context, no PII)

| Field                | Values                                                                                         | Asked as                                      |
| -------------------- | ---------------------------------------------------------------------------------------------- | --------------------------------------------- |
| `visitorType`        | parent / student / other                                                                       | quick reply                                   |
| `ageBand`            | 7–9, 10–12, 13–15, 16–17, 18+ (bands configurable)                                             | "How old is your child?" / "How old are you?" |
| `interests`          | games, websites, mobile apps, design, security, data/AI, robotics … (tags configured in admin) | multi-select quick replies                    |
| `experience`         | none / some / confident                                                                        | quick reply                                   |
| `goal`               | hobby / school support / career / competition (configurable)                                   | optional                                      |
| `schedulePreference` | weekdays / weekends / no preference                                                            | optional                                      |

Stored in `Conversation.context` (JSON). Never includes names or contact details.

## 3. Algorithm

```mermaid
flowchart TD
  C[Context] --> F1[Filter: status = PUBLISHED]
  F1 --> F2[Filter: age within minAge..maxAge<br/>unknown age → keep, flag]
  F2 --> F3[Filter: prerequisites compatible with experience]
  F3 --> S[Score: interest tag overlap x3<br/>+ goal match x2 + experience fit x1<br/>+ admin sortOrder tiebreak]
  S --> T{Any course?}
  T -->|yes| TOP[Top 1-3 courses]
  T -->|no| NONE[Honest answer: no matching course<br/>+ offer administrator]
  TOP --> LLM[LLM explains why each fits,<br/>citing course data only]
  LLM --> A[Actions: SHOW_COURSE / COMPARE_COURSES<br/>+ offer NAVIGATE_TO_ROOM / SHOW_BOOKING]
```

- Interest tags ↔ courses mapping is maintained by staff in the admin (course tags), not inferred by the model.
- Weights are configuration, tuned with real conversion data later.

## 4. Output rules

- At most 3 courses; if one clearly fits, recommend one and mention alternatives only on request.
- Each recommendation states the reason in terms of the visitor's answers ("because you mentioned games and your child
  is 11").
- Price/schedule mentioned only if published (`priceVisible`, `scheduleNote`); otherwise offer an administrator.
- Always offer next steps: see the lab, watch a lesson, view projects, request a trial lesson.

## 5. Examples (structure only — course names are placeholders, not real academy courses)

| Context                                            | Result                                                                                                |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| parent, child 11, interests [games], no experience | top course tagged `games` with age range covering 11 → SHOW_COURSE + offer frontend-lab tour          |
| student, 16, interests [security], some experience | course tagged `security` with prerequisites ≤ some → SHOW_COURSE + NAVIGATE_TO_ROOM cybersecurity-lab |
| parent, child 6, no course with minAge ≤ 6         | honest "no course for this age in our published list" + REQUEST_ADMIN_HANDOFF information_unavailable |

## 6. Testing

Recommender is a pure function (`recommend(context, courses) → ranked ids`) unit-tested with fixture courses (clearly
fake, test-only data). LLM explanation quality is covered by the assistant evaluation set.
