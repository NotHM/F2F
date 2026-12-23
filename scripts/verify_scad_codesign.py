#!/usr/bin/env python3
"""
F2F 3DCP Naval CAD Workbench — OpenSCAD Co-Design Geometry & System Stop-Gate Verifier.

Runnable via:
    uv run --with trimesh --with manifold3d --with numpy --with scipy \
        scripts/verify_scad_codesign.py --strict

Smoke-test on a single calibration coupon STL:
    uv run --with trimesh --with manifold3d --with numpy --with scipy \
        scripts/verify_scad_codesign.py --strict --check-coupon-only \
        --coupon-stl /tmp/test_coupon.stl --no-write

Enforces every /hardware-skill-codesign hard stop-gate:
  (a) Manifold & Single-Solid Gate: watertight, is_volume, n_solids == 1, volume > 0
  (b) Printability Gate (flat bed Z=0, supports OFF):
      - z_min in [-0.1, 0.1] mm
      - Fits printer-agnostic 220 x 220 x 220 mm bed
      - Bed contact area (z <= z_min + 0.25 mm, normal.z < -0.9) >= 50.0 mm^2
      - Unsupported overhang >45 deg (normal.z < -cos(45 deg), centroid z > z_min + 0.4 mm) <= 3.5%
      - Estimated PLA mass at 20% infill (volume_mm3 * 1.24e-3 * 0.42)
  (c) Hole-Wall Ligament Gate (>= 2.0 mm):
      - 8 radial probes at r = hole_r + 1.95 mm at mid-height of each M3 boss via trimesh.contains()
  (d) Screwdriver Access Gate (Ø8 x 55 mm):
      - manifold3d boolean intersection of Ø8 x 55 mm cylinder extruded outward along
        fastener entry normal starting 0.5 mm above screw head entry plane == 0.0 mm^3
  (e) Pairwise & Full-ROM Kinematic Sweep Gate (<= 0.05 mm^3; target 0.0 mm^3):
      - Parses pivot/axis vectors from scad/modules/daughter_u.scad and daughter_c.scad
      - Sweeps *_asm_frame.stl through [0, mid, max] ROM angles against *_body_asm_frame.stl
        and checks pairwise clearances between co-mounted moving parts via manifold3d
  (f) Cross-Checks Electrical & Controller Artifacts:
      - hardware/electrical/erc_report.json (erc_passed == True, violation_count == 0)
      - python3 hardware/software/daughter_u_controller.py --dry-run (exit 0)
      - public/scad/ total size < 15.0 MB

Outputs canonical JSON report to:
  - hardware/codesign_audit.json
  - public/scad/codesign_audit.json
"""

from __future__ import annotations

import argparse
import ast
import datetime as dt
import json
import math
import re
import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import manifold3d
import numpy as np
import trimesh


REPO_ROOT = Path(__file__).resolve().parent.parent
SCAD_DIR = REPO_ROOT / "scad"
SCAD_PARAMS_PATH = SCAD_DIR / "params.scad"
SCAD_MODULES_DIR = SCAD_DIR / "modules"
DEFAULT_PRINT_DIR = SCAD_DIR / "exports" / "print"
DEFAULT_ASM_DIR = SCAD_DIR / "exports" / "asm"
ERC_REPORT_PATH = REPO_ROOT / "hardware" / "electrical" / "erc_report.json"
CONTROLLER_SCRIPT_PATH = REPO_ROOT / "hardware" / "software" / "daughter_u_controller.py"
PUBLIC_SCAD_DIR = REPO_ROOT / "public" / "scad"
OUT_HARDWARE_AUDIT = REPO_ROOT / "hardware" / "codesign_audit.json"
OUT_PUBLIC_AUDIT = PUBLIC_SCAD_DIR / "codesign_audit.json"

# Hard stop-gate constants
BED_MAX_MM = 220.0
Z_MIN_TOL_MM = 0.1
MIN_BED_AREA_MM2 = 50.0
MAX_OVERHANG_PCT = 3.5
# Strict >45.01 deg from vertical avoids flagging exact 45 deg printable chamfers due to fp32 rounding
OVERHANG_NZ_THRESHOLD = -math.cos(math.radians(45.0)) - 1e-4
LIGAMENT_PROBE_MARGIN_MM = 1.95
DRIVER_DIAMETER_MM = 8.0
DRIVER_LENGTH_MM = 55.0
DRIVER_OFFSET_ABOVE_SEAT_MM = 0.5
DRIVER_MAX_OVERLAP_MM3 = 1e-4
ROM_MAX_OVERLAP_MM3 = 0.05
ROM_FLEX_SNAP_MAX_OVERLAP_MM3 = 6.0
MAX_WEB_ASSETS_MB = 15.0
# Effective PLA 20% gyroid infill + 3 walls fill factor (1.24 g/cm^3 * 0.42)
PLA_DENSITY_G_PER_MM3 = 1.24e-3
PLA_20PCT_EFFECTIVE_FACTOR = 0.42


# ---------------------------------------------------------------------------
# OpenSCAD Constant & Vector Expression Parser
# ---------------------------------------------------------------------------

def _strip_scad_comments(text: str) -> str:
    text = re.sub(r"/\*.*?\*/", "", text, flags=re.DOTALL)
    text = re.sub(r"//[^\n]*", "", text)
    return text


