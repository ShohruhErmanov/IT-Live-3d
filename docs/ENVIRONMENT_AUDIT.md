# Environment Audit

- **Audit date:** 2026-12-19 / 2026-12-20 (local time)
- **Performed by:** Phase 01 foundation run (automated inspection, every value below was read from the machine, not assumed)
- **Working directory:** `D:\Loyhalar\itlive-academy-3d`

## 1. Summary

| Area                   | Status                                                                                                                                                          | Notes                                                                                 |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Existing project files | **None** — directory was empty, not a git repository                                                                                                            | No risk of overwriting user work                                                      |
| OS                     | Windows 11 Pro, build 10.0.26300                                                                                                                                | Git Bash (MSYS2) + PowerShell 5.1 available                                           |
| Node.js                | v20.20.0 at audit → **v26.15.1 LTS** after upgrade                                                                                                              | Node 20 could not install the stack (see §4)                                          |
| npm                    | 11.19.1                                                                                                                                                         |                                                                                       |
| pnpm                   | Not installed globally at audit; 10.34.9 ran via Corepack 0.34.1 on Node 20. After the Node 26 upgrade (no Corepack) pnpm 10.34.9 was installed with `npm i -g` | Project pins pnpm through `packageManager`                                            |
| yarn                   | Not installed                                                                                                                                                   | Not needed                                                                            |
| Git                    | 2.52.0.windows.1                                                                                                                                                | `init.defaultBranch` and `core.autocrlf` are not set globally                         |
| Python (system)        | `py` launcher → Python 3.14.7; `python`/`python3` are Microsoft Store stubs (not real interpreters)                                                             | Blender ships its own Python; system Python is not needed for the pipeline            |
| uv                     | 0.13.8                                                                                                                                                          | Available, not required                                                               |
| Blender                | **4.5.10 LTS** at `C:\Program Files\Blender Foundation\Blender 4.5\blender.exe`, not on `PATH`                                                                  | Headless Python verified (bundled Python 3.11.11)                                     |
| Blender MCP            | **Not available in this project/session**                                                                                                                       | Details in §3                                                                         |
| Docker                 | Docker 29.8.2, Docker Desktop 4.94.0, daemon running                                                                                                            |                                                                                       |
| PostgreSQL (host)      | PostgreSQL 18.6 Windows service `postgresql-x64-18`, RUNNING, listening on **5432**                                                                             | Belongs to the user's machine; credentials unknown; not used by this project          |
| Redis                  | Not installed                                                                                                                                                   | Not required in Phase 01 (see ADR-011 / TECH_STACK)                                   |
| Hardware               | AMD Ryzen 9 8945HS, 15.2 GB RAM, NVIDIA RTX 4060 Laptop GPU + Radeon 780M iGPU                                                                                  | Good for Blender work and desktop WebGL testing; not representative of mobile targets |
| Disk                   | **D: 5.2 GB free of 138 GB (97% used)**, C: 35 GB free                                                                                                          | **Risk** for textures, Blender files, exports, `node_modules`                         |

## 2. Ports already in use on this machine

| Port | Owner                                                      | Impact                                                                             |
| ---- | ---------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| 3000 | another local process (PID 30648)                          | API does **not** use 3000                                                          |
| 5173 | another local process (PID 14740, likely another Vite app) | Web app does **not** use Vite's default port                                       |
| 5432 | host PostgreSQL 18 service                                 | Project PostgreSQL container is mapped to **5433**                                 |
| 9876 | free (nothing listening)                                   | Default port of the Blender MCP add-on — confirms its socket server is not running |

Project port allocation (defined in `.env.example`): web **5180**, admin **5181**, API **4000**, PostgreSQL container **5433**.

## 3. Blender and MCP integration

### 3.1 Blender (verified)

Command executed:

```
blender.exe --background --factory-startup --python-expr "import bpy,sys; print(bpy.app.version_string, sys.version)"
```

Result: `4.5.10 LTS`, embedded Python `3.11.11`. Headless Blender automation **works**.

A full diagnostic (scene creation, unit check, glTF exporter, GLB export, GLB structural validation) lives in
`blender/scripts/diagnostics/blender_diagnostic.py` and is run with `pnpm blender:diagnose`. Its result is recorded in
`docs/PHASE_01_COMPLETION_REPORT.md`.

### 3.2 Blender MCP (not verified — limitation documented)

Facts found:

