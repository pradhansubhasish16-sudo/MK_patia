"""
Reusable Blender 5.x script to clean, normalize, audit, and export a rigged fighter GLB.

Can be executed either:
1. Directly inside Blender / Blender MCP:
       import importlib.util
       ...
       clean_fighter(input_glb, output_glb, report_json)
2. From the command line:
       blender --background --python scripts/blender/clean_fighter.py -- \
           --input _raw_assets/sidhant/sidhant_raw.glb \
           --output public/assets/fighters/sidhant/model.glb \
           --report public/assets/fighters/sidhant/rig_report.json
"""

from __future__ import annotations

import argparse
import json
import math
import os
import struct
import sys
from typing import Any

import bpy
import mathutils


def clear_scene() -> None:
    """Clear all objects, data blocks, and orphan data without resetting Blender preferences."""
    if bpy.context.active_object and bpy.context.active_object.mode != "OBJECT":
        bpy.ops.object.mode_set(mode="OBJECT")

    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)

    collections_to_clear = (
        bpy.data.meshes,
        bpy.data.armatures,
        bpy.data.actions,
        bpy.data.materials,
        bpy.data.images,
        bpy.data.textures,
        bpy.data.cameras,
        bpy.data.lights,
        bpy.data.node_groups,
    )
    for datablock_col in collections_to_clear:
        for item in list(datablock_col):
            datablock_col.remove(item)

    # Remove non-root collections (such as leftover glTF_not_exported)
    scene_col = bpy.context.scene.collection
    for col in list(bpy.data.collections):
        if col != scene_col and col.users == 0:
            bpy.data.collections.remove(col)

    bpy.data.orphans_purge(do_local_ids=True, do_linked_ids=True, do_recursive=True)


def _is_not_exported(obj: bpy.types.Object) -> bool:
    """Return True if object belongs to glTF_not_exported or is only a bone custom shape."""
    for col in obj.users_collection:
        if col.name == "glTF_not_exported":
            return True
    return False


def _find_primary_armature() -> bpy.types.Object:
    armatures = [obj for obj in bpy.data.objects if obj.type == "ARMATURE" and not _is_not_exported(obj)]
    if not armatures:
        raise RuntimeError("No Armature found after importing GLB.")
    armatures.sort(key=lambda a: len(a.data.bones), reverse=True)
    return armatures[0]


def _find_fighter_meshes(armature: bpy.types.Object) -> list[bpy.types.Object]:
    meshes = []
    for obj in bpy.data.objects:
        if obj.type != "MESH" or _is_not_exported(obj):
            continue
        is_child = obj.parent == armature
        has_arm_mod = any(m.type == "ARMATURE" and m.object == armature for m in obj.modifiers)
        if is_child or has_arm_mod:
            meshes.append(obj)
    if not meshes:
        meshes = [obj for obj in bpy.data.objects if obj.type == "MESH" and not _is_not_exported(obj)]
    if not meshes:
        raise RuntimeError("No fighter Mesh objects found after importing GLB.")
    return meshes


def _measure_rest_bounds(armature: bpy.types.Object, meshes: list[bpy.types.Object]) -> dict[str, Any]:
    """Measure world-space bounding box across all fighter meshes in REST pose."""
    orig_pos = armature.data.pose_position
    armature.data.pose_position = "REST"
    bpy.context.view_layer.update()

    try:
        depsgraph = bpy.context.evaluated_depsgraph_get()
        all_verts: list[mathutils.Vector] = []
        for mesh_obj in meshes:
            eval_obj = mesh_obj.evaluated_get(depsgraph)
            temp_mesh = eval_obj.to_mesh()
            mat = mesh_obj.matrix_world
            all_verts.extend(mat @ v.co for v in temp_mesh.vertices)
            eval_obj.to_mesh_clear()

        if not all_verts:
            raise RuntimeError("Fighter meshes contain 0 vertices.")

        xs = [v.x for v in all_verts]
        ys = [v.y for v in all_verts]
        zs = [v.z for v in all_verts]
        min_x, max_x = min(xs), max(xs)
        min_y, max_y = min(ys), max(ys)
        min_z, max_z = min(zs), max(zs)

        return {
            "min": [min_x, min_y, min_z],
            "max": [max_x, max_y, max_z],
            "dimensions": [max_x - min_x, max_y - min_y, max_z - min_z],
            "center_xy": [(min_x + max_x) * 0.5, (min_y + max_y) * 0.5],
        }
    finally:
        armature.data.pose_position = orig_pos
        bpy.context.view_layer.update()


