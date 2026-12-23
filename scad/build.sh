#!/usr/bin/env bash
set -euo pipefail

# =============================================================================
# scad/build.sh — F2F 3DCP Naval CAD Workbench OpenSCAD Manifold Build Pipeline
#
# Exports:
#   1. Hero/web binary STLs into scad/exports/ & public/scad/models/
#   2. Colored multi-part 3MF (f2f_fleet_hero.3mf)
#   3. 14 flat-bed Z=0 single-solid printable STLs into scad/exports/print/
#   4. 6 dual-frame ROM assembly STLs into scad/exports/asm/
#   5. 10 crisp 1400x1050 ClearSky verification PNG renders into scad/renders/
#      & public/scad/renders/
#   6. Hardware manifest, ERC report & PRINT_AND_BUILD_README.txt into public/scad/
#   7. Triangle count, file size, signed-volume & <15 MB public/scad/ budget check
# =============================================================================

# Locate OpenSCAD CLI binary (prefer macOS app bundle, fallback to PATH)
if [[ -x "/Applications/OpenSCAD.app/Contents/MacOS/OpenSCAD" ]]; then
    OPENSCAD="/Applications/OpenSCAD.app/Contents/MacOS/OpenSCAD"
elif command -v openscad >/dev/null 2>&1; then
    OPENSCAD="$(command -v openscad)"
else
    echo "ERROR: OpenSCAD CLI not found." >&2
    exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
PUB_SCAD="$ROOT_DIR/public/scad"

cd "$SCRIPT_DIR"
mkdir -p exports exports/print exports/asm renders
mkdir -p "$PUB_SCAD/models" "$PUB_SCAD/renders" "$PUB_SCAD/manuals"

echo "Using OpenSCAD: $OPENSCAD ($("$OPENSCAD" --version 2>&1))"

export_stl() {
    local out_rel="$1"
    shift 1
    echo "-> Exporting ${out_rel} ..."
    "$OPENSCAD" --backend=Manifold --export-format=binstl --summary=geometry \
        -o "$out_rel" "$@" main.scad
}

render_png() {
    local name="$1"
    local cam="$2"
    shift 2
    echo "-> Rendering renders/${name}.png ..."
    "$OPENSCAD" --backend=Manifold --colorscheme=ClearSky --csglimit=250000 \
        --imgsize=1400,1050 --camera="$cam" --projection=p \
        -o "renders/${name}.png" "$@" main.scad
    cp "renders/${name}.png" "$PUB_SCAD/renders/${name}.png"
}

# =============================================================================
# 1. HERO / WEB BINARY STLs (scad/exports/ -> public/scad/models/)
# =============================================================================
export_stl "exports/turtle_cutaway.stl" \
    -D 'target_model="turtle"' -D 'view_mode="cutaway_section"' \
    -D 'hatch_open=0.65' -D 'gate_open=0.85' -D 'container_count=4' \
    -D 'compact_pods=true' -D '$fn=32'

export_stl "exports/mother_cutaway.stl" \
    -D 'target_model="mother"' -D 'view_mode="cutaway_section"' \
    -D 'hatch_open=0.65' -D 'ramp_open=0.75' -D 'gate_open=0.80' \
    -D 'compact_pods=true' -D '$fn=36'

export_stl "exports/daughter_u_cutaway.stl" \
    -D 'target_model="daughter_u"' -D 'view_mode="cutaway_section"' \
    -D 'hatch_open=0.70' -D 'gate_open=0.60' -D 'dive_plane_deg=15' \
    -D '$fn=36'

export_stl "exports/daughter_c_cutaway.stl" \
    -D 'target_model="daughter_c"' -D 'view_mode="cutaway_section"' \
    -D 'hatch_open=0.55' -D 'floor_hatch=0.85' \
    -D '$fn=36'

export_stl "exports/gigayard_cutaway.stl" \
    -D 'target_model="gigayard"' -D 'view_mode="cutaway_section"' \
    -D '$fn=32'

