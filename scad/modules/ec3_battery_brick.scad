// =============================================================================
// scad/modules/ec3_battery_brick.scad — 0.10 m^3 Interdigitated ec^3 Brick
// Reference: Stefaniuk et al. (MIT PNAS 2025) & Wu, Zhong & Ren (ACS Nano 2026)
//
// Full-scale envelope: 500 x 400 x 500 mm (exact 0.10 m^3 active unit)
//   - Outer LC^3 marine concrete armor shell + tongue-and-groove dovetail keys
//   - 2x vertical BFRP segmental post-tensioning tendon ducts
//   - Dielectric polyurea/epoxy marine barrier liner
//   - Interdigitated alternating anode / cathode conductive nCB-cement fingers
//   - Continuous sinusoidal mortar electrolyte separator
//   - Twin top copper (+) / (-) collector busbars with recessed terminal pads
//
// Print-scale mode (print_scale = true):
//   - Exact 1:5 scale (100 x 80 x 100 mm body + 7 mm matching dovetail tongue)
//   - Single watertight cutaway solid resting flat on Z = 0, supports OFF,
//     <= 3.5% >45 deg overhang, bed-engraved "EC3-1:5" (0.6 mm recessed)
// =============================================================================

include <../params.scad>;
use <../lib/marine_utils.scad>;

// 2D dovetail profile projecting along +X from X = 0 to X = depth (centered in Y)
module ec3_dovetail_2d(neck, tip, depth, clear = 0) {
    polygon(points = [
        [-0.5,        -(neck / 2 + clear)],
        [depth + clear, -(tip / 2 + clear)],
        [depth + clear, +(tip / 2 + clear)],
        [-0.5,        +(neck / 2 + clear)]
    ]);
}

// Smooth sinusoidal separator ribbon in XY (projected along X from -x_span to +x_span)
module _ec3_sinusoid_ribbon_2d(x_half, y_amp, half_t, cycles = 4, samples = 96) {
    pts_top = [
        for (i = [0 : samples])
            let(
                u = i / samples,
                x = -x_half + 2 * x_half * u,
                y = y_amp * sin(360 * cycles * u),
                // Analytical derivative for uniform normal thickness
                dy_dx = y_amp * (360 * cycles / (2 * x_half)) * (PI / 180) * cos(360 * cycles * u),
                n_len = sqrt(1 + dy_dx * dy_dx),
                nx = -dy_dx / n_len,
                ny = 1 / n_len
            )
            [x + nx * half_t, y + ny * half_t]
    ];
    pts_bot = [
        for (i = [samples : -1 : 0])
            let(
                u = i / samples,
                x = -x_half + 2 * x_half * u,
                y = y_amp * sin(360 * cycles * u),
                dy_dx = y_amp * (360 * cycles / (2 * x_half)) * (PI / 180) * cos(360 * cycles * u),
                n_len = sqrt(1 + dy_dx * dy_dx),
                nx = -dy_dx / n_len,
                ny = 1 / n_len
            )
            [x - nx * half_t, y - ny * half_t]
    ];
    polygon(points = concat(pts_top, pts_bot));
}

// ---------- Full-Scale 1:1 Multi-Layer ec^3 Battery Brick ----------
module _ec3_brick_full(cutaway = false) {
    L  = EC3_BRICK_L;          // 500 mm
    W  = EC3_BRICK_W;          // 400 mm
    H  = EC3_BRICK_H;          // 500 mm
    st = EC3_SHELL_T;          // 40 mm LC^3 armor
    dt = EC3_DIELECTRIC_T;     // 10 mm polyurea barrier
    tendon_x = L / 2 - st - 45; // +/-165 mm (clears core & armor nicely)

    // Core cavity bounds: X in [-125, +125], Y in [-150, +150], Z in [50, 450]
    core_x = 128;
    core_y = W / 2 - st - dt;  // 150 mm
    core_z0 = st + dt;         // 50 mm
    core_z1 = H - st - dt;     // 450 mm
    core_h  = core_z1 - core_z0;

    // Interdigitated electrode geometry (4 cathode fingers from +Y, 4 anode from -Y)
    n_pairs  = 4;
    pitch_x  = (2 * core_x - 16) / (2 * n_pairs); // 30 mm half-pitch
    finger_w = 18;
    spine_t  = 24;
    finger_l = 215;

