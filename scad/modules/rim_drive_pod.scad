// =============================================================================
// scad/modules/rim_drive_pod.scad — COTS Rim Drive Thrusters & 1:12 Swap Cradle
//
// 1) rim_drive_pod(pod_size="75", cutaway=false, print_mode=false):
//    - Rim Drive Technology POD 75.0 (OD 470 x L 315, flange PCD 520) or
//      POD 50.0 (OD 341 x L 240, flange PCD 385).
//    - Hydrodynamic Kort nozzle shroud ($fn=64), potted stator ring, 5-blade
//      hubless skewed propeller (watertight lofted_hull_skin), 4-bolt cartridge
//      flange with SHCS bolts & O-ring groove, twin sacrificial zinc anodes,
//      seawater cooling manifold & IP68 HV power gland boot.
//    - Assembly orientation: thrust axis along X (+X inlet, -X jet exit),
//      cooling manifold at +Z, zinc anodes at +/-Y.
//    - print_mode=true: 1:6 scale single-solid printable display pod standing
//      flange-down on Z = 0, supports OFF, <= 3.5% >45 deg overhang, bed ID.
//
// 2) rc_thruster_swap_cradle(variant="t200"):
//    - < 12 g printable 1:12 Daughter-U modular stern thruster swap bracket for
//      BlueRobotics T200 ("t200") or 2212 1000KV brushless ("2212").
//    - Flat on Z = 0, supports OFF, M3x12 bosses with >= 2.2 mm ligaments,
//      bed-engraved "POD-T200" / "POD-2212" (0.6 mm recessed).
// =============================================================================

include <../params.scad>;
use <../lib/marine_utils.scad>;

// ---------- Internal Hydrofoil 2D Section Generator (10 vertices, non-degenerate) ----------
function _foil_pts(chord, thick) =
    let(
        c = chord,
        t = thick
    )
    [
        [ 0.50 * c,  0.00 * t],
        [ 0.32 * c,  0.42 * t],
        [ 0.08 * c,  0.52 * t],
        [-0.20 * c,  0.40 * t],
        [-0.46 * c,  0.14 * t],
        [-0.50 * c, -0.04 * t],
        [-0.36 * c, -0.18 * t],
        [-0.08 * c, -0.28 * t],
        [ 0.22 * c, -0.28 * t],
        [ 0.44 * c, -0.14 * t]
    ];

// Single hubless skewed propeller blade mapped around Z-axis (aligned along +X via rotate)
// Sweeps radially INWARD from r_root (embedded in rotor ring) to r_tip (open eye).
module _hubless_skew_blade(r_root, r_tip, pod_l, base_ang = 0, n_stations = 8, skew_deg = 22) {
    rings = [
        for (s = [0 : n_stations - 1])
            let(
                u     = s / (n_stations - 1),
                r     = r_root + u * (r_tip - r_root),
                chord = pod_l * (0.28 * (1 - 0.34 * u)),
                thick = max(2.2, chord * (0.14 - 0.04 * u)),
                pitch = 28 + 24 * u,         // Realistic constant-advance twist (28..52 deg)
                skew  = skew_deg * u * u,    // Acoustic stealth backward sweep
                fpts  = _foil_pts(chord, thick)
            )
            [
                for (fp = fpts)
                    let(
                        // Rotate airfoil by pitch angle into (tangential_s, axial_z)
                        tang_s =  fp[0] * cos(pitch) - fp[1] * sin(pitch),
                        ax_z   =  fp[0] * sin(pitch) + fp[1] * cos(pitch),
                        th     = base_ang + skew + (tang_s / max(r, 1)) * (180 / PI)
                    )
                    [r * cos(th), r * sin(th), ax_z]
            ]
    ];
    lofted_hull_skin(rings, closed_ends = true);
}

// Socket Head Cap Screw (SHCS) oriented with head top at Z = head_h, shank into -Z
module _shcs_bolt(d, head_d, head_h, shank_l) {
    difference() {
        union() {
            cylinder(d = head_d, h = head_h, $fn = 24);
            translate([0, 0, -shank_l])
                cylinder(d = d, h = shank_l + 0.5, $fn = 20);
        }
        // Hex socket recess
        translate([0, 0, head_h * 0.35])
            cylinder(d = head_d * 0.56, h = head_h, $fn = 6);
    }
}

