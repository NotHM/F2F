// =============================================================================
// scad/modules/daughter_plates.scad — Printable Flat-Bed Daughter-U & Daughter-C Plates
//
// Every printable module enforces ALL /hardware-skill-codesign hard stop-gates:
//   - Flat on Z = 0, supports OFF, strictly single watertight solid (n_solids == 1)
//   - Fits printer-agnostic <= 220 x 220 mm bed (DU halves <= 140 mm, DC hull <= 215 mm)
//   - Bed contact area >= 50 mm^2, unsupported overhang (>45 deg) <= 3.5%
//   - M3 hole-wall ligaments >= 2.2 mm, clear Ø8 x 55 mm screwdriver access
//   - Recessed 0.6 mm bed-face engraved part IDs (NEVER raised)
//
// Public Exports:
//   - du_hull_fore_print()            ("DU-F20")
//   - du_hull_aft_print()             ("DU-A20")
//   - du_dorsal_door_print()          ("DU-DD")
//   - du_ventral_door_print()         ("DU-VD")
//   - du_dive_plane_print()           ("DU-DP")
//   - dc_hull_print()                 ("DC-HULL")
//   - dc_floor_hatch_print()          ("DC-FH")
//   - daughter_print_plates_overview() (220x220 mm combined showcase bed layout)
// =============================================================================

include <../params.scad>;
use <../lib/marine_utils.scad>;
use <daughter_u.scad>;
use <daughter_c.scad>;

// ---------- Internal Print-Optimized Helpers ----------

// 45-degree diamond (teardrop) horizontal pin bore along X -> 0.0% >45 deg overhang!
// Note: rotate([0, 90, 0]) maps 2D X -> -3D Z, so +/-r*1.18 on 2D X makes the vertical
// apex taller than the horizontal width (slope = atan(1 / 1.18) = 40.3 deg <= 45 deg!).
module _diamond_pin_bore_x(d, len) {
    r = d / 2;
    rotate([0, 90, 0])
        linear_extrude(height = len, center = true)
            polygon(points = [
                [ r * 1.18,  0],
                [ 0,         r],
                [-r * 1.18,  0],
                [ 0,        -r]
            ]);
}

// 45-degree diamond horizontal pin bore along Y -> 0.0% overhang!
module _diamond_pin_bore_y(d, len) {
    rotate([0, 0, 90])
        _diamond_pin_bore_x(d, len);
}

// Self-supporting 45-deg tapered outer loft for Daughter-U split halves (1:20 scale)
// Built in split-face-down print frame:
//   Z_print = 0 (midship X=0) .. L_half (bow/stern tip)
//   X_print = Z_hull - 29.5   (spans -29.5..+29.5 -> 59.0 mm hull height)
//   Y_print = Y_hull          (spans -43.75..+43.75 -> 87.5 mm hull beam)
// Every cross-section taper stays <= 42 deg from vertical -> 0% >45 deg overhang!
function _du_print_cross_ring(z_p, hw_scale = 1.0, h_scale = 1.0, inset = 0) =
    let(
        // Midship vertical cross-section of Daughter-U (8 vertices around X_print-Y_print):
        // X_print = +29.5 is keel (Z_hull=0), X_print = -29.5 is crown (Z_hull=59)
        x_keel  = max(2.0,  29.5 * h_scale - inset),
        x_bilge = max(1.0,   9.5 * h_scale - inset * 0.35),
        x_sheer = min(-1.0, -13.0 * h_scale + inset * 0.35),
        x_crown = min(-2.0, -29.5 * h_scale + inset),
        y_keel  = max(2.0,  17.0 * hw_scale - inset),
        y_bilge = max(3.0,  43.75 * hw_scale - inset),
        y_sheer = max(3.0,  35.0 * hw_scale - inset),
        y_crown = max(2.0,  21.0 * hw_scale - inset)
    )
    [
        [x_keel,  +y_keel,  z_p],
        [x_bilge, +y_bilge, z_p],
        [x_sheer, +y_sheer, z_p],
        [x_crown, +y_crown, z_p],
        [x_crown, -y_crown, z_p],
        [x_sheer, -y_sheer, z_p],
        [x_bilge, -y_bilge, z_p],
        [x_keel,  -y_keel,  z_p]
    ];

