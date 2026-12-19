# ADR-001: Monorepo strategy

- **Status:** Accepted (2026-12-20)
- **Deciders:** Architecture owner

## Context

The product has three applications (visitor web, admin, API), shared contracts (assistant actions, API envelopes, scene
ids) and a Blender asset pipeline. The team is small; contracts change often early on.

## Problem

How to organize code so contracts stay consistent across frontend and backend without heavy release overhead.

## Options considered

1. Polyrepo (one repo per app + published shared package).
2. Monorepo with pnpm workspaces only.
3. Monorepo with pnpm + Turborepo/Nx orchestration.

## Decision

Option 2: a single repository with pnpm workspaces (`apps/*`, `packages/*`), Blender sources in `blender/`, no build
orchestrator for now.

## Rationale

Atomic changes to contracts and their consumers; one lockfile; pnpm's strict linking catches undeclared dependencies;
content-addressed store saves disk (the workstation's data drive is nearly full). `pnpm -r` already runs scripts in
topological order. Turborepo/Nx add caching that is not needed at this size.

## Trade-offs

No remote build cache; whole-repo CI runs. Blender binaries in the same repo require Git LFS discipline.

## Consequences

- Dependency boundaries are enforced by `scripts/validate-structure.mjs`.
- Revisit orchestration when CI exceeds ~5 minutes or more than ~8 workspaces exist.
- `.blend`/texture files must go through Git LFS (Phase 02 prerequisite).
