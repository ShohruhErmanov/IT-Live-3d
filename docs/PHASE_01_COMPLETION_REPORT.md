# Phase 01 Completion Report — Foundation Architecture

- **Date:** 2026-12-20
- **Result:** Phase 01 acceptance criteria met, with the limitations and blockers listed in §6–§7.

## 1. Completed work

| Area              | Outcome                                                                                                                                                                                           |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Environment audit | Done — [ENVIRONMENT_AUDIT](ENVIRONMENT_AUDIT.md). Working directory was empty; nothing overwritten                                                                                                |
| Node.js upgrade   | Node 20.20 could not install the stack (transitive deps need Node ≥ 22). With the user's approval Node **26.15.1 LTS** was installed (UAC confirmed by the user); pnpm 10.34.9 installed with npm |
| Repository        | pnpm monorepo: `apps/{web,api,admin}`, `packages/{shared-config,shared-types,scene-config,ui}`, `blender/`, `docs/`, `infrastructure/`, `scripts/`, `tests/`; git initialised (no commits)        |
| Tooling           | TypeScript 6.0 presets, ESLint 10 (type-aware, flat config), Prettier, Vitest 5, `.editorconfig`, `.gitattributes`, `.gitignore`, `.env.example`                                                  |
| Shared contracts  | `AssistantAction` / `AssistantTurn` zod schemas with limits and grounding rules; API error envelope; scene/animation/expression ids; locales                                                      |
| Scene registry    | 8 scenes with entry points, exits, cameras, lighting, loading strategy, desktop/mobile budgets (all dimensions provisional) + structural validator                                                |
| Design tokens     | Tailwind v4 theme + TS mirror, WCAG contrast tested                                                                                                                                               |
| API               | NestJS 12 bootstrap, fail-fast env validation, `/api/v1` prefix, CORS allow-list, uniform error filter, `GET /api/v1/health`                                                                      |
| Database          | Prisma 7 schema: 18 models incl. KnowledgeDocument and AuditLog, PII annotated; `prisma.config.ts`; Docker Compose PostgreSQL 18 on port 5433                                                     |
| Web               | Landing (uz/ru/en), lazy `/experience` route rendering the registry blockout with accessible exit navigation; Zustand store; pure navigation graph                                                |
| Admin             | Entry point only (honest "not implemented" page)                                                                                                                                                  |
| Blender           | Headless diagnostic script + Node runner; Khronos glTF-Validator script; README per Blender folder                                                                                                |
| Documentation     | 33 documents + 12 ADRs (index: [docs/README](README.md))                                                                                                                                          |

## 2. Created files (excluding generated `dist/`, `node_modules/`, lockfile)

```
.editorconfig .env.example .gitattributes .gitignore .nvmrc .prettierignore .prettierrc.json
README.md package.json pnpm-workspace.yaml eslint.config.js vitest.config.ts
apps/web:    package.json tsconfig.json vite.config.ts index.html
             src/{main.tsx, styles.css, app/App.tsx, app/AppErrorBoundary.tsx, i18n/messages.ts,
             features/landing/LandingPage.tsx, features/experience/{ExperiencePage,BlockoutScene}.tsx,
             state/experience-store.ts, three/navigation/scene-graph.ts (+ .test.ts)}
apps/api:    package.json tsconfig.json tsconfig.build.json prisma.config.ts prisma/schema.prisma
             src/{main.ts, app.module.ts, config/env.ts (+ .test.ts), common/all-exceptions.filter.ts,
             health/health.controller.ts (+ .test.ts)}
apps/admin:  package.json tsconfig.json vite.config.ts index.html src/{main.tsx, styles.css}
packages/shared-config: package.json tsconfig.json tsconfig.build.json tsconfig/{base,library,react-app,nest-app}.json src/index.ts
packages/shared-types:  package.json tsconfig*.json src/{index,ids,locale,api,assistant-actions}.ts assistant-actions.test.ts
packages/scene-config:  package.json tsconfig*.json src/{index,schema,registry,validate}.ts registry.test.ts
packages/ui:            package.json tsconfig*.json src/{index.ts, tokens.ts, theme.css, tokens.test.ts}
blender:     README.md + {academy,rooms,characters,materials,textures,references,exports,scripts}/README.md
             scripts/diagnostics/blender_diagnostic.py
infrastructure: README.md docker/docker-compose.yml
scripts:     validate-structure.mjs validate-env.mjs blender-diagnose.mjs validate-glb.mjs smoke-api.mjs
tests:       README.md
docs:        README ARCHITECTURE_OVERVIEW REPOSITORY_STRUCTURE ENVIRONMENT_AUDIT TECH_STACK
             FRONTEND_ARCHITECTURE DESIGN_SYSTEM THREE_JS_ARCHITECTURE SCENE_MANAGEMENT FRONTEND_COMPONENTS
             FRONTEND_ROUTES FRONTEND_STATE BLENDER_PIPELINE BLENDER_SCENE_STANDARDS BLENDER_CHARACTER_PIPELINE
             3D_ASSET_GUIDELINES GLB_EXPORT_STANDARDS AI_ARCHITECTURE AI_SALESPERSON_BEHAVIOR AI_KNOWLEDGE_BASE
             AI_CHARACTER_INTEGRATION BACKEND_ARCHITECTURE API_CONTRACT DATABASE_SCHEMA SECURITY_ARCHITECTURE
             USER_JOURNEY UX_FLOWS COURSE_RECOMMENDATION_FLOW ADMIN_ARCHITECTURE PERFORMANCE_STRATEGY
             TESTING_STRATEGY DEVELOPMENT_ROADMAP PHASE_01_COMPLETION_REPORT  (all .md)
docs/adr:    ADR-001 … ADR-012
```

