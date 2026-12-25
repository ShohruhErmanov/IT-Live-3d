# Repository Structure

## 1. Layout

```
it-live-academy-3d/
├── apps/
│   ├── web/            @itla/web     Visitor 3D experience (React 19, Vite 8, R3F)
│   ├── api/            @itla/api     NestJS 12 API + Prisma schema
│   └── admin/          @itla/admin   Staff CMS (React 19, Vite 8)
├── packages/
│   ├── shared-config/  @itla/shared-config  tsconfig presets + runtime constants (leaf)
│   ├── shared-types/   @itla/shared-types   zod contracts: AssistantAction, API envelopes, ids, locales
│   ├── scene-config/   @itla/scene-config   scene registry: topology, cameras, lighting, budgets
│   └── ui/             @itla/ui             design tokens (Tailwind v4 theme + TS mirror)
├── blender/            Blender sources, scripts, exports (independent of app code)
├── docs/               Architecture documentation + ADRs
├── infrastructure/     Docker Compose (local); IaC and deployment later
├── scripts/            Repository tooling (validation, Blender runner, smoke tests) — Node, no deps beyond root
├── start.cmd           One-click local start on Windows (runs scripts/start-local.mjs)
├── tests/              Cross-workspace tests (E2E, asset, perf) — populated from Phase 02
├── .env.example        Environment template (placeholders only)
├── eslint.config.js    Single flat ESLint config for all workspaces
├── vitest.config.ts    Single test runner for all workspaces
├── pnpm-workspace.yaml Workspace definition + pnpm settings
└── package.json        Root scripts and shared dev tooling
```

Deviation from the suggested structure and why:

| Change                                                 | Reason                                                                                                                                                                   |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Root `tsconfig.json` omitted                           | Each workspace owns its tsconfig, extending `@itla/shared-config/tsconfig/*`. A solution file would add project-reference build complexity with no benefit at this size. |
| ESLint/Prettier/Vitest at root, not in `shared-config` | One config file each is simpler than publishing configs as packages. Moved into a package only if a workspace needs to diverge.                                          |
| `blender/scripts/` has no `lib/` yet                   | Created when the second script needs shared helpers (Phase 02) — no empty folders without purpose.                                                                       |
| No `turbo`/`nx`                                        | `pnpm -r` handles topological builds. Revisit if CI time exceeds ~5 minutes (ADR-001).                                                                                   |

## 2. Dependency boundaries

```mermaid
flowchart BT
  SC[shared-config]
  ST[shared-types] --> SC
  SCN[scene-config] --> ST
  SCN --> SC
  UI[ui]
  WEB[apps/web] --> SC & ST & SCN & UI
  ADM[apps/admin] --> SC & ST & UI
  API[apps/api] --> SC & ST & SCN
```

Rules (enforced by `pnpm validate:structure`):

1. Apps never depend on other apps.
2. Packages never depend on apps.
3. Only the edges drawn above are allowed; new edges require updating this document and `scripts/validate-structure.mjs`.
4. No relative imports across workspace boundaries (`../../packages/...`).
5. `@itla/ui` stays framework-agnostic at the token level; React primitives (Phase 04/06) may add `react` as a peer
   dependency only.

## 3. Package consumption model

Workspace packages are ESM and declare three export conditions:

```json
"exports": { ".": { "source": "./src/index.ts", "types": "./dist/index.d.ts", "default": "./dist/index.js" } }
```

- **Vite apps and Vitest** resolve `source` → TypeScript sources, so no pre-build is required in development.
- **The API (Node, CommonJS)** resolves `default` → compiled `dist/` (Node ≥ 20.19 supports `require()` of ESM).
- `pnpm build:packages` compiles packages; `pnpm typecheck` and `pnpm test` run it first.

## 4. Ownership

| Path                                | Owner (role)           | Reviewers required for changes                            |
| ----------------------------------- | ---------------------- | --------------------------------------------------------- |
| `apps/web`, `packages/scene-config` | Frontend / 3D engineer | + Technical director for scene budgets                    |
| `apps/admin`, `packages/ui`         | Frontend engineer      | + Designer for tokens                                     |
| `apps/api`, `apps/api/prisma`       | Backend engineer       | + Security review for auth, PII fields                    |
| `packages/shared-types`             | Architecture owner     | Frontend **and** backend (contract change)                |
| `blender/`                          | 3D technical director  | + Frontend for export/naming changes                      |
| `docs/adr`                          | Architecture owner     | Team review; ADRs are append-only (supersede, don't edit) |

## 5. Naming conventions

- Workspaces: `@itla/<name>`; folders kebab-case.
- TypeScript files: kebab-case (`scene-graph.ts`); React components PascalCase (`ExperiencePage.tsx`).
- Tests: `*.test.ts(x)` next to the code.
- Scene ids, asset keys, object ids: kebab-case, defined once in `@itla/shared-types` / `@itla/scene-config`.