    module _apply_cut(plane_y = -15, plane_z = 75) {
        if (cutaway) {
            // Positive intersection() cutaway avoids OpenCSG Z-fighting & preserves true material colors
            intersection() {
                children();
                union() {
                    // Keep back section (Y >= plane_y)
                    translate([-L, plane_y, -20])
                        cube([2 * L, W + 40, H + 60]);
                    // Keep lower base pedestal (Z <= plane_z) across front
                    translate([-L, -W, -20])
                        cube([2 * L, 2 * W, plane_z + 20]);
                }
            }
        } else {
            children();
        }
    }

    // 1. Outer LC^3 Marine Concrete Armor Shell + Dovetail Shear Keys + BFRP Ducts
    color(COL_CONCRETE)
    _apply_cut(plane_y = -10, plane_z = 72)
    difference() {
        union() {
            translate([-L / 2, -W / 2, 0])
                chamfered_box([L, W, H], ch = 8, center = false);
            // +X protruding dovetail shear-key tongue (vertical, Z = 25..475)
            translate([L / 2 - 1, 0, 25])
                linear_extrude(height = H - 50)
                    ec3_dovetail_2d(EC3_KEY_NECK, EC3_KEY_TIP, EC3_KEY_DEPTH + 1, clear = 0);
        }
        // -X mating recessed dovetail shear-key groove
        translate([-L / 2 - 0.5, 0, 20])
            linear_extrude(height = H - 40)
                ec3_dovetail_2d(EC3_KEY_NECK, EC3_KEY_TIP, EC3_KEY_DEPTH + 2, clear = 2.0);
        // Core electrochemical bay pocket
        translate([-(core_x + dt), -(core_y + dt), st])
            cube([2 * (core_x + dt), 2 * (core_y + dt), H - 2 * st]);
        // Recessed top terminal channels for (+) and (-) copper busbars
        for (sy = [-1, 1]) {
            translate([-(core_x - 6), sy * (core_y - 16) - 22, H - st - 2])
                cube([2 * (core_x - 6), 44, st + 4]);
        }
        // 2x vertical BFRP post-tensioning tendon ducts
        for (sx = [-1, 1]) {
            translate([sx * tendon_x, 0, -2])
                cylinder(d = EC3_TENDON_D, h = H + 4, $fn = 36);
        }
    }

    // 2. Dielectric Polyurea / Epoxy Marine Encapsulation Liner
    color(COL_DIELECTRIC)
    _apply_cut(plane_y = -14, plane_z = 76)
    difference() {
        translate([-(core_x + dt + 0.5), -(core_y + dt + 0.5), st - 0.5])
            cube([2 * (core_x + dt + 0.5), 2 * (core_y + dt + 0.5), H - 2 * st + 1.0]);
        translate([-core_x, -core_y, core_z0])
            cube([2 * core_x, 2 * core_y, core_h]);
        // Top busbar feedthrough slots
        for (sy = [-1, 1]) {
            translate([-(core_x - 14), sy * (core_y - 14) - 10, core_z1 - 2])
                cube([2 * (core_x - 14), 20, dt + 6]);
        }
    }

    // 3. Alternating Interdigitated Cathode Comb (+Y Spine & Fingers)
    color(COL_CATHODE)
    _apply_cut(plane_y = -36, plane_z = 84)
    union() {
        // +Y collector spine (embedded 1 mm into floor/wall for Manifold unity)
        translate([-(core_x + 0.5), core_y - spine_t, core_z0 - 0.5])
            cube([2 * core_x + 1, spine_t + 0.5, core_h + 1]);
        for (i = [0 : n_pairs - 1]) {
            fx = -core_x + 8 + (2 * i + 0.5) * pitch_x;
            translate([fx - finger_w / 2, core_y - finger_l, core_z0 - 0.5])
                cube([finger_w, finger_l, core_h - 6]);
        }
    }

    // 4. Alternating Interdigitated Anode Comb (-Y Spine & Fingers)
    color(COL_ANODE)
    _apply_cut(plane_y = -48, plane_z = 88)
    union() {
        translate([-(core_x + 0.5), -(core_y + 0.5), core_z0 - 0.5])
            cube([2 * core_x + 1, spine_t + 0.5, core_h + 1]);
        for (i = [0 : n_pairs - 1]) {
            fx = -core_x + 8 + (2 * i + 1.5) * pitch_x;
            translate([fx - finger_w / 2, -core_y, core_z0 - 0.5])
                cube([finger_w, finger_l, core_h - 6]);
        }
    }

