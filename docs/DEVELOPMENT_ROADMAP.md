# Development Roadmap

Durations are not estimated here: they depend on team size and on when the academy provides data and references.
Phases may overlap where dependencies allow (e.g. Phase 03 can start during Phase 02 once standards are fixed).

```mermaid
flowchart LR
  P1[01 Foundation] --> P2[02 Blender environment]
  P1 --> P3[03 Character]
  P1 --> P6[06 Backend & admin]
  P2 --> P4[04 Interactive 3D]
  P3 --> P4
  P3 --> P5[05 AI & voice]
  P6 --> P5
  P4 --> P7[07 Integration & testing]
  P5 --> P7
  P6 --> P7
  P7 --> P8[08 Production deployment]
```

## Phase 01 — Foundation Architecture (this phase)

|              |                                                                                                         |
| ------------ | ------------------------------------------------------------------------------------------------------- |
| Objectives   | Verified environment, monorepo, contracts, documented architecture, ADRs, validation tooling            |
| Deliverables | `docs/*`, ADR-001…012, workspace + shared packages, app entry points, Prisma schema, Blender diagnostic |
| Acceptance   | See PHASE_01_COMPLETION_REPORT (all gates executed, blockers documented)                                |

## Phase 02 — Blender Academy Environment

|              |                                                                                                                                                                                                                                                                                                                     |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Objectives   | Blockout → production rooms for all 8 scenes following BLENDER_SCENE_STANDARDS; automated validation & export                                                                                                                                                                                                       |
| Tasks        | Collect references & floor plan; update registry dimensions; enable Git LFS; write `validate_scene.py`, `export_scene.py`, `optimize-glb.mjs` (gltf-transform + KTX-Software); blockout all rooms; reception to production quality first; bake lighting; desktop/mobile exports; `tests/assets` registry↔GLB checks |
| Dependencies | Phase 01; real floor plan + photos from the academy; disk space; Node 26 LTS                                                                                                                                                                                                                                        |
| Deliverables | `blender/rooms/*.blend`, validated GLBs (desktop + mobile), asset pipeline scripts, budget reports                                                                                                                                                                                                                  |
| Risks        | Missing/late references (mitigate: provisional blockouts, clearly labelled); budget overruns (mitigate: budgets checked from blockout); disk space; artist availability                                                                                                                                             |
| Acceptance   | Every scene: 0 validator errors, within budget, all registry markers present, walkable in web blockout viewer                                                                                                                                                                                                       |

## Phase 03 — Virtual Salesperson Character

|              |                                                                                                                   |
| ------------ | ----------------------------------------------------------------------------------------------------------------- |
| Objectives   | Approved fictional character, rig, shape keys, 8 animations, validated in three.js                                |
| Tasks        | Concept & approval; model; rig; visemes/expressions; animations; export; automated three.js load test; mobile LOD |
| Dependencies | Phase 01 standards; academy approval of concept & clothing/brand                                                  |
| Deliverables | `character/salesperson.glb` (desktop/mobile), test page, validation report                                        |
| Risks        | Uncanny valley; rig incompatibilities; likeness/consent issues                                                    |
| Acceptance   | BLENDER_CHARACTER_PIPELINE §4 gate passes                                                                         |

## Phase 04 — Interactive 3D Experience

The foundation was built on 24 December 2026 under the name "Phase 03"
([report](PHASE_03_INTERACTIVE_3D_REPORT.md)). Open: character, courses, lessons, projects and booking screens, map, real devices.

|              |                                                                                                                                                                                                                                                                                               |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Objectives   | Real scenes and character in the web app with managers, navigation modes, content sheets, 2D fallback                                                                                                                                                                                         |
| Tasks        | Implement managers (THREE_JS_ARCHITECTURE); asset manifest client; guided/free navigation (desktop + mobile); interaction & accessible mirror; course/lesson/project/booking UI against mocked API; quality tiers & adaptive performance; i18n layer; accessible UI primitives decision (ADR) |
| Dependencies | Phases 02, 03 (can start on blockouts); API contract                                                                                                                                                                                                                                          |
| Deliverables | Working visitor experience with mock data, performance measurements                                                                                                                                                                                                                           |
| Risks        | Mobile performance; WebGL quirks on iOS; scope creep in visuals                                                                                                                                                                                                                               |
| Acceptance   | Experience acceptance criteria in TESTING_STRATEGY §3                                                                                                                                                                                                                                         |

## Phase 05 — AI Conversation and Voice

Built on 24 December 2026 under the name "Phase 04" together with the part of phase 06 it needs
([report](PHASE_04_COMPLETION_REPORT.md)). Open: tests with real providers, academy content, the character (phase 03).

|              |                                                                                                                                                                  |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Objectives   | Grounded multilingual assistant driving the character via validated actions; voice in/out with lip-sync                                                          |
| Tasks        | Provider evaluation & selection (ADR updates); adapters; prompts; retrieval; action authorizer; Socket.IO gateway; STT/TTS; lip-sync; evaluation & red-team sets |
| Dependencies | Phase 06 data model/knowledge workflow (at least knowledge + courses), Phase 03 character, approved academy knowledge                                            |
| Deliverables | Assistant in web app, evaluation reports, cost model                                                                                                             |
| Risks        | Uzbek STT/TTS quality; hallucinations; latency; cost; provider terms                                                                                             |
| Acceptance   | AI and voice criteria in TESTING_STRATEGY §3 (0 fabricated facts in eval)                                                                                        |

## Phase 06 — Backend and Admin Dashboard

|              |                                                                                                                                                               |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Objectives   | Production API modules, auth/RBAC, admin CMS, storage, notifications, retention                                                                               |
| Tasks        | First migration (+ CHECK constraints); modules per BACKEND_ARCHITECTURE; uploads & storage; admin sections; audit log; retention job; rate limiting & headers |
| Dependencies | Phase 01                                                                                                                                                      |
| Deliverables | API v1, admin app, OpenAPI document generated from zod schemas                                                                                                |
| Risks        | Scope; data protection requirements; staff workflow fit                                                                                                       |
| Acceptance   | Backend, admin, security criteria in TESTING_STRATEGY §3                                                                                                      |

## Phase 07 — Integration, Optimization, and Testing

|              |                                                                                                                                                                               |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Objectives   | Everything connected, measured, hardened                                                                                                                                      |
| Tasks        | Replace mocks with API; E2E journeys; device testing; performance tuning; security testing (ZAP, RBAC, prompt injection); accessibility audit; content entry by academy staff |
| Dependencies | Phases 04–06                                                                                                                                                                  |
| Deliverables | Test reports, performance report, fixed issues, staging environment                                                                                                           |
| Risks        | Late integration surprises (mitigate: contracts in shared-types, early mocks)                                                                                                 |
| Acceptance   | All TESTING_STRATEGY §3 criteria green on staging                                                                                                                             |

## Phase 08 — Production Deployment

|              |                                                                                                                                                                                              |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Objectives   | Reliable, observable production launch                                                                                                                                                       |
| Tasks        | Hosting choice ADR; IaC; managed PostgreSQL + backups; object storage + CDN; secrets; CI/CD; monitoring, logging, alerting; legal review of privacy texts; launch checklist; rollback drills |
| Dependencies | Phase 07                                                                                                                                                                                     |
| Deliverables | Production environment, runbooks, monitoring dashboards                                                                                                                                      |
| Risks        | Cost; data residency requirements; launch traffic                                                                                                                                            |
| Acceptance   | Deployment criteria in TESTING_STRATEGY §3; academy sign-off                                                                                                                                 |
