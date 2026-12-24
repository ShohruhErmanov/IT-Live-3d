# AI ↔ Character Integration

> **Built in Phase 04 (24 December 2026):** new actions `START_TOUR`, `END_TOUR`, `RETURN_TO_RECEPTION`, `SHOW_ROOM_INFO`; new clips `waving`, `explaining`; turns carry `mode` and
> `suggestions`. There is no action queue: actions that move the visitor are buttons. For Uzbek the mouth follows the loudness (section 5,
> point 3), because the provider sends no visemes. See
> [PHASE_04_AI_RECEPTIONIST_ARCHITECTURE](PHASE_04_AI_RECEPTIONIST_ARCHITECTURE.md).

## 1. Action contract (implemented)

Source: `packages/shared-types/src/assistant-actions.ts` (zod schemas, unit-tested).

```ts
type AssistantAction =
  | { type: 'SPEAK'; text: string; locale: 'uz' | 'ru' | 'en' } // 1..1200 chars
  | { type: 'PLAY_ANIMATION'; animation: CharacterAnimationId; loop: boolean }
  | { type: 'SET_EXPRESSION'; expression: FacialExpressionId }
  | { type: 'NAVIGATE_TO_ROOM'; roomId: SceneId; entryPointId?: string }
  | { type: 'FOCUS_OBJECT'; sceneId: SceneId; objectId: string }
  | { type: 'SHOW_COURSE'; courseId: UUID }
  | { type: 'COMPARE_COURSES'; courseIds: UUID[] } // 2..3
  | { type: 'PLAY_LESSON_VIDEO'; lessonId: UUID }
  | { type: 'SHOW_PROJECT'; projectId: UUID }
  | { type: 'SHOW_BOOKING'; courseId?: UUID }
  | { type: 'REQUEST_ADMIN_HANDOFF'; reason: HandoffReason }
  | { type: 'END_CONVERSATION' };

interface AssistantTurn {
  conversationId: UUID;
  turnId: UUID;
  grounding: 'grounded' | 'partial' | 'unknown'; // grounded ⇒ ≥1 source
  sources: { documentId: UUID; version: number }[];
  actions: AssistantAction[]; // 1..8, at least one SPEAK
}
```

Improvements over the initial draft and why:

| Change                                                                                        | Reason                                                                      |
| --------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `animation` is an enum (`CHARACTER_ANIMATION_IDS`), not `string`                              | AI cannot request clips that don't exist; matches Blender `ACT_<id>`        |
| `roomId` is `SceneId` enum                                                                    | Navigation only to registered scenes                                        |
| Entity ids must be UUIDs                                                                      | Prevents slug guessing; server checks existence & publication               |
| `SPEAK` carries `locale`                                                                      | Selects TTS voice; captions language                                        |
| Added `SET_EXPRESSION`, `FOCUS_OBJECT`, `COMPARE_COURSES`, `SHOW_PROJECT`, `END_CONVERSATION` | Needed by UX flows                                                          |
| `CALL_ADMINISTRATOR` → `REQUEST_ADMIN_HANDOFF` with reason                                    | It is a request recorded for staff, not a phone call; reason drives routing |
| Turn envelope with `grounding` + `sources`                                                    | Enforces honest fallback and auditability                                   |

## 2. Validation & authorization pipeline

| Layer               | Check                                                                                                                                           | On failure                                    |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| API — schema        | `AssistantTurnSchema.safeParse`                                                                                                                 | one repair retry, then fallback turn          |
| API — authorization | ids exist & `PUBLISHED`; lesson/project `consentConfirmed`; room `isEnabled`; booking/handoff rate limit; `grounded` sources exist & `APPROVED` | drop action (log), add honest SPEAK if needed |
| API — content       | SPEAK text: max length, no URLs except academy domain allow-list, PII echo filter                                                               | redact / replace                              |
| Client — schema     | re-validate every received turn (defence in depth, untrusted network)                                                                           | ignore turn, show error toast                 |
| Client — state      | action applicable now? (e.g. `FOCUS_OBJECT` scene = current scene, else navigate first)                                                         | adapt or skip                                 |

## 3. Client dispatch

```mermaid
flowchart LR
  T[AssistantTurn] --> Q[action queue]
  Q -->|SPEAK| TTS[audio + captions] --> LS[LipSyncController] --> CH[CharacterManager]
  Q -->|PLAY_ANIMATION / SET_EXPRESSION| CH
  Q -->|NAVIGATE_TO_ROOM / FOCUS_OBJECT| SM[SceneManager / CameraManager]
  Q -->|SHOW_COURSE / COMPARE / VIDEO / PROJECT / BOOKING| UI[feature sheets]
  Q -->|REQUEST_ADMIN_HANDOFF| HN[HandoffNotice]
```

Blocking semantics: `SPEAK`, `NAVIGATE_TO_ROOM` and `PLAY_ANIMATION` (non-loop) complete before the next action;
expressions apply immediately. Visitor interaction (talking, clicking) interrupts the queue: speech stops, character
goes to `listening`.

## 4. Character state machine

```mermaid
stateDiagram-v2
  [*] --> idle
  idle --> greeting: conversation start
  greeting --> idle
  idle --> listening: visitor speaks / types
  listening --> thinking: input sent
  thinking --> talking: first audio / SPEAK
  talking --> idle: speech end
  talking --> listening: visitor interrupts
  idle --> walking: guided navigation
  walking --> idle: arrived
  idle --> pointing: FOCUS_OBJECT
  pointing --> idle
  idle --> goodbye: END_CONVERSATION
```

Layers: (1) body clip via AnimationMixer with 0.25 s crossfades; (2) facial expression morph weights (eased); (3) visemes
from lip-sync (override mouth morphs while speaking); (4) procedural blink + head/eye look-at towards camera.

## 5. Lip-sync strategy

1. Preferred: TTS provider returns viseme or phoneme timings → map to the 15-viseme set.
2. Fallback: word timings + language-specific grapheme→viseme approximation (Uzbek Latin is close to phonetic).
3. Last resort: audio amplitude → `jawOpen`/`viseme_aa` weight (always works, lower fidelity).

Captions are driven by the same timings, so text and mouth stay in sync even with audio muted.
