# blender/

Blender 4.5 LTS production sources for the academy and the virtual salesperson. This tree is **independent of the
application code**: apps never import from here; they load validated GLB files from object storage / CDN.

| Folder        | Contents                                                                     | In git?                              |
| ------------- | ---------------------------------------------------------------------------- | ------------------------------------ |
| `academy/`    | Master scene that links all rooms (layout, shared lighting reference)        | `.blend` via Git LFS (to be enabled) |
| `rooms/`      | One `.blend` per scene id (`reception.blend`, `frontend-lab.blend` …)        | LFS                                  |
| `characters/` | Salesperson character, rig, shape keys, actions                              | LFS                                  |
| `materials/`  | Shared material library (`MAT_*`), node groups                               | LFS                                  |
| `textures/`   | Authoring textures; `source/` (huge originals) is git-ignored                | partial                              |
| `references/` | Photos / floor plans of the real academy (may contain private info)          | **ignored**                          |
| `scripts/`    | Versioned Blender Python automation (diagnostics, validation, export)        | yes                                  |
| `exports/`    | Locally exported GLBs before optimization/upload; `_diagnostics/` is ignored | generated                            |

Standards: `docs/BLENDER_PIPELINE.md`, `docs/BLENDER_SCENE_STANDARDS.md`, `docs/GLB_EXPORT_STANDARDS.md`.
Headless check: `pnpm blender:diagnose`.