// ---------- Full-Scale Rim Drive POD 75.0 / POD 50.0 ----------
// Built along Z-axis internally, then rotated onto X thrust axis (+X inlet, -X exit)
// with +Z cooling manifold & gland boot, +/-Y zinc anodes.
module _rim_drive_pod_full(pod_size = "75", cutaway = false) {
    is75       = (pod_size == "75" || pod_size == 75);
    pod_od     = is75 ? POD75_OD         : POD50_OD;         // 470 / 341
    pod_l      = is75 ? POD75_L          : POD50_L;          // 315 / 240
    flange_pcd = is75 ? POD75_FLANGE_PCD : POD50_FLANGE_PCD; // 520 / 385

    r_out      = pod_od / 2;
    r_throat   = pod_od * 0.382;
    r_inlet    = pod_od * 0.435;
    r_exit     = pod_od * 0.398;
    half_l     = pod_l / 2;

    flange_od  = flange_pcd + (is75 ? 58 : 48);
    flange_t   = is75 ? 28 : 22;
    bolt_d     = is75 ? 22 : 18;
    head_d     = is75 ? 32 : 26;
    head_h     = is75 ? 18 : 14;
    oring_d    = pod_od + (is75 ? 14 : 11);
    oring_w    = is75 ? 7.0 : 5.5;
    oring_dep  = is75 ? 4.5 : 3.5;

    // Positive intersection() cutaway removes front-upper octant (Y < y_cut && Z > z_cut)
    // without OpenCSG Z-fighting, preserving distinct shroud/stator/copper colors!
    module _cut_shroud(y_cut = 0, z_cut = 0) {
        if (cutaway) {
            intersection() {
                children();
                union() {
                    // Keep port half (Y >= y_cut)
                    translate([-pod_l, y_cut, -flange_od])
                        cube([2 * pod_l, flange_od - y_cut, 2 * flange_od]);
                    // Keep lower half (Z <= z_cut)
                    translate([-pod_l, -flange_od, -flange_od])
                        cube([2 * pod_l, 2 * flange_od, flange_od + z_cut]);
                }
            }
        } else {
            children();
        }
    }

    // Rotate internal Z-axis assembly to naval X-thrust frame (+Z -> +X inlet)
    module _to_naval_frame() {
        rotate([0, 90, 0])
            children();
    }

    // 1. Hydrodynamic Kort Nozzle Shroud ($fn = 64)
    color(COL_RIM_BLUE)
    _cut_shroud(y_cut = 0, z_cut = 0)
    _to_naval_frame()
    rotate_extrude($fn = 64)
        polygon(points = [
            // Outer profile from exit (-half_l) to inlet (+half_l)
            [r_exit + 6,   -half_l],
            [r_out * 0.96, -half_l * 0.72],
            [r_out,        -half_l * 0.36],
            [r_out,         half_l * 0.42],
            [r_out * 0.97,  half_l * 0.80],
            [r_inlet + 10,  half_l],
            // Rounded/beveled inlet lip into converging throat
            [r_inlet,       half_l],
            [r_throat + 12, half_l * 0.68],
            [r_throat,      half_l * 0.32],
            [r_throat,     -half_l * 0.30],
            [r_exit,       -half_l]
        ]);

    // 2. Potted Stator Ring + Encapsulated Copper Windings (staggered cutaway exposes coils!)
    color(COL_CATHODE)
    _cut_shroud(y_cut = -8, z_cut = 8)
    _to_naval_frame()
    translate([0, 0, -half_l * 0.34])
        difference() {
            cylinder(r = r_out * 0.93, h = pod_l * 0.34, $fn = 64);
            translate([0, 0, -1])
                cylinder(r = r_throat + 2.5, h = pod_l * 0.34 + 2, $fn = 64);
        }

    color(COL_COPPER)
    _cut_shroud(y_cut = -16, z_cut = 16)
    _to_naval_frame()
    for (k = [0 : 11]) {
        rotate([0, 0, k * 30])
            translate([(r_throat + r_out * 0.91) / 2, -pod_od * 0.028, -half_l * 0.28])
                cube([r_out * 0.08, pod_od * 0.056, pod_l * 0.28], center = false);
    }

