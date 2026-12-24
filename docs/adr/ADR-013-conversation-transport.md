# ADR-013: Conversation transport

- **Status:** Accepted (2026-12-24). Replaces the Socket.IO plan of ADR-009 and API_CONTRACT for conversations and audio.

## Context

Phase 01 planned a Socket.IO namespace for messages, audio chunks and spoken answers. Phase 04 builds the receptionist with
push-to-talk recordings of at most 30 seconds and answers of one to three sentences.

## Problem

How do messages, progress, answers and audio travel, when an answer may only be shown after the server has checked it?

## Options considered

1. Socket.IO with streamed text and audio.
2. Plain HTTP: one request, one JSON answer.
3. HTTP with server-sent events for progress and the finished answer; audio as one upload and one download.

## Decision

Option 3. `POST /conversations/:id/messages` answers as JSON, or as events when the client accepts `text/event-stream`:
`status` (searching, thinking), then `turn` or `error`. Audio uses two ordinary requests.

## Rationale

- A price or promise that no source contains is found only when the sentence is complete. Streaming words would show it first
  and withdraw it afterwards.
- Cookies, origin checks, rate limits, size limits and errors work the same way as on every other route.
- No new dependency, no connection state, no sticky sessions.

## Trade-offs

The visitor waits for the whole answer instead of watching it being written. The status events make the wait visible. A hands-free
voice conversation with interruption by speech is not possible this way.

## Consequences

Real-time voice would need a new transport and a new decision. `ConversationEvent` in `@itla/shared-types` is the contract.
