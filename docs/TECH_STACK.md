# Technology Stack

Versions are those resolved at Phase 01 (December 2026). "Pinned" means the lockfile pins the exact version; ranges in
`package.json` use `~` for libraries with frequent breaking minors (three.js, TypeScript) and `^` otherwise.

## 1. Runtime & tooling

| Technology                 | Version                                                                                                   | Why                                                                                             | Alternatives considered                                                                  |
| -------------------------- | --------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Node.js                    | **26.15.1 LTS** (installed during Phase 01; engines `>=24.7.0`)                                           | Active LTS; required by NestJS 12, Prisma 7, ESLint 10 transitive deps                          | Node 24 (maintenance LTS — acceptable fallback), Node 20 (EOL, cannot install the stack) |
| pnpm                       | 10.34.9 (`packageManager`), installed with `npm i -g pnpm@10.34.9` — Node ≥ 25 no longer bundles Corepack | Strict, fast, disk-efficient workspaces (D: drive is nearly full); default-deny install scripts | npm workspaces (weaker isolation), Yarn (no benefit)                                     |
| TypeScript                 | ~6.0.3                                                                                                    | Latest version supported by `typescript-eslint` (`<6.1`)                                        | TS 7 (native compiler) — adopt when typescript-eslint supports it                        |
| ESLint + typescript-eslint | ESLint 10.17 / typescript-eslint 8.76                                                                     | Flat config, type-aware rules                                                                   | Biome (no type-aware rules for our needs yet)                                            |
| Prettier                   | 3.x                                                                                                       | Formatting only; no style debates                                                               | —                                                                                        |
| Vitest                     | 5.1                                                                                                       | Shares Vite transform pipeline; one runner for all workspaces                                   | Jest (slower ESM story)                                                                  |
| Docker                     | 29 / Desktop 4.94                                                                                         | Local PostgreSQL; production images later                                                       | —                                                                                        |

## 2. Frontend (`apps/web`, `apps/admin`)

| Technology            | Version                                                                | Responsibility                             | Notes / trade-offs                                                                                                                                                                   |
| --------------------- | ---------------------------------------------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| React                 | ~19.3                                                                  | UI                                         | `@react-three/fiber` 9 requires React `>=19 <19.4` → pinned to 19.3.x                                                                                                                |
| Vite                  | 8.4                                                                    | Dev server & bundler (Rolldown)            | three.js/R3F live only in the lazily imported experience chunk (verified in build output; a manual vendor chunk was rejected because it pulled shared modules onto the landing page) |
| three.js              | ~0.187                                                                 | WebGL renderer                             | Minor versions break APIs → `~` range, upgrade deliberately                                                                                                                          |
| @react-three/fiber    | 9.8                                                                    | Declarative scene graph in React           | Imperative managers own per-frame logic (THREE_JS_ARCHITECTURE)                                                                                                                      |
| @react-three/drei     | 10.x — **Phase 04**                                                    | Loaders (GLTF/KTX2/Draco/Meshopt), helpers | Not installed until used                                                                                                                                                             |
| Zustand               | 5                                                                      | Client/UI state                            | Small, no providers, selectors avoid re-renders                                                                                                                                      |
| TanStack Query        | 5 — **Phase 04**                                                       | Server state cache                         | Installed with the first API call                                                                                                                                                    |
| React Router          | 8.5                                                                    | Routing (data router)                      | Requires Node ≥ 22.22 for its tooling — satisfied by Node 26                                                                                                                         |
| Tailwind CSS          | 4.3                                                                    | Styling via tokens in `@itla/ui/theme.css` | CSS-first config, no JS config file                                                                                                                                                  |
| Accessible primitives | **Phase 04/06**: React Aria Components or Radix (decision in Phase 04) | Dialogs, menus, forms with correct ARIA    | Evaluate bundle size vs. i18n (React Aria has strong i18n)                                                                                                                           |

## 3. Backend (`apps/api`)