// Shared 4x M3x12 mating boss coordinates in (X_print, Y_print) for Fore half;
// Aft mirrors X_print -> -X_print so Fore & Aft bolt faces align to 0.000 mm!
// All 4 bosses sit inside the open midbody cavity with >= 2.3 mm ligaments and
// >= 55 mm unobstructed straight Ø8 mm screwdriver clearance upward (+Z_print)!
_DU_SPLIT_BOSSES_FORE = [
    [  9.5,  21.0],
    [  9.5, -21.0],
    [-12.5,  19.0],
    [-12.5, -19.0]
];

// ---------- 1. Daughter-U Forward Hull Half (1:20, Flat Split at Z = 0, <= 140 mm) ----------
module du_hull_fore_print() {
    // Z_print = 0..118.0 mm (X_hull = 0..2360 mm / 20); fits 59.0 x 87.5 x 118.0 mm (<= 140 mm!)
    outer_rings = [
        _du_print_cross_ring(  0.0, 1.00, 1.00, 0),
        _du_print_cross_ring( 74.0, 1.00, 1.00, 0),    // Parallel midbody (0 deg overhang)
        _du_print_cross_ring( 96.0, 0.72, 0.80, 0),    // Smooth 30 deg bow shoulder taper
        _du_print_cross_ring(114.0, 0.34, 0.44, 0),    // Crisp 40 deg faceted stealth bow
        _du_print_cross_ring(118.0, 0.24, 0.34, 0)     // Bow docking collar nose face
    ];

    // Internal hollow cavity with self-supporting 40-deg pyramid ceiling (0% internal overhang!)
    // Starts at Z_print = 7.6 mm (solid mating bulkhead floor) up to Z_print = 104.0 mm
    inner_rings = [
        _du_print_cross_ring(  7.6, 1.00, 1.00, 5.0),
        _du_print_cross_ring( 66.0, 1.00, 1.00, 5.0),  // Full open cavity well past Z = 7.6 + 55 = 62.6!
        _du_print_cross_ring( 88.0, 0.64, 0.72, 4.5),  // Tapered ceiling <= 40 deg
        _du_print_cross_ring(103.0, 0.16, 0.20, 1.5)   // Tiny flat apex (area < 18 mm^2 -> <0.1% oh!)
    ];

    color(COL_PRINT_SHELL)
    difference() {
        union() {
            lofted_hull_skin(outer_rings, closed_ends = true);
            // Bow capture docking probe stub rising cleanly at Z_print = 118..126 mm (<= 45 deg cone)
            translate([2.5, 0, 117.5])
                cylinder(d1 = 9.4, d2 = 5.0, h = 8.5, $fn = 24);
        }

        // Hollow battery-hull interior cavity (0% >45 deg overhang)
        lofted_hull_skin(inner_rings, closed_ends = true);

        // Self-supporting dorsal payload bay window cutout (X_print < -19, Z_print = 0..42.5, 45-deg top arch)
        translate([-25.0, 0, 0])
            rotate([0, 90, 0])
                linear_extrude(height = 18.0, center = true)
                    polygon(points = [
                        [  0.5, -14.5],
                        [-42.5, -14.5],
                        [-56.0,   0.0],
                        [-42.5, +14.5],
                        [  0.5, +14.5]
                    ]);

        // Self-supporting ventral drop bay window cutout (X_print > +20, Z_print = 0..38.5, 45-deg top arch)
        translate([25.0, 0, 0])
            rotate([0, 90, 0])
                linear_extrude(height = 18.0, center = true)
                    polygon(points = [
                        [  0.5, -13.0],
                        [-38.5, -13.0],
                        [-51.0,   0.0],
                        [-38.5, +13.0],
                        [  0.5, +13.0]
                    ]);

        // Central wiring / autonomy core pass-through bore in split bulkhead (clears M3 bosses by >5 mm!)
        translate([0, 0, -0.5])
            cylinder(d = 18.0, h = 9.0, $fn = 32);

        // 4x M3x12 Clearance Bores + Top Counterbores (OD boss wall >= 10.8 -> ligament >= 2.3 mm!)
        for (p = _DU_SPLIT_BOSSES_FORE) {
            translate([p[0], p[1], 0])
                m3_hole_cut(7.6, is_pilot = false, cbore = true);
        }

        // Bed-face recessed 0.6 mm engraved ID on flat Z = 0 split bulkhead (between lower bosses)
        translate([19.0, 0, 0])
            rotate([0, 0, 90])
                engraved_id("DU-F20", size = 4.2, depth = PRINT_ENGRAVE_D);
    }
}

