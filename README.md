# IT LIVE ACADEMY 3D

Interactive 3D virtual academy with an AI-powered first-contact salesperson (Uzbek / Russian / English).

> **Status: Phase 03** ([report](docs/PHASE_03_INTERACTIVE_3D_REPORT.md)): free walk and guided tour in the browser. The web app shows a walkable model of the real academy, reconstructed from photos (sizes estimated,
> see [the report](docs/PHASE_02_3D_RECONSTRUCTION_REPORT.md)). The character, the AI conversation and business features are
> **not implemented yet** (see [docs/DEVELOPMENT_ROADMAP.md](docs/DEVELOPMENT_ROADMAP.md)). No real academy data (courses, prices, schedules,
> instructors) is included — it will be managed by staff in the admin app.

## Repository

| Path                     | What                                                                                           |
| ------------------------ | ---------------------------------------------------------------------------------------------- |
| `apps/web`               | Visitor experience — React 19 + Vite 8 + React Three Fiber (walk through the academy model)    |
| `apps/api`               | NestJS 12 API + Prisma 7 schema (Phase 01: health endpoint, config validation, error envelope) |
| `apps/admin`             | Staff CMS (Phase 01: entry point only)                                                         |
| `packages/shared-types`  | zod contracts: `AssistantAction`, API envelopes, scene/animation ids, locales                  |
| `packages/scene-config`  | Scene registry: topology, entry points, cameras, lighting, budgets                             |
| `packages/shared-config` | tsconfig presets, shared constants                                                             |
| `packages/ui`            | Design tokens (Tailwind v4 theme)                                                              |
| `blender/`               | Blender 4.5 LTS sources, automation scripts, exports                                           |
| `docs/`                  | Architecture documentation and ADRs — start at [docs/README.md](docs/README.md)                |
| `infrastructure/`        | Local Docker Compose (PostgreSQL)                                                              |
| `scripts/`               | Validation, Blender runner, smoke tests                                                        |

## Requirements

- **Node.js 26 LTS** (minimum supported by the dependency set: Node 22.18+; Node 20 is not supported)
- pnpm 10.34.9: `npm install -g pnpm@10.34.9` (Node 26 no longer bundles Corepack). If PowerShell's execution policy
  blocks `pnpm.ps1`, call `pnpm.cmd` instead of `pnpm`
- Docker Desktop (for local PostgreSQL)
- Blender 4.5 LTS (only for the 3D pipeline); set `BLENDER_PATH` if it is not in the default location

## Getting started

```powershell
pnpm install
Copy-Item .env.example .env   # then edit values; never commit .env
pnpm check           # structure, env, format, lint, typecheck, tests, prisma
```

Run the apps:

```powershell
pnpm dev:web      # http://localhost:5180
pnpm dev:api      # http://127.0.0.1:4000/api/v1/health
pnpm dev:admin    # http://localhost:5181
```

Local database (port 5433, because 5432 is often taken by a host PostgreSQL):

```powershell
docker compose -f infrastructure/docker/docker-compose.yml --env-file .env up -d
```

3D pipeline checks:

```powershell
pnpm blender:diagnose   # headless Blender: version, glTF exporter, units, naming, extras, axes, GLB structure
pnpm validate:glb       # Khronos glTF-Validator on blender/exports
```

## Quality gates

| Command                                              | Purpose                                                            |
| ---------------------------------------------------- | ------------------------------------------------------------------ |
| `pnpm validate:structure`                            | Required files, ADR sections, dependency boundaries                |
| `pnpm validate:env`                                  | `.env.example` hygiene (placeholders only, no secret `VITE_` vars) |
| `pnpm format:check` / `pnpm lint` / `pnpm typecheck` | Prettier, ESLint (type-aware), TypeScript                          |
| `pnpm test`                                          | Vitest unit tests across all workspaces                            |
| `pnpm validate:prisma`                               | Prisma schema validation and formatting                            |
| `pnpm smoke:api`                                     | Boots the built API and checks health, error envelope, CORS        |

## Principles

No invented academy facts · AI may only emit validated, whitelisted actions · assets separate from code · privacy by
default · measured performance. Details: [docs/ARCHITECTURE_OVERVIEW.md](docs/ARCHITECTURE_OVERVIEW.md).