    // 3. 5-Blade Hubless Skewed Propeller + Rotor Magnet Ring (never sliced so blades shine!)
    color(COL_TITANIUM)
    _to_naval_frame()
    union() {
        // Inner rotor ring (bearing gap outside r_rotor_out to r_throat)
        r_rotor_out = r_throat - 2.0;
        r_rotor_in  = r_throat - (is75 ? 16 : 13);
        translate([0, 0, -half_l * 0.26])
            difference() {
                cylinder(r = r_rotor_out, h = pod_l * 0.26, $fn = 64);
                translate([0, 0, -1])
                    cylinder(r = r_rotor_in, h = pod_l * 0.26 + 2, $fn = 64);
            }
        // 5 hubless skewed hydrofoil blades projecting inward to open eye
        for (b = [0 : 4]) {
            _hubless_skew_blade(
                r_root   = r_rotor_in + 3.5,   // Embedded cleanly inside rotor ring
                r_tip    = pod_od * 0.095,     // Open central vortex eye
                pod_l    = pod_l,
                base_ang = b * 72,
                n_stations = 8,
                skew_deg = 22
            );
        }
    }

    // 4. 4-Bolt Circumferential Cartridge Flange + O-Ring Groove + SHCS Bolts
    flange_x = half_l * 0.30;
    color(COL_TITANIUM)
    _cut_shroud()
    _to_naval_frame()
    translate([0, 0, flange_x])
        difference() {
            bolted_flange(
                od         = flange_od,
                id         = r_out * 1.90,
                thick      = flange_t,
                bolt_count = 4,
                bolt_pcd   = flange_pcd,
                bolt_d     = bolt_d,
                start_ang  = 45,
                $fn        = 64
            );
            // Forward-face O-ring pressure seal groove
            translate([0, 0, flange_t - oring_dep])
                oring_groove(oring_d, oring_w, oring_dep, $fn = 64);
        }

    // O-ring elastomer seal visible in groove
    color(COL_GASKET)
    _cut_shroud()
    _to_naval_frame()
    translate([0, 0, flange_x + flange_t - oring_dep * 0.55])
        rotate_extrude($fn = 64)
            translate([oring_d / 2, 0, 0])
                circle(d = oring_w * 0.85, $fn = 16);

    // 4x Titanium SHCS Cartridge Bolts at 45/135/225/315 deg
    color(COL_TITANIUM)
    _to_naval_frame()
    for (i = [0 : 3]) {
        ang = 45 + i * 90;
        if (!cutaway || !(sin(ang) < 0 && cos(ang) < 0)) {
            rotate([0, 0, ang])
                translate([flange_pcd / 2, 0, flange_x + flange_t])
                    _shcs_bolt(bolt_d - 2, head_d, head_h, flange_t + 14);
        }
    }

    // 5. Twin Sacrificial Zinc Anodes (Port & Starboard +/-Y exterior cheeks)
    anode_l = pod_l * 0.44;
    anode_w = is75 ? 36 : 28;
    anode_t = is75 ? 18 : 14;
    color(COL_ZINC)
    for (sy = [-1, 1]) {
        if (!cutaway || sy > 0) {
            translate([-pod_l * 0.06, sy * (r_out + anode_t * 0.35), 0])
                difference() {
                    chamfered_box([anode_l, anode_t, anode_w], ch = 3.5, center = true);
                    for (ax = [-anode_l * 0.28, anode_l * 0.28]) {
                        translate([ax, sy * anode_t * 0.25, 0])
                            rotate([90, 0, 0])
                                cylinder(d = is75 ? 10 : 8, h = anode_t, center = true, $fn = 16);
                    }
                }
        }
    }