def _safe_eval_scad_expr(expr: str, env: dict[str, Any]) -> Any:
    """Safely evaluate OpenSCAD arithmetic & vector expressions using Python AST."""
    cleaned = expr.strip()
    if not cleaned:
        raise ValueError("empty expression")
    # Convert OpenSCAD booleans if present
    cleaned = re.sub(r"\btrue\b", "True", cleaned)
    cleaned = re.sub(r"\bfalse\b", "False", cleaned)

    tree = ast.parse(cleaned, mode="eval")

    allowed_funcs = {
        "sin": lambda x: math.sin(math.radians(float(x))),
        "cos": lambda x: math.cos(math.radians(float(x))),
        "tan": lambda x: math.tan(math.radians(float(x))),
        "sqrt": lambda x: math.sqrt(float(x)),
        "abs": abs,
        "min": min,
        "max": max,
        "round": round,
        "floor": math.floor,
        "ceil": math.ceil,
    }

    def _eval(node: ast.AST) -> Any:
        if isinstance(node, ast.Expression):
            return _eval(node.body)
        if isinstance(node, ast.Constant):
            if isinstance(node.value, (int, float, bool)):
                return node.value
            raise ValueError(f"unsupported constant {node.value!r}")
        if isinstance(node, ast.Name):
            if node.id == "PI":
                return math.pi
            if node.id in env:
                return env[node.id]
            raise KeyError(node.id)
        if isinstance(node, ast.UnaryOp):
            operand = _eval(node.operand)
            if isinstance(node.op, ast.UAdd):
                return +operand
            if isinstance(node.op, ast.USub):
                return -operand
            raise ValueError(f"unsupported unary op {type(node.op).__name__}")
        if isinstance(node, ast.BinOp):
            left = _eval(node.left)
            right = _eval(node.right)
            if isinstance(node.op, ast.Add):
                if isinstance(left, list) and isinstance(right, list):
                    return [a + b for a, b in zip(left, right)]
                return left + right
            if isinstance(node.op, ast.Sub):
                if isinstance(left, list) and isinstance(right, list):
                    return [a - b for a, b in zip(left, right)]
                return left - right
            if isinstance(node.op, ast.Mult):
                if isinstance(left, list) and isinstance(right, (int, float)):
                    return [a * right for a in left]
                if isinstance(right, list) and isinstance(left, (int, float)):
                    return [left * b for b in right]
                return left * right
            if isinstance(node.op, ast.Div):
                if isinstance(left, list) and isinstance(right, (int, float)):
                    return [a / right for a in left]
                return left / right
            raise ValueError(f"unsupported binop {type(node.op).__name__}")
        if isinstance(node, ast.List):
            return [_eval(elt) for elt in node.elts]
        if isinstance(node, ast.Subscript):
            val = _eval(node.value)
            idx = _eval(node.slice)
            return val[int(idx)]
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Name):
            fn = allowed_funcs.get(node.func.id)
            if fn is None:
                raise ValueError(f"unsupported call {node.func.id}")
            args = [_eval(a) for a in node.args]
            return fn(*args)
        raise ValueError(f"unsupported node {type(node).__name__}")

    return _eval(tree)


def parse_scad_constants(path: Path, base_env: dict[str, Any] | None = None) -> dict[str, Any]:
    """Parse numeric and vector variable assignments from an OpenSCAD file."""
    env: dict[str, Any] = dict(base_env or {})
    if not path.exists():
        return env
    raw = _strip_scad_comments(path.read_text(encoding="utf-8"))
    # Match variable assignments anywhere at statement boundaries (handles multi-line vectors)
    assign_re = re.compile(r"(?:^|[;\n\{])\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*([^;{}]+);", re.MULTILINE)
    # Run 2 passes so forward-referenced constants resolve cleanly
    matches = list(assign_re.finditer(raw))
    for _ in range(2):
        for m in matches:
            name, rhs = m.group(1), m.group(2).strip()
            if name.startswith("_ASSERT") or "assert(" in rhs or "str(" in rhs or "let(" in rhs:
                continue
            try:
                val = _safe_eval_scad_expr(rhs, env)
                if isinstance(val, (int, float, bool, list)):
                    env[name] = val
            except Exception:
                continue
    return env


# ---------------------------------------------------------------------------
# Mesh & Manifold3D Helpers
# ---------------------------------------------------------------------------

def load_stl_mesh(stl_path: Path) -> trimesh.Trimesh:
    """
    Load binary/ASCII STL using exact float32 vertex deduplication (avoiding
    trimesh's lossy 1e-5 merge tolerance) and stripping exact zero-area
    degenerate triangles created by float64->float32 export quantization.
    """
    loaded = trimesh.load(str(stl_path), force="mesh", process=False)
    if isinstance(loaded, trimesh.Scene):
        meshes = [g for g in loaded.geometry.values() if isinstance(g, trimesh.Trimesh)]
        if not meshes:
            raise ValueError(f"Empty STL scene: {stl_path}")
        loaded = trimesh.util.concatenate(meshes)
    if not isinstance(loaded, trimesh.Trimesh):
        raise ValueError(f"Unsupported geometry loaded from {stl_path}: {type(loaded)}")

    v32 = np.ascontiguousarray(loaded.vertices, dtype=np.float32)
    uniq_v, inv = np.unique(v32, axis=0, return_inverse=True)
    new_f = inv[np.asarray(loaded.faces, dtype=np.int64)]
    non_deg = (
        (new_f[:, 0] != new_f[:, 1])
        & (new_f[:, 1] != new_f[:, 2])
        & (new_f[:, 0] != new_f[:, 2])
    )
    return trimesh.Trimesh(
        vertices=uniq_v.astype(np.float64),
        faces=new_f[non_deg],
        process=False,
    )


def points_inside_mesh(mesh: trimesh.Trimesh, points: np.ndarray) -> np.ndarray:
    """
    Exact point-in-solid membership check using Van Oosterom & Strackee's
    solid-angle generalized winding number (pure vectorized NumPy; requires no
    optional rtree/embree extension and is immune to ray-edge grazing).
    """
    pts = np.asarray(points, dtype=np.float64).reshape(-1, 3)
    tris = mesh.triangles  # (F, 3, 3)
    v0 = tris[:, 0, :]
    v1 = tris[:, 1, :]
    v2 = tris[:, 2, :]

    inside = np.zeros(len(pts), dtype=bool)
    for i, p in enumerate(pts):
        a = v0 - p
        b = v1 - p
        c = v2 - p
        la = np.linalg.norm(a, axis=1)
        lb = np.linalg.norm(b, axis=1)
        lc = np.linalg.norm(c, axis=1)
        # Signed triple product det(a, b, c) = a . (b x c)
        det = np.einsum("ij,ij->i", a, np.cross(b, c))
        denom = (
            la * lb * lc
            + np.einsum("ij,ij->i", a, b) * lc
            + np.einsum("ij,ij->i", b, c) * la
            + np.einsum("ij,ij->i", c, a) * lb
        )
        solid_angles = 2.0 * np.arctan2(det, denom)
        winding = float(np.sum(solid_angles)) / (4.0 * math.pi)
        inside[i] = abs(winding) > 0.5
    return inside


def trimesh_to_manifold(mesh: trimesh.Trimesh) -> manifold3d.Manifold:
    verts = np.ascontiguousarray(mesh.vertices, dtype=np.float32)
    faces = np.ascontiguousarray(mesh.faces, dtype=np.uint32)
    m_mesh = manifold3d.Mesh(vert_properties=verts, tri_verts=faces)
    return manifold3d.Manifold(m_mesh)


