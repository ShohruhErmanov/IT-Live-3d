# Architecture Overview — IT LIVE ACADEMY 3D

This is the concise system plan. Each section links to the detailed document.

## 1. What the system is

A browser-based, real-time 3D model of a real academy, hosted by an AI "first-contact" salesperson character that
speaks Uzbek, Russian and English, recommends courses **only from approved academy data**, guides tours, shows lesson
videos and student projects, and hands visitors over to human administrators (trial lesson requests, questions it cannot
answer).

## 2. System context

```mermaid
flowchart LR
  V[Visitor browser<br/>desktop / mobile] -->|HTTPS| WEB[apps/web<br/>React + R3F]
  A[Academy staff] -->|HTTPS| ADM[apps/admin<br/>React]
  WEB -->|REST /api/v1 + WebSocket| API[apps/api<br/>NestJS]
  ADM -->|REST /api/v1| API
  WEB -->|GLB / KTX2 / video<br/>via CDN| OBJ[(S3-compatible<br/>object storage)]
  API --> DB[(PostgreSQL)]
  API --> OBJ
  API -->|provider adapters| AIP[LLM / STT / TTS<br/>providers]
  API -.optional.-> R[(Redis — only when justified)]
  BL[Blender 4.5 pipeline<br/>blender/] -->|validated GLB| OBJ
```

## 3. Building blocks

| Block                    | Responsibility                                                                                              | Detail                                                                                               |
| ------------------------ | ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `apps/web`               | Visitor experience: 3D scenes, navigation, salesperson UI (chat/voice), courses, booking                    | [FRONTEND_ARCHITECTURE](FRONTEND_ARCHITECTURE.md), [THREE_JS_ARCHITECTURE](THREE_JS_ARCHITECTURE.md) |
| `apps/admin`             | Staff CMS: courses, instructors, rooms, assets, videos, projects, knowledge base, leads, bookings           | [ADMIN_ARCHITECTURE](ADMIN_ARCHITECTURE.md)                                                          |
| `apps/api`               | Business logic, persistence, AI orchestration, action validation, auth, analytics                           | [BACKEND_ARCHITECTURE](BACKEND_ARCHITECTURE.md), [API_CONTRACT](API_CONTRACT.md)                     |
| `packages/shared-types`  | Runtime-validated contracts (zod) shared by web/admin/api: assistant actions, API envelopes, locales, IDs   | [AI_CHARACTER_INTEGRATION](AI_CHARACTER_INTEGRATION.md)                                              |
| `packages/scene-config`  | Declarative registry of scenes, entry points, cameras, budgets — shared by web runtime and asset validation | [SCENE_MANAGEMENT](SCENE_MANAGEMENT.md)                                                              |
| `packages/shared-config` | Tooling presets (tsconfig) and runtime constants (API prefix, locales, ports)                               | [TECH_STACK](TECH_STACK.md)                                                                          |
| `packages/ui`            | Design tokens (and later accessible primitives) for web and admin                                           | [DESIGN_SYSTEM](DESIGN_SYSTEM.md)                                                                    |
| `blender/`               | Source `.blend` files, references, textures, automation scripts, exports                                    | [BLENDER_PIPELINE](BLENDER_PIPELINE.md)                                                              |
| `infrastructure/`        | Local Docker Compose; later IaC and deployment                                                              | [DEVELOPMENT_ROADMAP](DEVELOPMENT_ROADMAP.md)                                                        |

Dependency rule (enforced by convention + workspace config, see [REPOSITORY_STRUCTURE](REPOSITORY_STRUCTURE.md)):
`apps/* → packages/*`, `packages/ui → (nothing internal)`, `packages/scene-config → shared-types`,
`packages/shared-types → (zod only)`. Apps never import each other. Packages never import apps.

## 4. Key decisions (see `docs/adr/`)

| #   | Decision                                                                                                   |
| --- | ---------------------------------------------------------------------------------------------------------- |
| 001 | pnpm-workspace monorepo, no extra build orchestrator until justified                                       |
| 002 | React 19 + Vite 8 SPA, feature-module structure, Zustand for client state, TanStack Query for server state |
| 003 | Three.js via React Three Fiber; imperative managers outside React render cycle                             |
| 004 | Blender 4.5 LTS with script-driven, reproducible pipeline; MCP is optional and non-authoritative           |
| 005 | glTF 2.0 binary (GLB), Meshopt geometry + KTX2 textures, per-scene lazy loading, CDN delivery              |
| 006 | NestJS 12 modular monolith, REST `/api/v1` + Socket.IO for streaming conversation                          |
| 007 | PostgreSQL + Prisma 7                                                                                      |
| 008 | AI behind provider ports (adapters); LLM may only emit validated `AssistantAction`s                        |
| 009 | Voice: push-to-talk, server-side STT/TTS adapters, streaming where the provider allows                     |
| 010 | Character: single humanoid armature + ARKit-style blendshapes / visemes, validated in Three.js before use  |
| 011 | Object storage for binary assets; PostgreSQL for metadata; Redis deferred                                  |
| 012 | Explicit desktop/mobile quality tiers and measurable budgets                                               |

## 5. Principles that constrain every phase

1. **No invented academy facts.** Prices, schedules, instructors, results and policies come only from admin-approved data.
   The AI answers "I don't know — let me connect you to an administrator" otherwise.
2. **AI is an untrusted component.** It never executes code, SQL or shell; it can only propose whitelisted, schema-validated
   actions that the server authorizes and the client re-validates.
3. **Assets are separate from code.** Blender sources and exports never enter app bundles; apps load versioned GLBs by URL.
4. **Privacy by default.** Anonymous visitor sessions; personal data only on booking/lead with explicit consent; retention limits.
5. **Measured performance.** Every scene has declared budgets (triangles, draw calls, texture memory) checked by tooling.

## 6. Phase 01 implementation boundary

Implemented: workspace, tooling, shared contracts, scene registry, API health endpoint, web/admin shells, Prisma schema,
Docker Compose for PostgreSQL, Blender diagnostic + GLB validation, documentation.

Explicitly **not** implemented (later phases): 3D academy, character, AI conversation, voice, business endpoints,
authentication, admin CRUD, deployment.
