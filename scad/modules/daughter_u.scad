// =============================================================================
// scad/modules/daughter_u.scad — Daughter-U Uncrewed Submersible Drone (4.80m)
//
// Full-scale naval envelope: 4800 x 1750 x 1180 mm, Z-up (+X bow, +Y port,
// +Z up, keel resting at Z = 0). Fits below Mother SWATH moonpool and rolls
// into 20-ft (1x) or 40-ft (2x tandem) ISO 668 containers.
//
// Public Exports:
//   - daughter_u(cutaway=false, dorsal_open=0, ventral_open=0,
//                dive_plane_deg=0, print_scale=false)
//   - Dual-frame 1:20 assembly-frame modules (for 0.0 mm^3 ROM collision sweeps):
//       daughter_u_body_asm_frame()
//       daughter_u_dorsal_door_asm_frame()
//       daughter_u_ventral_door_asm_frame()
//       daughter_u_dive_plane_asm_frame()
//   - Kinematic pivot/axis constants (1:20 mm coords relative to body asm frame):
//       DU_DORSAL_PIVOT, DU_DORSAL_AXIS     (ROM: 0..82 deg)
//       DU_VENTRAL_PIVOT, DU_VENTRAL_AXIS   (ROM: 0..78 deg)
//       DU_PLANE_PIVOT, DU_PLANE_AXIS       (ROM: -30..+30 deg)
// =============================================================================

include <../params.scad>;
use <../lib/marine_utils.scad>;
use <rim_drive_pod.scad>;

// ---------- Canonical 1:20 Assembly-Frame Kinematic Constants (mm) ----------
// Pure numeric literals for direct parsing by scripts/verify_scad_codesign.py.
DU_DORSAL_PIVOT  = [5.0, 15.6, 58.2];
DU_DORSAL_AXIS   = [-1.0, 0.0, 0.0];
DU_VENTRAL_PIVOT = [2.5, 14.2, 1.4];
DU_VENTRAL_AXIS  = [1.0, 0.0, 0.0];
DU_PLANE_PIVOT   = [-102.5, 9.9, 36.9];
DU_PLANE_AXIS    = [0.0, 0.707107, 0.707107];

// ---------- Parametric Faceted Stealth Hull Section Math (1:1 mm) ----------
function _du_lerp(a, b, t) = a + (b - a) * t;

function du_graded_inset(v) =
    v <= DU_VBILGE ? _du_lerp(220, 195, v / DU_VBILGE) :
    v <= DU_VSHEER ? 195 :
    _du_lerp(195, 145, (v - DU_VSHEER) / (1 - DU_VSHEER));

// Returns [z, halfW, bowX, sternX, bowShX, sternShX, tipHalfW] in mm
function du_section(v, inset_frac = 0) =
    let(
        halfB  = DU_B / 2,            // 875 mm
        inset  = du_graded_inset(v) * inset_frac,
        raw_hw = v <= DU_VBILGE ? _du_lerp(340, halfB, v / DU_VBILGE) :
                 v <= DU_VSHEER ? _du_lerp(halfB, halfB * 0.80, (v - DU_VBILGE) / (DU_VSHEER - DU_VBILGE)) :
                 _du_lerp(halfB * 0.80, 420, (v - DU_VSHEER) / (1 - DU_VSHEER)),
        hw     = max(80, raw_hw - inset),
        raw_bx = v <= DU_VBILGE ? _du_lerp(2020, 2340, v / DU_VBILGE) :
                 v <= DU_VSHEER ? _du_lerp(2340, 1960, (v - DU_VBILGE) / (DU_VSHEER - DU_VBILGE)) :
                 _du_lerp(1960, 1520, (v - DU_VSHEER) / (1 - DU_VSHEER)),
        raw_sx = v <= DU_VBILGE ? _du_lerp(-1820, -1940, v / DU_VBILGE) :
                 v <= DU_VSHEER ? _du_lerp(-1940, -1840, (v - DU_VBILGE) / (DU_VSHEER - DU_VBILGE)) :
                 _du_lerp(-1840, -1580, (v - DU_VSHEER) / (1 - DU_VSHEER)),
        bx     = raw_bx - inset * 0.90,
        sx     = raw_sx + inset * 0.90,
        bsh    = min(bx - 120, bx - 660),
        ssh    = max(sx + 120, sx + 520),
        tip    = max(65, hw * 0.30),
        z      = v * DU_H
    )
    [z, hw, bx, sx, bsh, ssh, tip];

function du_hull_ring(v, inset_frac = 0, z_override = undef) =
    let(
        s   = du_section(v, inset_frac),
        z   = is_undef(z_override) ? s[0] : z_override,
        hw  = s[1],
        bx  = s[2],
        sx  = s[3],
        bsh = s[4],
        ssh = s[5],
        tip = s[6]
    )
    [
        [sx,  +tip, z],
        [ssh, +hw,  z],
        [bsh, +hw,  z],
        [bx,  +tip, z],
        [bx,  -tip, z],
        [bsh, -hw,  z],
        [ssh, -hw,  z],
        [sx,  -tip, z]
    ];

function du_hull_rings(inset_frac = 0, z_min_frac = 0, z_max_frac = 1) =
    let(
        vs = [0.00, 0.08, 0.20, DU_VBILGE, 0.53, DU_VSHEER, 0.86, 1.00]
    )
    [
        for (v = vs)
            let(vf = z_min_frac + v * (z_max_frac - z_min_frac))
            du_hull_ring(vf, inset_frac)
    ];