    // 5. Continuous Sinusoidal Mortar Electrolyte Separator
    color(COL_ELECTROLYTE)
    _apply_cut(plane_y = -62, plane_z = 92)
    translate([0, 0, core_z0 - 0.5])
        linear_extrude(height = core_h - 14, convexity = 10)
            intersection() {
                square([2 * core_x + 1, 2 * (core_y - spine_t + 6)], center = true);
                _ec3_sinusoid_ribbon_2d(
                    x_half = core_x + 4,
                    y_amp  = core_y - spine_t - 10,
                    half_t = 4.2,
                    cycles = n_pairs,
                    samples = 96
                );
            }

    // 6. Twin Top Copper (+) and (-) Collector Busbars + Bolted Lug Pads
    color(COL_COPPER)
    _apply_cut(plane_y = -12, plane_z = 74)
    for (sy = [-1, 1]) {
        bar_y = sy * (core_y - 14);
        union() {
            // Vertical riser blade into electrode spine
            translate([-(core_x - 16), bar_y - 7, core_z1 - 12])
                cube([2 * (core_x - 16), 14, st + dt + 6]);
            // Top horizontal terminal busbar (recessed 4 mm below Z = 500 stack plane)
            translate([-(core_x - 10), bar_y - 16, H - 18])
                difference() {
                    cube([2 * (core_x - 10), 32, 14]);
                    // Dual M12 terminal lug holes
                    for (lx = [28, 2 * (core_x - 10) - 28]) {
                        translate([lx, 16, -1])
                            cylinder(d = 13, h = 16, $fn = 24);
                    }
                }
        }
    }
}

// ---------- Printable 1:5 Single-Solid Cutaway Sample (100 x 80 x 100 mm) ----------
// Engineered specifically for supports OFF, <= 3.5% >45 deg overhang, flat on Z = 0,
// exact 1:5 matching dovetail shear key (10 mm neck / 14 mm tip / 7 mm depth) that
// dry-fits directly into test_coupon.scad!
module _ec3_brick_print_sample() {
    s  = SCALE_EC3_PRINT;             // 1/5
    L  = EC3_BRICK_L * s;             // 100.0 mm
    W  = EC3_BRICK_W * s;             // 80.0 mm
    H  = EC3_BRICK_H * s;             // 100.0 mm
    st = EC3_SHELL_T * s;             // 8.0 mm
    tendon_x = (EC3_BRICK_L / 2 - EC3_SHELL_T - 45) * s; // +/-33.0 mm
    tendon_d = EC3_TENDON_D * s;      // 9.6 mm

    key_neck  = EC3_KEY_NECK * s;     // 10.0 mm (matches test_coupon dovetail!)
    key_tip   = EC3_KEY_TIP * s;      // 14.0 mm
    key_depth = EC3_KEY_DEPTH * s;    // 7.0 mm

    core_x = 25.0;
    core_y = 30.0;
    base_h = 10.0;                    // Solid fused base plate -> single watertight solid

    n_pairs  = 4;
    pitch_x  = (2 * core_x - 3.2) / (2 * n_pairs); // 5.85 mm
    finger_w = 3.4;
    spine_t  = 5.0;
    finger_l = 42.0;

