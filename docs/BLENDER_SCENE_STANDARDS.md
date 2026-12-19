# Blender Scene Standards

## 1. Files and scenes

| File                                               | Blender scene name      | Exported?                                            |
| -------------------------------------------------- | ----------------------- | ---------------------------------------------------- |
| `blender/academy/academy_master.blend`             | `SCN_AcademyMaster`     | No — layout reference linking room files             |
| `blender/rooms/academy-exterior.blend`             | `SCN_academy-exterior`  | Yes → `scenes/academy-exterior/academy-exterior.glb` |
| `blender/rooms/reception.blend`                    | `SCN_reception`         | Yes                                                  |
| `blender/rooms/frontend-lab.blend`                 | `SCN_frontend-lab`      | Yes                                                  |
| `blender/rooms/backend-lab.blend`                  | `SCN_backend-lab`       | Yes                                                  |
| `blender/rooms/cybersecurity-lab.blend`            | `SCN_cybersecurity-lab` | Yes                                                  |
| `blender/rooms/project-gallery.blend`              | `SCN_project-gallery`   | Yes                                                  |
| `blender/rooms/consultation-room.blend`            | `SCN_consultation-room` | Yes                                                  |
| `blender/rooms/student-zone.blend`                 | `SCN_student-zone`      | Yes                                                  |
| `blender/characters/salesperson/salesperson.blend` | `SCN_salesperson`       | Yes → `character/salesperson.glb`                    |
| `blender/materials/materials_library.blend`        | `SCN_MaterialLibrary`   | No — linked/appended                                 |

Scene ids must match `SCENE_IDS` in `@itla/shared-types` exactly.

## 2. Collections

```
SCN_<scene-id>
├── COL_Export            ← only this collection is exported
│   ├── COL_Architecture  walls, floor, ceiling, windows
│   ├── COL_Furniture
│   ├── COL_Props
│   ├── COL_Interactive   IO_* objects and their meshes
│   ├── COL_Markers       EP_* entry points, EX_* exits (empties)
│   └── COL_Collision     simplified walk/collision meshes (exported, hidden at runtime)
├── COL_Lighting_Bake     lights used only for baking (not exported)
├── COL_Reference         imported plans/photos (never exported)
└── COL_WIP               work in progress (never exported)
```

## 3. Units, scale, axes

- Unit system **Metric**, unit scale **1.0**, length **metres** (verified exportable by the diagnostic).
- 1 Blender unit = 1 m. Model at real-world scale; never scale objects to fix units.
- Blender is Z-up, −Y forward; the exporter converts to glTF Y-up (verified: Blender `(x, y, z)` → glTF `(x, z, −y)`).
- **All transforms applied** (scale = 1, rotation = 0) on static meshes before export, except intentionally instanced
  objects.

## 4. Origins and pivots

| Object type            | Origin                                                                                      |
| ---------------------- | ------------------------------------------------------------------------------------------- |
| Room (scene)           | World origin = centre of the room's finished floor (matches registry `position` space)      |
| Furniture/props        | Bottom centre (sits on floor at z=0 when placed)                                            |
| Doors                  | Hinge axis, bottom                                                                          |
| Interactive screens    | Centre of the display surface, +Y (Blender) facing the viewer                               |
| Character              | Between the feet on the floor; faces Blender −Y (= glTF +Z) — BLENDER_CHARACTER_PIPELINE §2 |
| Markers (`EP_`, `EX_`) | Floor-level point; empty's −Y axis = view direction                                         |

## 5. Room dimensions & coordinates (provisional)

**These are planning values, not measurements of the academy.** Source of truth: `@itla/scene-config` registry.

| Scene                                          | W (X) × D (Blender Y) × H (Z) m | Door to reception    |
| ---------------------------------------------- | ------------------------------- | -------------------- |
| reception                                      | 12 × 10 × 3.2                   | hub                  |
| frontend-lab / backend-lab / cybersecurity-lab | 9 × 8 × 3.2                     | on room's front wall |
| project-gallery                                | 12 × 8 × 3.2                    | front wall           |
| consultation-room                              | 5 × 4 × 3.2                     | front wall           |
| student-zone                                   | 10 × 8 × 3.2                    | front wall           |
| academy-exterior                               | 40 × 40 site, ~15 m building    | —                    |

When the real floor plan arrives: update the registry first (tests check bounds), then Blender files.

## 6. Naming conventions

| Prefix  | Type                                                                         | Example                               |
| ------- | ---------------------------------------------------------------------------- | ------------------------------------- |
| `SCN_`  | Blender scene                                                                | `SCN_reception`                       |
| `COL_`  | Collection                                                                   | `COL_Furniture`                       |
| `GEO_`  | Static mesh object                                                           | `GEO_ReceptionDesk_A`                 |
| `IO_`   | Interactive object root (name after prefix = registry object id, kebab-case) | `IO_lesson-screen`                    |
| `EP_`   | Entry point empty (id = registry entry point id)                             | `EP_from-reception`                   |
| `EX_`   | Exit trigger empty (id = registry exit id)                                   | `EX_door-reception`                   |
| `COLL_` | Collision mesh                                                               | `COLL_Walls`                          |
| `MAT_`  | Material `MAT_<Surface>_<Variant>`                                           | `MAT_Wood_Oak`, `MAT_Screen_Emissive` |
| `T_`    | Texture image `T_<Asset>_<Map>`                                              | `T_ReceptionDesk_BaseColor`           |
| `ARM_`  | Armature                                                                     | `ARM_Salesperson`                     |
| `ACT_`  | Action (animation) — suffix must be a `CHARACTER_ANIMATION_IDS` value        | `ACT_greeting`                        |
| `LGT_`  | Light                                                                        | `LGT_Bake_Window_01`                  |
| `CAM_`  | Camera (authoring only, not exported)                                        | `CAM_Preview`                         |

Names use ASCII only (no Cyrillic/Uzbek characters) to keep glTF node names stable across tools.

## 7. Custom properties (exported as glTF `extras`)

Verified by the diagnostic: object custom properties appear in glTF `extras`.

| Property      | On                  | Meaning                                                       |
| ------------- | ------------------- | ------------------------------------------------------------- |
| `itla_id`     | `IO_`, `EP_`, `EX_` | Registry id (must match name suffix)                          |
| `itla_kind`   | `IO_`               | One of `INTERACTIVE_OBJECT_KINDS` (`video-screen`, `door`, …) |
| `itla_target` | `EX_`               | Target scene id                                               |
| `itla_lod`    | meshes              | `0`, `1`, `2`                                                 |

## 8. Lighting conventions

- Interiors: baked lightmaps (Cycles) into UV1, exported as a separate texture applied at runtime (three.js `lightMap`),
  plus a neutral environment map for reflections. Optional single dynamic key light for the character (reception).
- Exterior: dynamic sun + sky environment; shadows from one shadow-casting light only.
- Light intensities authored in physical units; exporter lighting mode "Standard" (physically based).
- Bake lights live in `COL_Lighting_Bake` and are never exported.

## 9. Export boundaries

- Only `COL_Export` is exported. One GLB per room. The character and shared props are separate GLBs, instanced at
  runtime — never baked into room files.
- Lesson videos, project images and course text are **not** in GLBs; screens are material slots filled at runtime.
