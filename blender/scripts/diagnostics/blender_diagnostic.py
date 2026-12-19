"""
IT LIVE ACADEMY 3D — Blender pipeline diagnostic.

Run headless (never from a production .blend):

    blender --background --factory-startup --python-exit-code 2 \
        --python blender/scripts/diagnostics/blender_diagnostic.py -- --output-dir blender/exports/_diagnostics

What it verifies (each check is recorded in diagnostic-report.json):
  1. Blender version is the pipeline baseline (4.5 LTS) or newer 4.x/5.x.
  2. The bundled glTF 2.0 exporter is available.
  3. Scene unit conventions can be applied (metric, scale 1.0, metres).
  4. Naming conventions (COL_/GEO_/MAT_/IO_) survive export.
  5. Custom properties on interactive objects are exported as glTF `extras` (needed for scene metadata).
  6. Z-up (Blender) → Y-up (glTF) axis conversion behaves as documented.
  7. The produced GLB is structurally valid (header, chunk layout, JSON, asset.version 2.0).

The script builds a throw-away scene in memory. It never opens, modifies or saves any project .blend file.
"""

from __future__ import annotations

import argparse
import json
import os
import struct
import sys
import time
from typing import Any

import bpy  # type: ignore[import-not-found]  # provided by Blender
import addon_utils  # type: ignore[import-not-found]

BASELINE = (4, 5, 0)
GLB_MAGIC = 0x46546C67  # b"glTF"
CHUNK_JSON = 0x4E4F534A
CHUNK_BIN = 0x004E4942


class Report:
    def __init__(self) -> None:
        self.checks: list[dict[str, Any]] = []
        self.info: dict[str, Any] = {}

    def check(self, name: str, ok: bool, detail: str = "") -> bool:
        self.checks.append({"name": name, "passed": bool(ok), "detail": detail})
        print(f"[{'PASS' if ok else 'FAIL'}] {name}" + (f" — {detail}" if detail else ""))
        return ok

    @property
    def passed(self) -> bool:
        return all(c["passed"] for c in self.checks)


def parse_args() -> argparse.Namespace:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser(description="Blender pipeline diagnostic")
    parser.add_argument("--output-dir", required=True, help="Directory for the test GLB and the JSON report")
    return parser.parse_args(argv)


def build_test_scene(report: Report) -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene

    # Unit conventions (docs/BLENDER_SCENE_STANDARDS.md §3)
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0
    scene.unit_settings.length_unit = "METERS"
    report.check(
        "scene units are metric, scale 1.0, metres",
        scene.unit_settings.system == "METRIC"
        and abs(scene.unit_settings.scale_length - 1.0) < 1e-9
        and scene.unit_settings.length_unit == "METERS",
    )

    collection = bpy.data.collections.new("COL_Diagnostic")
    scene.collection.children.link(collection)

    # 1 m cube resting on the floor: Blender location z = 0.5 (Z-up)
    mesh = bpy.data.meshes.new("GEO_DiagCube")
    half = 0.5
    verts = [(x, y, z) for x in (-half, half) for y in (-half, half) for z in (-half, half)]
    faces = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    cube = bpy.data.objects.new("GEO_DiagCube", mesh)
    cube.location = (0.0, 0.0, 0.5)
    collection.objects.link(cube)

    material = bpy.data.materials.new("MAT_Diag_Base")
    material.use_nodes = True
    bsdf = material.node_tree.nodes.get("Principled BSDF")
    if bsdf is not None:
        bsdf.inputs["Base Color"].default_value = (0.15, 0.39, 0.92, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.6
    mesh.materials.append(material)

    # Interactive object marker with metadata, exported as glTF extras
    marker = bpy.data.objects.new("IO_diag-point", None)
    marker.empty_display_type = "SPHERE"
    marker.location = (2.0, -1.0, 1.0)
    marker["itla_kind"] = "info-point"
    marker["itla_id"] = "diag-point"
    collection.objects.link(marker)

    report.info["scene_objects"] = sorted(o.name for o in scene.objects)


def export_glb(path: str, report: Report) -> bool:
    if not hasattr(bpy.ops.export_scene, "gltf"):
        return report.check("glTF exporter operator available", False, "bpy.ops.export_scene.gltf missing")

    started = time.perf_counter()
    result = bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_extras=True,
        export_cameras=False,
        export_lights=False,
    )
    elapsed_ms = round((time.perf_counter() - started) * 1000)
    ok = "FINISHED" in result and os.path.isfile(path)
    report.info["export_ms"] = elapsed_ms
    return report.check("GLB export finished", ok, f"{path} ({elapsed_ms} ms)")