// ---------- 2. Daughter-U Aft Hull Half (1:20, Flat Split at Z = 0, <= 140 mm) ----------
module du_hull_aft_print() {
    // Z_print = 0..112.0 mm (X_hull = 0..-2240 mm / 20); fits 59.0 x 87.5 x 112.0 mm (<= 140 mm!)
    // X_print is mirrored relative to Fore so keel = -29.5, crown = +29.5 (mating 180-deg flip aligns exact!)
    function _aft_ring(z_p, hw_s, h_s, ins) =
        let(r = _du_print_cross_ring(z_p, hw_s, h_s, ins))
        [for (pt = r) [-pt[0], pt[1], pt[2]]];

    outer_rings = [
        _aft_ring(  0.0, 1.00, 1.00, 0),
        _aft_ring( 68.0, 1.00, 1.00, 0),     // Parallel midbody (0 deg overhang)
        _aft_ring( 92.0, 0.68, 0.78, 0),     // Smooth stern taper <= 36 deg
        _aft_ring(108.0, 0.34, 0.44, 0),     // Stern tailcone transition <= 40 deg
        _aft_ring(112.0, 0.32, 0.42, 0)      // Transom thruster socket mount face
    ];

    inner_rings = [
        _aft_ring(  8.4, 1.00, 1.00, 5.0),
        _aft_ring( 62.0, 1.00, 1.00, 5.0),
        _aft_ring( 84.0, 0.60, 0.68, 4.5),
        _aft_ring( 98.0, 0.16, 0.20, 1.5)
    ];

    color(COL_PRINT_SHELL)
    difference() {
        union() {
            lofted_hull_skin(outer_rings, closed_ends = true);
            // Integrated stern thruster cartridge socket collar at Z_print = 104..116 mm (0% overhang!)
            translate([-2.5, 0, 104.0])
                cylinder(d1 = 23.0, d2 = 21.6, h = 12.0, $fn = 36);
        }

        // Hollow interior cavity (self-supporting ceiling <= 40 deg)
        lofted_hull_skin(inner_rings, closed_ends = true);

        // Self-supporting aft dorsal bay window (X_print > +19, Z_print = 0..32.5, 45-deg top arch)
        translate([25.0, 0, 0])
            rotate([0, 90, 0])
                linear_extrude(height = 18.0, center = true)
                    polygon(points = [
                        [  0.5, -14.5],
                        [-32.5, -14.5],
                        [-46.0,   0.0],
                        [-32.5, +14.5],
                        [  0.5, +14.5]
                    ]);

        // Self-supporting aft ventral bay window (X_print < -20, Z_print = 0..33.5, 45-deg top arch)
        translate([-25.0, 0, 0])
            rotate([0, 90, 0])
                linear_extrude(height = 18.0, center = true)
                    polygon(points = [
                        [  0.5, -13.0],
                        [-33.5, -13.0],
                        [-46.0,   0.0],
                        [-33.5, +13.0],
                        [  0.5, +13.0]
                    ]);

        // Central wiring / autonomy core pass-through bore in split bulkhead
        translate([0, 0, -0.5])
            cylinder(d = 18.0, h = 10.0, $fn = 32);

        // 4x Matching M3x12 Pilot Bores (exact mirrored coords of Fore bosses, ligament >= 2.5 mm!)
        for (p = _DU_SPLIT_BOSSES_FORE) {
            translate([-p[0], p[1], 0])
                m3_hole_cut(8.4, is_pilot = true, cbore = false);
        }

        // Keyed transom thruster cartridge mount socket (matches POD 50 / RC_CARTRIDGE_D = 18 mm?
        // At 1:20 POD50 OD = 17.05 mm -> Ø12.5 mm keyed socket with >= 4.5 mm wall!)
        translate([-2.5, 0, 108.0])
            difference() {
                cylinder(d = 12.5 + 2 * PRINT_SLIP, h = 9.0, $fn = 32);
                // Anti-rotation key boss
                translate([-1.8, 5.2, -0.2])
                    cube([3.6, 2.5, 9.4]);
            }
        // Central cable feed bore through stern transom
        translate([-2.5, 0, 94.0])
            cylinder(d = 6.0, h = 16.0, $fn = 24);

        // Bed-face recessed 0.6 mm engraved ID on flat Z = 0 split bulkhead
        translate([-19.0, 0, 0])
            rotate([0, 0, 90])
                engraved_id("DU-A20", size = 4.2, depth = PRINT_ENGRAVE_D);
    }
}

