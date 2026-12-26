# Documentation Index — IT LIVE ACADEMY 3D

Start with [ARCHITECTURE_OVERVIEW](ARCHITECTURE_OVERVIEW.md), then the area you work on.

## Foundation

| Document                                                    | Contents                                                                  |
| ----------------------------------------------------------- | ------------------------------------------------------------------------- |
| [ARCHITECTURE_OVERVIEW](ARCHITECTURE_OVERVIEW.md)           | System context, building blocks, key decisions, Phase 01 boundary         |
| [ENVIRONMENT_AUDIT](ENVIRONMENT_AUDIT.md)                   | Verified tool versions, Blender/MCP status, risks                         |
| [REPOSITORY_STRUCTURE](REPOSITORY_STRUCTURE.md)             | Folders, dependency boundaries, ownership, conventions                    |
| [TECH_STACK](TECH_STACK.md)                                 | Technologies, versions, alternatives, compatibility matrix, storage split |
| [DEVELOPMENT_ROADMAP](DEVELOPMENT_ROADMAP.md)               | Phases 01–08: objectives, tasks, risks, acceptance                        |
| [PHASE_01_COMPLETION_REPORT](PHASE_01_COMPLETION_REPORT.md) | What was done and verified, blockers, Phase 02 prerequisites              |

## Frontend & 3D runtime

[FRONTEND_ARCHITECTURE](FRONTEND_ARCHITECTURE.md) · [FRONTEND_ROUTES](FRONTEND_ROUTES.md) ·
[FRONTEND_STATE](FRONTEND_STATE.md) · [FRONTEND_COMPONENTS](FRONTEND_COMPONENTS.md) · [DESIGN_SYSTEM](DESIGN_SYSTEM.md) ·
[THREE_JS_ARCHITECTURE](THREE_JS_ARCHITECTURE.md) · [SCENE_MANAGEMENT](SCENE_MANAGEMENT.md) ·
[PERFORMANCE_STRATEGY](PERFORMANCE_STRATEGY.md)

## Blender & assets

[BLENDER_PIPELINE](BLENDER_PIPELINE.md) · [BLENDER_SCENE_STANDARDS](BLENDER_SCENE_STANDARDS.md) ·
[BLENDER_CHARACTER_PIPELINE](BLENDER_CHARACTER_PIPELINE.md) · [3D_ASSET_GUIDELINES](3D_ASSET_GUIDELINES.md) ·
[GLB_EXPORT_STANDARDS](GLB_EXPORT_STANDARDS.md)

Reconstruction of the real academy: [3D_REFERENCE_AUDIT](3D_REFERENCE_AUDIT.md) · [REFERENCE_ANALYSIS](REFERENCE_ANALYSIS.md) ·
[ACADEMY_ARCHITECTURE_PLAN](ACADEMY_ARCHITECTURE_PLAN.md) · [GLB_EXPORT_SPECIFICATION](GLB_EXPORT_SPECIFICATION.md) ·
[PHASE_02_3D_RECONSTRUCTION_REPORT](PHASE_02_3D_RECONSTRUCTION_REPORT.md) ·
[PHASE_03_INTERACTIVE_3D_REPORT](PHASE_03_INTERACTIVE_3D_REPORT.md)

## AI salesperson

[AI_ARCHITECTURE](AI_ARCHITECTURE.md) · [AI_SALESPERSON_BEHAVIOR](AI_SALESPERSON_BEHAVIOR.md) ·
[AI_KNOWLEDGE_BASE](AI_KNOWLEDGE_BASE.md) · [AI_CHARACTER_INTEGRATION](AI_CHARACTER_INTEGRATION.md)

Phase 04, as built: [audit](PHASE_04_AI_RECEPTIONIST_AUDIT.md) · [architecture](PHASE_04_AI_RECEPTIONIST_ARCHITECTURE.md) ·
[knowledge base](PHASE_04_KNOWLEDGE_BASE_SPECIFICATION.md) · [voice](PHASE_04_VOICE_AI_SPECIFICATION.md) ·
[security and privacy](PHASE_04_SECURITY_AND_PRIVACY.md) · [API](PHASE_04_API_CONTRACTS.md) · [first report](PHASE_04_COMPLETION_REPORT.md) ·
[audit of the first version](PHASE_04_AI_RECEPTIONIST_IMPLEMENTATION_AUDIT.md) · **[final report](PHASE_04_AI_RECEPTIONIST_FINAL_REPORT.md)**