// Exact solid loft of Daughter-U faceted hull at arbitrary wall inset fraction (0 = outer, 1 = inner cavity)
module du_hull_loft(inset_frac = 0, z_min_frac = 0, z_max_frac = 1) {
    lofted_hull_skin(du_hull_rings(inset_frac, z_min_frac, z_max_frac), closed_ends = true);
}

// Local half-width at (x, v) for fitting bulkheads/tendons strictly inside hull
function du_local_hw(x, v, inset_frac = 0) =
    let(
        s   = du_section(v, inset_frac),
        hw  = s[1],
        bx  = s[2],
        sx  = s[3],
        bsh = s[4],
        ssh = s[5],
        tip = s[6]
    )
    (x >= bx || x <= sx) ? tip :
    (x > bsh) ? _du_lerp(hw, tip, (x - bsh) / max(1, bx - bsh)) :
    (x < ssh) ? _du_lerp(hw, tip, (ssh - x) / max(1, ssh - sx)) :
    hw;

// ---------- Shared Full-Scale Bay Subtractive Volumes ----------
module _du_bay_cutouts_full() {
    // 1. Dorsal payload bay cavity (1500 x 580 x 260 mm, Z = 920..1220)
    translate([DU_TOP_BAY_START_X, -DU_TOP_BAY_W / 2, DU_H - DU_TOP_BAY_H])
        cube([DU_TOP_BAY_L, DU_TOP_BAY_W, DU_TOP_BAY_H + 60]);
    // Recessed stepped door rabbet on top deck (Z = 1124..1220)
    translate([DU_TOP_BAY_START_X - 20, -(DU_TOP_BAY_W / 2 + 42), DU_H - 56])
        cube([DU_TOP_BAY_L + 40, DU_TOP_BAY_W + 84, 96]);
    // Recessed dorsal hinge pockets (Port & Starboard)
    for (sy = [-1, 1], hx = [DU_TOP_BAY_CTR_X - 480, DU_TOP_BAY_CTR_X + 480]) {
        translate([hx - 80, sy > 0 ? 270 : -352, 1124])
            cube([160, 82, 96]);
    }

    // 2. Ventral drop bay cavity (1440 x 520 x 240 mm, Z = -40..240)
    translate([DU_BOT_BAY_START_X, -DU_BOT_BAY_W / 2, -40])
        cube([DU_BOT_BAY_L, DU_BOT_BAY_W, DU_BOT_BAY_H + 40]);
    // Recessed stepped ventral door rabbet on keel (Z = -40..56)
    translate([DU_BOT_BAY_START_X - 20, -(DU_BOT_BAY_W / 2 + 44), -40])
        cube([DU_BOT_BAY_L + 40, DU_BOT_BAY_W + 88, 96]);
    // Recessed ventral hinge pockets (Port & Starboard)
    for (sy = [-1, 1], hx = [DU_BOT_BAY_CTR_X - 440, DU_BOT_BAY_CTR_X + 440]) {
        translate([hx - 80, sy > 0 ? 250 : -324, -40])
            cube([160, 74, 104]);
    }
}

// ---------- Single Hydrofoil Dive Plane Blade (Full-Scale, Local Frame) ----------
// Shaft axis along [0, 0.707107, 0.707107], blade sweeps radially outward from r0..r1
module _du_dive_plane_blade_local(scale_f = 1.0) {
    // Build blade along +Z first, then align +Z onto DU_PLANE_AXIS = [0, 0.707107, 0.707107]
    // rotate([-45, 0, 0]) maps [0, 0, 1] -> [0, +sin(45), +cos(45)] = DU_PLANE_AXIS!
    chord0 = 220 * scale_f;
    chord1 = 156 * scale_f;
    thick0 = 44  * scale_f;
    thick1 = 26  * scale_f;
    r_start = 12  * scale_f;   // 0.6 mm at 1:20 -> clears boss face cleanly!
    r_end   = 310 * scale_f;   // 15.5 mm at 1:20

    function _sym_foil(c, t, z) = [
        [ 0.50 * c,  0.00 * t, z],
        [ 0.28 * c,  0.46 * t, z],
        [-0.08 * c,  0.48 * t, z],
        [-0.44 * c,  0.22 * t, z],
        [-0.50 * c,  0.00 * t, z],
        [-0.44 * c, -0.22 * t, z],
        [-0.08 * c, -0.48 * t, z],
        [ 0.28 * c, -0.46 * t, z]
    ];

    rotate([-45, 0, 0])
        union() {
            // Keyed cylindrical shaft root protruding slightly inward into clearance bore
            translate([0, 0, -40 * scale_f])
                cylinder(d = 46 * scale_f, h = 64 * scale_f, $fn = 24);
            // Smooth root collar flare
            translate([0, 0, r_start])
                cylinder(d1 = 56 * scale_f, d2 = 44 * scale_f, h = 24 * scale_f, $fn = 24);
            // Tapered symmetric hydrofoil fin blade
            lofted_hull_skin([
                _sym_foil(chord0, thick0, r_start),
                _sym_foil(_du_lerp(chord0, chord1, 0.5), _du_lerp(thick0, thick1, 0.5), (r_start + r_end) / 2),
                _sym_foil(chord1, thick1, r_end)
            ], closed_ends = true);
        }
}

