# blender/scripts

Versioned Blender Python (bpy) automation, executed headless:

```
blender --background --factory-startup --python-exit-code 2 --python <script.py> -- <args>
```

| Script                              | Purpose                                                                                | Status                    |
| ----------------------------------- | -------------------------------------------------------------------------------------- | ------------------------- |
| `diagnostics/blender_diagnostic.py` | Verifies version, glTF exporter, units, naming, extras, axis conversion, GLB structure | **implemented, verified** |
| `lib/`                              | Shared helpers (naming validation, export presets)                                     | Phase 02                  |
| `validate_scene.py`                 | Pre-export scene validation against BLENDER_SCENE_STANDARDS                            | Phase 02                  |
| `export_scene.py`                   | Deterministic GLB export with project presets                                          | Phase 02                  |

Rules: scripts never save over a source `.blend` unless explicitly asked via an argument; all output paths are arguments.