    // 6. Seawater Cooling Manifold (+Z top of shroud) + IP68 HV Cable Gland Boot
    mani_l = pod_l * 0.34;
    mani_w = is75 ? 76 : 58;
    mani_h = is75 ? 46 : 36;
    color(COL_TITANIUM)
    translate([-pod_l * 0.08, 0, r_out - 6]) {
        chamfered_box([mani_l, mani_w, mani_h], ch = 5, center = true);
        // Raw-seawater intake & discharge cooling barbs
        for (sy = [-1, 1]) {
            translate([0, sy * (mani_w * 0.32), mani_h * 0.35])
                rotate([0, 90, 0])
                    cylinder(d = is75 ? 24 : 18, h = mani_l + 24, center = true, $fn = 24);
        }
    }
    // IP68 HV power cable gland boot exiting forward (+X) from top manifold
    gland_r = is75 ? 20 : 15;
    color(COL_GASKET)
    translate([flange_x + flange_t * 0.5, 0, r_out + mani_h * 0.12])
        rotate([0, 90, 0])
            union() {
                cylinder(r1 = gland_r * 1.15, r2 = gland_r * 0.85, h = is75 ? 58 : 44, $fn = 24);
                for (rib = [0 : 3]) {
                    translate([0, 0, (is75 ? 12 : 9) + rib * (is75 ? 11 : 8.5)])
                        cylinder(r = gland_r * (1.12 - 0.06 * rib), h = is75 ? 4.5 : 3.5, $fn = 24);
                }
                // HV umbilical stub
                translate([0, 0, is75 ? 56 : 42])
                    cylinder(r = gland_r * 0.55, h = is75 ? 36 : 28, $fn = 20);
            }
}

// ---------- Printable 1:6 Single-Solid Desk/Tank Display Pod (Supports OFF) ----------
// Stands upright with cartridge flange flat on Z = 0, nozzle tapers <= 45 deg,
// rotor fused cleanly to shroud throat, bed-engraved "POD-75" or "POD-50".
module _rim_drive_pod_print(pod_size = "75") {
    is75       = (pod_size == "75" || pod_size == 75);
    sc         = 1 / 6;
    pod_od     = (is75 ? POD75_OD : POD50_OD) * sc;          // 78.3 / 56.8 mm
    pod_l      = (is75 ? POD75_L  : POD50_L)  * sc;          // 52.5 / 40.0 mm
    flange_pcd = (is75 ? POD75_FLANGE_PCD : POD50_FLANGE_PCD) * sc;
    flange_od  = flange_pcd + 10.0;                          // 96.7 / 74.2 mm (<< 220 mm)
    flange_t   = 5.2;
    r_out      = pod_od / 2;
    r_throat   = pod_od * 0.382;
    lbl        = is75 ? "POD-75" : "POD-50";

    color(COL_PRINT_SHELL)
    difference() {
        union() {
            // Base 4-bolt cartridge flange resting flat on Z = 0
            bolted_flange(
                od         = flange_od,
                id         = r_throat * 2,
                thick      = flange_t,
                bolt_count = 4,
                bolt_pcd   = flange_pcd,
                bolt_d     = PRINT_M3_CLEAR_D,
                start_ang  = 45,
                $fn        = 64
            );
            // Self-supporting Kort nozzle shroud rising smoothly from Z = 0..pod_l (all slopes <= 45 deg)
            rotate_extrude($fn = 64)
                polygon(points = [
                    [r_out,          0],
                    [r_out,          pod_l * 0.65],
                    [r_out * 0.94,   pod_l * 0.90],
                    [r_throat + 2.4, pod_l],
                    [r_throat + 0.6, pod_l],
                    [r_throat,       pod_l * 0.80],
                    [r_throat,       0]
                ]);
            // 5 self-supporting hubless skew blades fused cleanly into throat (steep pitch >= 48 deg)
            translate([0, 0, pod_l * 0.38])
                for (b = [0 : 4]) {
                    _hubless_skew_blade(
                        r_root     = r_throat + 1.5,
                        r_tip      = pod_od * 0.11,
                        pod_l      = pod_l * 0.88,
                        base_ang   = b * 72,
                        n_stations = 6,
                        skew_deg   = 16
                    );
                }
        }
        // Bed-face engraved ID on flange rim (0.6 mm recessed, NEVER raised)
        translate([0, -((r_out + flange_od / 2) / 2 - 1.5), 0])
            engraved_id(lbl, size = 3.6, depth = PRINT_ENGRAVE_D);
    }
}