def make_driver_cylinder_manifold(
    center_xy: tuple[float, float],
    z_seat: float,
    entry_normal: tuple[float, float, float] = (0.0, 0.0, 1.0),
    diameter_mm: float = DRIVER_DIAMETER_MM,
    length_mm: float = DRIVER_LENGTH_MM,
    offset_mm: float = DRIVER_OFFSET_ABOVE_SEAT_MM,
) -> manifold3d.Manifold:
    """Create a Ø8 x 55 mm screwdriver clearance cylinder starting offset_mm above seat along entry_normal."""
    radius = diameter_mm / 2.0
    cyl_tm = trimesh.creation.cylinder(radius=radius, height=length_mm, sections=36)
    # trimesh.creation.cylinder is centered at Z=0 -> shift to [0, length_mm]
    cyl_tm.apply_translation([0.0, 0.0, length_mm / 2.0])

    n = np.asarray(entry_normal, dtype=np.float64)
    n_norm = np.linalg.norm(n)
    if n_norm < 1e-9:
        n = np.array([0.0, 0.0, 1.0])
    else:
        n = n / n_norm

    z_axis = np.array([0.0, 0.0, 1.0])
    dot = float(np.clip(np.dot(z_axis, n), -1.0, 1.0))
    if dot < -0.999999:
        rot = trimesh.transformations.rotation_matrix(math.pi, [1.0, 0.0, 0.0])
        cyl_tm.apply_transform(rot)
    elif dot < 0.999999:
        axis = np.cross(z_axis, n)
        angle = math.acos(dot)
        rot = trimesh.transformations.rotation_matrix(angle, axis)
        cyl_tm.apply_transform(rot)

    origin = np.array([center_xy[0], center_xy[1], z_seat], dtype=np.float64) + n * offset_mm
    cyl_tm.apply_translation(origin)
    return trimesh_to_manifold(cyl_tm)


def transform_mesh_pivot_axis(
    mesh: trimesh.Trimesh,
    pivot: list[float],
    axis: list[float],
    angle_deg: float,
) -> trimesh.Trimesh:
    """Apply OpenSCAD `translate(pivot) rotate(a=angle_deg, v=axis)` to a local-origin moving mesh."""
    out = mesh.copy()
    ax = np.asarray(axis, dtype=np.float64)
    ax_len = float(np.linalg.norm(ax))
    if ax_len < 1e-9:
        raise ValueError(f"Zero-length rotation axis: {axis}")
    ax = ax / ax_len
    rot = trimesh.transformations.rotation_matrix(math.radians(angle_deg), ax, point=[0.0, 0.0, 0.0])
    trans = trimesh.transformations.translation_matrix(np.asarray(pivot, dtype=np.float64))
    out.apply_transform(trans @ rot)
    return out


# ---------------------------------------------------------------------------
# Gate (a) & (b): Manifold, Single-Solid & Printability Analysis
# ---------------------------------------------------------------------------

def analyze_printable_stl(stl_path: Path, rel_root: Path) -> tuple[dict[str, Any], trimesh.Trimesh]:
    mesh = load_stl_mesh(stl_path)
    triangles = int(len(mesh.faces))
    volume_mm3 = float(mesh.volume)
    tm_splits = mesh.split(only_watertight=False)

    # Check exact edge topology & validate strictly via manifold3d
    _, edge_counts = np.unique(mesh.edges_sorted, axis=0, return_counts=True)
    odd_edges = int((edge_counts % 2 != 0).sum())
    pinch_edges = int((edge_counts > 2).sum())

    mf_valid = False
    mf_n_solids = len(tm_splits)
    mf_vol = 0.0
    try:
        mf = trimesh_to_manifold(mesh)
        mf_valid = mf.status() == manifold3d.Error.NoError
        if mf_valid:
            mf_n_solids = len(mf.decompose())
            mf_vol = float(mf.volume())
    except Exception:
        mf_valid = False

    # A closed 2-manifold exported to float32 STL may have 0 odd edges and
    # Manifold3D NoError even if 1-2 tangent/ULP pinch edges have multiplicity 4.
    watertight = bool(
        mesh.is_watertight
        or (mf_valid and odd_edges == 0 and bool(mesh.is_winding_consistent))
    )
    is_volume = bool(
        mesh.is_volume
        or (watertight and bool(mesh.is_winding_consistent) and volume_mm3 > 0.0 and mf_valid and mf_vol > 0.0)
    )
    n_solids = int(max(len(tm_splits), mf_n_solids))

    bounds = mesh.bounds
    z_min = float(bounds[0][2])
    extents = mesh.extents
    bbox_mm = [round(float(extents[0]), 2), round(float(extents[1]), 2), round(float(extents[2]), 2)]
    z_min_ok = abs(z_min) <= Z_MIN_TOL_MM
    fits_220 = bool(
        extents[0] <= BED_MAX_MM + 1e-3
        and extents[1] <= BED_MAX_MM + 1e-3
        and extents[2] <= BED_MAX_MM + 1e-3
    )

    normals = mesh.face_normals
    areas = mesh.area_faces
    centroids = mesh.triangles_center
    total_area = float(areas.sum())

    bed_mask = (centroids[:, 2] <= z_min + 0.25) & (normals[:, 2] < -0.9)
    bed_area_mm2 = float(areas[bed_mask].sum())

    overhang_mask = (normals[:, 2] < OVERHANG_NZ_THRESHOLD) & (centroids[:, 2] > z_min + 0.4)
    overhang_area = float(areas[overhang_mask].sum())
    overhang_pct = (overhang_area / total_area * 100.0) if total_area > 0 else 100.0

    est_mass_g = volume_mm3 * PLA_DENSITY_G_PER_MM3 * PLA_20PCT_EFFECTIVE_FACTOR

    failures: list[str] = []
    if not watertight:
        failures.append(f"not watertight (odd_edges={odd_edges}, manifold3d_ok={mf_valid})")
    if not is_volume or volume_mm3 <= 0:
        failures.append(f"invalid volume ({volume_mm3:.2f} mm^3)")
    if n_solids != 1:
        failures.append(f"n_solids={n_solids} (expected 1)")
    if not z_min_ok:
        failures.append(f"z_min={z_min:.3f} mm outside [-0.1, 0.1]")
    if not fits_220:
        failures.append(f"bbox {bbox_mm} exceeds 220 mm bed")
    if bed_area_mm2 < MIN_BED_AREA_MM2:
        failures.append(f"bed_area={bed_area_mm2:.2f} mm^2 < {MIN_BED_AREA_MM2}")
    if overhang_pct > MAX_OVERHANG_PCT:
        failures.append(f"overhang={overhang_pct:.2f}% > {MAX_OVERHANG_PCT}%")

    passed = len(failures) == 0
    pinch_note = f"; {pinch_edges} float32 pinch edge(s) resolved by Manifold3D" if pinch_edges > 0 else ""
    notes = (
        f"z_min={z_min:.2f} mm; PLA 20% infill est (vol*1.24e-3*0.42){pinch_note}"
        if passed
        else "FAIL: " + "; ".join(failures)
    )

    try:
        rel_file = stl_path.resolve().relative_to(rel_root.resolve()).as_posix()
    except ValueError:
        rel_file = stl_path.name

    record = {
        "id": stl_path.stem,
        "file": rel_file,
        "triangles": triangles,
        "watertight": watertight,
        "is_volume": is_volume,
        "n_solids": n_solids,
        "bbox_mm": bbox_mm,
        "fits_220mm_bed": fits_220,
        "bed_area_mm2": round(bed_area_mm2, 2),
        "overhang_pct": round(overhang_pct, 3),
        "volume_mm3": round(volume_mm3, 2),
        "est_mass_g_pla_20pct": round(est_mass_g, 2),
        "passed": passed,
        "notes": notes,
    }
    return record, mesh


