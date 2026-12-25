# Frontend State

## 1. Where state lives

| Kind                   | Tool                                  | Examples                                                             | Never               |
| ---------------------- | ------------------------------------- | -------------------------------------------------------------------- | ------------------- |
| Server state           | TanStack Query (planned)              | courses, lessons, projects, asset manifest                           | copied into Zustand |
| UI / experience state  | Zustand `experience-store`            | locale, navigation mode, quality tier, current location, open panels | per-frame values    |
| Conversation state     | Zustand `receptionist-store`          | messages, status (idle/listening/thinking/speaking), pending actions | raw audio buffers   |
| Per-frame 3D state     | Managers / refs                       | positions, mixer time, raycast hits                                  | React state         |
| URL state              | Router                                | deep-linked scene, course slug                                       | secrets, PII        |
| Persistent preferences | `localStorage` (via store middleware) | locale, captions on/off, quality override                            | anything personal   |

## 2. Experience store

`apps/web/src/state/experience-store.ts` holds `locale`, `qualityTier`, `touch`, `started`, `sceneId`, `navigationMode`, the current
journey (`travel`, `travelling`), `nearbyObjectId`, `openObjectId` and `tour` (stop and status). Components call its actions, e.g.
`goTo`, `activateObject`, `startTour`; `WalkControls` reports `enterScene` and `arrive`. Position and view angles stay in refs.

`features/tour/narrator.ts` holds what is being explained (room, part, status, pause, mute); `state/tour-content.ts` the texts and order
from `GET /tour`; `three/guide/guide.ts` is a plain object with the place and gait of the guide, read every frame.

## 3. Receptionist store

`apps/web/src/features/receptionist/receptionist-store.ts` holds the conversation, messages, language, sound and the state of
`receptionist-machine.ts` (idle, greeting, listening, processing, speaking, guiding, error). The machine is a pure function, tested
without a browser. Panel and 3D figure read the same state. Actions of an answer wait for a click; see
[PHASE_04_AI_RECEPTIONIST_ARCHITECTURE](PHASE_04_AI_RECEPTIONIST_ARCHITECTURE.md) section 4.

## 4. Rules

1. Components select the smallest slice (`useExperienceStore((s) => s.locale)`) to avoid re-renders.
2. Stores expose intent methods (`takeExit`) rather than raw setters for domain transitions; validation happens there.
3. Nothing in stores is trusted by the server; the API revalidates everything.
4. Store shape changes that persist to `localStorage` must be versioned (Zustand `persist` `version` + `migrate`).
