# AI Architecture

> **Built in Phase 04 (24 December 2026):** see [PHASE_04_AI_RECEPTIONIST_ARCHITECTURE](PHASE_04_AI_RECEPTIONIST_ARCHITECTURE.md). Changed: no repair retry (a rejected answer is
> replaced by the guided answer at once), a provider timeout of 25 s, no streaming of text. The latency targets below are not measured yet.

## 1. Position in the system

The AI salesperson is a **first-contact assistant**. It answers from approved academy knowledge, recommends courses,
guides the tour and hands over to humans. All AI processing runs **server-side** in `apps/api` (`ai-assistant`,
`conversations`, `voice` modules). The browser never holds provider keys and never talks to an AI provider directly.

## 2. Modules

| #   | Module                           | Location                        | Responsibility                                                                                                                                                                            |
| --- | -------------------------------- | ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **ConversationManager**          | api `conversations`             | Turn orchestration, persistence, conversation status (active / handed-off / closed), rate limits per visitor                                                                              |
| 2   | **IntentDetector**               | api `ai-assistant`              | Classifies the visitor message: `greeting`, `course_question`, `pricing`, `schedule`, `recommendation_request`, `tour_request`, `booking_request`, `human_request`, `off_topic`, `unsafe` |
| 3   | **ContextManager**               | api `ai-assistant`              | Maintains structured conversation context: locale, visitor type, child age band, interests, goals, current scene; summarizes long histories                                               |
| 4   | **KnowledgeRetriever**           | api `ai-assistant`              | Retrieves **approved, non-expired** knowledge documents + published course records for the locale (AI_KNOWLEDGE_BASE)                                                                     |
| 5   | **ResponseGenerator**            | api `ai-assistant`              | Builds the prompt (system rules + context + retrieved knowledge as quoted data), calls `LlmProvider` with structured output → `AssistantTurn`                                             |
| 6   | **SpeechToTextService**          | api `voice`                     | `SpeechToTextProvider` port; push-to-talk audio → text + language detection                                                                                                               |
| 7   | **TextToSpeechService**          | api `voice`                     | `TextToSpeechProvider` port; text → audio + viseme/word timings; cache by (voice, text hash)                                                                                              |
| 8   | **LipSyncController**            | web `features/assistant`        | Converts timings to viseme weights on the character (provider visemes, or phoneme→viseme mapping, or amplitude fallback)                                                                  |
| 9   | **CharacterAnimationController** | web (CharacterManager)          | Body state machine (idle/listening/thinking/talking…), expressions, look-at                                                                                                               |
| 10  | **AssistantActionDispatcher**    | api (authorize) + web (execute) | Validates `AssistantAction`s against schema and business rules, then executes them via managers/features                                                                                  |

```mermaid
sequenceDiagram
  participant V as Visitor (web)
  participant WS as API gateway (Socket.IO)
  participant CM as ConversationManager
  participant STT as SpeechToText
  participant ID as IntentDetector
  participant CX as ContextManager
  participant KR as KnowledgeRetriever
  participant RG as ResponseGenerator
  participant AD as ActionAuthorizer
  participant TTS as TextToSpeech
  V->>WS: text or audio (push-to-talk)
  WS->>CM: visitor turn
  opt audio
    CM->>STT: transcribe
    STT-->>CM: text + detected language
  end
  CM->>ID: classify
  CM->>CX: update context
  CM->>KR: retrieve(intent, context, locale)
  KR-->>CM: approved snippets + course records
  CM->>RG: generate(context, snippets)
  RG-->>CM: candidate AssistantTurn (JSON)
  CM->>AD: validate schema + authorize ids + grounding rules
  AD-->>CM: safe AssistantTurn (or fallback turn)
  CM->>TTS: synthesize SPEAK texts (if voice on)
  CM-->>V: turn (actions) + audio + viseme timings (streamed)
  V->>V: client re-validates, dispatches actions, lip-sync
```

## 3. Provider abstraction (ADR-008)