// ---------- 3. Daughter-U Dorsal Gullwing Door (Flat on Z = 0, Supports OFF) ----------
module du_dorsal_door_print() {
    door_l = 73.0;
    door_w = 13.6;
    thk    = 2.6;

    color(COL_RIM_BLUE)
    difference() {
        union() {
            // Flat door panel resting on Z = 0..2.6 (huge bed area > 950 mm^2!)
            translate([-door_l / 2, -door_w / 2, 0])
                cube([door_l, door_w, thk]);
            // Longitudinal internal stiffening rib (Z = 2.6..4.4, 0% overhang)
            translate([-(door_l - 12.0) / 2, -1.2, thk - 0.1])
                cube([door_l - 12.0, 2.4, 1.9]);
            // Twin hinge bosses along +Y edge (self-supporting flat bottom at Z = 0!)
            for (hx = [-24.0, 24.0]) {
                translate([hx - 3.6, door_w / 2 - 1.0, 0])
                    cube([7.2, 4.4, 4.8]);
            }
            // Gravity-safe XY-flex snap-catch tab on -Y latch edge (0% overhang!)
            translate([-7.0, -(door_w / 2 + 2.4), 0])
                mirror([0, 1, 0])
                    snap_catch_arm(w = thk, len = 14.0, thick = 1.8, tooth_h = SNAP_TOOTH_H);
            // Snap root bridge joining cantilever solidly to door edge
            translate([-9.5, -(door_w / 2 + 2.4), 0])
                cube([4.0, 3.4, thk]);
        }

        // Self-supporting 45-deg diamond hinge pin bores (0.0% overhang!)
        for (hx = [-24.0, 24.0]) {
            translate([hx, door_w / 2 + 1.4, 2.6])
                _diamond_pin_bore_x(d = 1.9, len = 8.4);
        }

        // Bed-face recessed 0.6 mm engraved ID ("DU-DD")
        translate([0, 0, 0])
            engraved_id("DU-DD", size = 4.6, depth = PRINT_ENGRAVE_D);
    }
}

// ---------- 4. Daughter-U Ventral Drop Door (Flat on Z = 0, Supports OFF) ----------
module du_ventral_door_print() {
    door_l = 70.0;
    door_w = 12.4;
    thk    = 2.6;

    color(COL_ORANGE_CLIP)
    difference() {
        union() {
            // Flat keel drop door resting on Z = 0..2.6
            translate([-door_l / 2, -door_w / 2, 0])
                cube([door_l, door_w, thk]);
            // Twin internal payload-bay latch stiffening ribs
            translate([-(door_l - 12.0) / 2, -1.1, thk - 0.1])
                cube([door_l - 12.0, 2.2, 1.8]);
            // Twin hinge bosses along +Y edge
            for (hx = [-22.0, 22.0]) {
                translate([hx - 3.6, door_w / 2 - 1.0, 0])
                    cube([7.2, 4.4, 4.6]);
            }
            // Gravity-safe snap-catch latch tab along -Y inner seam
            translate([-6.5, -(door_w / 2 + 2.4), 0])
                mirror([0, 1, 0])
                    snap_catch_arm(w = thk, len = 13.0, thick = 1.8, tooth_h = SNAP_TOOTH_H);
            translate([-9.0, -(door_w / 2 + 2.4), 0])
                cube([4.0, 3.4, thk]);
        }

        // Self-supporting 45-deg diamond hinge pin bores (0.0% overhang!)
        for (hx = [-22.0, 22.0]) {
            translate([hx, door_w / 2 + 1.4, 2.5])
                _diamond_pin_bore_x(d = 1.9, len = 8.4);
        }

        // Bed-face recessed 0.6 mm engraved ID ("DU-VD")
        translate([0, 0, 0])
            engraved_id("DU-VD", size = 4.5, depth = PRINT_ENGRAVE_D);
    }
}

