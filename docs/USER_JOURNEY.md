# User Journey

## 1. End-to-end journey

```mermaid
flowchart TD
  L[Landing page<br/>language, intro, privacy note] --> E{Enter virtual academy}
  E -->|WebGL OK| EXT[Academy exterior - optional, skippable]
  E -->|No WebGL / low device| F2D[2D tour: rooms, videos, courses]
  EXT --> R[Reception]
  R --> G[Salesperson greeting - discloses AI]
  G --> VT{Visitor type}
  VT -->|Parent| NA[Needs assessment]
  VT -->|Student| NA
  VT -->|Just looking| FE[Free exploration]
  NA --> REC[Course recommendation - 1-3 published courses]
  REC --> MODE{Guided tour or free exploration}
  MODE -->|Guided| GT[Guided tour]
  MODE -->|Free| FE
  GT --> CD[Classroom demonstration - lesson video]
  FE --> CD
  CD --> PG[Student project gallery]
  PG --> PC[Parent consultation room - details, price if published]
  PC --> TL[Trial lesson request - consent]
  TL --> AF[Administrator follow-up - outside the app]
  REC -.-> TL
  G -.->|anytime| H[Handoff to administrator]
```

Every step after the greeting is optional and reachable directly (room panel/map, assistant request). The journey is a
recommendation, not a funnel the visitor is forced through.

## 2. Parent experience

Primary question: _"Is this the right place for my child, and what exactly will they get?"_

| Need                             | Where it is answered                                                       | Data source                                                 |
| -------------------------------- | -------------------------------------------------------------------------- | ----------------------------------------------------------- |
| What will my child learn?        | Course detail (outcomes, modules), consultation room                       | `courses.learningOutcomes`, `course_modules`                |
| What projects will they create?  | Module project ideas, project gallery                                      | `course_modules.projectIdea`, `student_projects`            |
| Which skills develop?            | Course detail "skills" per module                                          | `course_modules.skills`                                     |
| How are lessons conducted?       | Lab rooms + lesson videos                                                  | `lessons` (real recordings with consent)                    |
| How is progress evaluated?       | Consultation room                                                          | `courses.evaluationMethod`, knowledge `teaching.evaluation` |
| How do mentors support students? | Consultation room, assistant                                               | knowledge `teaching.mentoring`, published instructors       |
| Duration                         | Course card/detail                                                         | `durationWeeks`, `lessonsPerWeek`, `lessonMinutes`          |
| Schedule                         | Course detail                                                              | `scheduleNote` (free text by academy)                       |
| Price                            | Course detail **only if `priceVisible`**; otherwise "ask an administrator" | `priceMinor`, `currency`                                    |
| Prerequisites                    | Course detail                                                              | `prerequisites`, `minAge`/`maxAge`                          |
| Trial lesson conditions          | Booking sheet, consultation room                                           | `trialLessonPolicy`, knowledge `policy.trial-lesson`        |

Parent-specific behaviour: assistant uses formal tone, asks about the child's age band and interests (not name), offers
the consultation room and comparison of up to 3 courses, and offers a callback by an administrator.

## 3. Student experience

Primary question: _"Is this interesting, and can I do it?"_

- Shorter dialogue, faster path to labs and the project gallery; more "show" than "tell".
- Recommendations based on interests (games, websites, security, design…) and experience level.
- Minors are not asked for contact details; booking prompts suggest involving a parent ("A parent or guardian can
  request the trial lesson").
- Free exploration is emphasized; guided tour available.

## 4. Returning visitor

Locale and preferences restored from `localStorage`; previous conversation is **not** restored automatically (privacy on
shared devices); a "continue where I left off" option can be added later with explicit opt-in.

## 5. Exit points & success metrics (analytics, no PII)

| Metric                          | Event(s)                                                             |
| ------------------------------- | -------------------------------------------------------------------- |
| Entered experience              | `experience_entered`                                                 |
| Reached reception & greeting    | `scene_entered{reception}`, `assistant_opened`                       |
| Got a recommendation            | `course_viewed` after assistant turn                                 |
| Watched lesson / viewed project | `lesson_video_played`, `project_viewed`                              |
| Requested trial lesson          | `booking_submitted`                                                  |
| Needed a human                  | `handoff_requested`                                                  |
| Technical drop-off              | `webgl_unavailable`, `quality_downgraded`, exit before load complete |