Phase 05: [audit](PHASE_05_INITIAL_AUDIT.md) · [guided tour](PHASE_05_GUIDED_TOUR.md) · **[final report](PHASE_05_FINAL_REPORT.md)** · from the
videos: [inventory](3D_RECONSTRUCTION/VIDEO_INVENTORY.md) · [analysis](3D_RECONSTRUCTION/VIDEO_ANALYSIS.md) ·
[rooms](3D_RECONSTRUCTION/ROOM_REFERENCE_MAP.md) · [materials](3D_RECONSTRUCTION/MATERIAL_REFERENCE.md) ·
[furniture](3D_RECONSTRUCTION/FURNITURE_REFERENCE.md) · [light](3D_RECONSTRUCTION/LIGHTING_REFERENCE.md) ·
[uncertainties](3D_RECONSTRUCTION/UNCERTAINTIES.md)

Phase 06, voice: [audit](PHASE_06_VOICE_AUDIT.md) · **[final report](PHASE_06_FINAL_REPORT.md)**

## Backend, data, security

[BACKEND_ARCHITECTURE](BACKEND_ARCHITECTURE.md) · [API_CONTRACT](API_CONTRACT.md) · [DATABASE_SCHEMA](DATABASE_SCHEMA.md) ·
[SECURITY_ARCHITECTURE](SECURITY_ARCHITECTURE.md) · [ADMIN_ARCHITECTURE](ADMIN_ARCHITECTURE.md)

Trial installation for others to see: [DEPLOYMENT_RENDER](DEPLOYMENT_RENDER.md)

## Product & UX

[USER_JOURNEY](USER_JOURNEY.md) · [UX_FLOWS](UX_FLOWS.md) · [COURSE_RECOMMENDATION_FLOW](COURSE_RECOMMENDATION_FLOW.md)

## Quality

[TESTING_STRATEGY](TESTING_STRATEGY.md) · [PERFORMANCE_STRATEGY](PERFORMANCE_STRATEGY.md)

## Architectural Decision Records (`adr/`)

| ADR                                                   | Decision                                                      |
| ----------------------------------------------------- | ------------------------------------------------------------- |
| [001](adr/ADR-001-monorepo-strategy.md)               | pnpm-workspace monorepo                                       |
| [002](adr/ADR-002-frontend-architecture.md)           | React + Vite SPA, feature modules, Zustand + TanStack Query   |
| [003](adr/ADR-003-3d-rendering-technology.md)         | three.js via R3F, imperative managers                         |
| [004](adr/ADR-004-blender-production-pipeline.md)     | Script-driven Blender 4.5 LTS pipeline; MCP non-authoritative |
| [005](adr/ADR-005-glb-asset-delivery.md)              | Per-room GLB, Meshopt + KTX2, tiers, hashed CDN URLs          |
| [006](adr/ADR-006-backend-framework.md)               | NestJS modular monolith, zod validation                       |
| [007](adr/ADR-007-database-selection.md)              | PostgreSQL + Prisma                                           |
| [008](adr/ADR-008-ai-provider-abstraction.md)         | Provider ports/adapters, validated action contract            |
| [009](adr/ADR-009-voice-architecture.md)              | Push-to-talk, server-side STT/TTS adapters                    |
| [010](adr/ADR-010-character-animation-integration.md) | Armature + morph targets, enum clip ids                       |
| [011](adr/ADR-011-asset-storage.md)                   | Object storage + CDN, metadata in PostgreSQL, Redis deferred  |
| [012](adr/ADR-012-performance-strategy.md)            | Tiered budgets as code, adaptive quality, 2D fallback         |
| [013](adr/ADR-013-conversation-transport.md)          | HTTP and server-sent events instead of Socket.IO              |
| [014](adr/ADR-014-staff-sessions.md)                  | Staff sessions in the database instead of JWT                 |

ADRs are append-only: to change a decision, add a new ADR that supersedes the old one.

## Documentation rules

1. Code is the source of truth for contracts (`@itla/shared-types`), scenes (`@itla/scene-config`) and data
   (`schema.prisma`); documents explain them and must be updated in the same change.
2. Assumptions are labelled **provisional**; nothing about the real academy is invented.
3. A check is "passed" only if it was executed and passed.
