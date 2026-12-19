# ADR-004: Blender production pipeline

- **Status:** Accepted (2026-12-20)

## Context

Blender 4.5.10 LTS is installed and verified headless. A Blender MCP add-on is installed but MCP is not connected to this
project (ENVIRONMENT_AUDIT §3.2).

## Problem

How to produce web assets reproducibly and what role AI/MCP-driven Blender control should play.

## Options considered

1. Manual artist workflow, manual exports.
2. Script-driven pipeline (headless bpy scripts for validation/export) with artists authoring `.blend` files.
3. MCP-driven generation as the primary production method.

## Decision

Option 2. Blender 4.5 LTS baseline; versioned scripts in `blender/scripts/` run with
`--background --factory-startup`; MCP allowed only as an interactive aid after it is connected and verified, never as
the source of truth.

## Rationale

Reproducibility and reviewability; independence from personal add-ons; MCP sessions are not deterministic or
auditable. The diagnostic (11 checks, passing) proves the headless path works on the workstation.

## Trade-offs

Script maintenance effort; artists must follow naming/collection standards strictly.

## Consequences

- `validate_scene.py`, `export_scene.py` and the optimization script are Phase 02 deliverables.
- Git LFS (or equivalent) required for `.blend` files.