def _detect_forward_xy(armature: bpy.types.Object) -> mathutils.Vector | None:
    """Estimate character forward direction in world XY space from rest-pose bones."""
    mat = armature.matrix_world
    bones = armature.data.bones

    def _find_bone(*candidates: str) -> bpy.types.Bone | None:
        lower_map = {b.name.lower(): b for b in bones}
        for cand in candidates:
            if cand.lower() in lower_map:
                return lower_map[cand.lower()]
        for cand in candidates:
            for bname, bone in lower_map.items():
                if bname.endswith(cand.lower()):
                    return bone
        return None

    head = _find_bone("mixamorig:Head", "mixamorigHead", "Head")
    headfront = _find_bone("headfront", "HeadFront")
    if head and headfront:
        v = (mat @ headfront.head_local) - (mat @ head.head_local)
        v.z = 0.0
        if v.length > 1e-4:
            return v.normalized()

    l_toe = _find_bone("mixamorig:LeftToeBase", "mixamorigLeftToeBase", "LeftToeBase")
    l_foot = _find_bone("mixamorig:LeftFoot", "mixamorigLeftFoot", "LeftFoot")
    r_toe = _find_bone("mixamorig:RightToeBase", "mixamorigRightToeBase", "RightToeBase")
    r_foot = _find_bone("mixamorig:RightFoot", "mixamorigRightFoot", "RightFoot")
    toe_dir = mathutils.Vector((0.0, 0.0, 0.0))
    if l_toe and l_foot:
        toe_dir += (mat @ l_toe.head_local) - (mat @ l_foot.head_local)
    if r_toe and r_foot:
        toe_dir += (mat @ r_toe.head_local) - (mat @ r_foot.head_local)
    toe_dir.z = 0.0
    if toe_dir.length > 1e-4:
        return toe_dir.normalized()

    l_sh = _find_bone("mixamorig:LeftShoulder", "mixamorigLeftShoulder", "LeftShoulder", "LeftArm")
    r_sh = _find_bone("mixamorig:RightShoulder", "mixamorigRightShoulder", "RightShoulder", "RightArm")
    if l_sh and r_sh:
        lr = (mat @ l_sh.head_local) - (mat @ r_sh.head_local)
        lr.z = 0.0
        if lr.length > 1e-4:
            fwd = lr.cross(mathutils.Vector((0.0, 0.0, 1.0)))
            if fwd.length > 1e-4:
                return fwd.normalized()

    return None


def _rotate_armature_z(armature: bpy.types.Object, angle_rad: float) -> None:
    """Apply a world Z-axis rotation to the Armature object without touching bone keyframes."""
    rot_z = mathutils.Matrix.Rotation(angle_rad, 3, "Z")
    if armature.rotation_mode == "QUATERNION":
        armature.rotation_quaternion = rot_z.to_quaternion() @ armature.rotation_quaternion
    else:
        euler = (rot_z @ armature.rotation_euler.to_matrix()).to_euler(armature.rotation_mode)
        armature.rotation_euler = euler
    bpy.context.view_layer.update()


def normalize_armature(
    armature: bpy.types.Object,
    meshes: list[bpy.types.Object],
    target_height: float = 1.80,
) -> dict[str, Any]:
    """Orient character to -Y, scale height to target_height, ground lowest vertex at Z=0, center X/Y."""
    orig_pos = armature.data.pose_position
    armature.data.pose_position = "REST"
    bpy.context.view_layer.update()

    try:
        # 1. Facing normalization (-Y in Blender -> +Z in glTF Y-up)
        fwd = _detect_forward_xy(armature)
        yaw_applied_deg = 0.0
        if fwd is not None:
            # Angle to rotate (fwd.x, fwd.y) onto (0, -1)
            yaw = math.atan2(-fwd.x, -fwd.y)
            if abs(yaw) > math.radians(1.0):
                _rotate_armature_z(armature, yaw)
                yaw_applied_deg = math.degrees(yaw)

        # 2. Uniform scale so Z height == target_height
        bounds = _measure_rest_bounds(armature, meshes)
        current_height = bounds["dimensions"][2]
        if current_height <= 1e-6:
            raise RuntimeError(f"Invalid mesh height: {current_height}")

        scale_factor = target_height / current_height
        if abs(scale_factor - 1.0) > 1e-5:
            armature.scale = armature.scale * scale_factor
            bpy.context.view_layer.update()
            bounds = _measure_rest_bounds(armature, meshes)

        # 3. Shift Armature so lowest foot vertex sits at Z=0.0 and X/Y center is (0, 0)
        dx = -bounds["center_xy"][0]
        dy = -bounds["center_xy"][1]
        dz = -bounds["min"][2]
        if max(abs(dx), abs(dy), abs(dz)) > 1e-5:
            armature.location.x += dx
            armature.location.y += dy
            armature.location.z += dz
            bpy.context.view_layer.update()
            bounds = _measure_rest_bounds(armature, meshes)

        return {
            "yaw_applied_deg": round(yaw_applied_deg, 4),
            "scale_factor_applied": round(scale_factor, 6),
            "final_bounds": bounds,
        }
    finally:
        armature.data.pose_position = orig_pos
        bpy.context.view_layer.update()


