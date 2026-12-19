# Frontend State

## 1. Where state lives

| Kind                   | Tool                                  | Examples                                                             | Never               |
| ---------------------- | ------------------------------------- | -------------------------------------------------------------------- | ------------------- |
| Server state           | TanStack Query (Phase 04)             | courses, lessons, projects, asset manifest                           | copied into Zustand |
| UI / experience state  | Zustand `experience-store`            | locale, navigation mode, quality tier, current location, open panels | per-frame values    |
| Conversation state     | Zustand `assistant-store` (Phase 05)  | messages, status (idle/listening/thinking/speaking), pending actions | raw audio buffers   |
| Per-frame 3D state     | Managers / refs                       | positions, mixer time, raycast hits                                  | React state         |
| URL state              | Router                                | deep-linked scene, course slug                                       | secrets, PII        |
| Persistent preferences | `localStorage` (via store middleware) | locale, captions on/off, quality override                            | anything personal   |

## 2. Experience store (implemented in Phase 01)

`apps/web/src/state/experience-store.ts`:

```ts
interface ExperienceState {
  locale: 'uz' | 'ru' | 'en';
  navigationMode: 'guided' | 'free';
  qualityTier: 'desktop' | 'mobile';
  location: { sceneId: SceneId; entryPointId: string };
  setLocale(locale): void;
  setNavigationMode(mode): void;
  takeExit(exitId): void; // validated via scene-graph.resolveExit (throws on unknown exit)
}
```

## 3. Assistant store (Phase 05 design)

```ts
type AssistantStatus = 'idle' | 'listening' | 'transcribing' | 'thinking' | 'speaking' | 'error';
interface AssistantState {
  conversationId: string | null;
  status: AssistantStatus;
  messages: { id: string; role: 'visitor' | 'assistant'; text: string }[];
  queue: AssistantAction[]; // validated actions waiting for the dispatcher
}
```

The dispatcher consumes `queue` sequentially: `SPEAK` waits for TTS completion (or caption reading time) before the next
blocking action; non-blocking actions (`SET_EXPRESSION`) apply immediately.

## 4. Rules

1. Components select the smallest slice (`useExperienceStore((s) => s.locale)`) to avoid re-renders.
2. Stores expose intent methods (`takeExit`) rather than raw setters for domain transitions; validation happens there.
3. Nothing in stores is trusted by the server; the API revalidates everything.
4. Store shape changes that persist to `localStorage` must be versioned (Zustand `persist` `version` + `migrate`).