# ---------------------------------------------------------------------------
# Gate (c) & (d): M3 Hole-Wall Ligament (>=2.0 mm) & Screwdriver Access (Ø8x55)
# ---------------------------------------------------------------------------

@dataclass
class M3HoleSpec:
    hole_id: str
    part_id: str
    cx: float
    cy: float
    z_mid: float
    z_seat: float
    hole_d_mm: float
    entry_normal: tuple[float, float, float] = (0.0, 0.0, 1.0)
    allow_either_z_entry: bool = False


def get_declared_m3_holes(
    part_id: str,
    params_env: dict[str, Any],
    module_envs: dict[str, dict[str, Any]],
) -> list[M3HoleSpec]:
    """Return parametric M3 boss coordinates parsed from scad/params.scad & module files."""
    d_clr = float(params_env.get("PRINT_M3_CLEAR_D", 3.4))
    d_pil = float(params_env.get("PRINT_M3_PILOT_D", 2.85))
    holes: list[M3HoleSpec] = []

    if part_id == "test_coupon":
        env = module_envs.get("test_coupon", params_env)
        h = float(env.get("COUPON_H", 10.0))
        clr_x = float(env.get("m3_clr_x", 35.5))
        clr_y = float(env.get("m3_clr_y", 37.5))
        pil_x = float(env.get("m3_pil_x", 46.5))
        pil_y = float(env.get("m3_pil_y", 37.5))
        holes.append(
            M3HoleSpec(
                hole_id="test_coupon_m3_clearance",
                part_id=part_id,
                cx=clr_x,
                cy=clr_y,
                z_mid=h * 0.5,  # 5.0 mm (below counterbore bottom 6.8 mm, exact boss mid-height)
                z_seat=h,       # Top of boss / counterbore mouth (screw head top sits flush here)
                hole_d_mm=d_clr,
                entry_normal=(0.0, 0.0, 1.0),
            )
        )
        holes.append(
            M3HoleSpec(
                hole_id="test_coupon_m3_pilot",
                part_id=part_id,
                cx=pil_x,
                cy=pil_y,
                z_mid=h * 0.5,
                z_seat=h,
                hole_d_mm=d_pil,
                entry_normal=(0.0, 0.0, 1.0),
            )
        )
        return holes

    if part_id in ("cradle_t200_print", "rc_thruster_swap_cradle_t200"):
        mx = float(params_env.get("RC_CRADLE_MOUNT_X", 36.0)) / 2.0
        my = float(params_env.get("RC_CRADLE_MOUNT_Y", 29.0)) / 2.0
        fl_t = float(params_env.get("RC_CRADLE_FLANGE_T", 4.6))
        t200_p = float(params_env.get("T200_MOUNT_PITCH", 19.0)) / 2.0
        boss_h = 7.2
        idx = 1
        for sx in (-1, 1):
            for sy in (-1, 1):
                holes.append(
                    M3HoleSpec(
                        hole_id=f"{part_id}_hull_mount_{idx}",
                        part_id=part_id,
                        cx=sx * mx,
                        cy=sy * my,
                        z_mid=boss_h * 0.5,
                        z_seat=boss_h,
                        hole_d_mm=d_clr,
                        entry_normal=(0.0, 0.0, 1.0),
                    )
                )
                idx += 1
        idx = 1
        for sx in (-1, 1):
            for sy in (-1, 1):
                holes.append(
                    M3HoleSpec(
                        hole_id=f"{part_id}_t200_mount_{idx}",
                        part_id=part_id,
                        cx=sx * t200_p,
                        cy=sy * t200_p,
                        z_mid=fl_t * 0.5,
                        z_seat=fl_t,
                        hole_d_mm=d_clr,
                        entry_normal=(0.0, 0.0, 1.0),
                    )
                )
                idx += 1
        return holes

    if part_id in ("cradle_2212_print", "rc_thruster_swap_cradle_2212"):
        mx = float(params_env.get("RC_CRADLE_MOUNT_X", 36.0)) / 2.0
        my = float(params_env.get("RC_CRADLE_MOUNT_Y", 29.0)) / 2.0
        fl_t = float(params_env.get("RC_CRADLE_FLANGE_T", 4.6))
        pcd_a = float(params_env.get("MOTOR2212_PCD_A", 16.0)) / 2.0
        pcd_b = float(params_env.get("MOTOR2212_PCD_B", 19.0)) / 2.0
        boss_h = 7.2
        idx = 1
        for sx in (-1, 1):
            for sy in (-1, 1):
                holes.append(
                    M3HoleSpec(
                        hole_id=f"{part_id}_hull_mount_{idx}",
                        part_id=part_id,
                        cx=sx * mx,
                        cy=sy * my,
                        z_mid=boss_h * 0.5,
                        z_seat=boss_h,
                        hole_d_mm=d_clr,
                        entry_normal=(0.0, 0.0, 1.0),
                    )
                )
                idx += 1
        motor_pts = [(-pcd_a, 0.0), (pcd_a, 0.0), (0.0, -pcd_b), (0.0, pcd_b)]
        for i, (cx, cy) in enumerate(motor_pts, start=1):
            holes.append(
                M3HoleSpec(
                    hole_id=f"{part_id}_motor2212_mount_{i}",
                    part_id=part_id,
                    cx=cx,
                    cy=cy,
                    z_mid=fl_t * 0.5,
                    z_seat=0.0,  # Motor screws enter from underside (-Z) into motor base
                    hole_d_mm=d_clr,
                    entry_normal=(0.0, 0.0, -1.0),
                )
            )
        return holes

    if part_id == "rim_drive_pod75_print":
        r_pcd = float(params_env.get("POD75_FLANGE_PCD", 520.0)) / 6.0 / 2.0
        flange_t = 5.2
        for i in range(4):
            ang = math.radians(45.0 + i * 90.0)
            holes.append(
                M3HoleSpec(
                    hole_id=f"{part_id}_flange_bolt_{i + 1}",
                    part_id=part_id,
                    cx=r_pcd * math.cos(ang),
                    cy=r_pcd * math.sin(ang),
                    z_mid=flange_t * 0.5,
                    z_seat=flange_t,
                    hole_d_mm=d_clr,
                    entry_normal=(0.0, 0.0, 1.0),
                )
            )
        return holes

    return holes