| Technology | Version                             | Responsibility                                        | Notes                                                                           |
| ---------- | ----------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------- |
| NestJS     | 12.7                                | Modular API, DI, guards, pipes, WebSocket gateways    | CommonJS build with `tsc` (no Nest CLI dependency yet)                          |
| zod        | 4.6                                 | Runtime validation of env, DTOs, AI output            | Same schemas as frontend via `@itla/shared-types` (instead of class-validator)  |
| Prisma ORM | 7.10                                | Schema, migrations, type-safe queries                 | Prisma 7: URL in `prisma.config.ts`, `prisma-client` generator, driver adapters |
| PostgreSQL | 18 (container `postgres:18-alpine`) | Relational data                                       | JSONB for localized content                                                     |
| Socket.IO  | **Phase 05**                        | Streaming assistant turns, voice signalling           | Only for the conversation channel; REST for everything else                     |
| Redis      | **Deferred**                        | Rate-limit store / cache when running >1 API instance | Not needed for single instance (ADR-011)                                        |

## 4. 3D production

| Technology               | Version                          | Notes                                                                   |
| ------------------------ | -------------------------------- | ----------------------------------------------------------------------- |
| Blender                  | **4.5.10 LTS** (verified)        | LTS support window fits the project; scripts target 4.5 API             |
| Blender Python           | 3.11.11 (bundled)                | Automation only; never shipped to the web                               |
| glTF exporter            | io_scene_gltf2 4.5.51 (verified) | GLB, Y-up, extras for metadata                                          |
| glTF-Validator (Khronos) | 2.0.0-dev.3.10                   | Spec validation of every exported GLB (`pnpm validate:glb`)             |
| glTF-Transform           | 4.5 — **Phase 02**               | Meshopt/Draco, KTX2 (needs KTX-Software `toktx`), resize, dedupe, prune |

## 5. AI & voice (provider-independent — Phase 05)

Interfaces are defined now; providers are chosen in Phase 05 with a scored evaluation:

| Capability             | Port (interface)       | Selection criteria                                                                                                  |
| ---------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------- |
| LLM                    | `LlmProvider`          | Uzbek/Russian quality, structured output (JSON schema / tool calling), latency, price, data-retention terms, region |
| Embeddings / retrieval | `EmbeddingProvider`    | Multilingual quality incl. Uzbek; may use PostgreSQL `pgvector`                                                     |
| Speech-to-text         | `SpeechToTextProvider` | Uzbek accuracy is the hard constraint — must be measured on real samples                                            |
| Text-to-speech         | `TextToSpeechProvider` | Natural Uzbek voice, viseme/phoneme timing output, streaming                                                        |

No SDK of any provider is imported outside its adapter module (ADR-008).

## 6. Storage split

| Data                                                                                        | Store                                 | Reason                                                      |
| ------------------------------------------------------------------------------------------- | ------------------------------------- | ----------------------------------------------------------- |
| Courses, rooms, leads, bookings, conversations, knowledge docs, analytics events, audit log | PostgreSQL                            | Relational integrity, transactions, retention jobs          |
| GLB, KTX2, HDR, lesson videos, project media, TTS audio cache                               | S3-compatible object storage + CDN    | Large binaries, immutable content-hashed keys, edge caching |
| Asset metadata (key, version, hash, size, measured budgets)                                 | PostgreSQL (`room_assets`)            | Lets the API serve a manifest and roll back versions        |
| Rate-limit counters, ephemeral conversation state across instances                          | Redis — only when horizontally scaled | Avoid operating a store we don't need                       |

## 7. Version compatibility matrix

| Constraint                                              | Effect                   |
| ------------------------------------------------------- | ------------------------ |
| R3F 9.8 peer `react >=19 <19.4`                         | React pinned `~19.3`     |
| typescript-eslint 8.76 peer `typescript <6.1`           | TypeScript pinned `~6.0` |
| `@vitejs/plugin-react` 6 peer `vite ^8`                 | Vite 8                   |
| `@tailwindcss/vite` 4.3 peer `vite ^5–8`                | OK                       |
| Prisma 7 transitive deps require Node ≥ 22              | Node 26 LTS required     |
| NestJS 12 transitive dep `file-type` requires Node ≥ 22 | Node 26 LTS required     |
| ESLint 10 transitive dep requires Node ≥ 22.18          | Node 26 LTS required     |
