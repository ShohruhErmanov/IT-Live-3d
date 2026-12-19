# ADR-006: Backend framework

- **Status:** Accepted (2026-12-20)

## Context

The API needs many modules (content, leads, bookings, conversations, AI orchestration, uploads), RBAC, WebSockets and
validation, built by a TypeScript team sharing contracts with the frontend.

## Problem

Framework and architectural style.

## Options considered

1. NestJS modular monolith.
2. Fastify/Express with hand-rolled structure.
3. Microservices from the start.

## Decision

NestJS 12 modular monolith, REST under `/api/v1`, Socket.IO gateway only for conversations, zod for validation (shared
with frontend) instead of class-validator.

## Rationale

NestJS provides DI, guards, interceptors, gateways and a module system that maps to our domain modules. A monolith
keeps operations simple; module boundaries allow later extraction. zod schemas are reused from `@itla/shared-types`.

## Trade-offs

Decorator/DI overhead and framework coupling; NestJS's OpenAPI tooling assumes class DTOs (we'll generate OpenAPI from
zod instead).

## Consequences

CommonJS build via `tsc`; shared ESM packages consumed through Node's `require(esm)` support. Node ≥ 22 required by
NestJS 12's dependencies (Node 26 LTS chosen).