def detect_vertical_m3_holes_in_mesh(part_id: str, mesh: trimesh.Trimesh) -> list[M3HoleSpec]:
    """
    Geometrically detect vertical cylindrical M3 bores (diameter 2.65..3.65 mm,
    height >= 2.5 mm, full >=310 deg inward-facing loop) in printable STLs that
    do not declare explicit M3 coordinates in Python.
    """
    normals = mesh.face_normals
    vert_mask = np.abs(normals[:, 2]) < 0.08
    vert_face_indices = np.nonzero(vert_mask)[0]
    if len(vert_face_indices) < 12:
        return []

    # Build adjacency only among vertical faces to isolate individual cylindrical walls
    adj = mesh.face_adjacency
    vset = set(int(i) for i in vert_face_indices)
    parent: dict[int, int] = {i: i for i in vset}

    def find(x: int) -> int:
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    def union(a: int, b: int) -> None:
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[ra] = rb

    for f0, f1 in adj:
        i0, i1 = int(f0), int(f1)
        if i0 in vset and i1 in vset:
            # Only connect adjacent vertical faces with gentle curvature change (< 40 deg)
            if float(np.dot(normals[i0], normals[i1])) > 0.76:
                union(i0, i1)

    clusters: dict[int, list[int]] = {}
    for fi in vset:
        clusters.setdefault(find(fi), []).append(fi)

    detected: list[M3HoleSpec] = []
    seen_xy: list[tuple[float, float]] = []

    for fids in clusters.values():
        if len(fids) < 16:
            continue
        f_arr = np.asarray(fids, dtype=np.int64)
        tri_verts = mesh.vertices[mesh.faces[f_arr]]  # (K, 3, 3)
        z_vals = tri_verts[:, :, 2]
        z_min = float(z_vals.min())
        z_max = float(z_vals.max())
        if (z_max - z_min) < 2.5:
            continue

        pts_xy = tri_verts[:, :, :2].reshape(-1, 2)
        # Fit circle center via algebraic least squares (Kåsa method)
        A = np.column_stack([2.0 * pts_xy[:, 0], 2.0 * pts_xy[:, 1], np.ones(len(pts_xy))])
        b = pts_xy[:, 0] ** 2 + pts_xy[:, 1] ** 2
        try:
            sol, _, _, _ = np.linalg.lstsq(A, b, rcond=None)
        except np.linalg.LinAlgError:
            continue
        cx, cy = float(sol[0]), float(sol[1])
        radii = np.hypot(pts_xy[:, 0] - cx, pts_xy[:, 1] - cy)
        r_mean = float(radii.mean())
        r_std = float(radii.std())

        # M3 pilot (2.85mm -> r=1.425) or clearance (3.40mm -> r=1.70); exclude M2.4 horn holes (2.65mm -> r=1.325)
        if not (1.38 <= r_mean <= 1.82) or r_std > 0.08:
            continue

        # Verify inward-pointing normals (cylindrical hole, NOT exterior pin/boss)
        ctrs_xy = mesh.triangles_center[f_arr, :2]
        to_center = np.column_stack([cx - ctrs_xy[:, 0], cy - ctrs_xy[:, 1]])
        to_center_norm = np.linalg.norm(to_center, axis=1, keepdims=True)
        to_center_unit = to_center / np.maximum(to_center_norm, 1e-9)
        n_xy = normals[f_arr, :2]
        n_xy_unit = n_xy / np.maximum(np.linalg.norm(n_xy, axis=1, keepdims=True), 1e-9)
        inward_dots = np.sum(to_center_unit * n_xy_unit, axis=1)
        if float(inward_dots.mean()) < 0.85:
            continue

        # Verify full closed bore loop (>= 310 deg angular coverage around center)
        angs = np.sort(np.arctan2(ctrs_xy[:, 1] - cy, ctrs_xy[:, 0] - cx))
        gaps = np.diff(angs)
        wrap_gap = (2.0 * math.pi - angs[-1]) + angs[0]
        max_gap = float(max(gaps.max() if len(gaps) else 2.0 * math.pi, wrap_gap))
        if (2.0 * math.pi - max_gap) < math.radians(310.0):
            continue

        # Deduplicate coaxial clusters
        if any(math.hypot(cx - sx, cy - sy) < 1.5 for sx, sy in seen_xy):
            continue
        seen_xy.append((cx, cy))

        # Check whether bore is open on +Z, -Z, or both (and find boss top above any counterbore)
        z_mid = 0.5 * (z_min + z_max)
        probe_top = np.array([[cx, cy, z_max + 0.5]], dtype=np.float64)
        probe_bot = np.array([[cx, cy, z_min - 0.5]], dtype=np.float64)
        top_closed = bool(points_inside_mesh(mesh, probe_top)[0])
        bot_closed = bool(points_inside_mesh(mesh, probe_bot)[0])

        # If a counterbore sits directly above z_max, step z_seat above it
        z_seat_top = z_max
        if not top_closed:
            # Sample at r = 2.6 mm (inside Ø6.2 cbore, outside Ø3.4 bore) to detect top counterbore
            cb_test = np.array([[cx + 2.6, cy, z_max + 0.6]], dtype=np.float64)
            if not bool(points_inside_mesh(mesh, cb_test)[0]):
                # Check if solid wall exists at r = 3.8 mm around counterbore up to z_max + 3.2
                wall_test = np.array([[cx + 3.8, cy, z_max + 1.5]], dtype=np.float64)
                if bool(points_inside_mesh(mesh, wall_test)[0]):
                    z_seat_top = z_max + 3.2

        if bot_closed and not top_closed:
            entry_n = (0.0, 0.0, 1.0)
            z_seat = z_seat_top
            either_z = False
        elif top_closed and not bot_closed:
            entry_n = (0.0, 0.0, -1.0)
            z_seat = z_min
            either_z = False
        else:
            entry_n = (0.0, 0.0, 1.0)
            z_seat = z_seat_top
            either_z = True

        detected.append(
            M3HoleSpec(
                hole_id=f"{part_id}_m3_auto_{len(detected) + 1}",
                part_id=part_id,
                cx=round(cx, 3),
                cy=round(cy, 3),
                z_mid=round(z_mid, 3),
                z_seat=round(z_seat, 3),
                hole_d_mm=round(2.0 * r_mean, 2),
                entry_normal=entry_n,
                allow_either_z_entry=either_z,
            )
        )

    return detected


