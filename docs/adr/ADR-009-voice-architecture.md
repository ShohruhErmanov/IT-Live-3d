# ADR-009: Voice architecture

- **Status:** Accepted (2026-12-20) — providers deferred to Phase 05

## Context

Visitors may speak Uzbek, Russian or English; the character must speak with lip-sync; mobile browsers restrict
autoplay and microphone use.

## Problem

Where speech processing runs and how audio flows.

## Options considered

1. Browser Web Speech API.
2. Server-side STT/TTS through provider adapters, push-to-talk, streaming.
3. Full-duplex realtime voice model.

## Decision

Option 2: push-to-talk capture in the browser (opus/webm, ≤ 30 s), sent over the conversation Socket.IO channel; STT and
TTS run server-side via adapters; TTS returns audio + timings for lip-sync and captions; TTS cache for repeated phrases.

## Rationale

Web Speech API quality/availability for Uzbek is inconsistent across browsers and sends audio to the browser vendor
without our control. Push-to-talk avoids accidental recording and simplifies privacy. Server-side keeps keys secret.

## Trade-offs

Higher latency than full-duplex; server bandwidth for audio. Realtime voice models can be re-evaluated later behind the
same port.

## Consequences

Captions are always available; text input is always an alternative; microphone permission requested only on first use.