## 3. Architecture decisions

See [ARCHITECTURE_OVERVIEW §4](ARCHITECTURE_OVERVIEW.md) and `docs/adr/`. Summary: pnpm monorepo · React 19 + Vite 8 +
R3F 9 + three.js 0.187 · plain-TS 3D managers · Zustand + TanStack Query · Tailwind v4 tokens · NestJS 12 modular
monolith with zod · PostgreSQL 18 + Prisma 7 · Blender 4.5 LTS script-driven pipeline · per-room GLB with Meshopt +
KTX2 · provider-independent AI ports with a validated action contract · push-to-talk server-side voice · armature +
morph targets character · object storage + CDN, Redis deferred · tiered performance budgets as code.

## 4. Verified integrations

| Integration                                         | Status                           | Evidence                                                                                                                                                                  |
| --------------------------------------------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Blender 4.5.10 LTS headless (Python 3.11.11)        | **Verified**                     | `pnpm blender:diagnose` — 11/11 checks passed                                                                                                                             |
| glTF exporter io_scene_gltf2 4.5.51                 | **Verified**                     | GLB exported; names, materials, extras, Z-up→Y-up conversion confirmed                                                                                                    |
| Khronos glTF-Validator                              | **Verified**                     | diagnostic GLB: 0 errors, 0 warnings                                                                                                                                      |
| Blender MCP                                         | **Not verified / not connected** | Add-on installed and enabled, but the MCP server is configured only for another project, no MCP tools in this session, port 9876 closed. No test interaction was possible |
| NestJS API boot + shared ESM packages from CommonJS | **Verified**                     | `pnpm smoke:api` passed                                                                                                                                                   |
| Web app in a browser (WebGL)                        | **Verified manually**            | Landing rendered, `/experience` drew the reception blockout, exit → frontend lab worked, no console errors (in-app browser, desktop)                                      |
| Docker Compose                                      | **Config validated only**        | `docker compose config` OK; containers not started (no image pull in Phase 01)                                                                                            |
| PostgreSQL connection / migrations                  | **Not executed**                 | No migration created in Phase 01 (planned for Phase 06)                                                                                                                   |

## 5. Test and check results (all executed on Node 26.15.1)

