# ADR-008: AI provider abstraction

- **Status:** Accepted (2026-12-20) — provider choice itself deferred to Phase 05

## Context

LLM, STT, TTS and embedding providers differ in Uzbek quality, price, latency and data terms, and change quickly.

## Problem

How to use AI without locking business logic to a provider or letting model output act directly on the system.

## Options considered

1. Call a provider SDK directly from services.
2. Ports & adapters with schema-validated structured output.
3. Third-party orchestration framework as core dependency.

## Decision

Ports (`LlmProvider`, `SpeechToTextProvider`, `TextToSpeechProvider`, `EmbeddingProvider`) with one adapter per provider;
SDKs imported only in adapters; provider chosen by configuration; model output must parse as `AssistantTurn`
(`@itla/shared-types`) and pass server-side authorization before reaching clients.

## Rationale

Swapping providers is a configuration change; evaluation can compare providers on the same interface; strict output
contract is the core safety control (no arbitrary code/SQL/shell).

## Trade-offs

Lowest-common-denominator interface may hide provider-specific features (handled by optional capabilities flags).

## Consequences

Phase 05 runs a scored evaluation (AI_ARCHITECTURE §4) and records the selection in this ADR's follow-up.