    color(COL_PRINT_SHELL)
    difference() {
        union() {
            // A. Continuous solid base slab (Z = 0..base_h) -> huge bed contact, 1 solid
            translate([-L / 2, -W / 2, 0])
                cube([L, W, base_h]);

            // B. Back & side LC^3 armor shell (vertical walls, 0% overhang!)
            // Back armor wall (Y = +30..+40, full Z = 0..100)
            translate([-L / 2, core_y, 0])
                cube([L, W / 2 - core_y, H]);
            // Left & right thick end-piers housing the 2x BFRP tendon ducts (Z = 0..100)
            for (sx = [-1, 1]) {
                x0 = sx < 0 ? -L / 2 : core_x;
                translate([x0, -W / 2, 0])
                    cube([L / 2 - core_x, W, H]);
            }
            // Low cutaway front apron with 45-degree printable bevel (Y = -40..-30)
            translate([-core_x - 1, -W / 2, 0])
                cube([2 * core_x + 2, W / 2 - core_y, 16]);
            // 45-deg stepped front bevel shelf along cutaway edge
            hull() {
                translate([-core_x - 1, -W / 2, 16])
                    cube([2 * core_x + 2, W / 2 - core_y, 0.2]);
                translate([-core_x - 1, -core_y - 2, 24])
                    cube([2 * core_x + 2, 2, 0.2]);
            }

            // C. +X full-height vertical dovetail shear-key tongue (0% overhang!)
            translate([L / 2 - 0.5, 0, 0])
                linear_extrude(height = H)
                    ec3_dovetail_2d(key_neck, key_tip, key_depth + 0.5, clear = 0);

            // D. Stepped Interdigitated Cathode Comb (+Y spine & 4 fingers, Z = 0..86)
            translate([-core_x - 0.5, core_y - spine_t, 0])
                cube([2 * core_x + 1, spine_t + 1.0, 90]);
            for (i = [0 : n_pairs - 1]) {
                fx = -core_x + 1.6 + (2 * i + 0.5) * pitch_x;
                translate([fx - finger_w / 2, core_y - finger_l, 0])
                    cube([finger_w, finger_l, 86]);
            }

            // E. Stepped Interdigitated Anode Comb (-Y front spine & 4 fingers, Z = 0..76)
            translate([-core_x - 0.5, -core_y - 0.5, 0])
                cube([2 * core_x + 1, spine_t + 0.5, 38]);
            for (i = [0 : n_pairs - 1]) {
                fx = -core_x + 1.6 + (2 * i + 1.5) * pitch_x;
                translate([fx - finger_w / 2, -core_y, 0])
                    cube([finger_w, finger_l, 76]);
            }

            // F. Sinusoidal Mortar Electrolyte Separator (stepped to Z = 68 for bold visual & tactile relief)
            translate([0, 0, base_h - 1])
                linear_extrude(height = 68 - base_h + 1, convexity = 10)
                    intersection() {
                        square([2 * core_x + 1, 2 * (core_y - spine_t + 1.5)], center = true);
                        _ec3_sinusoid_ribbon_2d(
                            x_half = core_x + 1,
                            y_amp  = core_y - spine_t - 2.0,
                            half_t = 0.95,
                            cycles = n_pairs,
                            samples = 84
                        );
                    }

            // G. Top Copper (+) Busbar fused directly onto back cathode spine (0% overhang)
            translate([-(core_x - 2), core_y - spine_t - 1.5, 89.5])
                cube([2 * (core_x - 2), spine_t + 2.5, 8.5]);
            // Front (-) Busbar fused directly onto front anode spine (0% overhang)
            translate([-(core_x - 2), -core_y - 0.5, 37.5])
                cube([2 * (core_x - 2), spine_t + 1.0, 6.5]);
        }

        // -X matching vertical dovetail groove (with PRINT_SLIP clearance, 0% overhang)
        translate([-L / 2 - 0.5, 0, -0.5])
            linear_extrude(height = H + 1)
                ec3_dovetail_2d(key_neck, key_tip, key_depth + 0.5, clear = PRINT_SLIP);

        // 2x vertical BFRP tendon through-ducts (9.6 mm dia, 0% overhang)
        for (sx = [-1, 1]) {
            translate([sx * tendon_x, 0, -0.5])
                cylinder(d = tendon_d, h = H + 1, $fn = 36);
        }

        // Terminal bolt reliefs on top (+) busbar (cleanly centered inside busbar top face)
        for (bx = [-15, 15]) {
            translate([bx, core_y - spine_t / 2 - 0.5, 90])
                cylinder(d = PRINT_M3_CLEAR_D, h = 10, $fn = 24);
        }

        // Bed-face engraved part ID (0.6 mm recessed, NEVER raised)
        translate([0, 0, 0])
            engraved_id("EC3-1:5", size = 8.0, depth = PRINT_ENGRAVE_D);
    }
}

// ---------- Public Exported Module ----------
module ec3_battery_brick(cutaway = false, print_scale = false) {
    if (print_scale) {
        _ec3_brick_print_sample();
    } else {
        _ec3_brick_full(cutaway = cutaway);
    }
}

// ---------- Standalone Preview (CLI-overridable via -D) ----------
PREVIEW_CUTAWAY     = false;
PREVIEW_PRINT_SCALE = false;

if (is_undef(__F2F_INCLUDED__)) {
    ec3_battery_brick(
        cutaway     = PREVIEW_CUTAWAY,
        print_scale = PREVIEW_PRINT_SCALE
    );
}