1. The add-on **"MCP for Blender" v1.8** (`blender_mcp.py`) is installed in
   `%APPDATA%\Blender Foundation\Blender\4.5\scripts\addons\` and is **enabled** in Blender user preferences.
2. An MCP server entry named `blender` (`mcp-for-blender.exe --host 127.0.0.1 --port 9876`) exists in the Claude Code
   configuration, but **it is scoped to another project** (`D:\Loyhalar\CodeArena`). It is not configured for this project.
3. No Blender MCP tools are exposed to the current agent session (tool search for "blender" returned nothing).
4. Nothing listens on port 9876, i.e. the add-on's socket server is not started (Blender GUI is not running with the
   server enabled).

Conclusion: **Blender MCP is not connected and no MCP test interaction has succeeded.** It is not claimed as working anywhere
in this repository.

Safe alternative (adopted as the primary pipeline, see ADR-004): **deterministic Blender automation through the command
line** — `blender --background --python <script> -- <args>` — with scripts versioned under `blender/scripts/`. MCP, when
connected later, is treated as an _interactive convenience_ for exploration, never as the source of truth for production
assets. Anything created through MCP must be reproducible by a versioned script or saved `.blend` file.

To enable Blender MCP for this project later (manual steps for the user):

1. Open Blender 4.5 → sidebar (N) → _MCP for Blender_ → _Connect / Start server_ (port 9876).
2. Add a project-scoped MCP server entry for this folder (e.g. a project `.mcp.json`) pointing at the installed
   `mcp-for-blender` executable with `--host 127.0.0.1 --port 9876`.
3. Restart the Claude session and run a read-only test (e.g. "get scene info"). Only then record MCP as verified.

## 4. Version compatibility findings

Latest published versions at audit time vs. the installed Node.js 20.20.0:

| Package                    | Latest                | Node requirement of latest     | Compatible with Node 20.20? | Phase 01 choice                                           |
| -------------------------- | --------------------- | ------------------------------ | --------------------------- | --------------------------------------------------------- |
| vite                       | 8.4.4                 | `^20.19 \|\| >=22.12`          | Yes                         | 8.x                                                       |
| @nestjs/core               | 12.7.3                | `>=20`                         | Yes                         | 12.x                                                      |
| eslint                     | 10.17.0               | `^20.19 \|\| ^22.13 \|\| >=24` | Yes                         | 10.x                                                      |
| typescript                 | 7.1.2                 | —                              | n/a                         | **6.0.x** — `typescript-eslint` 8.76 supports only `<6.1` |
| prisma                     | 8.0.0-rc (latest tag) | `^22.18 \|\| ^24.11`           | **No**                      | **7.10.x** (`^20.19` supported)                           |
| react-router               | 8.5.5                 | `>=22.22`                      | **No**                      | **7.x**                                                   |
| vitest                     | 5.1.2                 | `^22.12 \|\| >=24`             | **No**                      | **4.1.x**                                                 |
| three / @react-three/fiber | 0.187 / 9.8.2         | —                              | Yes                         | R3F 9 requires React `>=19 <19.4`                         |

**Additional finding during installation:** even the Node-20-compatible top-level versions above pull transitive
dependencies that require Node ≥ 22 (`eslint@10` → `hookified` needs ≥ 22.18; `@nestjs/common@12` → `file-type` needs
≥ 22; `prisma@7.10` → `@prisma/streams-local` needs ≥ 22). ESLint 9 installs on Node 20 but is itself end-of-life.

**Decision (approved by the user):** standardize on **Node.js 26 LTS** (current Active LTS, 26.15.1; Node 24 is in
maintenance). `package.json` `engines` is `>=22.18.0`, `.nvmrc` is `26`. An unattended `winget` install was attempted;
Windows required administrator (UAC) confirmation, which only the user can give, so the upgrade is pending the user's
manual install.

**Outcome:** the user confirmed UAC from the Terminal panel; **Node.js 26.15.1** is installed (`C:\Program Files\nodejs`).
After the upgrade the dependency set was moved to ESLint 10.17, Vitest 5.1 and React Router 8.5. Prisma stays on 7.10
(8.0 is only a release candidate). The "Phase 01 choice" column above reflects the pre-upgrade constraint.

## 5. Missing / optional dependencies

| Dependency                        | Needed for                     | Status                          | Action                                                                                  |
| --------------------------------- | ------------------------------ | ------------------------------- | --------------------------------------------------------------------------------------- |
| pnpm (global)                     | workspace tooling              | Installed after Node 26 upgrade | In Windows PowerShell use `pnpm.cmd` if the execution policy blocks `pnpm.ps1`          |
| Node.js 26 LTS                    | NestJS 12, Prisma 7, ESLint 10 | Missing at audit time           | `winget install --id OpenJS.NodeJS.LTS --exact` (requires UAC confirmation by the user) |
| Blender on PATH                   | convenience                    | Not on PATH                     | Scripts use `BLENDER_PATH` (see `.env.example`) with a default for this install         |
| Redis                             | caching / ephemeral state      | Missing                         | Not needed until justified (ADR-011)                                                    |
| AI / speech provider credentials  | Phase 05                       | Not present                     | Required later; never committed                                                         |
| Object storage (S3-compatible)    | Phase 06–08                    | Not present                     | Local MinIO or cloud bucket decided in Phase 06                                         |
| Real academy data                 | content                        | **Not provided**                | Required before any real course, price or schedule appears                              |
| Academy floor plan / measurements | Phase 02                       | **Not provided**                | Provisional dimensions documented in `BLENDER_SCENE_STANDARDS.md`                       |

## 6. Risks and compatibility problems

1. **Disk space on D: (5.2 GB free).** Blender work files, 4K source textures and `node_modules` can exhaust it. Free space
   or move heavy source assets (`blender/references`, raw textures) to another drive before Phase 02.
2. **Node 20 is past its upstream end-of-life (April 2026)** and cannot install the chosen dependency set. Upgrade to Node 26 LTS decided.
3. **Ports 3000/5173/5432 occupied** by other local software — handled by the project port plan.
4. **Windows path with a space in the user profile** (`C:\Users\Shohruh Ermanov`) — all scripts quote paths; keep doing so.
5. **Line endings:** `core.autocrlf` is not configured. The repository ships `.gitattributes` (LF for text, binary for 3D
   assets) to keep diffs and tooling consistent.
6. **Security observation (outside this project):** the user-level Claude configuration file stores an HTTP header API key
   for another project in plain text. It is not copied into this repository. Consider rotating it and moving it to an
   environment variable.

## 7. Recommended next actions

1. Free disk space on D: (target ≥ 30 GB free before Phase 02).
2. Install Node.js 26 LTS (needs the user's UAC confirmation).
3. Decide whether Blender MCP should be configured for this project (steps in §3.2).
4. Provide approved academy data (courses, prices, schedules, instructors, policies) and the real floor plan.
5. Choose AI/speech providers (Phase 05) using the evaluation criteria in `docs/AI_ARCHITECTURE.md`.