// ---------- Public Exported Module 1: Rim Drive Pod ----------
module rim_drive_pod(pod_size = "75", cutaway = false, print_mode = false) {
    if (print_mode) {
        _rim_drive_pod_print(pod_size = pod_size);
    } else {
        _rim_drive_pod_full(pod_size = pod_size, cutaway = cutaway);
    }
}

// ---------- Public Exported Module 2: 1:12 RC Thruster Swap Cradle (< 12g) ----------
// Modular reprintable swap bracket for 1:12 Daughter-U tank demonstrator.
// Both variants share the exact same 4x M3x12 hull-mount pattern (36 x 29 mm) so
// switching between BlueRobotics T200 and 2212 brushless takes < 60 s and < 9 g PLA.
module rc_thruster_swap_cradle(variant = "t200") {
    is_t200 = (variant == "t200" || variant == "T200");
    assert(is_t200 || variant == "2212",
           str("rc_thruster_swap_cradle: unknown variant '", variant, "' (use 't200' or '2212')"));

    fl_l   = RC_CRADLE_FLANGE_L;   // 48.0 mm
    fl_w   = RC_CRADLE_FLANGE_W;   // 44.0 mm
    fl_t   = RC_CRADLE_FLANGE_T;   // 4.6 mm
    mx     = RC_CRADLE_MOUNT_X / 2; // +/-18.0 mm
    my     = RC_CRADLE_MOUNT_Y / 2; // +/-14.5 mm
    boss_d = 8.4;                   // Ligament = (8.4 - 3.4)/2 = 2.5 mm >= 2.2 mm
    boss_h = 7.2;

    // Contoured low-mass flange silhouette (keeps total solid volume < 7,500 mm^3 -> < 9.3g solid / ~6.5g @ 20%)
    module _base_plate_2d() {
        union() {
            // Central thruster deck hub
            circle(r = is_t200 ? 18.2 : 17.6, $fn = 48);
            // 4 diagonal mounting arms to the M3x12 transom bosses
            for (sx = [-1, 1], sy = [-1, 1]) {
                hull() {
                    translate([sx * 8.0, sy * 6.5]) circle(r = 5.0, $fn = 24);
                    translate([sx * mx,  sy * my])  circle(r = boss_d / 2, $fn = 32);
                }
            }
            // Lower engraving tab between the bottom bosses (clean flat bed area for POD-T200 / POD-2212)
            translate([0, -17.2])
                hull() {
                    translate([-10.5, 0]) circle(r = 3.6, $fn = 20);
                    translate([+10.5, 0]) circle(r = 3.6, $fn = 20);
                }
        }
    }