export_stl "exports/ec3_brick_cutaway.stl" \
    -D 'target_model="ec3_brick"' -D 'view_mode="cutaway_section"' \
    -D '$fn=64'

export_stl "exports/rim_drive_pod75.stl" \
    -D 'target_model="rim_drive_pod"' -D 'view_mode="cutaway_section"' \
    -D '$fn=64'

export_stl "exports/test_coupon.stl" \
    -D 'target_model="test_coupon"' -D '$fn=64'

for f in \
    turtle_cutaway.stl \
    mother_cutaway.stl \
    daughter_u_cutaway.stl \
    daughter_c_cutaway.stl \
    gigayard_cutaway.stl \
    ec3_brick_cutaway.stl \
    rim_drive_pod75.stl \
    test_coupon.stl
do
    cp "exports/$f" "$PUB_SCAD/models/$f"
done

# =============================================================================
# 2. COLORED MULTI-PART 3MF (scad/exports/f2f_fleet_hero.3mf)
# =============================================================================
echo "-> Exporting exports/f2f_fleet_hero.3mf ..."
"$OPENSCAD" --backend=Manifold \
    -o "exports/f2f_fleet_hero.3mf" \
    -D 'target_model="fleet_hero"' -D 'view_mode="cutaway_section"' \
    -D 'hatch_open=0.60' -D 'gate_open=0.85' -D 'ramp_open=0.75' \
    -D 'floor_hatch=0.75' -D 'compact_pods=true' -D '$fn=28' \
    main.scad

THREEMF_BYTES=$(wc -c < "exports/f2f_fleet_hero.3mf" | tr -d ' ')
if (( THREEMF_BYTES <= 3145728 )); then
    cp "exports/f2f_fleet_hero.3mf" "$PUB_SCAD/models/f2f_fleet_hero.3mf"
    echo "   Copied f2f_fleet_hero.3mf (${THREEMF_BYTES} bytes <= 3 MB) to public/scad/models/"
else
    echo "   NOTE: f2f_fleet_hero.3mf is ${THREEMF_BYTES} bytes (> 3 MB); kept in scad/exports/ only"
fi

# =============================================================================
# 3. PRINTABLE Z=0 SINGLE-SOLID STLs (scad/exports/print/)
# =============================================================================
export_stl "exports/print/test_coupon.stl"            -D 'target_model="test_coupon"'           -D '$fn=64'
export_stl "exports/print/ec3_brick_1to5_print.stl"   -D 'target_model="ec3_brick"'             -D 'view_mode="print_plate"' -D '$fn=64'
export_stl "exports/print/rim_drive_pod75_print.stl"  -D 'target_model="rim_drive_pod75_print"' -D '$fn=64'
export_stl "exports/print/cradle_t200_print.stl"      -D 'target_model="cradle_t200_print"'     -D '$fn=64'
export_stl "exports/print/cradle_2212_print.stl"      -D 'target_model="cradle_2212_print"'     -D '$fn=64'
export_stl "exports/print/du_hull_fore_print.stl"     -D 'target_model="du_hull_fore_print"'    -D '$fn=64'
export_stl "exports/print/du_hull_aft_print.stl"      -D 'target_model="du_hull_aft_print"'     -D '$fn=64'
export_stl "exports/print/du_dorsal_door_print.stl"   -D 'target_model="du_dorsal_door_print"'  -D '$fn=64'
export_stl "exports/print/du_ventral_door_print.stl"  -D 'target_model="du_ventral_door_print"' -D '$fn=64'
export_stl "exports/print/du_dive_plane_print.stl"    -D 'target_model="du_dive_plane_print"'   -D '$fn=64'
export_stl "exports/print/dc_hull_print.stl"          -D 'target_model="dc_hull_print"'         -D '$fn=64'
export_stl "exports/print/dc_floor_hatch_print.stl"   -D 'target_model="dc_floor_hatch_print"'  -D '$fn=64'
export_stl "exports/print/mother_print.stl"           -D 'target_model="mother_print"'          -D '$fn=64'
export_stl "exports/print/turtle_print.stl"           -D 'target_model="turtle_print"'          -D '$fn=64'

