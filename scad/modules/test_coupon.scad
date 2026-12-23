// =============================================================================
// scad/modules/test_coupon.scad — 15-Min (~8g) Hardware-Skill-Codesign Coupon
//
// Envelope: 74 x 46 x 10 mm resting flat on Z = 0, single watertight solid,
// supports OFF, <= 3.5% >45 deg overhang.
//
// Dry-fit features calibrated by a single `slip` parameter (default PRINT_SLIP = 0.25):
//   1. M3 clearance hole (3.4 mm + top SHCS counterbore) & M3 pilot hole (2.85 mm),
//      both with >= 2.2 mm structural ligaments
//   2. Dovetail ec^3 brick interlock test slot (matches 1:5 ec3_battery_brick tongue)
//   3. Gravity-safe XY-flex snap-catch rib (0.8 mm tooth, <=40 deg lead-in) + receiver
//   4. MG90S / SG92R micro-servo pocket + wire slot + keyed single-arm horn recess
//   5. Keyed thruster cartridge socket (matches RC_CARTRIDGE_D = 18.0 mm + key)
//   6. Bed-face recessed 0.6 mm markings: "F2F-C1" & dynamic slip code (e.g. "S025")
// =============================================================================

include <../params.scad>;
use <../lib/marine_utils.scad>;

function _slip_code(slip) =
    let(
        n  = round(slip * 100),
        d2 = floor(n / 100) % 10,
        d1 = floor(n / 10) % 10,
        d0 = n % 10
    )
    str("S", d2, d1, d0);

// 2D keyed single-arm servo horn recess centered on hub (0, 0), arm along +X
module _servo_horn_2d(slip = PRINT_SLIP) {
    hub_r = SERVO_HORN_HUB_D / 2 + slip;
    tip_r = SERVO_HORN_TIP_W / 2 + slip;
    arm_l = SERVO_HORN_ARM_L - tip_r;
    hull() {
        circle(r = hub_r, $fn = 28);
        translate([arm_l, 0])
            circle(r = tip_r, $fn = 24);
    }
}

// ---------- Public Exported Module ----------
module test_coupon(slip = PRINT_SLIP) {
    L = COUPON_L;            // 74.0 mm (X in [0, 74])
    W = COUPON_W;            // 46.0 mm (Y in [0, 46])
    H = COUPON_H;            // 10.0 mm (Z in [0, 10])
    deck_h = 3.6;            // Weight-optimized stepped baseplate (~8 g @ 20% gyroid)

    // Feature coordinates (every wall / ligament verified >= 2.2 mm)
    // 1. MG90S / SG92R Servo Pocket (top-left)
    srv_x   = 15.5;
    srv_y   = 34.5;
    srv_l   = SERVO_MG90S_L + 2 * slip; // 23.3 mm -> X in [3.85, 27.15] (left wall 3.85 mm)
    srv_w   = SERVO_MG90S_W + 2 * slip; // 13.0 mm -> Y in [28.0, 41.0] (top wall 5.0 mm)

    // 2. Keyed Servo Horn Recess (bottom-left)
    horn_x  = 8.5;
    horn_y  = 16.5;          // Arm extends to X = 28.0, Y in [12.5, 20.5]
    horn_h  = 6.4;           // Raised pad height; recess depth = SERVO_HORN_T + 0.2 = 2.4 mm

    // 3. M3 Clearance (+ top counterbore) & Pilot Holes (top-center)
    m3_clr_x = 35.5;
    m3_clr_y = 37.5;         // Dist to servo pocket = 35.5 - 27.15 - 3.1 = 5.25 mm >= 2.2
    m3_pil_x = 46.5;
    m3_pil_y = 37.5;         // Dist between holes = 11.0 - 3.1 - 1.425 = 6.475 mm >= 2.2

    // 4. Dovetail ec^3 Brick Interlock Test Slot (bottom-center, Y = 0..7.25)
    dt_x     = 39.0;
    dt_neck  = EC3_KEY_NECK * SCALE_EC3_PRINT;   // 10.0 mm
    dt_tip   = EC3_KEY_TIP * SCALE_EC3_PRINT;    // 14.0 mm
    dt_depth = EC3_KEY_DEPTH * SCALE_EC3_PRINT;  // 7.0 mm