def audit_and_preserve_actions(armature: bpy.types.Object) -> list[str]:
    """Ensure every imported Action is preserved with fake_user and valid NLA/action linkage."""
    if not armature.animation_data:
        armature.animation_data_create()

    existing_nla_actions = {
        strip.action
        for track in armature.animation_data.nla_tracks
        for strip in track.strips
        if strip.action is not None
    }

    preserved_names: list[str] = []
    for act in bpy.data.actions:
        act.use_fake_user = True
        preserved_names.append(act.name)

        # Ensure every action also exists as an NLA strip so NLA_TRACKS fallback works if ever needed
        if act not in existing_nla_actions:
            track = armature.animation_data.nla_tracks.new()
            track.name = act.name
            track.mute = True
            start_frame = int(round(act.frame_range[0]))
            strip = track.strips.new(act.name, start_frame, act)
            strip.name = act.name
            if hasattr(act, "slots") and act.slots:
                try:
                    strip.action_slot = act.slots[0]
                except Exception:
                    pass

    return preserved_names


def downscale_textures_and_audit_materials(max_tex_size: int = 1024) -> dict[str, Any]:
    """Downscale any image larger than max_tex_size without modifying UVs, keeping Principled BSDF."""
    image_report = []
    for img in bpy.data.images:
        if img.source in {"VIEWER", "GENERATED"} and img.size[0] == 0:
            continue
        w, h = img.size[0], img.size[1]
        if w == 0 or h == 0:
            continue

        orig_size = [w, h]
        orig_colorspace = img.colorspace_settings.name
        resized = False

        if w > max_tex_size or h > max_tex_size:
            scale = max_tex_size / max(w, h)
            new_w = max(1, int(round(w * scale)))
            new_h = max(1, int(round(h * scale)))
            img.scale(new_w, new_h)
            img.pack()
            img.colorspace_settings.name = orig_colorspace
            resized = True

        image_report.append({
            "name": img.name,
            "original_size": orig_size,
            "final_size": [img.size[0], img.size[1]],
            "resized": resized,
            "colorspace": img.colorspace_settings.name,
        })

    mat_report = []
    for mat in bpy.data.materials:
        has_principled = bool(
            mat.use_nodes
            and mat.node_tree
            and any(n.type == "BSDF_PRINCIPLED" for n in mat.node_tree.nodes)
        )
        mat_report.append({"name": mat.name, "principled_bsdf": has_principled})

    return {"images": image_report, "materials": mat_report}


def parse_glb_json(glb_path: str) -> dict[str, Any]:
    """Read and parse the JSON chunk from a binary .glb file."""
    with open(glb_path, "rb") as f:
        magic, version, _length = struct.unpack("<III", f.read(12))
        if magic != 0x46546C67 or version != 2:
            raise RuntimeError(f"Invalid GLB header in {glb_path}")
        chunk_len, chunk_type = struct.unpack("<II", f.read(8))
        if chunk_type != 0x4E4F534A:  # 'JSON'
            raise RuntimeError(f"First GLB chunk is not JSON in {glb_path}")
        json_bytes = f.read(chunk_len)
    return json.loads(json_bytes.decode("utf-8"))


def _export_glb(output_glb: str, anim_mode: str) -> None:
    os.makedirs(os.path.dirname(os.path.abspath(output_glb)), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=output_glb,
        export_format="GLB",
        export_yup=True,
        export_animations=True,
        export_animation_mode=anim_mode,
        export_draco_mesh_compression_enable=False,
    )