// ---------- Single Port Dorsal Gullwing Door (Local Pivot Frame, Scaled) ----------
// Local origin [0,0,0] = hinge axis along X; panel extends toward -Y (inward to centerline).
module _du_dorsal_door_local(scale_f = 1.0) {
    door_l = 1460 * scale_f;          // 73.0 mm at 1:20
    y_in   = -300 * scale_f;          // -15.0 mm (leaves 1.2 mm center seam at 1:20)
    y_out  = -32  * scale_f;          // -1.6 mm
    z_bot  = -32  * scale_f;          // -1.6 mm
    z_top  = 12   * scale_f;          // +0.6 mm
    kn_od  = 52   * scale_f;          // 2.6 mm at 1:20
    kn_id  = 28   * scale_f;          // 1.4 mm at 1:20
    kn_l   = 100  * scale_f;          // 5.0 mm at 1:20

    difference() {
        union() {
            // Main faceted stealth gullwing door leaf
            translate([-door_l / 2, y_in, z_bot])
                chamfered_box([door_l, y_out - y_in, z_top - z_bot], ch = 5 * scale_f, center = false);
            // Internal longitudinal stiffening ribs (strictly inside bay envelope)
            for (ry = [-225, -110]) {
                translate([-(door_l - 120 * scale_f) / 2, ry * scale_f, z_bot - 14 * scale_f])
                    cube([door_l - 120 * scale_f, 20 * scale_f, 18 * scale_f]);
            }
            // Twin hinge strap arms + cylindrical knuckles centered on local X axis [0,0,0]
            for (hx = [-480 * scale_f, 480 * scale_f]) {
                translate([hx - kn_l / 2, y_out - 30 * scale_f, -18 * scale_f])
                    cube([kn_l, 30 * scale_f - y_out, 30 * scale_f]);
                translate([hx, 0, 0])
                    rotate([0, 90, 0])
                        cylinder(d = kn_od, h = kn_l, center = true, $fn = 24);
            }
        }
        // Hinge pin clearance bores along local X axis
        for (hx = [-480 * scale_f, 480 * scale_f]) {
            translate([hx, 0, 0])
                rotate([0, 90, 0])
                    cylinder(d = kn_id, h = kn_l + 6 * scale_f, center = true, $fn = 20);
        }
    }
}

// ---------- Single Port Ventral Drop Door (Local Pivot Frame, Scaled) ----------
// Local origin [0,0,0] = hinge axis along X; panel extends toward -Y (inward to centerline).
module _du_ventral_door_local(scale_f = 1.0) {
    door_l = 1400 * scale_f;          // 70.0 mm at 1:20
    y_in   = -272 * scale_f;          // -13.6 mm
    y_out  = -32  * scale_f;          // -1.6 mm
    z_bot  = -24  * scale_f;          // -1.2 mm (at pivot Z=1.4 -> bottom Z=0.2 >= 0!)
    z_top  = 20   * scale_f;          // +1.0 mm (at pivot Z=1.4 -> top Z=2.4 < 2.8 rabbet!)
    kn_od  = 48   * scale_f;          // 2.4 mm at 1:20
    kn_id  = 28   * scale_f;          // 1.4 mm at 1:20
    kn_l   = 100  * scale_f;          // 5.0 mm at 1:20

    difference() {
        union() {
            // Main reinforced keel drop door leaf
            translate([-door_l / 2, y_in, z_bot])
                chamfered_box([door_l, y_out - y_in, z_top - z_bot], ch = 4 * scale_f, center = false);
            // Internal keel latch rib
            translate([-(door_l - 140 * scale_f) / 2, -210 * scale_f, z_top - 4 * scale_f])
                cube([door_l - 140 * scale_f, 22 * scale_f, 16 * scale_f]);
            // Twin hinge strap arms + knuckles centered on local X axis [0,0,0]
            for (hx = [-440 * scale_f, 440 * scale_f]) {
                translate([hx - kn_l / 2, y_out - 30 * scale_f, -16 * scale_f])
                    cube([kn_l, 30 * scale_f - y_out, 32 * scale_f]);
                translate([hx, 0, 0])
                    rotate([0, 90, 0])
                        cylinder(d = kn_od, h = kn_l, center = true, $fn = 24);
            }
        }
        // Hinge pin clearance bores
        for (hx = [-440 * scale_f, 440 * scale_f]) {
            translate([hx, 0, 0])
                rotate([0, 90, 0])
                    cylinder(d = kn_id, h = kn_l + 6 * scale_f, center = true, $fn = 20);
        }
    }
}