    // 5. Keyed Thruster Cartridge Socket (right-upper)
    sock_x   = 60.5;
    sock_y   = 28.0;
    sock_d   = RC_CARTRIDGE_D + 2 * slip;        // 18.5 mm (r = 9.25 -> right wall 4.25 mm)

    // 6. Gravity-Safe Snap-Catch Rib + Receiver (bottom-right, Y = 0..14, X = 51..74)
    snap_root_x = 53.0;
    snap_y      = 5.2;
    snap_len    = 14.5;
    snap_thick  = 2.2;

    color(COL_PRINT_SHELL)
    difference() {
        union() {
            // A. Continuous flat stepped baseplate (Z = 0..deck_h) with subtle 1.5 mm corner chamfers
            linear_extrude(height = deck_h, convexity = 6)
                polygon(points = [
                    [1.5, 0], [L - 1.5, 0], [L, 1.5], [L, W - 1.5],
                    [L - 1.5, W], [1.5, W], [0, W - 1.5], [0, 1.5]
                ]);

            // B. Servo Pocket Housing Block (Z = 0..10.0)
            translate([0.5, 24.5, 0])
                cube([29.5, 21.0, H]);

            // C. Keyed Servo Horn Pad (Z = 0..horn_h)
            translate([2.0, 9.5, 0])
                cube([28.5, 13.5, horn_h]);

            // D. M3 Clearance Boss (with >= 2.2 mm ligament around 6.2 mm counterbore -> OD 10.8)
            translate([m3_clr_x, m3_clr_y, 0])
                cylinder(d = 10.8, h = H, $fn = 36);
            // M3 Pilot Boss (OD 8.4 -> ligament = (8.4 - 2.85)/2 = 2.775 mm >= 2.2 mm)
            translate([m3_pil_x, m3_pil_y, 0])
                cylinder(d = 8.4, h = H, $fn = 32);
            // Stiffening bridge rib between M3 bosses
            translate([m3_clr_x, m3_clr_y - 2.4, 0])
                cube([m3_pil_x - m3_clr_x, 4.8, 6.0]);

            // E. Dovetail ec^3 Brick Interlock Block (Z = 0..10.0 along bottom edge Y = 0..11.5)
            translate([dt_x - 10.5, 0, 0])
                cube([21.0, 11.5, H]);

            // F. Thruster Cartridge Socket Collar (Z = 0..10.0, wall >= 2.75 mm)
            translate([sock_x, sock_y, 0])
                cylinder(d = sock_d + 5.5, h = H, $fn = 44);

            // G. Snap-Catch Receiver Wall along right edge (flush to Y = 0..15, chamfered bottom corner)
            linear_extrude(height = 8.0)
                polygon(points = [
                    [70.2, 0], [L - 1.5, 0], [L, 1.5], [L, 15.5], [70.2, 15.5]
                ]);
            // Snap-Catch Root Pillar (X = 50.5..54.0, Y = 0..10.5, Z = 0..8.0)
            translate([50.5, 0, 0])
                cube([3.5, 10.5, 8.0]);
            // Live Gravity-Safe XY-Flex Snap-Catch Cantilever Arm (0% overhang!)
            translate([snap_root_x, snap_y, 0])
                snap_catch_arm(w = 8.0, len = snap_len, thick = snap_thick, tooth_h = SNAP_TOOTH_H);
        }

        // --- Subtractive Pockets, Bores, Slots & Bed-Face Engravings ---

        // 1. MG90S / SG92R Servo Pocket (blind pocket with 2.0 mm floor -> 0% overhang)
        translate([srv_x - srv_l / 2, srv_y - srv_w / 2, 2.0])
            cube([srv_l, srv_w, H]);
        // Servo cable exit notch on left wall (open top -> 0% overhang)
        translate([-0.5, srv_y - SERVO_MG90S_WIRE_NOTCH_W / 2, 3.6])
            cube([srv_x - srv_l / 2 + 1.0, SERVO_MG90S_WIRE_NOTCH_W, H]);

        // 2. Keyed Servo Horn Recess (depth = SERVO_HORN_T + 0.2 = 2.4 mm on top of horn pad)
        translate([horn_x, horn_y, horn_h - (SERVO_HORN_T + 0.2)])
            linear_extrude(height = SERVO_HORN_T + 1.0)
                _servo_horn_2d(slip = slip);
        // Center M2.4 bundled horn screw through-hole
        translate([horn_x, horn_y, -0.2])
            cylinder(d = SERVO_HORN_SCREW_D + slip, h = horn_h + 1.0, $fn = 24);

        // 3. M3 Clearance Hole + Top SHCS Counterbore & M3 Pilot Hole
        translate([m3_clr_x, m3_clr_y, 0])
            m3_hole_cut(H, is_pilot = false, cbore = true);
        translate([m3_pil_x, m3_pil_y, 0])
            m3_hole_cut(H, is_pilot = true, cbore = false);

        // 4. Dovetail ec^3 Brick Interlock Test Slot (vertical through-cut from Y = 0 inward)
        translate([dt_x, -0.2, -0.2])
            rotate([0, 0, 90])
                linear_extrude(height = H + 0.4)
                    polygon(points = [
                        [-0.5,              -(dt_neck / 2 + slip)],
                        [dt_depth + slip + 0.2, -(dt_tip / 2 + slip)],
                        [dt_depth + slip + 0.2, +(dt_tip / 2 + slip)],
                        [-0.5,              +(dt_neck / 2 + slip)]
                    ]);

        // 5. Keyed Thruster Cartridge Socket (blind socket, floor Z = 0..3.0 -> 0% overhang)
        translate([sock_x, sock_y, 3.0])
            difference() {
                cylinder(d = sock_d, h = H, $fn = 44);
                // Mating anti-rotation key boss protruding inward on +Y side
                translate([-(RC_CARTRIDGE_KEY_W - 2 * slip) / 2,
                           sock_d / 2 - (RC_CARTRIDGE_KEY_D - slip), -0.2])
                    cube([RC_CARTRIDGE_KEY_W - 2 * slip,
                          RC_CARTRIDGE_KEY_D + 1.0, H + 0.5]);
            }
        // Center push-out / caliper probe hole under cartridge socket (D = 6.0 mm)
        translate([sock_x, sock_y, -0.2])
            cylinder(d = 6.0, h = 4.0, $fn = 24);

        // 6. Flex Relief Cutouts around Snap-Catch Arm so cantilever flexes freely!
        // Lower slot (Y = -0.5..snap_y, X = 54.0..70.2)
        translate([54.0, -0.5, -0.2])
            cube([16.2, snap_y + 0.5, H + 0.4]);
        // Upper flex slot behind arm (Y = snap_y + snap_thick + tooth + slip .. 14.5, X = 54.0..70.2)
        translate([54.0, snap_y + snap_thick + SNAP_TOOTH_H + slip, -0.2])
            cube([16.2, 6.2, H + 0.4]);
        // Mating snap-catch receiver strike pocket in right wall (accepts 0.8 mm tooth + slip)
        translate([69.5, snap_y + snap_thick + 0.1, -0.2])
            cube([2.2, 3.2, H + 0.4]);

        // 7. Recessed 0.6 mm Bed-Face Markings ("F2F-C1" + dynamic slip e.g. "S025")
        // Placed in solid floor zones cleanly away from holes/slots!
        translate([15.5, 34.5, 0])
            engraved_id("F2F-C1", size = 4.4, depth = PRINT_ENGRAVE_D);
        translate([41.0, 22.0, 0])
            engraved_id(_slip_code(slip), size = 4.4, depth = PRINT_ENGRAVE_D);
    }
}

// ---------- Standalone Preview (CLI-overridable via -D) ----------
PREVIEW_SLIP = PRINT_SLIP;

if (is_undef(__F2F_INCLUDED__)) {
    test_coupon(slip = PREVIEW_SLIP);
}