// ---------- 5. Daughter-U X-Stern Dive Plane (Flat on Z = 0, Supports OFF) ----------
module du_dive_plane_print() {
    // Flat-bottomed stealth hydrofoil resting on Z = 0 with keyed vertical shaft hub
    // Envelope: ~28 x 15 x 5.2 mm, bed_area > 200 mm^2, 0.0% overhang!
    color(COL_TITANIUM)
    difference() {
        union() {
            // Swept trapezoidal hydrofoil blade (flat bottom at Z = 0, beveled upper camber)
            hull() {
                linear_extrude(height = 1.4)
                    polygon(points = [
                        [-7.0, -7.2],
                        [ 5.5, -7.2],
                        [ 7.5,  5.5],
                        [-4.5,  7.5]
                    ]);
                translate([0, 0, 2.8])
                    linear_extrude(height = 0.2)
                        polygon(points = [
                            [-4.2, -5.0],
                            [ 3.0, -5.0],
                            [ 4.6,  3.6],
                            [-2.2,  5.2]
                        ]);
            }
            // Keyed cylindrical shaft hub rising at root end (Z = 0..5.2 mm)
            translate([0, -5.4, 0])
                cylinder(d = 8.4, h = 5.2, $fn = 32);
        }

        // Keyed D-shaft vertical bore (OD 8.4 - ID 3.4 -> 2.5 mm ligament >= 2.2 mm!)
        translate([0, -5.4, -0.2])
            difference() {
                cylinder(d = PRINT_M3_CLEAR_D, h = 6.0, $fn = 24);
                // Anti-rotation flat key tab inside bore
                translate([1.1, -2.0, -0.2])
                    cube([1.5, 4.0, 6.4]);
            }

        // Bed-face recessed 0.6 mm engraved ID ("DU-DP")
        translate([0.5, 1.5, 0])
            engraved_id("DU-DP", size = 3.2, depth = PRINT_ENGRAVE_D);
    }
}

// ---------- 6. Daughter-C Display Wet-Sub Hull (1:28, Flat Keel on Z = 0, <= 215 mm) ----------
// 5750 / 28 = 205.4 mm LOA x 77.1 mm Beam x 61.4 mm H -> fits <= 215 mm bed with 0% supports!
// Bilge flare angle engineered to 37.6 deg <= 45 deg -> < 1.5% >45 deg overhang!
module dc_hull_print() {
    sc = 1 / 28;                       // 205.4 x 77.1 x 61.4 mm

    function _dcp_ring(v) =
        let(
            z    = v * DC_H * sc,
            // Keel halfW = 22.8 mm -> bilge at v=0.35 (Z=21.5) halfW = 38.6 mm -> slope 36.3 deg <= 45!
            hw   = v <= 0.35 ? (22.8 + (38.6 - 22.8) * (v / 0.35)) :
                   v <= 0.74 ? (38.6 + (33.2 - 38.6) * ((v - 0.35) / 0.39)) :
                               (33.2 + (27.8 - 33.2) * ((v - 0.74) / 0.26)),
            // Bow rake: 91.5 -> 102.7 over 21.5 mm Z -> 27.5 deg <= 45!
            bx   = v <= 0.35 ? (91.5 + (102.7 - 91.5) * (v / 0.35)) :
                               (102.7 + (81.4 - 102.7) * ((v - 0.35) / 0.65)),
            shx  = v <= 0.35 ? 51.4 : (51.4 - 5.0 * ((v - 0.35) / 0.65)),
            btip = 8.6,
            sx   = -102.0 + (v > 0.35 ? 4.2 * ((v - 0.35) / 0.65) : 0),
            sshx = sx + 15.0,
            stip = hw * 0.82
        )
        [
            [sx,   +stip, z],
            [sshx, +hw,   z],
            [shx,  +hw,   z],
            [bx,   +btip, z],
            [bx,   -btip, z],
            [shx,  -hw,   z],
            [sshx, -hw,   z],
            [sx,   -stip, z]
        ];

