# GLB Export Standards

## 1. Exporter settings (io_scene_gltf2 4.5)

Verified by `blender_diagnostic.py`: GLB format, Y-up, extras, naming, axis conversion.

| Setting                                | Value                                                                        | Why                                                                    |
| -------------------------------------- | ---------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Format                                 | `GLB`                                                                        | Single binary file, one request                                        |
| Include                                | Collection `COL_Export` only (`use_active_collection` / collection exporter) | Export boundary                                                        |
| `export_yup`                           | `True`                                                                       | glTF convention                                                        |
| `export_apply`                         | `True`                                                                       | Applies modifiers                                                      |
| `export_extras`                        | `True`                                                                       | Custom properties → `extras` (ids, kinds)                              |
| `export_cameras`, `export_lights`      | `False` (rooms)                                                              | Cameras/lights are runtime-defined                                     |
| `export_texcoords`, `export_normals`   | `True`                                                                       | —                                                                      |
| `export_tangents`                      | `False`                                                                      | three.js derives tangents; saves size                                  |
| `export_materials`                     | `EXPORT`                                                                     | —                                                                      |
| `export_image_format`                  | `AUTO` (PNG/JPEG); converted to KTX2 later                                   | KTX2 conversion is a separate, reproducible step                       |
| `export_draco_mesh_compression_enable` | `False`                                                                      | Compression is applied by gltf-transform (Meshopt) — one place to tune |
| `export_animations`                    | characters: `True`, `export_animation_mode = 'ACTIONS'`; rooms: `False`      | One glTF animation per action                                          |
| `export_morph`, `export_morph_normal`  | characters: `True` / `False`                                                 | Morph normals cost memory                                              |
| `export_skins`                         | characters: `True`, `export_all_influences = False`                          | Max 4 influences                                                       |

## 2. Export units

| Export                                    | Output path (relative to asset root) |
| ----------------------------------------- | ------------------------------------ |
| Academy module                            | `rooms/<module>.glb`                 |
| Character                                 | `character/salesperson.glb`          |
| Shared prop sets (if reused across rooms) | `props/<set-id>.glb`                 |
| Environment maps                          | `env/<id>.hdr` / `.ktx2` (not GLB)   |

## 3. Post-export optimization (Phase 02, `scripts/optimize-glb.mjs`)

```
raw GLB (blender/exports)
  → gltf-transform: dedup → prune → weld → (simplify for mobile) → instance
  → textures: resize to tier max → KTX2 (UASTC normals, ETC1S others)
  → geometry: Meshopt compression (EXT_meshopt_compression) + quantization
  → output: <name>.desktop.glb, <name>.mobile.glb
  → glTF-Validator (0 errors) → budget check against @itla/scene-config → content hash → upload
```

Meshopt is preferred over Draco: faster decode, also compresses animation/morph data, smaller decoder (ADR-005).
Runtime needs `MeshoptDecoder` and `KTX2Loader` (with Basis transcoder hosted by us, not a third-party CDN).

## 4. Validation checklist (automated where marked)

- [auto] glTF-Validator: 0 errors (`pnpm validate:glb`).
- [auto, Phase 02] Every `EP_`/`EX_`/`IO_` id declared in the registry exists in the GLB with matching `extras`.
- [auto, Phase 02] Triangles / draw calls / texture memory ≤ tier budget (validator `info` + gltf-transform inspect).
- [auto, Phase 02] Node names follow BLENDER_SCENE_STANDARDS §6; no non-ASCII names.
- [manual] Visual check in the web app on desktop and mobile reference devices.

## 5. Versioning & delivery

- Uploaded object key includes a content hash: `scenes/reception/reception.mobile.3f9a1c.glb` → immutable, cached for 1
  year at the CDN (`Cache-Control: public, max-age=31536000, immutable`).
- The API asset manifest maps logical key + tier → current hashed URL (`RoomAsset.isActive`), enabling instant rollback.
