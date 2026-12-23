# blender/

Blender 4.5 LTS production sources for the academy and the virtual salesperson. This tree is **independent of the
application code**: the web app only takes the exported modules in
`exports/rooms/` (served by Vite in development, copied by the build), or loads them from a CDN.

| Folder        | Contents                                                                     | In git?                              |
| ------------- | ---------------------------------------------------------------------------- | ------------------------------------ |
| `academy/`    | Generated master scene of the real academy (`pnpm academy:3d build`)         | `.blend` via Git LFS (to be enabled) |
| `rooms/`      | Reserved; the real rooms are zones of the master scene                       | –                                    |
| `characters/` | Salesperson character, rig, shape keys, actions                              | LFS                                  |
| `materials/`  | Shared material library (`MAT_*`), node groups                               | LFS                                  |
| `textures/`   | Authoring textures; `source/` (huge originals) is git-ignored                | partial                              |
| `references/` | Photos / floor plans of the real academy (may contain private info)          | **ignored**                          |
| `renders/`    | Final renders and photo-viewpoint previews                                   | yes                                  |
| `scripts/`    | Versioned Blender Python automation (diagnostics, validation, export)        | yes                                  |
| `exports/`    | Locally exported GLBs before optimization/upload; `_diagnostics/` is ignored | generated                            |

Standards: `docs/BLENDER_PIPELINE.md`, `docs/BLENDER_SCENE_STANDARDS.md`, `docs/GLB_EXPORT_STANDARDS.md`.
Headless check: `pnpm blender:diagnose`.