# Copy printable 1:12 swap cradles to public/scad/models/ for direct web download
cp "exports/print/cradle_t200_print.stl" "$PUB_SCAD/models/cradle_t200_print.stl"
cp "exports/print/cradle_2212_print.stl" "$PUB_SCAD/models/cradle_2212_print.stl"

# =============================================================================
# 4. DUAL-FRAME ASSEMBLY STLs FOR ROM COLLISION SWEEPS (scad/exports/asm/)
# =============================================================================
export_stl "exports/asm/du_body_asm_frame.stl"          -D 'target_model="du_body_asm"'          -D '$fn=48'
export_stl "exports/asm/du_dorsal_door_asm_frame.stl"   -D 'target_model="du_dorsal_door_asm"'   -D '$fn=48'
export_stl "exports/asm/du_ventral_door_asm_frame.stl"  -D 'target_model="du_ventral_door_asm"'  -D '$fn=48'
export_stl "exports/asm/du_dive_plane_asm_frame.stl"    -D 'target_model="du_dive_plane_asm"'    -D '$fn=48'
export_stl "exports/asm/dc_body_asm_frame.stl"          -D 'target_model="dc_body_asm"'          -D '$fn=48'
export_stl "exports/asm/dc_floor_hatch_asm_frame.stl"   -D 'target_model="dc_floor_hatch_asm"'   -D '$fn=48'

# =============================================================================
# 5. TEN 1400x1050 CLEARSKY VERIFICATION PNG RENDERS
# Camera format: eye_x,eye_y,eye_z,center_x,center_y,center_z
# =============================================================================
render_png "01_fleet_hero" "76000,-118000,54000,0,-7500,6800" \
    -D 'target_model="fleet_hero"' -D 'view_mode="cutaway_section"' \
    -D 'hatch_open=0.60' -D 'gate_open=0.85' -D 'ramp_open=0.75' -D 'floor_hatch=0.75'

render_png "02_turtle_cutaway" "76000,-105000,53500,2500,0,7500" \
    -D 'target_model="turtle"' -D 'view_mode="cutaway_section"' \
    -D 'hatch_open=0.65' -D 'gate_open=0.85' -D 'container_count=4'

render_png "03_mother_swath_cutaway" "24000,-34000,15500,0,0,2600" \
    -D 'target_model="mother"' -D 'view_mode="cutaway_section"' \
    -D 'hatch_open=0.65' -D 'ramp_open=0.75' -D 'gate_open=0.80'

render_png "04_daughter_u_cutaway" "6400,-8400,3800,0,0,620" \
    -D 'target_model="daughter_u"' -D 'view_mode="cutaway_section"' \
    -D 'hatch_open=0.75' -D 'gate_open=0.65' -D 'dive_plane_deg=18'

render_png "05_daughter_c_scuba_cutaway" "7600,-10200,5200,0,0,860" \
    -D 'target_model="daughter_c"' -D 'view_mode="cutaway_section"' \
    -D 'hatch_open=0.65' -D 'floor_hatch=0.85'

render_png "06_ec3_battery_brick_cutaway" "1260,-1580,1040,15,0,220" \
    -D 'target_model="ec3_brick"' -D 'view_mode="cutaway_section"'

render_png "07_rim_drive_pod75_detail" "1060,-1240,820,0,0,20" \
    -D 'target_model="rim_drive_pod"' -D 'view_mode="cutaway_section"'

render_png "08_gigayard_station4_lock" "88000,-182000,98000,-10000,0,10500" \
    -D 'target_model="gigayard"' -D 'view_mode="cutaway_section"'