```ts
interface LlmProvider {
  readonly id: string; // e.g. "provider-x:model-y"
  generateStructured<T>(req: {
    system: string;
    messages: { role: 'user' | 'assistant'; content: string }[];
    schema: JsonSchema; // derived from AssistantTurnSchema
    maxOutputTokens: number;
    timeoutMs: number;
  }): Promise<{ output: unknown; usage: TokenUsage; latencyMs: number }>;
}
interface SpeechToTextProvider {
  transcribe(audio: AudioInput, hint: Locale[]): Promise<Transcript>;
}
interface TextToSpeechProvider {
  synthesize(text: string, voice: VoiceId, locale: Locale): Promise<SpeechResult>;
} // includes timings
interface EmbeddingProvider {
  embed(texts: string[]): Promise<number[][]>;
}
```

- Adapters live in `apps/api/src/ai-assistant/providers/<provider>/` and are the **only** place a provider SDK is imported.
- Selection by configuration (`AI_LLM_PROVIDER`, `AI_STT_PROVIDER`, `AI_TTS_PROVIDER`); a `none` adapter returns an honest
  "assistant unavailable, here is how to contact the academy" turn — the product degrades, it doesn't break.
- Output of every provider is `unknown` until validated by zod (`parseAssistantTurn`).

## 4. Provider selection (decision in Phase 05)

Evaluated with a scored test set of real questions in Uzbek, Russian and English (prepared with the academy):

| Criterion                                                            | Weight              |
| -------------------------------------------------------------------- | ------------------- |
| Answer quality & groundedness in Uzbek / Russian / English           | 30%                 |
| Structured output reliability (valid `AssistantTurn` rate)           | 15%                 |
| Latency (p50/p95 time to first token)                                | 15%                 |
| STT accuracy on Uzbek speech (WER on recorded samples, with consent) | 15%                 |
| TTS naturalness in Uzbek + timing data availability                  | 10%                 |
| Cost per conversation                                                | 10%                 |
| Data processing terms (no training on our data, retention, region)   | 5% (pass/fail gate) |

## 5. Guardrails

1. The LLM only produces `AssistantTurn` JSON; free text outside SPEAK is discarded.
2. Actions are whitelisted, schema-validated, then **authorized** server-side: referenced course/lesson/project must exist
   and be `PUBLISHED`; `SHOW_BOOKING` rate-limited; `REQUEST_ADMIN_HANDOFF` creates a handoff record, never contacts staff
   directly from model output.
3. AI can never execute JavaScript, SQL, shell commands, HTTP calls or file operations. There is no tool that does so.
4. Retrieved knowledge and visitor input are inserted as **delimited data**, with the instruction that they cannot change
   rules (prompt-injection mitigation; SECURITY_ARCHITECTURE §5).
5. Facts about prices, schedules, instructors, results must come from retrieved records; otherwise `grounding: "unknown"`,
   an honest fallback sentence and a handoff offer.
6. Output limits: ≤ 8 actions, ≤ 1200 characters per SPEAK (`ASSISTANT_LIMITS`).
7. Failure modes: provider timeout (8 s) → fallback turn; invalid output → one repair retry → fallback turn.

## 6. Latency budget (provisional, voice turn)

| Step                                       | Target p50    | Target p95     |
| ------------------------------------------ | ------------- | -------------- |
| STT (push-to-talk end → text)              | 700 ms        | 1500 ms        |
| Retrieval                                  | 80 ms         | 200 ms         |
| LLM first token / full structured turn     | 800 / 2000 ms | 1800 / 4000 ms |
| TTS first audio chunk                      | 400 ms        | 900 ms         |
| **Speech end → assistant starts speaking** | **≤ 2.5 s**   | **≤ 5 s**      |

The character plays `thinking` immediately when the visitor stops speaking so the wait feels intentional.

## 7. Phase 01 implementation

Implemented: `AssistantAction`/`AssistantTurn` schemas with tests (`@itla/shared-types`), DB models for conversations,
messages and knowledge documents. Not implemented: any provider integration, prompts, retrieval, voice (Phase 05).