// ---------- Rectangular Bolted Bay Coaming Ring + EPDM Seal Groove ----------
module _du_bay_coaming_ring(bay_l, bay_w, rim_w, thick, bolt_d = 18, n_x = 6, n_y = 3) {
    difference() {
        translate([-(bay_l / 2 + rim_w), -(bay_w / 2 + rim_w), 0])
            chamfered_box([bay_l + 2 * rim_w, bay_w + 2 * rim_w, thick], ch = 4, center = false);
        // Clear inner bay aperture
        translate([-bay_l / 2, -bay_w / 2, -2])
            cube([bay_l, bay_w, thick + 4]);
        // Recessed EPDM perimeter seal groove on top face
        difference() {
            translate([-(bay_l / 2 + rim_w * 0.42), -(bay_w / 2 + rim_w * 0.42), thick - 10])
                cube([bay_l + rim_w * 0.84, bay_w + rim_w * 0.84, 12]);
            translate([-(bay_l / 2 + rim_w * 0.22), -(bay_w / 2 + rim_w * 0.22), thick - 12])
                cube([bay_l + rim_w * 0.44, bay_w + rim_w * 0.44, 16]);
        }
        // Perimeter M16/M3 fastener holes
        for (ix = [0 : n_x - 1]) {
            bx = -(bay_l / 2 + rim_w * 0.65) + ix * (bay_l + 1.3 * rim_w) / (n_x - 1);
            for (sy = [-1, 1]) {
                translate([bx, sy * (bay_w / 2 + rim_w * 0.68), -2])
                    cylinder(d = bolt_d, h = thick + 4, $fn = 14);
            }
        }
        for (iy = [1 : n_y - 2]) {
            by = -(bay_w / 2 + rim_w * 0.68) + iy * (bay_w + 1.36 * rim_w) / (n_y - 1);
            for (sx = [-1, 1]) {
                translate([sx * (bay_l / 2 + rim_w * 0.65), by, -2])
                    cylinder(d = bolt_d, h = thick + 4, $fn = 14);
            }
        }
    }
}

// ---------- Full-Scale 1:1 Daughter-U Assembly ----------
module _daughter_u_full(cutaway = false, dorsal_open = 0, ventral_open = 0, dive_plane_deg = 0) {
    dorsal_deg  = (dorsal_open  <= 1.0 && dorsal_open  >= 0) ? dorsal_open  * 82.0 : dorsal_open;
    ventral_deg = (ventral_open <= 1.0 && ventral_open >= 0) ? ventral_open * 78.0 : ventral_open;
    stern_z     = 540; // Propulsion & X-plane centerline (27.0 mm at 1:20)

    module _apply_cut(y_plane = 0) {
        if (cutaway) {
            intersection() {
                children();
                translate([-3000, y_plane, -200])
                    cube([6000, 3000, 2000]);
            }
        } else {
            children();
        }
    }

    // 1. Multi-Layer 8-Layer Structural Concrete-Battery Hull (Stepped Cutaway!)
    // Outer LC^3 marine concrete armor shell
    color(COL_CONCRETE)
    _apply_cut(y_plane = 0)
    difference() {
        union() {
            du_hull_loft(inset_frac = 0.00, z_min_frac = 0.00, z_max_frac = 1.00);
            // Sleek hydrodynamic stern tailcone bridging hull into bolted POD 50 cartridge
            translate([-2140, 0, stern_z])
                rotate([0, 90, 0])
                    cylinder(d1 = 385, d2 = 460, h = 420, $fn = 36);
        }
        du_hull_loft(inset_frac = 0.24, z_min_frac = 0.03, z_max_frac = 0.97);
        _du_bay_cutouts_full();
        // Stern propulsion thrust bore
        translate([-2220, 0, stern_z])
            rotate([0, 90, 0])
                cylinder(d = 310, h = 320, $fn = 32);
    }

    // Cathode / Anode nCB-cement conductive structural battery shell
    color(COL_CATHODE)
    _apply_cut(y_plane = -14)
    difference() {
        du_hull_loft(inset_frac = 0.25, z_min_frac = 0.035, z_max_frac = 0.965);
        du_hull_loft(inset_frac = 0.56, z_min_frac = 0.055, z_max_frac = 0.945);
        _du_bay_cutouts_full();
    }

    // Electrolyte / ion-conducting mortar core (signature cyan glow layer)
    color(COL_ELECTROLYTE)
    _apply_cut(y_plane = -28)
    difference() {
        du_hull_loft(inset_frac = 0.57, z_min_frac = 0.06, z_max_frac = 0.94);
        du_hull_loft(inset_frac = 0.78, z_min_frac = 0.075, z_max_frac = 0.925);
        _du_bay_cutouts_full();
    }

    // Inner LC^3 structural liner shell
    color(COL_SHEAR_WEB)
    _apply_cut(y_plane = -42)
    difference() {
        du_hull_loft(inset_frac = 0.79, z_min_frac = 0.08, z_max_frac = 0.92);
        du_hull_loft(inset_frac = 1.00, z_min_frac = 0.095, z_max_frac = 0.905);
        _du_bay_cutouts_full();
    }

    // 2. Bolted Dorsal & Ventral Bay Coamings + EPDM Seals + Bay Interiors
    // Dorsal bolted titanium coaming ring
    color(COL_TITANIUM)
    _apply_cut(y_plane = 0)
    translate([DU_TOP_BAY_CTR_X, 0, DU_H - 56])
        _du_bay_coaming_ring(DU_TOP_BAY_L, DU_TOP_BAY_W, rim_w = 42, thick = 26, bolt_d = 18, n_x = 7, n_y = 3);

    // Dorsal EPDM elastomer perimeter seal strip
    color(COL_GASKET)
    _apply_cut(y_plane = 0)
    translate([DU_TOP_BAY_CTR_X, 0, DU_H - 34])
        difference() {
            translate([-(DU_TOP_BAY_L / 2 + 16), -(DU_TOP_BAY_W / 2 + 16), 0])
                cube([DU_TOP_BAY_L + 32, DU_TOP_BAY_W + 32, 8]);
            translate([-(DU_TOP_BAY_L / 2 + 8), -(DU_TOP_BAY_W / 2 + 8), -2])
                cube([DU_TOP_BAY_L + 16, DU_TOP_BAY_W + 16, 12]);
        }

