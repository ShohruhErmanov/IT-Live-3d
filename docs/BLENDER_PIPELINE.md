# Blender Production Pipeline

Baseline: **Blender 4.5 LTS** (4.5.10 verified on the production workstation), glTF exporter io_scene_gltf2 4.5.51.

## 1. Principles

1. **Reproducible.** Every web asset can be rebuilt from a `.blend` file + versioned scripts. Manual one-off exports
   are not accepted into storage.
2. **Script-driven checks.** Validation and export run headless (`blender --background --factory-startup --python …`)
   so results don't depend on an artist's add-ons or preferences.
3. **MCP is optional.** Blender MCP may be used interactively for exploration once connected and verified; it never
   replaces saved files and scripts (ADR-004). Status at Phase 01: **not connected** (ENVIRONMENT_AUDIT §3.2).
4. **Web-first constraints from day one.** Budgets (SCENE_MANAGEMENT, 3D_ASSET_GUIDELINES) apply at blockout, not
   only at optimization time.
5. **No invented reality.** Until the floor plan and reference photos exist, rooms use documented provisional
   dimensions and are labelled as blockouts.

## 2. Lifecycle

```mermaid
flowchart LR
  R[1 Reference collection] --> B[2 Blockout]
  B --> M[3 Modeling]
  M --> U[4 UV mapping]
  U --> MA[5 Materials]
  MA --> L[6 Lighting & bake]
  L --> RG[7 Rigging*]
  RG --> AN[8 Animation*]
  AN --> O[9 Optimization]
  O --> V[10 Validation]
  V --> E[11 GLB export]
  E --> W[12 Web integration]
  V -- fails --> M
```

\* characters and animated props only.

| #   | Stage           | Output                                                                     | Gate (must pass to continue)                          |
| --- | --------------- | -------------------------------------------------------------------------- | ----------------------------------------------------- |
| 1   | Reference       | Photos, measurements, floor plan in `blender/references/` (git-ignored)    | Approved by academy contact; private info removed     |
| 2   | Blockout        | Grey-box rooms at real (or provisional) scale, entry points, `IO_` markers | Walkable in web app; matches `@itla/scene-config` ids |
| 3   | Modeling        | Final topology within triangle budget                                      | Tri count report ≤ budget for tier                    |
| 4   | UV              | Non-overlapping UV0 for textures; UV1 for lightmaps                        | No overlaps in UV1; texel density target met          |
| 5   | Materials       | Principled BSDF only, glTF-compatible node setups                          | Exporter emits no unsupported-node warnings           |
| 6   | Lighting & bake | Baked lightmaps / AO (Cycles), environment probe                           | Lightmap resolution within texture budget             |
| 7   | Rigging         | Humanoid armature, shape keys (character)                                  | Rig test GLB loads and animates in three.js           |
| 8   | Animation       | Named actions per `CHARACTER_ANIMATION_IDS`                                | Each action exported as a separate glTF animation     |
| 9   | Optimization    | Decimation/LOD, mesh joins, texture atlas                                  | Draw calls ≤ budget                                   |
| 10  | Validation      | `validate_scene.py` (naming, transforms, units) + glTF-Validator           | 0 errors; warnings reviewed                           |
| 11  | Export          | Raw GLB → `gltf-transform` (Meshopt + KTX2) → desktop & mobile variants    | Size ≤ transfer budget                                |
| 12  | Integration     | Upload with content hash; `RoomAsset` row; manifest update                 | Loads in web app on reference devices                 |

## 3. Automation inventory

| Script                                                                                                       | Status                                        |
| ------------------------------------------------------------------------------------------------------------ | --------------------------------------------- |
| `blender/scripts/diagnostics/blender_diagnostic.py` (run via `pnpm blender:diagnose`)                        | **Implemented and passing** (11/11 checks)    |
| `scripts/validate-glb.mjs` (Khronos glTF-Validator, run via `pnpm validate:glb`)                             | **Implemented and passing** on diagnostic GLB |
| `blender/scripts/validate_scene.py` — naming, applied transforms, units, origins, material count, tri counts | Phase 02                                      |
| `blender/scripts/export_scene.py` — deterministic export presets per scene id                                | Phase 02                                      |
| `scripts/optimize-glb.mjs` — gltf-transform pipeline (requires KTX-Software for KTX2)                        | Phase 02                                      |
| `tests/assets/` — GLB contains every entry point and `IO_` object declared in the registry                   | Phase 02                                      |

## 4. File & version control

- `.blend`, textures and GLBs are binary (`.gitattributes`). **Git LFS must be enabled before the first production
  `.blend` is committed** (Phase 02 prerequisite). Alternative if LFS is unavailable: store `.blend` in a shared drive
  with versioned filenames and commit only scripts + export manifests.
- `.blend1` backups and diagnostic outputs are git-ignored.
- Work files: `<scene-id>.blend`; never `final_v2_new.blend`. History comes from version control.

## 5. Roles

| Role                      | Responsibility                                                  |
| ------------------------- | --------------------------------------------------------------- |
| 3D technical director     | Standards, budgets, script ownership, final validation sign-off |
| Environment artist        | Rooms: blockout → materials → bake                              |
| Character artist / rigger | Salesperson model, rig, shape keys, animations                  |
| Frontend 3D engineer      | Loader integration, runtime checks, performance measurement     |

## 6. Hardware note

Production workstation: Ryzen 9 8945HS, RTX 4060 Laptop (Cycles GPU baking available), 15 GB RAM (limits very large
bakes — bake per room). **Disk D: has ~5 GB free** — must be addressed before texture work.
