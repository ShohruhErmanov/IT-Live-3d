# ADR-002: Frontend architecture

- **Status:** Accepted (2026-12-20)

## Context

The visitor app is a WebGL-heavy single-page experience with chat/voice UI, content sheets and forms. SEO matters mostly
for course pages; the 3D experience is client-only by nature.

## Problem

Choose application framework, structure and state approach.

## Options considered

1. Next.js (SSR/RSC) with R3F islands.
2. React + Vite SPA, feature-module structure.
3. Non-React (vanilla three.js + lit/web components).

## Decision

React 19 + Vite 8 SPA, feature modules (`features/*`), plain-TS 3D runtime (`three/*`), Zustand for client state,
TanStack Query for server state, React Router, Tailwind v4 with tokens from `@itla/ui`.

## Rationale

The core experience can't be server-rendered; SSR adds hosting complexity without benefit for it. Vite gives fast DX and
fine-grained chunking (three.js only loaded on entering). React is the host for R3F and the most common skill set.
Course SEO pages can be pre-rendered later if needed.

## Trade-offs

No built-in SSR for SEO pages; we own routing/data conventions. Two state tools to learn (Zustand + Query), but with a
clear rule: server state never goes into Zustand.

## Consequences

- Landing must stay light (three.js excluded from the main chunk).
- If SEO becomes a hard requirement, add pre-rendering for `/courses/*` (new ADR).