    // Dorsal bay waterproof liner tub + pop-up recon micro-UAV payload
    color(COL_ANODE)
    _apply_cut(y_plane = -20)
    translate([DU_TOP_BAY_CTR_X, 0, DU_H - DU_TOP_BAY_H])
        difference() {
            translate([-DU_TOP_BAY_L / 2, -DU_TOP_BAY_W / 2, 0])
                cube([DU_TOP_BAY_L, DU_TOP_BAY_W, DU_TOP_BAY_H - 52]);
            translate([-(DU_TOP_BAY_L / 2 - 22), -(DU_TOP_BAY_W / 2 - 22), 22])
                cube([DU_TOP_BAY_L - 44, DU_TOP_BAY_W - 44, DU_TOP_BAY_H]);
        }
    // Stowed folding micro-UAV reconnaissance payload inside dorsal bay
    translate([DU_TOP_BAY_CTR_X, 0, DU_H - DU_TOP_BAY_H + 85]) {
        color(COL_RIM_BLUE)
            chamfered_box([760, 170, 95], ch = 12, center = true);
        color(COL_ORANGE_CLIP)
            translate([40, 0, 20])
                chamfered_box([220, 440, 26], ch = 6, center = true);
    }

    // Ventral bolted titanium coaming ring
    color(COL_TITANIUM)
    _apply_cut(y_plane = 0)
    translate([DU_BOT_BAY_CTR_X, 0, 30])
        _du_bay_coaming_ring(DU_BOT_BAY_L, DU_BOT_BAY_W, rim_w = 42, thick = 26, bolt_d = 18, n_x = 7, n_y = 3);

    // Ventral bay waterproof liner tub + deployable MCM sonar drop pod
    color(COL_ANODE)
    _apply_cut(y_plane = -20)
    translate([DU_BOT_BAY_CTR_X, 0, 56])
        difference() {
            translate([-DU_BOT_BAY_L / 2, -DU_BOT_BAY_W / 2, 0])
                cube([DU_BOT_BAY_L, DU_BOT_BAY_W, DU_BOT_BAY_H - 56]);
            translate([-(DU_BOT_BAY_L / 2 - 22), -(DU_BOT_BAY_W / 2 - 22), -2])
                cube([DU_BOT_BAY_L - 44, DU_BOT_BAY_W - 44, DU_BOT_BAY_H - 74]);
        }
    // Stowed MCM sonar drop pod inside ventral bay
    translate([DU_BOT_BAY_CTR_X, 0, 145]) {
        color(COL_ORANGE_CLIP)
            rotate([0, 90, 0])
                cylinder(d = 175, h = 860, center = true, $fn = 24);
        color(COL_ELECTROLYTE)
            translate([430, 0, 0])
                sphere(d = 175, $fn = 20);
    }

    // 3. Articulated Dorsal Gullwing Doors (0..82 deg) & Ventral Drop Doors (0..78 deg)
    color(COL_PRINT_SHELL) {
        // Port dorsal gullwing door
        translate(DU_DORSAL_PIVOT / SCALE_DU_PRINT)
            rotate(a = dorsal_deg, v = DU_DORSAL_AXIS)
                _du_dorsal_door_local(scale_f = 1.0);
        // Starboard dorsal gullwing door (omitted in cutaway so bay & core are unobstructed)
        if (!cutaway) {
            translate([DU_DORSAL_PIVOT[0] / SCALE_DU_PRINT, -DU_DORSAL_PIVOT[1] / SCALE_DU_PRINT, DU_DORSAL_PIVOT[2] / SCALE_DU_PRINT])
                rotate(a = -dorsal_deg, v = DU_DORSAL_AXIS)
                    mirror([0, 1, 0])
                        _du_dorsal_door_local(scale_f = 1.0);
        }
    }

    color(COL_SHEAR_WEB) {
        // Port ventral drop door
        translate(DU_VENTRAL_PIVOT / SCALE_DU_PRINT)
            rotate(a = ventral_deg, v = DU_VENTRAL_AXIS)
                _du_ventral_door_local(scale_f = 1.0);
        // Starboard ventral drop door (omitted in cutaway)
        if (!cutaway) {
            translate([DU_VENTRAL_PIVOT[0] / SCALE_DU_PRINT, -DU_VENTRAL_PIVOT[1] / SCALE_DU_PRINT, DU_VENTRAL_PIVOT[2] / SCALE_DU_PRINT])
                rotate(a = -ventral_deg, v = DU_VENTRAL_AXIS)
                    mirror([0, 1, 0])
                        _du_ventral_door_local(scale_f = 1.0);
        }
    }

    // 4. Internal Ø480 Autonomy Pressure Core + Bolted End Flanges + Forward BMS
    core_z = 600;
    core_l = 2260;
    color(COL_TITANIUM)
    translate([0, 0, core_z]) {
        rotate([0, 90, 0])
            cylinder(d = DU_CORE_D, h = core_l, center = true, $fn = 36);
        // Twin bolted end-cap flanges + external circumferential ring stiffeners
        for (fx = [-core_l / 2 + 12, core_l / 2 - 42]) {
            translate([fx, 0, 0])
                rotate([0, 90, 0])
                    bolted_flange(
                        od = DU_CORE_D + 56, id = DU_CORE_D - 80, thick = 30,
                        bolt_count = 12, bolt_pcd = DU_CORE_D + 26, bolt_d = 16, $fn = 36
                    );
        }
        for (rx = [-620, 0, 620]) {
            translate([rx, 0, 0])
                rotate([0, 90, 0])
                    cylinder(d = DU_CORE_D + 26, h = 28, center = true, $fn = 36);
        }
    }
    // Forward concrete-battery BMS switchgear module
    color(COL_COPPER)
    translate([1320, 0, 620])
        chamfered_box([280, 340, 240], ch = 16, center = true);

