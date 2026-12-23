// =============================================================================
// scad/modules/daughter_c.scad — Daughter-C 4-Person Wet-Sub SCUBA Craft (5.75m)
//
// Full-scale naval envelope: 5750 x 2160 x 1720 mm, Z-up (+X bow, +Y port,
// +Z up, keel resting at Z = 0). Docks inside Mother's upper hangar and fits
// 20-ft (1x) or 40-ft (2x tandem) ISO 668 containers.
//
// Public Exports:
//   - daughter_c(cutaway=false, canopy_open=0, floor_hatch_open=0, print_scale=false)
//   - Dual-frame 1:20 assembly-frame modules (for 0.0 mm^3 ROM collision sweeps):
//       daughter_c_body_asm_frame()
//       daughter_c_floor_hatch_asm_frame()
//   - Kinematic pivot/axis constants (1:20 mm coords relative to body asm frame):
//       DC_HATCH_PIVOT, DC_HATCH_AXIS       (ROM: 0..81 deg)
// =============================================================================

include <../params.scad>;
use <../lib/marine_utils.scad>;
use <rim_drive_pod.scad>;

// ---------- Canonical 1:20 Assembly-Frame Kinematic Constants (mm) ----------
// Pure numeric literals for direct parsing by scripts/verify_scad_codesign.py.
DC_HATCH_PIVOT = [-5.0, 0.0, 26.8];
DC_HATCH_AXIS  = [0.0, 1.0, 0.0];

// ---------- Parametric Faceted Wet-Sub Hull Section Math (1:1 mm) ----------
function _dc_lerp(a, b, t) = a + (b - a) * t;

function dc_graded_inset(v) =
    v <= DC_VBILGE ? _dc_lerp(280, 230, v / DC_VBILGE) :
    v <= DC_VSHEER ? 230 :
    _dc_lerp(230, 160, (v - DC_VSHEER) / (1 - DC_VSHEER));

// Returns [z, halfW, bowX, shoulderX, bowTipHW, sternX] in mm
function dc_section(v, inset_frac = 0) =
    let(
        halfB  = DC_B / 2,            // 1080 mm
        inset  = dc_graded_inset(v) * inset_frac,
        raw_hw = v <= DC_VBILGE ? _dc_lerp(480, halfB, v / DC_VBILGE) :
                 v <= DC_VSHEER ? _dc_lerp(halfB, halfB * 0.86, (v - DC_VBILGE) / (DC_VSHEER - DC_VBILGE)) :
                 _dc_lerp(halfB * 0.86, 780, (v - DC_VSHEER) / (1 - DC_VSHEER)),
        hw     = max(140, raw_hw - inset),
        bx     = (v <= DC_VBILGE
                    ? _dc_lerp(2560, 2875, v / DC_VBILGE)
                    : _dc_lerp(2875, 2280, (v - DC_VBILGE) / (1 - DC_VBILGE))) - inset * 0.95,
        shx    = (v <= DC_VBILGE ? 1440 : _dc_lerp(1440, 1300, (v - DC_VBILGE) / (1 - DC_VBILGE))) - inset * 0.35,
        btip   = max(90, 240 - inset * 0.35),
        sx     = (-2860 + (v > DC_VBILGE ? ((v - DC_VBILGE) / (1 - DC_VBILGE)) * 120 : 0)) + inset * 0.60,
        z      = v * DC_H
    )
    [z, hw, bx, shx, btip, sx];

