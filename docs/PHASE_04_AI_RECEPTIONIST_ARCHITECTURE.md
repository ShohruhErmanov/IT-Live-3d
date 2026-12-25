# Phase 04: architecture of the AI receptionist

State of 25 December 2026. What was checked and what was not is in the [final report](PHASE_04_AI_RECEPTIONIST_FINAL_REPORT.md).

## 1. Overview

```mermaid
flowchart LR
  subgraph Browser
    UI[Receptionist panel] --> ST[receptionist store]
    ST --> SM[state machine] --> FIG[ReceptionistFigure]
    ST -->|after a click| ACT[experience-actions] --> SCENE[3D academy]
  end
  subgraph API
    CONV[conversations] --> KNOW[knowledge search]
    CONV --> COURSE[courses]
    CONV --> AIR[ai-responder] --> CHECK[answer-check]
    CONV --> GUIDED[guided-responder]
    VOICE[voice]
    LEADS[leads]
  end
  ST --> CONV
  ST --> VOICE
  ST --> LEADS
  AIR --> LLM[(language model)]
  KNOW --> PG[(PostgreSQL, pgvector)]
  ADMIN[Admin app] --> API
```

| Part               | Place                                                                                                |
| ------------------ | ---------------------------------------------------------------------------------------------------- |
| Contracts          | `packages/shared-types/src/{assistant-actions,receptionist,admin,api}.ts`                            |
| Rooms, character   | `packages/scene-config/src/{registry,rooms,character}.ts`                                            |
| Conversation       | `apps/api/src/conversations`                                                                         |
| Provider adapters  | `apps/api/src/ai` (interfaces in `ai.types.ts`; Anthropic, OpenAI, Voyage, Azure Speech, ElevenLabs) |
| Knowledge, courses | `apps/api/src/{knowledge,courses}`                                                                   |
| Voice, requests    | `apps/api/src/{voice,leads}`                                                                         |
| Notifications      | `apps/api/src/notifications`                                                                         |
| Staff              | `apps/api/src/{auth,admin}`, `apps/admin/src`                                                        |
| Panel              | `apps/web/src/features/receptionist`                                                                 |
| Figure, tour       | `apps/web/src/three/{receptionist,experience-actions.ts}`                                            |

## 2. One message

1. The request is validated, the visitor is recognised by cookie, the rate limit is taken.
2. Telephone numbers and e-mail addresses are removed from the text before anything is stored or sent.
3. The language is detected, unless the visitor chose one. Unclear messages ("Frontend?") keep the current language.
4. Published courses and approved knowledge that fit the question are loaded.
5. **`ai` mode:** one model call with fixed rules, sources, known needs and the last twelve messages. It returns JSON by schema.
6. The server checks the answer (section 3), translates proposed actions into real ones and drops those without a valid target.
7. **`guided` mode**, or if step 5 or 6 fails: fixed rules answer with texts from the database.
8. The turn is checked against `AssistantTurnSchema`, stored and sent. Unknown answers go to the list of open questions.

If a model is configured but step 7 answered, the header of the panel says so. A prepared answer is never shown as an answer of the model.

The model has no tools of its own. It cannot call the API, read the database or run code; it only fills in a form.

## 3. Grounding

| Rule                                                                                         | If broken                         |
| -------------------------------------------------------------------------------------------- | --------------------------------- |
| A factual answer cites at least one source of this message                                   | Answer blocked, guided answer     |
| Every number is in a cited source, in the visitor's own words or in the building data        | Answer blocked, guided answer     |
| Certificates, guarantees, discounts, "free", employment, success rates are in a cited source | Answer blocked, guided answer     |
| A question without an answer in the sources is `unknown`                                     | Offer to connect an administrator |

**Limit:** the check cannot recognise every invented sentence without a number, for example about a teaching method. The prompt
forbids it, and staff can read conversations. This has to be measured with a real model before launch.

## 4. Actions

| Contract                | Request of the phase | Effect in the browser                            |
| ----------------------- | -------------------- | ------------------------------------------------ |
| `START_TOUR`            | same                 | Button. The tour starts after the click          |
| `NAVIGATE_TO_ROOM`      | same                 | Button. The visitor walks there after the click  |
| `RETURN_TO_RECEPTION`   | same                 | Button                                           |
| `END_TOUR`              | same                 | At once, because it moves nobody                 |
| `SHOW_ROOM_INFO`        | same                 | Card with the name and description of the room   |
| `SHOW_COURSE`           | `SHOW_COURSE_INFO`   | Course card                                      |
| `FOCUS_OBJECT`          | `HIGHLIGHT_OBJECT`   | In the contract; the model is not offered it yet |
| `SHOW_BOOKING`          |                      | Opens the request form                           |
| `REQUEST_ADMIN_HANDOFF` |                      | Offers the request form                          |

Room ids are an enum made from the registry of ten real rooms. The API and the browser both check them.

## 5. States and character

The state machine in `receptionist-machine.ts` is the only source for panel and figure: idle, greeting, listening, processing,
speaking, explaining, guiding, goodbye, error. It chooses an animation id; `CharacterAnimator` plays it with crossfades, turns the head
within limits, blinks, mixes expressions and moves the mouth with the sound of the voice.

The figure ([BLENDER_CHARACTER_PIPELINE](BLENDER_CHARACTER_PIPELINE.md)) stands in the hall in front of the reception wall. During the
tour she stands at each stop (`guideAt` in `tour.ts`) and explains it; the view is turned far enough that she is in the picture. She does
not walk beside the visitor. The panel moves the picture aside so that it does not cover her.

## 6. Settings

| Staff, in the admin app                                                | Operator, in the environment of the server |
| ---------------------------------------------------------------------- | ------------------------------------------ |
| On/off, model on/off, voice on/off, languages, tone notes, daily limit | Providers, models, keys, retention periods |

Changing a provider needs a restart. That is deliberate: keys never enter the database or a web form.

## 7. Limits of this version

- Rate limits are counted in the memory of one API process.
- A Telegram bot can announce new requests. The message holds the kind of request and a link, no name and no contact. It counts as delivered
  only when Telegram confirms it; otherwise it is tried again five times within about 15 hours and then listed as an error.
- The admin app is in Uzbek only.