    // 5. 4500 PSI Emergency Blow HPA Cylinder + Swept Blow Manifold
    color(COL_SCUBA_YELLOW)
    translate([-1165, 0, 250]) {
        rotate([0, 90, 0])
            cylinder(d = 164, h = 520, center = true, $fn = 24);
        for (sx = [-260, 260]) {
            translate([sx, 0, 0])
                sphere(d = 164, $fn = 20);
        }
    }
    color(COL_COPPER) {
        _hpa_pipe = polyline_filleted_points([
            [-1480, 0, 250],
            [-1620, 0, 250],
            [-1620, 140, 360],
            [-1420, 140, 360]
        ], bend_r = 45, arc_steps = 6);
        sweep_tube(_hpa_pipe, r = 16, sides = 12);
    }

    // 6. 4 Transverse Watertight Ring Bulkheads at [-1550, -780, +920, +1550]
    color(COL_SHEAR_WEB)
    _apply_cut(y_plane = -42)
    for (bx = [-1550, -780, 920, 1550]) {
        difference() {
            intersection() {
                du_hull_loft(inset_frac = 0.96, z_min_frac = 0.08, z_max_frac = 0.92);
                translate([bx - 25, -1000, 0])
                    cube([50, 2000, DU_H]);
            }
            // Central pressure-core pass-through bore on midship bulkheads
            if (abs(bx) < 1200) {
                translate([bx, 0, core_z])
                    rotate([0, 90, 0])
                        cylinder(d = DU_CORE_D + 16, h = 80, center = true, $fn = 32);
            } else {
                // Lightening / cable-chase access bore on end bulkheads
                translate([bx, 0, core_z])
                    rotate([0, 90, 0])
                        cylinder(d = 260, h = 80, center = true, $fn = 24);
            }
        }
    }

    // 7. 6 Longitudinal Post-Tensioning Tendons (Keel, Bilge Chine & Sheer Pairs)
    color(COL_COPPER) {
        for (sy = [-1, 1]) {
            if (!cutaway || sy > 0) {
                // Keel tendon pair
                translate([0, sy * 210, 82])
                    rotate([0, 90, 0])
                        cylinder(d = 24, h = 3300, center = true, $fn = 12);
                // Bilge chine tendon pair
                translate([0, sy * 720, 405])
                    rotate([0, 90, 0])
                        cylinder(d = 26, h = 2900, center = true, $fn = 12);
                // Upper sheer tendon pair
                translate([0, sy * 560, 855])
                    rotate([0, 90, 0])
                        cylinder(d = 24, h = 2500, center = true, $fn = 12);
            }
        }
    }

    // 8. 4 Flush Shoulder Hoist Padeyes, Twin UHMW Keel Skids & Bow Docking Probe
    color(COL_ORANGE_CLIP)
    for (lx = [-1020, 980], sy = [-1, 1]) {
        if (!cutaway || sy > 0) {
            sh_y = max(320, du_local_hw(lx, 0.88, 0.0) - 70);
            translate([lx, sy * sh_y, 1025])
                difference() {
                    chamfered_box([160, 86, 86], ch = 10, center = true);
                    rotate([90, 0, 0])
                        cylinder(d = 38, h = 110, center = true, $fn = 16);
                }
        }
    }

    // Twin UHMW keel docking skids (resting flush on Z = 0, clear of ventral bay)
    color(COL_GASKET)
    for (sy = [-1, 1]) {
        if (!cutaway || sy > 0) {
            translate([50, sy * 315, 22])
                chamfered_box([2420, 68, 44], ch = 8, center = true);
        }
    }

    // Bow capture docking probe + locking collar (tip at X = +2400 -> exact 4800 mm LOA!)
    color(COL_ORANGE_CLIP)
    translate([2160, 0, stern_z])
        rotate([0, 90, 0])
            cylinder(d1 = 180, d2 = 96, h = 240, $fn = 24);
    color(COL_TITANIUM)
    translate([2180, 0, stern_z])
        rotate([0, 90, 0])
            bolted_flange(od = 260, id = 150, thick = 32, bolt_count = 6, bolt_pcd = 215, bolt_d = 16, $fn = 24);