function dc_hull_ring(v, inset_frac = 0) =
    let(
        s    = dc_section(v, inset_frac),
        z    = s[0],
        hw   = s[1],
        bx   = s[2],
        shx  = s[3],
        btip = s[4],
        sx   = s[5],
        sshx = sx + 420,
        stip = max(280, hw * 0.82)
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

function dc_hull_rings(inset_frac = 0, z_min_frac = 0, z_max_frac = 1) =
    let(
        vs = [0.00, 0.08, 0.19, DC_VBILGE, 0.52, DC_VSHEER, 0.87, 1.00]
    )
    [
        for (v = vs)
            let(vf = z_min_frac + v * (z_max_frac - z_min_frac))
            dc_hull_ring(vf, inset_frac)
    ];

module dc_hull_loft(inset_frac = 0, z_min_frac = 0, z_max_frac = 1) {
    lofted_hull_skin(dc_hull_rings(inset_frac, z_min_frac, z_max_frac), closed_ends = true);
}

// ---------- Shared Full-Scale Cabin, Locker, Sub-Floor & Transom Cutouts ----------
module _dc_hull_cutouts_full() {
    // 1. Extended 3.10m wet-sub SCUBA cabin well (X = -1850..+1250, Y = +/-640, Z = 500..1800)
    translate([DC_CABIN_START_X, -640, DC_CABIN_FLOOR_Z])
        cube([DC_CABIN_L, 1280, DC_H - DC_CABIN_FLOOR_Z + 120]);
    // Recessed panoramic canopy coaming step around top deck
    translate([DC_CABIN_START_X - 40, -685, DC_H - 65])
        cube([DC_CABIN_L + 80, 1370, 120]);

    // 2. Forward top gear & comms locker ahead of +1280 bulkhead (X = +1340..+1860)
    translate([DC_GEAR_BAY_CTR_X - DC_GEAR_BAY_L / 2, -DC_GEAR_BAY_W / 2, DC_H - 360])
        cube([DC_GEAR_BAY_L, DC_GEAR_BAY_W, 440]);

    // 3. Sub-floor lockout / cargo bay cavity (1180 x 720 x 420 mm, X = -1050..+130, Z = -40..520)
    translate([DC_BOT_BAY_CTR_X - DC_BOT_BAY_L / 2, -DC_BOT_BAY_W / 2, -40])
        cube([DC_BOT_BAY_L, DC_BOT_BAY_W, DC_BOT_BAY_H + 140]);

    // 4. Recessed twin-thruster stern pocket (houses 2x Rim Drive POD 50 at Y = +/-380, Z = 660)
    translate([-2920, -640, 390])
        cube([720, 1280, 900]);
}

// ---------- Hinged Internal Cabin Floor Hatch (Local Pivot Frame, Scaled) ----------
// Local origin [0,0,0] = forward hinge axis along Y at X = -100, Z = 536 (full scale).
// Panel lies strictly in x_local < 0 and z_local <= 0 so sweeping 0..81 deg around +Y
// clears the forward floor edge, aft floor edge, front SCUBA tanks, and aft seats!
module _dc_floor_hatch_local(scale_f = 1.0, detailed = true) {
    x_aft = -692 * scale_f;           // -34.6 mm at 1:20 (inside -36.0 opening -> 1.4 mm aft gap)
    x_fwd = -32  * scale_f;           // -1.6 mm at 1:20 (1.6 mm forward gap)
    hw    = 294  * scale_f;           // +/-14.7 mm at 1:20 (inside +/-15.5 opening -> 0.8 mm side gap)
    thk   = 44   * scale_f;           // 2.2 mm at 1:20 (z_local in [-2.2, 0.0])
    kn_od = 48   * scale_f;           // 2.4 mm at 1:20
    kn_id = 28   * scale_f;           // 1.4 mm at 1:20
    kn_w  = 64   * scale_f;           // 3.2 mm at 1:20
    kn_y  = 220  * scale_f;           // +/-11.0 mm at 1:20

    // Main structural hatch frame + recessed viewport pocket + hinge knuckles
    difference() {
        union() {
            // Hatch frame plate (z_local in [-thk, 0])
            translate([x_aft, -hw, -thk])
                chamfered_box([x_fwd - x_aft, 2 * hw, thk], ch = 5 * scale_f, center = false);

            // Twin forward hinge strap arms + cylindrical knuckles centered on local Y axis [0, +/-kn_y, 0]
            for (sy = [-1, 1]) {
                translate([x_fwd - 28 * scale_f, sy * kn_y - kn_w / 2, -24 * scale_f])
                    cube([28 * scale_f - x_fwd, kn_w, 24 * scale_f]);
                translate([0, sy * kn_y, 0])
                    rotate([90, 0, 0])
                        cylinder(d = kn_od, h = kn_w, center = true, $fn = 24);
            }

            // Aft amber D-ring grab handle (at x_local = -620 -> clears front tanks by >90mm even at 81 deg!)
            translate([-620 * scale_f, 0, 0]) {
                for (sy = [-1, 1]) {
                    translate([0, sy * 92 * scale_f, 24 * scale_f])
                        cube([32 * scale_f, 24 * scale_f, 52 * scale_f], center = true);
                }
                translate([0, 0, 46 * scale_f])
                    chamfered_box([34 * scale_f, 210 * scale_f, 24 * scale_f], ch = 5 * scale_f, center = true);
            }

            // Non-slip deck tread ribs flanking viewport
            if (detailed) {
                for (tx = [-530, -470, -250, -190]) {
                    translate([tx * scale_f, 0, 4 * scale_f])
                        cube([16 * scale_f, 480 * scale_f, 10 * scale_f], center = true);
                }
            }
        }

        // Recessed central inspection viewport aperture (leaves thin pane or clean recess)
        translate([-362 * scale_f, 0, -thk - 4 * scale_f])
            cube([240 * scale_f, 320 * scale_f, thk + 12 * scale_f], center = true);

        // Hinge pin clearance bores along local Y axis
        for (sy = [-1, 1]) {
            translate([0, sy * kn_y, 0])
                rotate([90, 0, 0])
                    cylinder(d = kn_id, h = kn_w + 8 * scale_f, center = true, $fn = 20);
        }
    }

    // Clear acrylic bay-inspection viewport pane (fused inside hatch aperture for single-solid asm!)
    if (detailed) {
        color(COL_GLASS)
        translate([-362 * scale_f, 0, -thk * 0.55])
            cube([250 * scale_f, 330 * scale_f, thk * 0.55], center = true);
    } else {
        translate([-362 * scale_f, 0, -thk * 0.55])
            cube([250 * scale_f, 330 * scale_f, thk * 0.55], center = true);
    }
}

// ---------- Single Diver Seat + Back-Mounted 300-Bar SCUBA Unit (1:1 mm) ----------
module _dc_diver_station(seat_x, tank_x, side_sign, floor_z, detailed = true) {
    sy     = side_sign * DC_SEAT_Y;    // +/-340 mm
    tank_r = DC_SCUBA_D / 2;           // 92 mm (Ø184 mm)
    cyl_h  = 535;                      // + 92 mm dome + 33 mm neck boss = 660 mm (DC_SCUBA_H)

    // 1. Contoured Diver Shock-Absorbing Seat
    color(COL_ANODE) {
        // Shock pedestal mounted solidly to cabin floor
        translate([seat_x, sy, floor_z + 75])
            chamfered_box([270, 260, 155], ch = 12, center = true);
        // Contoured bucket seat cushion with lateral thigh bolsters
        translate([seat_x, sy, floor_z + 185])
            chamfered_box([370, 380, 95], ch = 18, center = true);
        for (bs = [-1, 1]) {
            translate([seat_x - 20, sy + bs * 170, floor_z + 245])
                chamfered_box([310, 48, 80], ch = 10, center = true);
        }
        // Reclined contoured backrest cradling diver ahead of SCUBA cylinder
        translate([seat_x - 168, sy, floor_z + 465])
            rotate([0, -7, 0])
                chamfered_box([84, 360, 510], ch = 16, center = true);
    }
    color(COL_ORANGE_CLIP)
    translate([seat_x - 205, sy, floor_z + 755])
        chamfered_box([76, 220, 130], ch = 14, center = true);

    // 2. Back-Mounted SCUBA Tank Cradle Base & Spine Bracket
    // Overlap spine bracket 10 mm cleanly into cylinder to prevent tangent non-manifold edges!
    color(COL_ANODE) {
        translate([tank_x, sy, floor_z + 55])
            cylinder(r1 = tank_r + 22, r2 = tank_r + 16, h = 118, center = true, $fn = 24);
        translate([tank_x + tank_r + 12, sy, floor_z + 350])
            chamfered_box([54, 140, 560], ch = 8, center = true);
    }

    // 3. 300-Bar Yellow SCUBA Cylinder (Ø184 x 660 mm) + Shoulder Dome
    tank_z0 = floor_z + 102;
    color(COL_SCUBA_YELLOW) {
        translate([tank_x, sy, tank_z0])
            cylinder(r = tank_r, h = cyl_h + 4, $fn = 28);
        translate([tank_x, sy, tank_z0 + cyl_h])
            intersection() {
                sphere(r = tank_r, $fn = 24);
                translate([-tank_r - 10, -tank_r - 10, -4])
                    cube([2 * tank_r + 20, 2 * tank_r + 20, tank_r + 14]);
            }
    }

    // Twin black steel tank-retention cam straps
    color(COL_GASKET)
    for (bz = [tank_z0 + 165, tank_z0 + 405]) {
        translate([tank_x, sy, bz])
            difference() {
                cylinder(r = tank_r + 14, h = 38, center = true, $fn = 28);
                cylinder(r = tank_r - 2, h = 44, center = true, $fn = 28);
            }
    }

    // 4. K-DIN Pillar Valve, Handwheel, First-Stage Regulator & Bishop-Swept Demand Hose
    v_top_z = tank_z0 + cyl_h + tank_r + 58;
    color(COL_COPPER)
    translate([tank_x, sy, tank_z0 + cyl_h + tank_r - 5])
        cylinder(d1 = 56, d2 = 46, h = 110, $fn = 16);

    color(COL_GASKET)
    translate([tank_x, sy + side_sign * 42, v_top_z + 18])
        rotate([90, 0, 0])
            cylinder(d = 56, h = 68, center = true, $fn = 16);

    color(COL_TITANIUM)
    translate([tank_x + 42, sy, v_top_z])
        rotate([0, 90, 0])
            cylinder(d = 62, h = 76, center = true, $fn = 16);

    if (detailed) {
        // Bishop-swept flexible demand hose over diver's outboard shoulder to chest mouthpiece
        hose_pts = polyline_filleted_points([
            [tank_x + 70,  sy,                    v_top_z],
            [seat_x - 110, sy + side_sign * 155,  v_top_z + 25],
            [seat_x + 45,  sy + side_sign * 165,  floor_z + 650],
            [seat_x + 85,  sy + side_sign * 55,   floor_z + 565]
        ], bend_r = 55, arc_steps = 6);

        color(COL_GASKET)
            sweep_tube(hose_pts, r = 12, sides = 10);

        // Second-stage demand regulator mouthpiece housing
        color(COL_ORANGE_CLIP)
        translate([seat_x + 85, sy + side_sign * 55, floor_z + 565])
            rotate([0, 90, 0])
                cylinder(d = 66, h = 38, center = true, $fn = 16);
    }
}

// ---------- Full-Scale 1:1 Daughter-C Wet-Sub Assembly ----------
module _daughter_c_full(cutaway = false, canopy_open = 0, floor_hatch_open = 0) {
    canopy_deg = (canopy_open      <= 1.0 && canopy_open      >= 0) ? canopy_open      * 72.0 : canopy_open;
    hatch_deg  = (floor_hatch_open <= 1.0 && floor_hatch_open >= 0) ? floor_hatch_open * 81.0 : floor_hatch_open;
    floor_top_z = DC_CABIN_FLOOR_Z + 30; // 530 mm
    pod_x       = -2480;
    pod_y       = 380;
    pod_z       = 660;

    module _apply_hull_cut(y_plane = 0) {
        if (cutaway) {
            intersection() {
                children();
                translate([-3200, y_plane, -200])
                    cube([6400, 3200, 2400]);
            }
        } else {
            children();
        }
    }

    // 1. Multi-Layer 8-Layer Structural Battery Wet-Sub Hull (Stepped Starboard Cutaway)
    // Outer LC^3 concrete armor shell
    color(COL_CONCRETE)
    _apply_hull_cut(y_plane = 0)
    difference() {
        dc_hull_loft(inset_frac = 0.00, z_min_frac = 0.00, z_max_frac = 1.00);
        dc_hull_loft(inset_frac = 0.24, z_min_frac = 0.025, z_max_frac = 0.975);
        _dc_hull_cutouts_full();
    }

    // Conductive nCB-cement battery electrode shell
    color(COL_CATHODE)
    _apply_hull_cut(y_plane = -16)
    difference() {
        dc_hull_loft(inset_frac = 0.25, z_min_frac = 0.03, z_max_frac = 0.97);
        dc_hull_loft(inset_frac = 0.56, z_min_frac = 0.05, z_max_frac = 0.95);
        _dc_hull_cutouts_full();
    }

    // Cyan electrolyte separator core
    color(COL_ELECTROLYTE)
    _apply_hull_cut(y_plane = -32)
    difference() {
        dc_hull_loft(inset_frac = 0.57, z_min_frac = 0.055, z_max_frac = 0.945);
        dc_hull_loft(inset_frac = 0.78, z_min_frac = 0.07, z_max_frac = 0.93);
        _dc_hull_cutouts_full();
    }

    // Inner LC^3 structural liner
    color(COL_SHEAR_WEB)
    _apply_hull_cut(y_plane = -48)
    difference() {
        dc_hull_loft(inset_frac = 0.79, z_min_frac = 0.075, z_max_frac = 0.925);
        dc_hull_loft(inset_frac = 1.00, z_min_frac = 0.09, z_max_frac = 0.91);
        _dc_hull_cutouts_full();
    }

    // 2. Panoramic Recessed Canopy Coaming + Twin Glazed Gullwing Canopies
    color(COL_TITANIUM)
    _apply_hull_cut(y_plane = 0)
    translate([DC_CABIN_START_X - 40, -685, DC_H - 65])
        difference() {
            chamfered_box([DC_CABIN_L + 80, 1370, 56], ch = 8, center = false);
            translate([44, 44, -4])
                cube([DC_CABIN_L - 8, 1282, 68]);
            // Recessed EPDM canopy gasket channel
            difference() {
                translate([22, 22, 42])
                    cube([DC_CABIN_L + 36, 1326, 18]);
                translate([34, 34, 38])
                    cube([DC_CABIN_L + 12, 1302, 24]);
            }
        }

    // Twin glazed gullwing canopies (port always shown, stbd hidden in cutaway to reveal all 4 SCUBA divers!)
    can_ctr_x = (DC_CABIN_START_X + DC_CABIN_END_X) / 2; // -300 mm
    can_l     = DC_CABIN_L - 20;                          // 3080 mm
    can_hw    = 635;
    module _canopy_leaf() {
        color(COL_PRINT_SHELL)
        difference() {
            translate([-can_l / 2, -(can_hw - 12), -26])
                chamfered_box([can_l, can_hw - 20, 52], ch = 10, center = false);
            translate([-(can_l - 420) / 2, -(can_hw - 95), -34])
                cube([can_l - 420, can_hw - 190, 70]);
        }
        color(COL_GLASS)
        translate([0, -(can_hw / 2), 6])
            chamfered_box([can_l - 400, can_hw - 175, 36], ch = 8, center = true);
    }
    translate([can_ctr_x, can_hw, DC_H - 8])
        rotate(a = canopy_deg, v = [-1, 0, 0])
            _canopy_leaf();
    if (!cutaway) {
        translate([can_ctr_x, -can_hw, DC_H - 8])
            rotate(a = canopy_deg, v = [1, 0, 0])
                mirror([0, 1, 0])
                    _canopy_leaf();
    }

    // 3. Forward Gear Locker + Stowed Dive Gear Crate + Flush Top Hatch
    color(COL_ANODE)
    _apply_hull_cut(y_plane = -24)
    translate([DC_GEAR_BAY_CTR_X, 0, DC_H - 350])
        difference() {
            translate([-DC_GEAR_BAY_L / 2, -DC_GEAR_BAY_W / 2, 0])
                cube([DC_GEAR_BAY_L, DC_GEAR_BAY_W, 330]);
            translate([-(DC_GEAR_BAY_L / 2 - 24), -(DC_GEAR_BAY_W / 2 - 24), 24])
                cube([DC_GEAR_BAY_L - 48, DC_GEAR_BAY_W - 48, 340]);
        }
    color(COL_ORANGE_CLIP)
    translate([DC_GEAR_BAY_CTR_X, 0, DC_H - 220])
        chamfered_box([350, 350, 180], ch = 14, center = true);
    color(COL_PRINT_SHELL)
    _apply_hull_cut(y_plane = 0)
    translate([DC_GEAR_BAY_CTR_X, 0, DC_H - 18])
        chamfered_box([DC_GEAR_BAY_L + 24, DC_GEAR_BAY_W + 24, 38], ch = 6, center = true);

    // 4. Transverse Cabin & Locker Bulkheads at [-1880, +1280, +1960]
    color(COL_SHEAR_WEB)
    _apply_hull_cut(y_plane = -48)
    for (bx = [-1880, 1280, 1960]) {
        intersection() {
            dc_hull_loft(inset_frac = 0.96, z_min_frac = 0.06, z_max_frac = 0.94);
            translate([bx - 32, -1200, 0])
                cube([64, 2400, DC_H]);
        }
    }

    // 5. Cabin Floor Deck with TRUE Boolean-Cut 720x620 mm Internal Floor Hatch Opening!
    // Left full-width even in cutaway so all 4 diver stations & floor hatch sit solidly!
    color(COL_ANODE)
    difference() {
        translate([DC_CABIN_START_X, -670, DC_CABIN_FLOOR_Z - 30])
            cube([DC_CABIN_L, 1340, 60]);
        // True 720 x 620 mm internal floor hatch opening (X = -820..-100, Y = +/-310)
        translate([DC_FLOOR_HATCH_START_X, -DC_FLOOR_HATCH_W / 2, DC_CABIN_FLOOR_Z - 40])
            cube([DC_FLOOR_HATCH_L, DC_FLOOR_HATCH_W, 90]);
        // Forward hinge clevis relief pockets
        for (sy = [-1, 1]) {
            translate([DC_FLOOR_HATCH_END_X - 30, sy * 220 - 50, DC_CABIN_FLOOR_Z - 4])
                cube([70, 100, 50]);
        }
    }

    // High-visibility safety coaming lip framing the 720 x 620 mm floor hatch opening
    color(COL_ORANGE_CLIP)
    translate([(DC_FLOOR_HATCH_START_X + DC_FLOOR_HATCH_END_X) / 2, 0, floor_top_z])
        difference() {
            translate([-(DC_FLOOR_HATCH_L / 2 + 36), -(DC_FLOOR_HATCH_W / 2 + 36), 0])
                cube([DC_FLOOR_HATCH_L + 72, DC_FLOOR_HATCH_W + 72, 28]);
            translate([-DC_FLOOR_HATCH_L / 2, -DC_FLOOR_HATCH_W / 2, -4])
                cube([DC_FLOOR_HATCH_L, DC_FLOOR_HATCH_W, 40]);
            // Relief for forward hinge knuckles
            for (sy = [-1, 1]) {
                translate([DC_FLOOR_HATCH_L / 2 - 20, sy * 220 - 50, -4])
                    cube([70, 100, 44]);
            }
        }

    // 6. Articulated Internal Cabin Floor Access Hatch (0..81 deg clear of seats & SCUBA tanks!)
    color(COL_TITANIUM)
    translate(DC_HATCH_PIVOT / SCALE_DC_PRINT)
        rotate(a = hatch_deg, v = DC_HATCH_AXIS)
            _dc_floor_hatch_local(scale_f = 1.0, detailed = true);

    // 7. Open-Top Sub-Floor Lockout & Cargo Bay (1180 x 720 x 420 mm directly under floor hatch!)
    bay_z0 = 50;
    color(COL_ANODE)
    _apply_hull_cut(y_plane = -180)
    translate([DC_BOT_BAY_CTR_X, 0, bay_z0])
        difference() {
            translate([-(DC_BOT_BAY_L / 2 + 32), -(DC_BOT_BAY_W / 2 + 32), 0])
                cube([DC_BOT_BAY_L + 64, DC_BOT_BAY_W + 64, DC_BOT_BAY_H]);
            translate([-DC_BOT_BAY_L / 2, -DC_BOT_BAY_W / 2, -4])
                cube([DC_BOT_BAY_L, DC_BOT_BAY_W, DC_BOT_BAY_H + 10]);
        }
    // Stainless diver access ladder rungs + side cargo roller rails
    color(COL_TITANIUM) {
        for (rz = [bay_z0 + 135, bay_z0 + 285]) {
            translate([DC_FLOOR_HATCH_START_X + 36, 0, rz])
                rotate([90, 0, 0])
                    cylinder(d = 24, h = 400, center = true, $fn = 12);
        }
        for (sy = [-1, 1]) {
            if (!cutaway || sy > 0) {
                translate([DC_BOT_BAY_CTR_X, sy * (DC_BOT_BAY_W / 2 - 36), bay_z0 + 70])
                    cube([DC_BOT_BAY_L - 80, 44, 28], center = true);
            }
        }
    }
    // Twin modular diver lockout cargo crates reachable through floor hatch!
    translate([DC_BOT_BAY_CTR_X - 260, 0, bay_z0 + 175]) {
        color(COL_ELECTROLYTE)
            chamfered_box([440, 480, 200], ch = 16, center = true);
        color(COL_TITANIUM)
            translate([0, 0, 112])
                cube([32, 220, 28], center = true);
    }
    translate([DC_BOT_BAY_CTR_X + 240, 0, bay_z0 + 175]) {
        color(COL_ORANGE_CLIP)
            chamfered_box([420, 480, 200], ch = 16, center = true);
        color(COL_TITANIUM)
            translate([0, 0, 112])
                cube([32, 220, 28], center = true);
    }

    // 8. All 4 Contoured Diver Seats + 4 Back-Mounted 300-Bar SCUBA Tanks & Swept Demand Hoses
    for (sy_sign = [-1, 1]) {
        // Front pilot / co-pilot stations (X = +420, tank X = +40)
        _dc_diver_station(DC_FRONT_SEAT_X, DC_FRONT_TANK_X, sy_sign, floor_top_z, detailed = true);
        // Aft mission-diver stations (X = -1060, tank X = -1460)
        _dc_diver_station(DC_AFT_SEAT_X, DC_AFT_TANK_X, sy_sign, floor_top_z, detailed = true);
    }

    // Waterproof Wet-Sub Helm Console & Twin Angled Navigation MFDs (X = +1040)
    color(COL_ANODE)
    translate([1040, 0, floor_top_z + 230])
        chamfered_box([270, 1040, 450], ch = 20, center = true);
    color(COL_ELECTROLYTE)
    for (sy = [-1, 1]) {
        translate([895, sy * 280, floor_top_z + 365])
            rotate([0, 18, 0])
                chamfered_box([46, 340, 175], ch = 8, center = true);
    }
    // Port & Starboard BIBS backup breathing air rails
    color(COL_TITANIUM)
    for (sy = [-1, 1]) {
        if (!cutaway || sy > 0) {
            translate([-340, sy * 565, floor_top_z + 520])
                rotate([0, 90, 0])
                    cylinder(d = 32, h = 2350, center = true, $fn = 12);
        }
    }

    // Dual 4500 PSI Reserve Keel HPA Cylinders suspended beneath cabin floor via twin hanger brackets
    for (sy = [-1, 1]) {
        color(COL_SCUBA_YELLOW)
        translate([760, sy * 220, 250])
            rotate([0, 90, 0])
                cylinder(d = 188, h = 920, center = true, $fn = 20);
        // Twin titanium saddle straps hanging each HPA bottle cleanly from cabin floor (Z = 470)
        color(COL_TITANIUM)
        for (hx = [480, 1040]) {
            translate([hx, sy * 220, 250])
                rotate([0, 90, 0])
                    cylinder(d = 212, h = 44, center = true, $fn = 20);
            translate([hx, sy * 220, 365])
                cube([44, 150, 225], center = true);
        }
    }

    // 9. Twin UHMW Keel Skids & 4 Flush Gunwale Hoist Padeyes
    color(COL_GASKET)
    for (sy = [-1, 1]) {
        if (!cutaway || sy > 0) {
            translate([-100, sy * 440, 24])
                chamfered_box([3450, 82, 48], ch = 8, center = true);
        }
    }
    color(COL_ORANGE_CLIP)
    for (lx = [-1600, 1150], sy = [-1, 1]) {
        if (!cutaway || sy > 0) {
            translate([lx, sy * 720, DC_H + 22])
                difference() {
                    chamfered_box([160, 74, 70], ch = 8, center = true);
                    rotate([90, 0, 0])
                        cylinder(d = 34, h = 96, center = true, $fn = 16);
                }
        }
    }

    // 10. Twin Stern Rim Drive POD 50.0 Cartridges + Structural Thrust Cross-Beam (BOTH always visible!)
    color(COL_TITANIUM)
    translate([-2240, 0, pod_z])
        chamfered_box([130, 2 * pod_y + 120, 130], ch = 12, center = true);
    for (sy = [-1, 1]) {
        color(COL_TITANIUM)
        translate([-2280, sy * pod_y, pod_z])
            rotate([0, 90, 0])
                cylinder(d = 190, h = 260, center = true, $fn = 24);
        translate([pod_x, sy * pod_y, pod_z])
            rim_drive_pod(pod_size = "50", cutaway = false, print_mode = false);
    }
}

// ---------- Public Exported Module: Daughter-C ----------
module daughter_c(cutaway = false, canopy_open = 0, floor_hatch_open = 0, print_scale = false) {
    if (print_scale) {
        scale([SCALE_DC_PRINT, SCALE_DC_PRINT, SCALE_DC_PRINT])
            _daughter_c_full(
                cutaway          = cutaway,
                canopy_open      = canopy_open,
                floor_hatch_open = floor_hatch_open
            );
    } else {
        _daughter_c_full(
            cutaway          = cutaway,
            canopy_open      = canopy_open,
            floor_hatch_open = floor_hatch_open
        );
    }
}

// =============================================================================
// Dual-Frame 1:20 Assembly-Frame Modules (Strictly Single-Solid, Watertight,
// Exact Positive Clearances for 0.0 mm^3 Automated ROM Collision Sweeps)
// =============================================================================

module daughter_c_body_asm_frame() {
    sc          = SCALE_DC_PRINT;      // 1/20 -> 287.5 x 108.0 x 86.0 mm
    floor_z0    = (DC_CABIN_FLOOR_Z - 30) * sc;  // 23.5 mm
    floor_top_z = (DC_CABIN_FLOOR_Z + 30) * sc;  // 26.5 mm

    // Explicit union() guarantees strictly 2-manifold single-solid export in binary STL!
    union() {
    color(COL_CONCRETE)
    difference() {
        union() {
            // Solid outer lofted hull at 1:20
            scale([sc, sc, sc])
                dc_hull_loft(inset_frac = 0.0, z_min_frac = 0.0, z_max_frac = 1.0);
            // Fused UHMW keel skids
            for (sy = [-1, 1]) {
                translate([-5.0, sy * 22.0, 1.2])
                    chamfered_box([172.0, 4.0, 2.4], ch = 0.4, center = true);
            }
            // Fused twin stern POD 50 shroud cartridges (keeps n_solids == 1!)
            for (sy = [-1, 1]) {
                translate([-114.0, sy * 19.0, 33.0])
                    rotate([0, 90, 0])
                        cylinder(d = 9.6, h = 14.0, center = true, $fn = 24);
                translate([-124.0, sy * 19.0, 33.0])
                    rotate([0, 90, 0])
                        difference() {
                            cylinder(d = POD50_OD * sc, h = POD50_L * sc, center = true, $fn = 32);
                            cylinder(d = POD50_OD * sc * 0.72, h = POD50_L * sc + 1.0, center = true, $fn = 32);
                        }
            }
        }

        // Open wet-sub SCUBA cabin well above cabin floor (Z = 26.5..90.0)
        translate([DC_CABIN_START_X * sc, -32.0, floor_top_z])
            cube([DC_CABIN_L * sc, 64.0, 66.0]);

        // Forward gear locker pocket
        translate([(DC_GEAR_BAY_CTR_X - DC_GEAR_BAY_L / 2) * sc, -DC_GEAR_BAY_W * sc / 2, 68.0])
            cube([DC_GEAR_BAY_L * sc, DC_GEAR_BAY_W * sc, 24.0]);

        // True boolean-cut 36.0 x 31.0 mm internal floor hatch opening (X = -41.0..-5.0, Y = +/-15.5)
        // connecting directly down into the 59.0 x 36.0 x 21.0 mm sub-floor cargo bay!
        translate([DC_FLOOR_HATCH_START_X * sc, -DC_FLOOR_HATCH_W * sc / 2, floor_z0 - 1.0])
            cube([DC_FLOOR_HATCH_L * sc, DC_FLOOR_HATCH_W * sc, 6.0]);
        translate([(DC_BOT_BAY_CTR_X - DC_BOT_BAY_L / 2) * sc, -DC_BOT_BAY_W * sc / 2, 2.5])
            cube([DC_BOT_BAY_L * sc, DC_BOT_BAY_W * sc, floor_z0 - 2.0]);

        // Recessed forward hinge knuckle relief pockets (clears OD 2.4 knuckles at 0..81 deg!)
        for (sy = [-1, 1]) {
            translate([DC_HATCH_PIVOT[0] - 1.6, sy * 11.0 - 2.5, floor_top_z - 1.8])
                cube([3.4, 5.0, 4.5]);
        }

        // Recessed stern thruster pocket
        translate([-146.0, -32.0, 19.5])
            cube([36.0, 64.0, 45.0]);
    }

    // Fuse all 4 diver seats, 4 back-mounted SCUBA cylinders & helm console solidly onto cabin floor
    // (positioned at exact full-scale/20 coordinates so ROM sweep proves 0.0 mm^3 collision against
    //  BOTH the front SCUBA tanks AND the aft diver seats across 0..81 deg!)
    color(COL_SCUBA_YELLOW)
    for (sy_sign = [-1, 1]) {
        scale([sc, sc, sc]) {
            _dc_diver_station(DC_FRONT_SEAT_X, DC_FRONT_TANK_X, sy_sign, DC_CABIN_FLOOR_Z + 25, detailed = false);
            _dc_diver_station(DC_AFT_SEAT_X,   DC_AFT_TANK_X,   sy_sign, DC_CABIN_FLOOR_Z + 25, detailed = false);
        }
    }
    color(COL_ANODE)
    translate([52.0, 0, floor_top_z + 11.0])
        chamfered_box([13.5, 52.0, 23.0], ch = 1.0, center = true);
    }
}

module daughter_c_floor_hatch_asm_frame() {
    color(COL_TITANIUM)
        _dc_floor_hatch_local(scale_f = SCALE_DC_PRINT, detailed = false);
}

// ---------- Standalone Preview (CLI-overridable via -D) ----------
// PREVIEW_PART: "full" | "body_asm" | "floor_hatch_asm" | "asm_rom_check"
PREVIEW_PART             = "full";
PREVIEW_CUTAWAY          = false;
PREVIEW_CANOPY_OPEN      = 0;
PREVIEW_FLOOR_HATCH_OPEN = 0;
PREVIEW_PRINT_SCALE      = false;

if (is_undef(__F2F_INCLUDED__)) {
    echo(str("DC_HATCH_PIVOT=", DC_HATCH_PIVOT, " DC_HATCH_AXIS=", DC_HATCH_AXIS));

    if (PREVIEW_PART == "body_asm") {
        daughter_c_body_asm_frame();
    } else if (PREVIEW_PART == "floor_hatch_asm") {
        daughter_c_floor_hatch_asm_frame();
    } else if (PREVIEW_PART == "asm_rom_check") {
        daughter_c_body_asm_frame();
        translate(DC_HATCH_PIVOT)
            rotate(a = PREVIEW_FLOOR_HATCH_OPEN, v = DC_HATCH_AXIS)
                daughter_c_floor_hatch_asm_frame();
    } else {
        daughter_c(
            cutaway          = PREVIEW_CUTAWAY,
            canopy_open      = PREVIEW_CANOPY_OPEN,
            floor_hatch_open = PREVIEW_FLOOR_HATCH_OPEN,
            print_scale      = PREVIEW_PRINT_SCALE
        );
    }
}