def read_glb(path: str) -> tuple[dict[str, Any] | None, str]:
    with open(path, "rb") as fh:
        data = fh.read()
    if len(data) < 20:
        return None, "file shorter than GLB header"
    magic, version, length = struct.unpack_from("<III", data, 0)
    if magic != GLB_MAGIC:
        return None, f"bad magic 0x{magic:08x}"
    if version != 2:
        return None, f"unsupported GLB container version {version}"
    if length != len(data):
        return None, f"header length {length} != file size {len(data)}"
    chunk_len, chunk_type = struct.unpack_from("<II", data, 12)
    if chunk_type != CHUNK_JSON:
        return None, "first chunk is not JSON"
    doc = json.loads(data[20 : 20 + chunk_len].decode("utf-8"))
    offset = 20 + chunk_len
    if offset < len(data):
        bin_len, bin_type = struct.unpack_from("<II", data, offset)
        if bin_type != CHUNK_BIN:
            return None, "second chunk is not BIN"
        if offset + 8 + bin_len != len(data):
            return None, "BIN chunk length mismatch"
    return doc, f"{len(data)} bytes"


def validate_glb(path: str, report: Report) -> None:
    doc, detail = read_glb(path)
    if not report.check("GLB container structure is valid", doc is not None, detail) or doc is None:
        return
    report.info["glb_bytes"] = os.path.getsize(path)

    asset = doc.get("asset", {})
    report.check("asset.version is 2.0", asset.get("version") == "2.0", f"generator: {asset.get('generator')}")
    report.info["gltf_generator"] = asset.get("generator")

    nodes = {n.get("name"): n for n in doc.get("nodes", [])}
    report.check("naming convention preserved (GEO_/IO_)", {"GEO_DiagCube", "IO_diag-point"} <= set(nodes))

    materials = [m.get("name") for m in doc.get("materials", [])]
    report.check("material name preserved (MAT_)", "MAT_Diag_Base" in materials, ", ".join(map(str, materials)))

    extras = nodes.get("IO_diag-point", {}).get("extras", {})
    report.check(
        "custom properties exported as glTF extras",
        extras.get("itla_kind") == "info-point" and extras.get("itla_id") == "diag-point",
        json.dumps(extras),
    )

    cube_t = nodes.get("GEO_DiagCube", {}).get("translation", [0, 0, 0])
    report.check(
        "Z-up → Y-up conversion (Blender z=0.5 → glTF y=0.5)",
        len(cube_t) == 3 and abs(cube_t[1] - 0.5) < 1e-6 and abs(cube_t[2]) < 1e-6,
        f"translation={cube_t}",
    )
    marker_t = nodes.get("IO_diag-point", {}).get("translation", [0, 0, 0])
    # Blender (x=2, y=-1, z=1) → glTF (x=2, y=1, z=1): glTF z = -Blender y
    report.check(
        "Blender -Y maps to glTF +Z",
        len(marker_t) == 3 and abs(marker_t[0] - 2) < 1e-6 and abs(marker_t[1] - 1) < 1e-6 and abs(marker_t[2] - 1) < 1e-6,
        f"translation={marker_t}",
    )


def main() -> int:
    args = parse_args()
    out_dir = os.path.abspath(args.output_dir)
    os.makedirs(out_dir, exist_ok=True)
    report = Report()

    version = tuple(bpy.app.version)
    report.info.update(
        {
            "blender_version": bpy.app.version_string,
            "python_version": sys.version.split()[0],
            "blender_binary": bpy.app.binary_path,
            "background": bpy.app.background,
        }
    )
    report.check("Blender version meets 4.5 LTS baseline", version >= BASELINE, bpy.app.version_string)

    gltf_mod = next((m for m in addon_utils.modules() if m.__name__ == "io_scene_gltf2"), None)
    gltf_version = ".".join(map(str, gltf_mod.bl_info.get("version", ()))) if gltf_mod else None
    report.info["gltf_addon_version"] = gltf_version
    report.check("glTF 2.0 add-on (io_scene_gltf2) present", gltf_mod is not None, f"version {gltf_version}")

    build_test_scene(report)
    glb_path = os.path.join(out_dir, "diagnostic-cube.glb")
    if export_glb(glb_path, report):
        validate_glb(glb_path, report)
        report.info["glb_path"] = glb_path

    report_path = os.path.join(out_dir, "diagnostic-report.json")
    with open(report_path, "w", encoding="utf-8") as fh:
        json.dump({"passed": report.passed, "info": report.info, "checks": report.checks}, fh, indent=2)
    print(f"Report written to {report_path}")
    print("DIAGNOSTIC RESULT:", "PASSED" if report.passed else "FAILED")
    return 0 if report.passed else 1


if __name__ == "__main__":
    code = main()
    if code != 0:
        raise SystemExit(code)