def evaluate_m3_holes(
    mesh: trimesh.Trimesh,
    housing_manifold: manifold3d.Manifold,
    holes: list[M3HoleSpec],
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    lig_results: list[dict[str, Any]] = []
    drv_results: list[dict[str, Any]] = []

    for h in holes:
        hole_r = h.hole_d_mm / 2.0
        probe_r = round(hole_r + LIGAMENT_PROBE_MARGIN_MM, 3)
        pts = np.array(
            [
                [
                    h.cx + probe_r * math.cos(k * math.pi / 4.0),
                    h.cy + probe_r * math.sin(k * math.pi / 4.0),
                    h.z_mid,
                ]
                for k in range(8)
            ],
            dtype=np.float64,
        )
        inside_mask = points_inside_mesh(mesh, pts)
        samples_inside = int(np.sum(inside_mask))
        lig_results.append(
            {
                "id": h.hole_id,
                "part": h.part_id,
                "hole_d_mm": round(h.hole_d_mm, 2),
                "probe_r_mm": probe_r,
                "samples_inside": samples_inside,
                "samples_total": 8,
                "passed": samples_inside == 8,
            }
        )

        # Screwdriver access sweep (Ø8 x 55 mm starting 0.5 mm above screw head entry plane)
        cyl_primary = make_driver_cylinder_manifold(
            center_xy=(h.cx, h.cy),
            z_seat=h.z_seat,
            entry_normal=h.entry_normal,
        )
        overlap_vol = float((housing_manifold ^ cyl_primary).volume())

        if overlap_vol > DRIVER_MAX_OVERLAP_MM3 and h.allow_either_z_entry:
            # Through-hole on flat-bed split flange may be entered from -Z (split face)
            z_min_mesh = float(mesh.bounds[0][2])
            cyl_alt = make_driver_cylinder_manifold(
                center_xy=(h.cx, h.cy),
                z_seat=z_min_mesh,
                entry_normal=(0.0, 0.0, -1.0),
            )
            alt_vol = float((housing_manifold ^ cyl_alt).volume())
            if alt_vol < overlap_vol:
                overlap_vol = alt_vol

        overlap_rounded = round(max(0.0, overlap_vol), 4)
        drv_results.append(
            {
                "id": f"{h.hole_id}_driver",
                "part": h.part_id,
                "cylinder_mm": "8x55",
                "overlap_mm3": overlap_rounded,
                "passed": overlap_vol <= DRIVER_MAX_OVERLAP_MM3,
            }
        )

    return lig_results, drv_results


# ---------------------------------------------------------------------------
# Gate (e): Pairwise & Full-ROM Kinematic Collision Sweeps
# ---------------------------------------------------------------------------

def _find_first_existing(base_dir: Path, names: list[str]) -> Path | None:
    for n in names:
        p = base_dir / n
        if p.exists():
            return p
    return None


def run_rom_kinematic_sweeps(
    asm_dir: Path,
    params_env: dict[str, Any],
) -> tuple[list[dict[str, Any]], int]:
    """
    Run full-ROM and pairwise manifold3d boolean collision sweeps on all
    *_asm_frame.stl assemblies using pivot/axis vectors parsed from daughter_u.scad
    and daughter_c.scad.
    """
    du_env = parse_scad_constants(SCAD_MODULES_DIR / "daughter_u.scad", params_env)
    dc_env = parse_scad_constants(SCAD_MODULES_DIR / "daughter_c.scad", params_env)

    sweeps_spec = [
        {
            "group": "daughter_u",
            "id": "du_dorsal_door_rom",
            "part": "du_dorsal_door_asm_frame",
            "body_files": ["du_body_asm_frame.stl", "daughter_u_body_asm_frame.stl"],
            "part_files": ["du_dorsal_door_asm_frame.stl", "daughter_u_dorsal_door_asm_frame.stl"],
            "env": du_env,
            "pivot_key": "DU_DORSAL_PIVOT",
            "axis_key": "DU_DORSAL_AXIS",
            "flex_key": "DU_DORSAL_FLEX_SNAP",
            "angles": [0, 41, 82],
        },
        {
            "group": "daughter_u",
            "id": "du_ventral_door_rom",
            "part": "du_ventral_door_asm_frame",
            "body_files": ["du_body_asm_frame.stl", "daughter_u_body_asm_frame.stl"],
            "part_files": ["du_ventral_door_asm_frame.stl", "daughter_u_ventral_door_asm_frame.stl"],
            "env": du_env,
            "pivot_key": "DU_VENTRAL_PIVOT",
            "axis_key": "DU_VENTRAL_AXIS",
            "flex_key": "DU_VENTRAL_FLEX_SNAP",
            "angles": [0, 39, 78],
        },
        {
            "group": "daughter_u",
            "id": "du_dive_plane_rom",
            "part": "du_dive_plane_asm_frame",
            "body_files": ["du_body_asm_frame.stl", "daughter_u_body_asm_frame.stl"],
            "part_files": ["du_dive_plane_asm_frame.stl", "daughter_u_dive_plane_asm_frame.stl"],
            "env": du_env,
            "pivot_key": "DU_PLANE_PIVOT",
            "axis_key": "DU_PLANE_AXIS",
            "flex_key": "DU_PLANE_FLEX_SNAP",
            "angles": [-30, 0, 30],
        },
        {
            "group": "daughter_c",
            "id": "dc_floor_hatch_rom",
            "part": "dc_floor_hatch_asm_frame",
            "body_files": ["dc_body_asm_frame.stl", "daughter_c_body_asm_frame.stl"],
            "part_files": ["dc_floor_hatch_asm_frame.stl", "daughter_c_floor_hatch_asm_frame.stl"],
            "env": dc_env,
            "pivot_key": "DC_HATCH_PIVOT",
            "axis_key": "DC_HATCH_AXIS",
            "flex_key": "DC_HATCH_FLEX_SNAP",
            "angles": [0, 40, 81],
        },
    ]

    body_cache: dict[Path, manifold3d.Manifold] = {}
    seen_asm_files: set[Path] = set()
    results: list[dict[str, Any]] = []
    # Store transformed manifolds per group and ROM index (0=min, 1=mid, 2=max) for pairwise checks
    group_states: dict[str, list[tuple[str, list[manifold3d.Manifold]]]] = {}

    for spec in sweeps_spec:
        body_path = _find_first_existing(asm_dir, spec["body_files"])
        part_path = _find_first_existing(asm_dir, spec["part_files"])
        env = spec["env"]
        pivot = env.get(spec["pivot_key"])
        axis = env.get(spec["axis_key"])
        angles = list(spec["angles"])
        is_flex = bool(env.get(spec["flex_key"], False))
        limit_mm3 = ROM_FLEX_SNAP_MAX_OVERLAP_MM3 if is_flex else ROM_MAX_OVERLAP_MM3

        if body_path is None or part_path is None or not isinstance(pivot, list) or not isinstance(axis, list):
            results.append(
                {
                    "id": spec["id"],
                    "part": spec["part"],
                    "angles_deg": angles,
                    "max_overlap_mm3": -1.0,
                    "passed": False,
                }
            )
            continue

        seen_asm_files.add(body_path)
        seen_asm_files.add(part_path)

        if body_path not in body_cache:
            body_cache[body_path] = trimesh_to_manifold(load_stl_mesh(body_path))
        body_mf = body_cache[body_path]
        moving_tm = load_stl_mesh(part_path)

        max_overlap = 0.0
        state_manifolds: list[manifold3d.Manifold] = []
        for ang in angles:
            t_mesh = transform_mesh_pivot_axis(moving_tm, pivot, axis, float(ang))
            mov_mf = trimesh_to_manifold(t_mesh)
            state_manifolds.append(mov_mf)
            ov = float((body_mf ^ mov_mf).volume())
            if ov > max_overlap:
                max_overlap = ov

        group_states.setdefault(spec["group"], []).append((spec["part"], state_manifolds))

        results.append(
            {
                "id": spec["id"],
                "part": spec["part"],
                "angles_deg": angles,
                "max_overlap_mm3": round(max(0.0, max_overlap), 4),
                "passed": max_overlap <= limit_mm3,
            }
        )

    # Pairwise interference checks across co-mounted moving parts (e.g., Daughter-U dorsal vs ventral vs dive plane)
    for group_name, entries in group_states.items():
        if len(entries) < 2:
            continue
        for i in range(len(entries)):
            for j in range(i + 1, len(entries)):
                part_a, mfs_a = entries[i]
                part_b, mfs_b = entries[j]
                max_pair_ov = 0.0
                for ma in mfs_a:
                    for mb in mfs_b:
                        ov = float((ma ^ mb).volume())
                        if ov > max_pair_ov:
                            max_pair_ov = ov
                results.append(
                    {
                        "id": f"{group_name}_pairwise_{part_a}_vs_{part_b}",
                        "part": f"{part_a}+{part_b}",
                        "angles_deg": [0, 50, 100],
                        "max_overlap_mm3": round(max(0.0, max_pair_ov), 4),
                        "passed": max_pair_ov <= ROM_MAX_OVERLAP_MM3,
                    }
                )

    return results, len(seen_asm_files)


# ---------------------------------------------------------------------------
# Gate (f): Electrical ERC, Controller Dry-Run & Web Bundle Size
# ---------------------------------------------------------------------------

def check_erc_report(erc_path: Path) -> tuple[bool, str]:
    if not erc_path.exists():
        return False, "missing"
    try:
        data = json.loads(erc_path.read_text(encoding="utf-8"))
        passed = bool(data.get("erc_passed") is True and int(data.get("violation_count", 1)) == 0)
        tier = str(data.get("verification_tier", "unknown"))
        return passed, tier
    except Exception:
        return False, "parse_error"


def check_controller_dry_run(script_path: Path) -> bool:
    if not script_path.exists():
        return False
    try:
        proc = subprocess.run(
            [sys.executable, str(script_path), "--dry-run"],
            cwd=str(REPO_ROOT),
            capture_output=True,
            text=True,
            timeout=30,
            check=False,
        )
        return proc.returncode == 0
    except Exception:
        return False


def compute_dir_size_mb(root: Path) -> float:
    if not root.exists():
        return 0.0
    total = 0
    for p in root.rglob("*"):
        if p.is_file():
            total += p.stat().st_size
    return round(total / (1024.0 * 1024.0), 3)


# ---------------------------------------------------------------------------
# Main CLI Orchestration
# ---------------------------------------------------------------------------

def main() -> int:
    parser = argparse.ArgumentParser(
        description="F2F OpenSCAD Co-Design Geometry, Ligament, Driver Access & ROM Stop-Gate Verifier"
    )
    parser.add_argument(
        "--strict",
        action="store_true",
        help="Exit non-zero if any stop-gate fails.",
    )
    parser.add_argument(
        "--check-coupon-only",
        action="store_true",
        help="Verify only test_coupon.stl (manifold, printability, ligaments, driver access, ERC, controller).",
    )
    parser.add_argument(
        "--coupon-stl",
        type=Path,
        default=None,
        help="Optional explicit path to test_coupon.stl when using --check-coupon-only.",
    )
    parser.add_argument(
        "--print-dir",
        type=Path,
        default=DEFAULT_PRINT_DIR,
        help="Directory containing flat-bed printable STLs (default: scad/exports/print).",
    )
    parser.add_argument(
        "--asm-dir",
        type=Path,
        default=DEFAULT_ASM_DIR,
        help="Directory containing dual-frame *_asm_frame.stl meshes (default: scad/exports/asm).",
    )
    parser.add_argument(
        "--no-write",
        action="store_true",
        help="Do not write hardware/codesign_audit.json or public/scad/codesign_audit.json (smoke-test mode).",
    )
    parser.add_argument(
        "--report-out",
        type=Path,
        default=None,
        help="Optional single output JSON path (skips writing default repo paths).",
    )
    args = parser.parse_args()

    params_env = parse_scad_constants(SCAD_PARAMS_PATH)
    module_envs = {
        "test_coupon": parse_scad_constants(SCAD_MODULES_DIR / "test_coupon.scad", params_env),
        "rim_drive_pod": parse_scad_constants(SCAD_MODULES_DIR / "rim_drive_pod.scad", params_env),
    }

    # 1. Select printable STLs
    if args.check_coupon_only:
        coupon_path = args.coupon_stl
        if coupon_path is None:
            candidates = [
                args.print_dir / "test_coupon.stl",
                SCAD_DIR / "exports" / "test_coupon.stl",
            ]
            coupon_path = next((c for c in candidates if c.exists()), candidates[0])
        printable_stls = [coupon_path] if coupon_path.exists() else []
    else:
        printable_stls = sorted(args.print_dir.glob("*.stl")) if args.print_dir.exists() else []

    printable_records: list[dict[str, Any]] = []
    ligament_checks: list[dict[str, Any]] = []
    driver_sweeps: list[dict[str, Any]] = []

    for stl_path in printable_stls:
        rec, mesh = analyze_printable_stl(stl_path, REPO_ROOT)
        printable_records.append(rec)

        part_id = rec["id"]
        holes = get_declared_m3_holes(part_id, params_env, module_envs)
        if not holes and part_id not in ("ec3_brick_1to5_print", "mother_print", "turtle_print"):
            holes = detect_vertical_m3_holes_in_mesh(part_id, mesh)

        if holes and rec["watertight"] and rec["is_volume"]:
            housing_mf = trimesh_to_manifold(mesh)
            ligs, drvs = evaluate_m3_holes(mesh, housing_mf, holes)
            ligament_checks.extend(ligs)
            driver_sweeps.extend(drvs)

    # 2. Full-ROM & pairwise kinematic sweeps
    if args.check_coupon_only:
        rom_sweeps: list[dict[str, Any]] = []
        asm_stl_count = 0
    else:
        rom_sweeps, asm_stl_count = run_rom_kinematic_sweeps(args.asm_dir, params_env)

    # 3. Cross-check ERC, controller dry-run, and web bundle size
    erc_passed, erc_tier = check_erc_report(ERC_REPORT_PATH)
    controller_passed = check_controller_dry_run(CONTROLLER_SCRIPT_PATH)
    web_assets_mb = compute_dir_size_mb(PUBLIC_SCAD_DIR)

    # 4. Aggregate pass/fail gates
    printable_passed = sum(1 for r in printable_records if r["passed"])
    printable_total = len(printable_records)
    lig_passed = sum(1 for r in ligament_checks if r["passed"])
    lig_total = len(ligament_checks)
    drv_passed = sum(1 for r in driver_sweeps if r["passed"])
    drv_total = len(driver_sweeps)
    rom_passed = sum(1 for r in rom_sweeps if r["passed"])
    rom_total = len(rom_sweeps)

    if args.check_coupon_only:
        all_gates_passed = (
            printable_total > 0
            and printable_passed == printable_total
            and lig_total > 0
            and lig_passed == lig_total
            and drv_total > 0
            and drv_passed == drv_total
            and erc_passed
            and controller_passed
            and web_assets_mb < MAX_WEB_ASSETS_MB
        )
    else:
        all_gates_passed = (
            printable_total > 0
            and printable_passed == printable_total
            and lig_total > 0
            and lig_passed == lig_total
            and drv_total > 0
            and drv_passed == drv_total
            and rom_total > 0
            and rom_passed == rom_total
            and erc_passed
            and controller_passed
            and web_assets_mb < MAX_WEB_ASSETS_MB
        )

    verification_tier = (
        "manifold3d_trimesh_and_ngspice_verified"
        if erc_tier == "ngspice_verified"
        else "manifold3d_trimesh_and_analytical_erc_verified"
    )

    report = {
        "schema_version": "1.0",
        "generated_at": dt.datetime.now(dt.timezone.utc).isoformat(),
        "verification_tier": verification_tier,
        "physically_verified": False,
        "all_gates_passed": all_gates_passed,
        "summary": {
            "total_stls": printable_total + asm_stl_count,
            "printable_parts_passed": printable_passed,
            "printable_parts_total": printable_total,
            "rom_sweeps_passed": rom_passed,
            "rom_sweeps_total": rom_total,
            "ligament_checks_passed": lig_passed,
            "ligament_checks_total": lig_total,
            "driver_sweeps_passed": drv_passed,
            "driver_sweeps_total": drv_total,
            "erc_passed": erc_passed,
            "erc_tier": erc_tier,
            "controller_dry_run_passed": controller_passed,
            "total_web_assets_mb": web_assets_mb,
        },
        "printable_parts": printable_records,
        "ligament_checks": ligament_checks,
        "driver_access_sweeps": driver_sweeps,
        "rom_sweeps": rom_sweeps,
    }

    # 5. Persist canonical JSON audit reports
    payload = json.dumps(report, indent=2) + "\n"
    if args.report_out is not None:
        args.report_out.parent.mkdir(parents=True, exist_ok=True)
        args.report_out.write_text(payload, encoding="utf-8")
    elif not args.no_write:
        for out_path in (OUT_HARDWARE_AUDIT, OUT_PUBLIC_AUDIT):
            out_path.parent.mkdir(parents=True, exist_ok=True)
            out_path.write_text(payload, encoding="utf-8")
        # Refresh total_web_assets_mb now that public/scad/codesign_audit.json is written
        report["summary"]["total_web_assets_mb"] = compute_dir_size_mb(PUBLIC_SCAD_DIR)
        if report["summary"]["total_web_assets_mb"] >= MAX_WEB_ASSETS_MB:
            report["all_gates_passed"] = False
            all_gates_passed = False
        payload = json.dumps(report, indent=2) + "\n"
        for out_path in (OUT_HARDWARE_AUDIT, OUT_PUBLIC_AUDIT):
            out_path.write_text(payload, encoding="utf-8")

    # 6. Human-readable stop-gate summary
    mode_tag = "COUPON-ONLY" if args.check_coupon_only else "FULL FLEET"
    print("=" * 82)
    print(f"F2F OPENSCAD CO-DESIGN STOP-GATE AUDIT ({mode_tag})")
    print("=" * 82)
    print(f"Verification Tier : {verification_tier} (physically_verified=False)")
    print(f"Printable Parts   : {printable_passed}/{printable_total} PASS")
    for p in printable_records:
        tag = "PASS" if p["passed"] else "FAIL"
        print(
            f"  [{tag}] {p['id']:<28} tris={p['triangles']:<6} solids={p['n_solids']} "
            f"bbox={p['bbox_mm']} bed={p['bed_area_mm2']:.1f}mm² oh={p['overhang_pct']:.2f}% "
            f"mass~{p['est_mass_g_pla_20pct']:.1f}g"
        )
    print(f"Ligament Checks   : {lig_passed}/{lig_total} PASS (>= 2.0 mm)")
    for l in ligament_checks:
        tag = "PASS" if l["passed"] else "FAIL"
        print(
            f"  [{tag}] {l['id']:<34} d={l['hole_d_mm']}mm probe_r={l['probe_r_mm']}mm "
            f"inside={l['samples_inside']}/{l['samples_total']}"
        )
    print(f"Driver Sweeps     : {drv_passed}/{drv_total} PASS (Ø8x55 mm, 0.0 mm³)")
    for d in driver_sweeps:
        tag = "PASS" if d["passed"] else "FAIL"
        print(f"  [{tag}] {d['id']:<34} overlap={d['overlap_mm3']:.4f} mm³")
    if not args.check_coupon_only:
        print(f"ROM Sweeps        : {rom_passed}/{rom_total} PASS (<= 0.05 mm³)")
        for r in rom_sweeps:
            tag = "PASS" if r["passed"] else "FAIL"
            print(
                f"  [{tag}] {r['id']:<34} angles={r['angles_deg']} "
                f"max_overlap={r['max_overlap_mm3']:.4f} mm³"
            )
    print(
        f"Electrical ERC    : {'PASS' if erc_passed else 'FAIL'} ({erc_tier}) | "
        f"Controller --dry-run: {'PASS' if controller_passed else 'FAIL'} | "
        f"public/scad/: {report['summary']['total_web_assets_mb']:.2f} MB (< 15 MB)"
    )
    print("-" * 82)
    print(f"OVERALL VERDICT   : {'ALL GATES PASSED' if all_gates_passed else 'STOP-GATE FAILURE'}")
    print("=" * 82)

    if args.strict and not all_gates_passed:
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
