# blender/scripts

Versioned Blender Python (bpy) automation, executed headless:

```
blender --background --factory-startup --python-exit-code 2 --python <script.py> -- <args>
```

| Script                                                                                                         | Purpose                                                                                                     | Status                    |
| -------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------- |
| `diagnostics/blender_diagnostic.py`                                                                            | Verifies version, glTF exporter, units, naming, extras, axis conversion, GLB structure                      | **implemented, verified** |
| `itla_lib/plan.py`                                                                                             | **Every dimension of the academy**, with evidence class                                                     | implemented               |
| `itla_lib/geo.py`, `logo.py`                                                                                   | Mesh builder with metric UVs; traced iTlive wordmark                                                        | implemented               |
| `analyze_references.py`                                                                                        | Camera calibration and heights from the photos (numpy only)                                                 | implemented               |
| `make_textures.py`, `make_branding.py`                                                                         | Generate tileable PBR textures and signs                                                                    | implemented               |
| `setup_materials.py`, `create_architecture.py`, `create_furniture.py`, `setup_lighting.py`, `setup_cameras.py` | Scene parts, called by the builder                                                                          | implemented               |
| `build_academy.py`                                                                                             | Builds and saves `academy/academy_master.blend`                                                             | implemented               |
| `render_academy.py`                                                                                            | Cycles renders; `--match` repeats the photo viewpoints                                                      | implemented               |
| `export_glb.py`                                                                                                | GLB modules, combined file, single assets, manifest                                                         | implemented               |
| `build_receptionist.py`                                                                                        | Builds the receptionist with rig, shape keys and clips (needs MPFB, see docs/BLENDER_CHARACTER_PIPELINE.md) | implemented               |
| `validate_scene.py`                                                                                            | Checks the scene, re-imports and measures every GLB                                                         | implemented               |

Run them through `pnpm academy:3d [textures|build|export|validate|render|match]` (default: build, export, validate).

Rules: scripts never save over a source `.blend` unless explicitly asked via an argument (`academy_master.blend` is a build
product, not a source); all output paths are arguments.
