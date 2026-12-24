# GLB Export Specification — Academy

What `blender/scripts/export_glb.py` produces and how to use it. General rules: [GLB_EXPORT_STANDARDS](GLB_EXPORT_STANDARDS.md).

## 1. Commands

```
pnpm academy:3d                    # build → bake → export → validate
pnpm academy:3d textures           # regenerate textures and signs
pnpm academy:3d bake               # lightmaps (about 7 min on an RTX 4060 Laptop)
pnpm academy:3d render             # final Cycles renders
pnpm academy:3d match              # renders from the photo viewpoints
pnpm academy:web                   # compressed files for the web app (blender/exports/web)
pnpm validate:glb                  # Khronos glTF-Validator on every export
```

`academy_master.blend` is a **build product**: change `itla_lib/plan.py` or a `create_*` / `setup_*` script and rebuild. Manual edits in
the `.blend` are overwritten by the next build.

## 2. Files

| File (`blender/exports/`) | Content                                   | Triangles | Draw calls | MB     |
| ------------------------- | ----------------------------------------- | --------- | ---------- | ------ |
| `rooms/exterior.glb`      | Facade, vestibule, street                 | 20,766    | 42         | 7.15   |
| `rooms/stairs.glb`        | Staircase                                 | 14,632    | 16         | 4.76   |
| `rooms/hall.glb`          | Hall, corridors, all room fronts          | 9,741     | 29         | 3.02   |
| `rooms/study-room.glb`    | Study room with furniture                 | 37,774    | 40         | 3.18   |
| `rooms/kitchen.glb`       | Kitchen with equipment                    | 11,010    | 28         | 0.72   |
| `rooms/back-rooms.glb`    | Empty shells behind the glass             | 894       | 6          | 1.45   |
| `rooms/*.lightmap.webp`   | One lightmap per module (1024 or 2048 px) | –         | –          | 1.02   |
| `lightmaps/*.npz`         | UV layout of the last bake, build input   | –         | –          | –      |
| `academy/academy.glb`     | Everything, for preview and measuring     | 94,817    | 161        | 12.35  |
| `assets/*.glb`            | 12 single pieces (chairs, table, signs …) | 14–1,460  | 1–8        | ≤ 0.20 |
| `academy-manifest.json`   | File list with sizes and object names     | –         | –          | –      |

Draw calls = mesh primitives in the file. In three.js the count per frame can be higher because see-through double-sided materials
are drawn twice. Load either the six room modules or `academy.glb`, never both.

## 3. Settings

GLB, Y-up, modifiers applied, extras on, UVs and normals on; tangents, cameras, lights, animation, skins, morphs and Draco off; images
kept in their original format. On export the Cycles glass is replaced by Principled alpha blend, and rounded sign plates become
alpha-tested (`MASK`) so that they do not fight with the glass behind them.

## 4. Conventions

- **Lightmaps:** second UV set (`TEXCOORD_1`), sRGB, `flipY = false`. Irradiance / π = texel × `itla_light_scale` (mesh extra). The export
  stops if the geometry changed after the last bake. Glass, metal, lamps and leaves are not baked (`UNBAKED` in `itla_lib/web.py`).
- **Units and origin:** metres; all modules share one origin, so load them at `(0, 0, 0)`. Blender `(x, y, z)` → glTF `(x, z, −y)`.
- **Meshes:** `GEO_<Zone>_<Collection>`, one mesh per zone and collection with one primitive per material. Extras: `itla_zone`,
  `itla_evidence`, `itla_parts`, `itla_lod`.
- **Anchors:** empty nodes named as in [ACADEMY_ARCHITECTURE_PLAN §9](ACADEMY_ARCHITECTURE_PLAN.md), extras `itla_id`, `itla_kind`, `itla_room`.
  The node's Blender −Y axis (glTF +Z) is the view direction. The entrance anchor is in `exterior.glb`, study and kitchen anchors in their own
  modules, all others in `hall.glb`.
- **Deviation from the standards:** anchors use the names requested for this phase instead of the `EP_` prefix. The app takes its entry
  points from `@itla/scene-config`, not from the anchors.

## 5. Dependencies

Textures are embedded (15 JPEG, 15 PNG in the combined file); no external files are needed. The only extension used is
`KHR_materials_emissive_strength`, which three.js reads natively. This describes `rooms/` and `academy/`; the files in
`web/` add Meshopt, quantization and WebP.

## 6. Integration in React Three Fiber

Implemented in `apps/web/src/three/academy` ([THREE_JS_ARCHITECTURE §6](THREE_JS_ARCHITECTURE.md)):

1. `vite-academy-assets.ts` serves `blender/exports/web` in development and copies it into the build. Set `VITE_ASSET_BASE_URL`
   once the files are on object storage.
2. Light: the lightmaps; a procedural sky or room environment adds reflections only.
3. `back-rooms.glb` stays loaded together with the hall, because its shells are visible through the glass.
4. `scripts/optimize-web-assets.mjs` makes the web files: Meshopt, shared WebP textures, meshes joined by material, door leaves as
   own nodes. A test fails when they are older than the exports. KTX2 is still open (needs `toktx`).

## 7. Validation

`validate_scene.py` checks the master scene (units, names, materials, textures, UVs, degenerate faces, cameras, lights, anchors on a free
floor) and re-imports every GLB to compare triangle counts and bounds with the source. The report goes to
`blender/exports/_diagnostics/academy-validation.json`.