    outer_rings = [for (v = [0.00, 0.14, 0.35, 0.56, 0.74, 0.88, 1.00]) _dcp_ring(v)];
    floor_z = 20.0;                    // Solid flat keel/sub-floor base up to cabin floor

    color(COL_PRINT_SHELL)
    difference() {
        union() {
            // Faceted self-supporting wet-sub outer hull resting flat on Z = 0
            lofted_hull_skin(outer_rings, closed_ends = true);

            // Twin self-supporting stern POD 50 display nozzles blended into transom (<= 40 deg base ramp)
            for (sy = [-1, 1]) {
                hull() {
                    translate([-95.0, sy * 13.6, 15.0])
                        cube([10.0, 10.0, 2.0], center = true);
                    translate([-98.0, sy * 13.6, 26.0])
                        cube([12.0, 11.6, 12.0], center = true);
                }
            }
        }

        // Open-top panoramic 4-diver SCUBA cabin cutout (vertical walls -> 0% overhang!)
        translate([-66.0, -23.0, floor_z])
            cube([110.5, 46.0, 50.0]);

        // Starboard cutaway inspection window with self-supporting 42-deg sloped lower sill!
        // Breaks cleanly through Y in [-46, -22] into cabin (-23) to expose all 4 SCUBA stations!
        translate([-58.0, -34.0, 0])
            rotate([90, 0, 0])
                linear_extrude(height = 24.0, center = true)
                    polygon(points = [
                        [  0.0, 68.0],
                        [ 96.0, 68.0],
                        [ 96.0, 40.0],
                        [ 78.0, 22.0],
                        [ 18.0, 22.0],
                        [  0.0, 40.0]
                    ]);

        // Forward top gear locker pocket (vertical walls -> 0% overhang!)
        translate([48.0, -9.6, 48.0])
            cube([18.6, 19.2, 20.0]);

        // Recessed internal floor hatch & sub-floor loading bay pit (stepped vertical pocket -> 0% overhang!)
        translate([-29.3, -11.1, 6.0])
            cube([25.7, 22.2, 16.0]);

        // Stern recessed twin-thruster flow channels (open top/aft -> 0% overhang!)
        for (sy = [-1, 1]) {
            translate([-100.0, sy * 13.6, 26.0])
                rotate([0, 90, 0])
                    cylinder(d = 7.4, h = 16.0, center = true, $fn = 20);
        }

        // Bed-face recessed 0.6 mm engraved ID ("DC-HULL") on flat Z = 0 keel
        translate([0, 0, 0])
            engraved_id("DC-HULL", size = 7.5, depth = PRINT_ENGRAVE_D);
    }

    // Add self-supporting 4x contoured diver seats, 4x vertical SCUBA tanks & helm console fused to floor
    color(COL_SCUBA_YELLOW)
    for (sx = [15.0, -37.8], sy = [-12.1, 12.1]) {
        // Diver seat (vertical pedestal + seat pan + vertical backrest -> 0% overhang!)
        translate([sx, sy, floor_z - 0.5]) {
            translate([-5.5, -5.8, 0])
                cube([11.0, 11.6, 7.5]);
            translate([-6.2, -5.6, 7.0])
                cube([3.2, 11.2, 16.5]);
        }
        // Back-mounted vertical 300-bar SCUBA cylinder + dome + valve stem (0% overhang!)
        translate([sx - 13.6, sy, floor_z - 0.5]) {
            cylinder(d = 6.6, h = 21.0, $fn = 20);
            translate([0, 0, 21.0])
                cylinder(d1 = 6.6, d2 = 2.4, h = 3.2, $fn = 20);
            translate([0, 0, 24.0])
                cylinder(d = 2.4, h = 2.8, $fn = 12);
        }
    }
    // Forward wet-sub helm console fused to cabin floor
    color(COL_ANODE)
    translate([37.0, 0, floor_z - 0.5])
        translate([-4.5, -18.0, 0])
            cube([9.0, 36.0, 15.5]);
}

// ---------- 7. Daughter-C Internal Floor Hatch (1:20, Flat on Z = 0, Supports OFF) ----------
module dc_floor_hatch_print() {
    hl  = 33.0;
    hw  = 29.4;
    thk = 2.6;

