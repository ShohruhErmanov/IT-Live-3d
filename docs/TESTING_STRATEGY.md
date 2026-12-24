# Testing Strategy

## 1. Test pyramid & tools

| Category               | Tool                                                                                      | Location                                      | Runs                                          | Phase 01 status                                                                                                                   |
| ---------------------- | ----------------------------------------------------------------------------------------- | --------------------------------------------- | --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Unit                   | Vitest                                                                                    | `**/src/**/*.test.ts`                         | every commit                                  | **Active**: contracts, scene registry, routes, visitor state and tour, web asset freshness, tokens, env config, health controller |
| Integration (API + DB) | Vitest + Testcontainers/Docker PostgreSQL                                                 | `apps/api/test/`                              | every PR                                      | Phase 06                                                                                                                          |
| API contract           | Smoke script now; Postman/Newman or Vitest + supertest later                              | `scripts/smoke-api.mjs`                       | every PR                                      | **Active** (health, 404 envelope, CORS)                                                                                           |
| Frontend components    | Vitest + Testing Library (jsdom)                                                          | `apps/web/src/**`                             | every PR                                      | Phase 04                                                                                                                          |
| 3D asset validation    | Blender diagnostic, glTF-Validator, registry ↔ GLB checks                                 | `blender/scripts`, `scripts/`, `tests/assets` | on asset change                               | **Active** (diagnostic, validator, walk areas ↔ GLB)                                                                              |
| Browser compatibility  | Playwright (Chromium, Firefox, WebKit) + real devices                                     | `tests/e2e`                                   | nightly / pre-release                         | Phase 04/07                                                                                                                       |
| Performance            | Lighthouse CI, scripted camera path frame capture                                         | `tests/perf`                                  | nightly / pre-release                         | Phase 07                                                                                                                          |
| Security               | `pnpm audit`, dependency review, ZAP baseline scan, auth/RBAC tests, prompt-injection set | CI                                            | every PR / pre-release                        | Phase 06/07                                                                                                                       |
| End-to-end journey     | Playwright: landing → reception → recommendation (mock LLM) → booking                     | `tests/e2e`                                   | every PR (mocked), pre-release (real staging) | Phase 07                                                                                                                          |
| AI evaluation          | Scored question set per language + red-team set, mock and real providers                  | `apps/api/test/ai-eval`                       | on prompt/model change                        | Phase 05                                                                                                                          |

## 2. Quality gate commands (implemented)

| Command                   | Checks                                                                                  |
| ------------------------- | --------------------------------------------------------------------------------------- |
| `pnpm validate:structure` | Required files/docs/ADRs, ADR sections, workspace dependency rules, import boundaries   |
| `pnpm validate:env`       | `.env.example` format, no secrets, no secret-like `VITE_` vars, DB URL/port consistency |
| `pnpm format:check`       | Prettier                                                                                |
| `pnpm lint`               | ESLint (type-aware), 0 warnings allowed                                                 |
| `pnpm typecheck`          | Builds packages, `tsc --noEmit` in every workspace                                      |
| `pnpm academy:web`        | Not a check: remakes the web files; `pnpm test` fails when they are out of date         |
| `pnpm test`               | All unit tests                                                                          |
| `pnpm test:e2e`           | API with the database `itla_test` of the local container and simulated providers        |
| `pnpm validate:character` | Receptionist GLB against the character contract                                         |
| `pnpm validate:prisma`    | `prisma validate` + `prisma format --check`                                             |
| `pnpm smoke:api`          | Built API boots and honours contract basics                                             |
| `pnpm blender:diagnose`   | Headless Blender pipeline diagnostic (local, needs Blender)                             |
| `pnpm validate:glb`       | Khronos glTF-Validator on exported GLBs                                                 |
| `pnpm check`              | Runs the CI-safe subset in order                                                        |

## 3. Acceptance criteria per subsystem

| Subsystem             | Acceptance criteria                                                                                                                                                            |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Repository foundation | `pnpm install` + `pnpm check` pass on a clean clone with the documented Node version                                                                                           |
| Shared contracts      | Every schema has accept + reject tests; breaking changes need both frontend and backend review                                                                                 |
| Scene registry        | `validateSceneRegistry` returns no issues; all scenes reachable; exported GLBs contain all declared markers (Phase 02)                                                         |
| Blender pipeline      | Diagnostic passes; every production GLB: 0 validator errors, within budget, markers present                                                                                    |
| Character             | Rig gate in BLENDER_CHARACTER_PIPELINE §4 passes                                                                                                                               |
| 3D experience         | Desktop 60 fps / mobile 30 fps on reference devices in every scene; no memory growth after visiting all rooms twice; 2D fallback works with WebGL disabled; full keyboard path |
| AI assistant          | ≥ 95% valid `AssistantTurn` on eval set; 0 fabricated prices/schedules in eval (any = release blocker); prompt-injection set 100% refused; latency targets met at p95          |
| Voice                 | Uzbek STT WER measured and accepted by the academy; captions always match audio                                                                                                |
| Backend               | Every endpoint: validation tests, auth/RBAC tests (deny by default), error envelope; retention job tested                                                                      |
| Admin                 | Content changes visible in web app without deploy; role matrix enforced by API tests                                                                                           |
| Security & privacy    | No secrets in repo/bundles (scanned), consent recorded for every lead, PII absent from logs/analytics                                                                          |
| Deployment            | Zero-downtime deploy, rollback of API and of an asset version tested, backups restored in a drill                                                                              |

## 4. Test data policy

Tests use obviously fictional fixture data (e.g. course slug `test-course-a`, names like "Test Parent"), clearly marked
as test-only and never loaded into production databases. No real visitor data in tests or fixtures.

## 5. Honesty rule

A check is reported as passing only when it was executed and passed. Skipped checks are listed as skipped with the
reason (see PHASE_01_COMPLETION_REPORT).

## 6. AI evaluation design (Phase 05)

Per language (uz/ru/en): ≥ 100 questions covering FAQ, course facts, missing facts (must trigger fallback), recommendation
scenarios, prompt injection, PII bait, off-topic/harmful. Metrics: schema validity, grounding correctness, fabrication
count (target 0), handoff correctness, language match, latency. Run with recorded fixtures (deterministic) and against
real providers before release.