    // 9. X-Stern Dive Planes (4x Articulated Hydrofoils + Bosses)
    // Port-upper, Stbd-upper, Port-lower, Stbd-lower at 45/135/225/315 deg
    plane_x = DU_PLANE_PIVOT[0] / SCALE_DU_PRINT; // -2050 mm
    color(COL_TITANIUM) {
        // Mounting collar ring around stern tailcone at X = -2050
        translate([plane_x, 0, stern_z])
            rotate([0, 90, 0])
                cylinder(d = 440, h = 150, center = true, $fn = 32);
    }
    color(COL_ANODE) {
        // Upper-Port (+Y, +Z) — matches DU_PLANE_PIVOT & DU_PLANE_AXIS exactly
        translate(DU_PLANE_PIVOT / SCALE_DU_PRINT)
            rotate(a = dive_plane_deg, v = DU_PLANE_AXIS)
                _du_dive_plane_blade_local(scale_f = 1.0);
        // Lower-Port (+Y, -Z)
        translate([plane_x, 0, stern_z])
            mirror([0, 0, 1])
                translate([0, DU_PLANE_PIVOT[1] / SCALE_DU_PRINT, DU_PLANE_PIVOT[2] / SCALE_DU_PRINT - stern_z])
                    rotate(a = -dive_plane_deg, v = DU_PLANE_AXIS)
                        _du_dive_plane_blade_local(scale_f = 1.0);
        if (!cutaway) {
            // Upper-Starboard (-Y, +Z)
            translate([plane_x, 0, stern_z])
                mirror([0, 1, 0])
                    translate([0, DU_PLANE_PIVOT[1] / SCALE_DU_PRINT, DU_PLANE_PIVOT[2] / SCALE_DU_PRINT - stern_z])
                        rotate(a = -dive_plane_deg, v = DU_PLANE_AXIS)
                            _du_dive_plane_blade_local(scale_f = 1.0);
            // Lower-Starboard (-Y, -Z)
            translate([plane_x, 0, stern_z])
                mirror([0, 1, 0])
                    mirror([0, 0, 1])
                        translate([0, DU_PLANE_PIVOT[1] / SCALE_DU_PRINT, DU_PLANE_PIVOT[2] / SCALE_DU_PRINT - stern_z])
                            rotate(a = dive_plane_deg, v = DU_PLANE_AXIS)
                                _du_dive_plane_blade_local(scale_f = 1.0);
        }
    }

    // 10. Stern Bolted Rim Drive POD 50.0 Cartridge (X = -2260, exit at -2380 inside -2400 LOA)
    translate([-2260, 0, stern_z])
        rim_drive_pod(pod_size = "50", cutaway = cutaway, print_mode = false);
}

// ---------- Public Exported Module: Daughter-U ----------
module daughter_u(cutaway = false, dorsal_open = 0, ventral_open = 0, dive_plane_deg = 0, print_scale = false) {
    if (print_scale) {
        scale([SCALE_DU_PRINT, SCALE_DU_PRINT, SCALE_DU_PRINT])
            _daughter_u_full(
                cutaway = cutaway,
                dorsal_open = dorsal_open,
                ventral_open = ventral_open,
                dive_plane_deg = dive_plane_deg
            );
    } else {
        _daughter_u_full(
            cutaway = cutaway,
            dorsal_open = dorsal_open,
            ventral_open = ventral_open,
            dive_plane_deg = dive_plane_deg
        );
    }
}

// =============================================================================
// Dual-Frame 1:20 Assembly-Frame Modules (Strictly Single-Solid, Watertight,
// Exact Positive Clearances for 0.0 mm^3 Automated ROM Collision Sweeps)
// =============================================================================

module daughter_u_body_asm_frame() {
    sc      = SCALE_DU_PRINT;          // 1/20 -> 240.0 x 87.5 x 59.0 mm
    stern_z = 540 * sc;                // 27.0 mm

    color(COL_CONCRETE)
    difference() {
        union() {
            // Main faceted stealth hull scaled to 1:20
            scale([sc, sc, sc])
                du_hull_loft(inset_frac = 0.0, z_min_frac = 0.0, z_max_frac = 1.0);
            // Integrated UHMW keel skids fused cleanly into hull bottom
            for (sy = [-1, 1]) {
                translate([2.5, sy * 15.75, 1.1])
                    chamfered_box([120.0, 3.4, 2.2], ch = 0.4, center = true);
            }
            // Integrated bow docking probe
            translate([108.0, 0, stern_z])
                rotate([0, 90, 0])
                    cylinder(d1 = 9.0, d2 = 4.8, h = 12.0, $fn = 24);
            // Sleek cylindrical stern tailcone (r = 11.0 mm, clears dive plane root at r = 14.6 mm!)
            translate([-107.0, 0, stern_z])
                rotate([0, 90, 0])
                    cylinder(d1 = 19.6, d2 = 22.0, h = 21.0, $fn = 32);
            // Upper-Port dive-plane shaft mounting boss extending to r = 13.6 mm (0.9 mm gap to fin root!)
            translate([-102.5, 0, stern_z])
                rotate([-45, 0, 0])
                    translate([0, 0, 8.0])
                        cylinder(d = 5.6, h = 5.6, $fn = 24);
            // Fused stern POD 50 Kort shroud cartridge (aft of dive plane trailing edge!)
            translate([-113.5, 0, stern_z])
                rotate([0, 90, 0])
                    difference() {
                        cylinder(d = POD50_OD * sc, h = POD50_L * sc, center = true, $fn = 32);
                        cylinder(d = POD50_OD * sc * 0.72, h = POD50_L * sc + 1.0, center = true, $fn = 32);
                    }
            // Connecting thrust strut fusing stern shroud to tailcone (guarantees n_solids == 1)
            translate([-108.0, 0, stern_z])
                rotate([0, 90, 0])
                    cylinder(d = 18.0, h = 4.5, center = true, $fn = 24);
        }

        // 1. Open Dorsal Payload Bay Cutout + Door Rabbet + Hinge Pin Reliefs
        // Bay cavity: X in [-32.5, +42.5], Y in [-14.5, +14.5], Z in [46.0, 62.0]
        translate([-32.5, -14.5, 46.0])
            cube([75.0, 29.0, 16.0]);
        // Stepped gullwing door rabbet: X in [-33.5, +43.5], Y in [-16.6, +16.6], Z in [56.0, 62.0]
        translate([-33.5, -16.6, 56.0])
            cube([77.0, 33.2, 6.0]);
        // Port & Starboard dorsal hinge knuckle relief pockets (clears OD 2.6 knuckle at all 0..82 deg!)
        for (sy = [-1, 1], hx = [DU_DORSAL_PIVOT[0] - 24.0, DU_DORSAL_PIVOT[0] + 24.0]) {
            translate([hx - 4.0, sy > 0 ? 13.5 : -17.6, 56.0])
                cube([8.0, 4.1, 6.0]);
        }

        // 2. Open Ventral Drop Bay Cutout + Door Rabbet + Hinge Pin Reliefs
        // Bay cavity: X in [-33.5, +38.5], Y in [-13.0, +13.0], Z in [-2.0, 12.0]
        translate([-33.5, -13.0, -2.0])
            cube([72.0, 26.0, 14.0]);
        // Stepped ventral door rabbet: X in [-34.5, +39.5], Y in [-15.2, +15.2], Z in [-2.0, 2.8]
        translate([-34.5, -15.2, -2.0])
            cube([74.0, 30.4, 4.8]);
        // Port & Starboard ventral hinge knuckle relief pockets (clears OD 2.4 knuckle at all 0..78 deg!)
        for (sy = [-1, 1], hx = [DU_VENTRAL_PIVOT[0] - 22.0, DU_VENTRAL_PIVOT[0] + 22.0]) {
            translate([hx - 4.0, sy > 0 ? 12.2 : -16.2, -2.0])
                cube([8.0, 4.0, 5.2]);
        }

        // 3. Upper-Port Dive Plane Shaft Clearance Bore (Ø3.4 mm -> 0.55 mm radial gap around Ø2.3 mm shaft!)
        translate([-102.5, 0, stern_z])
            rotate([-45, 0, 0])
                translate([0, 0, 10.0])
                    cylinder(d = 3.4, h = 6.0, $fn = 24);
    }
}