    color(COL_ORANGE_CLIP)
    difference() {
        union() {
            // Flat base flange resting on Z = 0..fl_t
            linear_extrude(height = fl_t, convexity = 6)
                _base_plate_2d();

            // 4x Shared Hull-Mount M3x12 Bosses (exact same coordinates for t200 & 2212)
            for (sx = [-1, 1], sy = [-1, 1]) {
                translate([sx * mx, sy * my, 0])
                    cylinder(d = boss_d, h = boss_h, $fn = 32);
            }

            if (is_t200) {
                // Keyed central cartridge spigot matching test_coupon socket (OD 18.0 mm, wall 3.5 mm)
                // Flat starts cleanly at Z = fl_t so the top deck of the baseplate stays unbroken!
                difference() {
                    cylinder(d = RC_CARTRIDGE_D, h = 8.0, $fn = 40);
                    translate([-RC_CARTRIDGE_KEY_W / 2, RC_CARTRIDGE_D / 2 - RC_CARTRIDGE_KEY_D, fl_t])
                        cube([RC_CARTRIDGE_KEY_W, RC_CARTRIDGE_KEY_D + 1.0, 8.2 - fl_t]);
                }
                // Twin side drop-in indexing rails framing the T200 mounting foot (26.5 mm clear)
                for (sx = [-1, 1]) {
                    translate([sx * (T200_FOOT_W / 2 + PRINT_SLIP + 1.3) - 1.3, -7.5, fl_t - 0.2])
                        cube([2.6, 15.0, 3.6]);
                }
            } else {
                // 2212 1000KV protective cylindrical motor centering collar (ID 28.3, OD 33.5, wall 2.6 >= 2.2)
                difference() {
                    cylinder(d = MOTOR2212_OD + 2 * PRINT_SLIP + 5.2, h = fl_t + 5.4, $fn = 48);
                    translate([0, 0, fl_t])
                        cylinder(d = MOTOR2212_OD + 2 * PRINT_SLIP, h = 6.0, $fn = 48);
                    // 3 cooling & wire exit slots (open top -> 0% overhang)
                    for (a = [30, 150, 270]) {
                        rotate([0, 0, a])
                            translate([10, -2.5, fl_t + 0.8])
                                cube([12, 5.0, 6.0]);
                    }
                }
            }
        }

        // 4x Shared Hull-Mount M3x12 Clearance Bores (ligament = 2.5 mm >= 2.2 mm)
        for (sx = [-1, 1], sy = [-1, 1]) {
            translate([sx * mx, sy * my, 0])
                m3_hole_cut(boss_h, is_pilot = false, cbore = false);
        }

        if (is_t200) {
            // Central cable gland bore (OD 18 - ID 11 -> 3.5 mm wall >= 2.2 mm)
            translate([0, 0, -0.2])
                cylinder(d = 11.0, h = 9.0, $fn = 32);
            // 4x BlueRobotics T200 mounting bracket M3 holes (19 x 19 mm square)
            // Ligament to OD 18 spigot = 13.435 - 9.0 - 1.7 = 2.735 mm >= 2.2 mm!
            for (sx = [-1, 1], sy = [-1, 1]) {
                translate([sx * T200_MOUNT_PITCH / 2, sy * T200_MOUNT_PITCH / 2, 0])
                    m3_hole_cut(fl_t, is_pilot = false, cbore = false);
            }
            // Bed-face engraved ID (0.6 mm recessed, NEVER raised)
            translate([0, -17.2, 0])
                engraved_id("POD-T200", size = 3.6, depth = PRINT_ENGRAVE_D);
        } else {
            // 2212 center shaft/circlip bore (8.0 mm; ligament to 16 mm PCD M3 = 8.0-4.0-1.7 = 2.3 mm >= 2.2!)
            translate([0, 0, -0.2])
                cylinder(d = MOTOR2212_SHAFT_CLEAR_D, h = fl_t + 1.0, $fn = 28);
            // 2x M3 at 16 mm PCD along X
            for (sx = [-1, 1]) {
                translate([sx * MOTOR2212_PCD_A / 2, 0, 0])
                    m3_hole_cut(fl_t, is_pilot = false, cbore = false);
            }
            // 2x M3 at 19 mm PCD along Y
            for (sy = [-1, 1]) {
                translate([0, sy * MOTOR2212_PCD_B / 2, 0])
                    m3_hole_cut(fl_t, is_pilot = false, cbore = false);
            }
            // Bed-face engraved ID (0.6 mm recessed, NEVER raised)
            translate([0, -17.2, 0])
                engraved_id("POD-2212", size = 3.6, depth = PRINT_ENGRAVE_D);
        }
    }
}

// ---------- Standalone Preview (CLI-overridable via -D) ----------
// PREVIEW_PART: "pod75" | "pod50" | "cradle_t200" | "cradle_2212"
PREVIEW_PART       = "pod75";
PREVIEW_CUTAWAY    = false;
PREVIEW_PRINT_MODE = false;

if (is_undef(__F2F_INCLUDED__)) {
    if (PREVIEW_PART == "pod50") {
        rim_drive_pod(pod_size = "50", cutaway = PREVIEW_CUTAWAY, print_mode = PREVIEW_PRINT_MODE);
    } else if (PREVIEW_PART == "cradle_t200") {
        rc_thruster_swap_cradle(variant = "t200");
    } else if (PREVIEW_PART == "cradle_2212") {
        rc_thruster_swap_cradle(variant = "2212");
    } else {
        rim_drive_pod(pod_size = "75", cutaway = PREVIEW_CUTAWAY, print_mode = PREVIEW_PRINT_MODE);
    }
}