def clean_fighter(
    input_glb: str,
    output_glb: str,
    report_json: str | None = None,
    target_height: float = 1.80,
    max_tex_size: int = 1024,
) -> dict[str, Any]:
    """Run the full fighter cleanup, normalization, audit, and GLB export pipeline."""
    clear_scene()
    bpy.ops.import_scene.gltf(filepath=input_glb)

    armature = _find_primary_armature()
    meshes = _find_fighter_meshes(armature)

    norm_info = normalize_armature(armature, meshes, target_height=target_height)
    imported_actions = audit_and_preserve_actions(armature)
    tex_mat_info = downscale_textures_and_audit_materials(max_tex_size=max_tex_size)

    # Export with ACTIONS first, verify all clips are written; fallback to NLA_TRACKS if any missed
    anim_mode_used = "ACTIONS"
    _export_glb(output_glb, anim_mode_used)
    glb_json = parse_glb_json(output_glb)
    exported_clips = [anim.get("name", "") for anim in glb_json.get("animations", [])]

    missing_clips = [name for name in imported_actions if name not in exported_clips]
    if missing_clips:
        print(f"[clean_fighter] ACTIONS mode missed {missing_clips}; retrying with NLA_TRACKS...")
        anim_mode_used = "NLA_TRACKS"
        _export_glb(output_glb, anim_mode_used)
        glb_json = parse_glb_json(output_glb)
        exported_clips = [anim.get("name", "") for anim in glb_json.get("animations", [])]

    # Compute mesh triangle count & bone info
    tri_count = sum(
        sum(max(0, len(poly.vertices) - 2) for poly in mesh_obj.data.polygons)
        for mesh_obj in meshes
    )
    root_bones = [b.name for b in armature.data.bones if b.parent is None]
    root_bone_name = root_bones[0] if len(root_bones) == 1 else ", ".join(root_bones)

    file_size_kb = round(os.path.getsize(output_glb) / 1024.0, 2)
    final_bounds = norm_info["final_bounds"]

    report: dict[str, Any] = {
        "source_file": input_glb,
        "output_file": output_glb,
        "triangle_count": tri_count,
        "file_size_kb": file_size_kb,
        "bounding_box": {
            "blender_z_up": {
                "min": [round(v, 5) for v in final_bounds["min"]],
                "max": [round(v, 5) for v in final_bounds["max"]],
                "dimensions": [round(v, 5) for v in final_bounds["dimensions"]],
            },
            "gltf_y_up_dimensions_m": {
                "width_x": round(final_bounds["dimensions"][0], 5),
                "height_y": round(final_bounds["dimensions"][2], 5),
                "depth_z": round(final_bounds["dimensions"][1], 5),
            },
        },
        "bone_count": len(armature.data.bones),
        "root_bone_name": root_bone_name,
        "animation_mode_used": anim_mode_used,
        "animation_clip_count": len(exported_clips),
        "animation_clips": exported_clips,
        "normalization": {
            "yaw_applied_deg": norm_info["yaw_applied_deg"],
            "scale_factor_applied": norm_info["scale_factor_applied"],
        },
        "exported_meshes": [m.name for m in meshes],
        "textures": tex_mat_info["images"],
        "materials": tex_mat_info["materials"],
    }

    if report_json:
        os.makedirs(os.path.dirname(os.path.abspath(report_json)), exist_ok=True)
        with open(report_json, "w", encoding="utf-8") as f:
            json.dump(report, f, indent=2)

    return report


def _parse_cli_args() -> argparse.Namespace:
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []
    parser = argparse.ArgumentParser(description="Clean and normalize a rigged fighter GLB in Blender.")
    parser.add_argument("--input", required=True, help="Path to source .glb file")
    parser.add_argument("--output", required=True, help="Path to destination cleaned .glb file")
    parser.add_argument("--report", default=None, help="Optional path to output rig_report.json")
    parser.add_argument("--height", type=float, default=1.80, help="Target character height in meters")
    parser.add_argument("--max-tex-size", type=int, default=1024, help="Max texture dimension")
    return parser.parse_args(argv)


if __name__ == "__main__":
    args = _parse_cli_args()
    res = clean_fighter(
        input_glb=args.input,
        output_glb=args.output,
        report_json=args.report,
        target_height=args.height,
        max_tex_size=args.max_tex_size,
    )
    print(json.dumps(res, indent=2))