render_png "09_print_plates_overview" "0,-560,860,0,22,24" \
    -D 'target_model="print_plate_overview"'

render_png "10_test_coupon_closeup" "37,-112,118,37,23,4" \
    -D 'target_model="test_coupon"'

# =============================================================================
# 6. COPY HARDWARE MANIFEST, ERC REPORT & BUILD README TO public/scad/
# =============================================================================
copy_if_exists() {
    local src="$1"
    local dst="$2"
    if [[ -f "$src" ]]; then
        cp "$src" "$dst"
        echo "-> Copied $(basename "$src") -> public/scad/$(basename "$dst")"
    else
        echo "   WARNING: optional hardware artifact missing: $src" >&2
    fi
}

copy_if_exists "$ROOT_DIR/hardware/parts_manifest.json"         "$PUB_SCAD/parts_manifest.json"
copy_if_exists "$ROOT_DIR/hardware/electrical/erc_report.json"  "$PUB_SCAD/erc_report.json"
copy_if_exists "$ROOT_DIR/hardware/PRINT_AND_BUILD_README.txt"  "$PUB_SCAD/PRINT_AND_BUILD_README.txt"

# =============================================================================
# 7. STL TRIANGLE COUNT, FILE SIZE, SIGNED VOLUME & < 15 MB WEB BUDGET AUDIT
# =============================================================================
echo ""
echo "-> Checking exported STL triangle counts, sizes, signed volumes & public/scad/ budget..."
python3 - "$ROOT_DIR" <<'PY'
import glob, os, struct, sys

root_dir = sys.argv[1]
scad_dir = os.path.join(root_dir, "scad")
pub_scad = os.path.join(root_dir, "public", "scad")

stl_paths = sorted(
    glob.glob(os.path.join(scad_dir, "exports", "*.stl"))
    + glob.glob(os.path.join(scad_dir, "exports", "print", "*.stl"))
    + glob.glob(os.path.join(scad_dir, "exports", "asm", "*.stl"))
)

bad_vol = []
for path in stl_paths:
    with open(path, "rb") as f:
        f.read(80)
        (n_tri,) = struct.unpack("<I", f.read(4))
        vol = 0.0
        for _ in range(n_tri):
            data = struct.unpack("<12fH", f.read(50))
            v0, v1, v2 = data[3:6], data[6:9], data[9:12]
            cx = v1[1]*v2[2] - v1[2]*v2[1]
            cy = v1[2]*v2[0] - v1[0]*v2[2]
            cz = v1[0]*v2[1] - v1[1]*v2[0]
            vol += (v0[0]*cx + v0[1]*cy + v0[2]*cz) / 6.0
    rel = os.path.relpath(path, scad_dir)
    size_mb = os.path.getsize(path) / (1024 * 1024)
    if vol <= 0:
        bad_vol.append((rel, vol))
    vol_str = f"{vol/1e9:9.3f} m^3" if abs(vol) >= 1e7 else f"{vol:11.1f} mm^3"
    print(f"  {rel:44s} {n_tri:7d} tris | {size_mb:5.2f} MB | vol = {vol_str}")

if bad_vol:
    print(f"ERROR: Non-positive signed volume detected in: {bad_vol}", file=sys.stderr)
    sys.exit(1)

# Enforce public/scad/ total size < 15.0 MB
total_bytes = 0
for dirpath, _, filenames in os.walk(pub_scad):
    for fn in filenames:
        total_bytes += os.path.getsize(os.path.join(dirpath, fn))
total_mb = total_bytes / (1024 * 1024)
print(f"\npublic/scad/ total asset size: {total_mb:.2f} MB (budget < 15.00 MB)")
if total_mb >= 15.0:
    print(f"ERROR: public/scad/ exceeds 15 MB web budget ({total_mb:.2f} MB)!", file=sys.stderr)
    sys.exit(1)
PY

echo "Done! All exports are in scad/exports/ and web assets in public/scad/."
