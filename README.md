# IT LIVE ACADEMY 3D

Interactive 3D virtual academy with an AI-powered first-contact salesperson (Uzbek / Russian / English).

> **Status: Phase 05** ([report](docs/PHASE_05_FINAL_REPORT.md)): a walkable model of the real academy, reconstructed from photos and videos,
> and a virtual receptionist who walks through all rooms with the visitor and explains them ([guided tour](docs/PHASE_05_GUIDED_TOUR.md)), with an
> admin app. Without provider keys she answers by fixed rules from approved texts and speaks in subtitles. The repository holds **no
> academy data** (courses, prices, schedules): staff enter it in the admin app.

## Repository

| Path                     | What                                                                                        |
| ------------------------ | ------------------------------------------------------------------------------------------- |
| `apps/web`               | Visitor experience — React 19 + Vite 8 + React Three Fiber (walk through the academy model) |
| `apps/api`               | NestJS 12 API + Prisma 7 schema (receptionist, knowledge, voice, requests, staff)           |
| `apps/admin`             | Staff CMS for the receptionist                                                              |
| `packages/shared-types`  | zod contracts: `AssistantAction`, API envelopes, scene/animation ids, locales               |
| `packages/scene-config`  | Scene registry: topology, entry points, cameras, lighting, budgets                          |
| `packages/shared-config` | tsconfig presets, shared constants                                                          |
| `packages/ui`            | Design tokens (Tailwind v4 theme)                                                           |
| `blender/`               | Blender 4.5 LTS sources, automation scripts, exports                                        |
| `docs/`                  | Architecture documentation and ADRs — start at [docs/README.md](docs/README.md)             |
| `infrastructure/`        | Local Docker Compose (PostgreSQL)                                                           |
| `scripts/`               | Validation, Blender runner, smoke tests                                                     |

## Requirements

- **Node.js 26 LTS** (minimum 24.7, for the built-in argon2id)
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

After the first setup, double-click `start.cmd` to run everything on Windows: it starts Docker Desktop, the database, the API,
the admin app and the site, then opens the browser. Closing its window stops the servers; their output is in `logs/`.

Or run the apps one by one:

```powershell
pnpm dev:web      # http://localhost:5180
pnpm dev:api      # http://127.0.0.1:4000/api/v1/health
pnpm dev:admin    # http://localhost:5181
```

The receptionist and the admin app need the database (port 5433, because 5432 is often taken by a host PostgreSQL) and a staff
account. The password is typed in the terminal:

```powershell
docker compose -f infrastructure/docker/docker-compose.yml --env-file .env up -d
pnpm --filter @itla/api db:migrate
pnpm build
pnpm --filter @itla/api staff:create
```

Language model, voice and semantic search are switched on with the `AI_*` variables in `.env`.
The receptionist talks when `ELEVENLABS_API_KEY` and `ELEVENLABS_VOICE_ID` are filled in and the API has been restarted; `start.cmd` says
what is missing.

3D pipeline checks:

```powershell
pnpm blender:diagnose   # headless Blender: version, glTF exporter, units, naming, extras, axes, GLB structure
pnpm validate:glb       # Khronos glTF-Validator on blender/exports
pnpm voice:test         # speaks difficult Uzbek sentences with the voice from .env, for a listening test
```

## Quality gates

| Command                                              | Purpose                                                            |
| ---------------------------------------------------- | ------------------------------------------------------------------ |
| `pnpm validate:structure`                            | Required files, ADR sections, dependency boundaries                |
| `pnpm validate:env`                                  | `.env.example` hygiene (placeholders only, no secret `VITE_` vars) |
| `pnpm format:check` / `pnpm lint` / `pnpm typecheck` | Prettier, ESLint (type-aware), TypeScript                          |
| `pnpm test`                                          | Vitest unit tests across all workspaces                            |
| `pnpm test:e2e`                                      | API tests with the local database                                  |
| `pnpm validate:prisma`                               | Prisma schema validation and formatting                            |
| `pnpm smoke:api`                                     | Boots the built API and checks health, error envelope, CORS        |

## Principles

No invented academy facts · AI may only emit validated, whitelisted actions · assets separate from code · privacy by
default · measured performance. Details: [docs/ARCHITECTURE_OVERVIEW.md](docs/ARCHITECTURE_OVERVIEW.md).