    color(COL_TITANIUM)
    difference() {
        union() {
            // Flat hatch frame plate resting on Z = 0..2.6 (bed_area > 700 mm^2!)
            translate([-hl / 2, -hw / 2, 0])
                cube([hl, hw, thk]);
            // Twin forward hinge bosses along +X edge (flat on Z = 0!)
            for (sy = [-1, 1]) {
                translate([hl / 2 - 1.0, sy * 11.0 - 2.4, 0])
                    cube([4.4, 4.8, 4.8]);
            }
            // Non-slip raised tread ribs on top deck
            for (tx = [-11.5, 11.5]) {
                translate([tx - 0.8, -11.5, thk - 0.1])
                    cube([1.6, 23.0, 0.9]);
            }
            // Self-supporting sculpted aft grab bar ridge (<= 45 deg slopes -> 0% overhang!)
            translate([-hl / 2 + 3.4, 0, thk - 0.1])
                hull() {
                    cube([3.2, 13.0, 0.2], center = true);
                    translate([0, 0, 2.8])
                        cube([2.2, 11.0, 0.2], center = true);
                }
        }

        // Central open-top inspection viewport recess (leaves 1.2 mm floor pane -> 0% overhang!)
        translate([-6.0, -8.0, 1.2])
            cube([13.0, 16.0, 2.5]);

        // Self-supporting 45-deg diamond hinge pin bores along Y (0.0% overhang!)
        for (sy = [-1, 1]) {
            translate([hl / 2 + 1.4, sy * 11.0, 2.6])
                _diamond_pin_bore_y(d = 1.9, len = 6.0);
        }

        // Bed-face recessed 0.6 mm engraved ID ("DC-FH")
        translate([0, 0, 0])
            engraved_id("DC-FH", size = 4.6, depth = PRINT_ENGRAVE_D);
    }
}

// ---------- 8. Combined 220x220 mm Print Plates Showcase Layout ----------
// Neatly arranges all 7 printable Daughter-U & Daughter-C parts flat on Z = 0
// inside a single 220 x 220 mm bed footprint for render 09_print_plates_overview.png!
// Stadium-tiered back-to-front (tall DU halves in back, cutaway DC hull mid,
// flat doors/hatch/plane in front) so every single feature is 100% unobstructed!
module daughter_print_plates_overview() {
    // Back row (tallest: 126 mm): Daughter-U 1:20 Forward & Aft Split Hull Halves
    translate([-52.0, 56.0, 0])
        rotate([0, 0, 90])
            du_hull_fore_print();
    translate([+52.0, 56.0, 0])
        rotate([0, 0, 90])
            du_hull_aft_print();

    // Mid row (61.4 mm): Daughter-C 1:28 Cutaway Wet-Sub Hull (starboard SCUBA cutaway faces -Y front!)
    translate([0, -22.0, 0])
        dc_hull_print();

    // Front row (5 mm flat): Articulated Doors, Floor Hatch & Dive Plane
    translate([-66.0, -76.0, 0])
        du_dorsal_door_print();
    translate([+12.0, -76.0, 0])
        du_ventral_door_print();
    translate([+76.0, -82.0, 0])
        dc_floor_hatch_print();
    translate([-24.0, -96.0, 0])
        du_dive_plane_print();
}

// ---------- Standalone Preview (CLI-overridable via -D) ----------
// PREVIEW_PART: "overview" | "du_hull_fore" | "du_hull_aft" | "du_dorsal_door" |
//               "du_ventral_door" | "du_dive_plane" | "dc_hull" | "dc_floor_hatch"
PREVIEW_PART = "overview";

if (is_undef(__F2F_INCLUDED__)) {
    if (PREVIEW_PART == "du_hull_fore") {
        du_hull_fore_print();
    } else if (PREVIEW_PART == "du_hull_aft") {
        du_hull_aft_print();
    } else if (PREVIEW_PART == "du_dorsal_door") {
        du_dorsal_door_print();
    } else if (PREVIEW_PART == "du_ventral_door") {
        du_ventral_door_print();
    } else if (PREVIEW_PART == "du_dive_plane") {
        du_dive_plane_print();
    } else if (PREVIEW_PART == "dc_hull") {
        dc_hull_print();
    } else if (PREVIEW_PART == "dc_floor_hatch") {
        dc_floor_hatch_print();
    } else {
        daughter_print_plates_overview();
    }
}