| Check                                | Command                                                | Result                                                                                                                              |
| ------------------------------------ | ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| Structure & boundaries               | `pnpm validate:structure`                              | Passed (it correctly failed earlier while this report was missing)                                                                  |
| Environment template                 | `pnpm validate:env`                                    | Passed — 34 keys, placeholders only                                                                                                 |
| Formatting                           | `pnpm format:check`                                    | Passed (after `prettier --write`; 67 files reformatted)                                                                             |
| Lint                                 | `pnpm lint`                                            | Passed, 0 warnings (after fixing 9 findings: unbound store methods, Node types for `prisma.config.ts`, duplicate project inclusion) |
| Typecheck                            | `pnpm typecheck`                                       | Passed — 4 packages built, 7 workspaces type-checked                                                                                |
| Unit tests                           | `pnpm test`                                            | Passed — 6 files, 28 tests                                                                                                          |
| Prisma                               | `pnpm validate:prisma`                                 | Passed — schema valid, formatted                                                                                                    |
| API build + smoke                    | `pnpm --filter @itla/api build && pnpm smoke:api`      | Passed — health contract, 404 envelope, CORS rejection of unlisted origin                                                           |
| Web / admin production build         | `pnpm --filter @itla/web build`, `… @itla/admin build` | Passed; three.js only in the lazy `ExperiencePage` chunk (verified)                                                                 |
| Blender diagnostic                   | `pnpm blender:diagnose`                                | Passed 11/11                                                                                                                        |
| GLB validation                       | `pnpm validate:glb`                                    | Passed — 0 errors                                                                                                                   |
| Docker Compose config                | `docker compose … config --quiet`                      | Passed                                                                                                                              |
| Secret scan of files to be committed | grep for common key formats                            | No matches                                                                                                                          |
| Full gate                            | `pnpm check`                                           | Passed (final run after this report was written)                                                                                    |

Issues found and fixed during validation: missing `@itla/shared-config` dev dependency in `ui`/`scene-config`/`admin`;
stray compiled `.js` files emitted into `packages/ui/src` by the failed build (deleted); a manual vendor chunk forced
three.js onto the landing page (removed); ESLint findings above; Prisma formatting.

## 6. Known limitations

1. **Landing bundle is 130.1 KB gzip**, above the provisional 120 KB target: zod + the scene registry are pulled in through
   the experience store. Remediation in Phase 04 (load the registry lazily or validate it at build time only).
2. ESLint 10 / Vitest 5 / React Router 8 / NestJS 12 / Prisma 7 require Node ≥ 22.18; `engines` enforces it.
3. The web app is a **blockout viewer**, not the academy. Room dimensions and budgets are provisional.
4. Admin is an entry point only. API has only the health endpoint. No authentication exists yet.
5. On this Windows machine PowerShell's execution policy blocks `pnpm.ps1`; use `pnpm.cmd` (policy not changed).
6. No git commit has been made; the repository is initialised with all files untracked.

## 7. Outstanding blockers (for the project, not for closing Phase 01)

| Blocker                                                                                                              | Needed for                    | Owner                |
| -------------------------------------------------------------------------------------------------------------------- | ----------------------------- | -------------------- |
| Real floor plan, measurements and reference photos                                                                   | Phase 02                      | Academy              |
| Approved academy data: courses, curricula, prices (or decision to hide), schedules, instructors + consents, policies | Phases 04–06                  | Academy              |
| **Disk space on D: (≈5 GB free)**                                                                                    | Phase 02 texture/Blender work | User                 |
| Git LFS (or agreed external storage) for `.blend`/textures                                                           | Phase 02                      | User / tech director |
| Blender MCP connection for this project (optional)                                                                   | Interactive Blender work      | User                 |
| KTX-Software (`toktx`) for KTX2 encoding                                                                             | Phase 02 optimization         | Developer            |
| AI/speech provider accounts and the Uzbek evaluation set                                                             | Phase 05                      | Academy + developer  |
| Brand guidelines (logo, colours, fonts)                                                                              | Phase 04 visual polish        | Academy              |
| Legal review of retention periods and consent texts                                                                  | Before launch                 | Academy              |

## 8. Phase 02 prerequisites

1. Free ≥ 30 GB on D: (or move `blender/` sources to a larger drive).
2. Commit the Phase 01 baseline; enable Git LFS for `*.blend`, `*.png`, `*.exr`, `*.hdr`, `*.glb`.
3. Provide the floor plan and photos; update `@itla/scene-config` dimensions first (tests check bounds).
4. Install KTX-Software; add `@gltf-transform/cli` when the optimization script is written.
5. Optionally connect Blender MCP and record a verified test interaction in ENVIRONMENT_AUDIT.