module daughter_u_dorsal_door_asm_frame() {
    color(COL_PRINT_SHELL)
        _du_dorsal_door_local(scale_f = SCALE_DU_PRINT);
}

module daughter_u_ventral_door_asm_frame() {
    color(COL_SHEAR_WEB)
        _du_ventral_door_local(scale_f = SCALE_DU_PRINT);
}

module daughter_u_dive_plane_asm_frame() {
    color(COL_ANODE)
        _du_dive_plane_blade_local(scale_f = SCALE_DU_PRINT);
}

// ---------- Standalone Preview (CLI-overridable via -D) ----------
// PREVIEW_PART: "full" | "body_asm" | "dorsal_door_asm" | "ventral_door_asm" | "dive_plane_asm" | "asm_rom_check"
PREVIEW_PART        = "full";
PREVIEW_CUTAWAY     = false;
PREVIEW_DORSAL_OPEN = 0;
PREVIEW_VENTRAL_OPEN = 0;
PREVIEW_PLANE_DEG   = 0;
PREVIEW_PRINT_SCALE = false;

if (is_undef(__F2F_INCLUDED__)) {
    echo(str("DU_DORSAL_PIVOT=",  DU_DORSAL_PIVOT,  " DU_DORSAL_AXIS=",  DU_DORSAL_AXIS));
    echo(str("DU_VENTRAL_PIVOT=", DU_VENTRAL_PIVOT, " DU_VENTRAL_AXIS=", DU_VENTRAL_AXIS));
    echo(str("DU_PLANE_PIVOT=",   DU_PLANE_PIVOT,   " DU_PLANE_AXIS=",   DU_PLANE_AXIS));

    if (PREVIEW_PART == "body_asm") {
        daughter_u_body_asm_frame();
    } else if (PREVIEW_PART == "dorsal_door_asm") {
        daughter_u_dorsal_door_asm_frame();
    } else if (PREVIEW_PART == "ventral_door_asm") {
        daughter_u_ventral_door_asm_frame();
    } else if (PREVIEW_PART == "dive_plane_asm") {
        daughter_u_dive_plane_asm_frame();
    } else if (PREVIEW_PART == "asm_rom_check") {
        daughter_u_body_asm_frame();
        translate(DU_DORSAL_PIVOT)
            rotate(a = PREVIEW_DORSAL_OPEN, v = DU_DORSAL_AXIS)
                daughter_u_dorsal_door_asm_frame();
        translate(DU_VENTRAL_PIVOT)
            rotate(a = PREVIEW_VENTRAL_OPEN, v = DU_VENTRAL_AXIS)
                daughter_u_ventral_door_asm_frame();
        translate(DU_PLANE_PIVOT)
            rotate(a = PREVIEW_PLANE_DEG, v = DU_PLANE_AXIS)
                daughter_u_dive_plane_asm_frame();
    } else {
        daughter_u(
            cutaway        = PREVIEW_CUTAWAY,
            dorsal_open    = PREVIEW_DORSAL_OPEN,
            ventral_open   = PREVIEW_VENTRAL_OPEN,
            dive_plane_deg = PREVIEW_PLANE_DEG,
            print_scale    = PREVIEW_PRINT_SCALE
        );
    }
}
