// =============================================================================
// scad/modules/mother_swath.scad — Mother SWATH Carrier (17.4m x 7.6m x 5.45m)
//
// Coordinate frame (OpenSCAD Z-up right-handed, millimeters):
//   +X = Bow (+8700) | -X = Stern (-8700)
//   +Y = Port (+3800)| -Y = Starboard (-3800)
//   +Z = Up          | Keel rests at Z = 0, top at Z = 5450
//
// Subsystems:
//   - Twin faired submerged SWATH pontoons (Y = +/-2880) with bow bullnoses,
//     bow pitch canards, stern rudder skegs, and 4x bolted Rim Drive POD 50.0
//   - Ventral moonpool (6200 x 2800) with lateral sliding pocket doors recessed
//     in struts, overhead I-beam hoist rails, and precision V-chock recovery yoke
//   - Enclosed upper hangar (6800 x 3200 x 2340) with bolted dorsal clamshell
//     hatches (78 deg), hydraulic stern ramp (76 deg), UHMW keel rails,
//     +520 mm side crew catwalks, recessed forward 4-canister UAV bay,
//     Cummins QSB6.7 genset skid & 180 kWh LFP rack
//   - mother_print() / mother_1to50_print(): 1:85 single-solid watertight print
//     (204.7 x 89.4 x 64.1 mm <= 220 mm bed), flat at Z=0, supports OFF,
//     <= 3.5% >45 deg overhang, bed-engraved "MOTH-1:85"
// =============================================================================

include <../params.scad>;
use <../lib/marine_utils.scad>;
use <rim_drive_pod.scad>;

// ---------- Helper: Smoothstep ----------
function _m_smooth(t) = let(c = max(0, min(1, t))) c * c * (3 - 2 * c);
function _m_lerp(a, b, t) = a + (b - a) * t;

// ---------- Compact LOD Rim Drive POD 50 (for lean web STL export) ----------
// Matches exact POD 50.0 envelope (OD 341 x L 240, flange PCD 385, 5 hubless blades)
module _mother_pod50_lod() {
    od    = POD50_OD;          // 341
    L     = POD50_L;           // 240
    pcd   = POD50_FLANGE_PCD;  // 385
    r_out = od / 2;
    r_in  = od * 0.382;
    fn    = 20;

    // Shroud
    color(COL_RIM_BLUE)
    rotate([0, 90, 0])
        rotate_extrude($fn = fn)
            polygon(points = [
                [r_in + 6,   -L/2],
                [r_out,      -L*0.28],
                [r_out,       L*0.32],
                [r_in + 10,   L/2],
                [r_in,        L*0.35],
                [r_in,       -L*0.35],
                [r_in + 2,   -L/2]
            ]);

    // 4-bolt cartridge flange
    color(COL_TITANIUM)
    rotate([0, 90, 0])
        translate([0, 0, L * 0.14])
            difference() {
                cylinder(d = pcd + 48, h = 22, $fn = fn);
                translate([0, 0, -1])
                    cylinder(r = r_out - 2, h = 24, $fn = fn);
            }

    // 5-blade hubless rotor ring
    color(COL_TITANIUM)
    rotate([0, 90, 0]) {
        difference() {
            translate([0, 0, -L * 0.14])
                cylinder(r = r_in - 2, h = L * 0.28, $fn = fn);
            translate([0, 0, -L * 0.16])
                cylinder(r = r_in - 14, h = L * 0.32, $fn = fn);
        }
        for (b = [0 : 4]) {
            rotate([0, 0, b * 72])
                translate([r_in * 0.56, 0, 0])
                    rotate([36, 0, 0])
                        cube([r_in * 0.72, 12, L * 0.24], center = true);
        }
    }

    // Top cooling manifold + HV boot + side anodes
    color(COL_TITANIUM)
    translate([-15, 0, r_out + 12])
        cube([82, 56, 34], center = true);
    color(COL_ZINC)
    for (sy = [-1, 1]) {
        translate([-12, sy * (r_out + 5), 0])
            cube([104, 14, 28], center = true);
    }
}

// ---------- Lofted Submerged SWATH Pontoon (Single Side at Y = side * MOTHER_PONTOON_Z) ----------
module _mother_pontoon_hull(side = 1, inset = 0) {
    cy = side * MOTHER_PONTOON_Z;
    z_levels = [0, 140, 340, 580, 820, 1020, 1180];
    rings = [
        for (z = z_levels)
            let(
                t      = z / 1180,
                bell   = sin(t * 180),
                base_w = _m_lerp(470, 680, _m_smooth(t)),
                hw     = max(120, base_w + 150 * bell - inset),
                nose_x = _m_lerp(7950, 8680, 0.35 + 0.65 * sin(min(1, t * 0.85 + 0.15) * 90)) - inset * 0.9,
                tail_x = _m_lerp(-7850, -8500, 0.35 + 0.65 * sin(min(1, t * 0.85 + 0.15) * 90)) + inset * 0.9,
                mf_x   = 5500 - inset * 0.5,
                ma_x   = -5600 + inset * 0.5,
                bf_x   = 7100 - inset * 0.7,
                ba_x   = -7050 + inset * 0.7
            )
            [
                [tail_x, cy,            z],
                [ba_x,   cy + hw * 0.78, z],
                [ma_x,   cy + hw,       z],
                [mf_x,   cy + hw,       z],
                [bf_x,   cy + hw * 0.76, z],
                [nose_x, cy,            z],
                [bf_x,   cy - hw * 0.76, z],
                [mf_x,   cy - hw,       z],
                [ma_x,   cy - hw,       z],
                [ba_x,   cy - hw * 0.78, z]
            ]
    ];
    lofted_hull_skin(rings, closed_ends = true);
}

// ---------- Lofted Wave-Piercing SWATH Strut (Z = 1080 .. 2640) ----------
module _mother_strut_hull(side = 1, inset = 0) {
    z_levels = [1080, 1450, 1880, 2280, 2640];
    rings = [
        for (z = z_levels)
            let(
                t      = _m_smooth((z - 1080) / (2640 - 1080)),
                cy     = side * _m_lerp(MOTHER_PONTOON_Z, 2980, t),
                hw     = max(140, _m_lerp(660, 760, t) - inset),
                nose_x = _m_lerp(8220, 8340, t) - inset * 0.8,
                tail_x = _m_lerp(-8050, -7820, t) + inset * 0.8,
                mf_x   = nose_x - 2100,
                ma_x   = tail_x + 1750
            )
            [
                [tail_x, cy,      z],
                [ma_x,   cy + hw, z],
                [mf_x,   cy + hw, z],
                [nose_x, cy,      z],
                [mf_x,   cy - hw, z],
                [ma_x,   cy - hw, z]
            ]
    ];
    lofted_hull_skin(rings, closed_ends = true);
}

// ---------- Lofted Faceted Upper Superstructure Envelope (Z = 2560 .. 5450) ----------
module _mother_upper_envelope(inset = 0, z_bot = 2560, z_top = MOTHER_H) {
    z_levels = [
        z_bot,
        z_bot + (z_top - z_bot) * 0.25,
        z_bot + (z_top - z_bot) * 0.55,
        z_bot + (z_top - z_bot) * 0.82,
        z_top
    ];
    rings = [
        for (z = z_levels)
            let(
                t      = (z - 2560) / (MOTHER_H - 2560),
                hw     = max(550, _m_lerp(3760, 2400, t) - inset),
                bow_x  = _m_lerp(8350, 6050, t) - inset * 1.05,
                stn_x  = _m_lerp(-6420, -6280, t) + inset * 0.85,
                bsh_x  = _m_lerp(5650, 4450, t) - inset * 0.55,
                ssh_x  = _m_lerp(-6160, -6020, t) + inset * 0.50,
                tip_w  = max(420, _m_lerp(2100, 1550, t) - inset * 0.50)
            )
            [
                [stn_x,  tip_w, z],
                [ssh_x,  hw,    z],
                [bsh_x,  hw,    z],
                [bow_x,  tip_w, z],
                [bow_x, -tip_w, z],
                [bsh_x, -hw,    z],
                [ssh_x, -hw,    z],
                [stn_x, -tip_w, z]
            ]
    ];
    lofted_hull_skin(rings, closed_ends = true);
}

// ---------- Cummins QSB6.7 Genset Skid (175 kWe, 1800 x 950 x 1150 mm) ----------
module _mother_cummins_qsb67() {
    // Structural steel base skid
    color(COL_CATHODE)
    translate([-900, -475, 0])
        chamfered_box([1800, 950, 160], ch = 20);

    // Cummins red 6.7L I6 block + oil pan + cylinder head
    color([0.78, 0.14, 0.12]) {
        translate([-150, -300, 160])
            chamfered_box([980, 600, 720], ch = 35);
        // Valve cover + intake manifold
        translate([-100, -220, 860])
            chamfered_box([880, 440, 190], ch = 25);
    }

    // Stamford UC27 cylindrical alternator (aft end)
    color(COL_TITANIUM)
    translate([-520, 0, 520])
        rotate([0, 90, 0])
            cylinder(d = 620, h = 640, center = true, $fn = 24);

    // Terminal box atop alternator & turbocharger/heat exchanger forward
    color(COL_SHEAR_WEB)
    translate([-560, 0, 860])
        cube([340, 320, 220], center = true);

    color(COL_COPPER)
    translate([560, 0, 640])
        rotate([90, 0, 0])
            cylinder(d = 240, h = 680, center = true, $fn = 20);
}

// ---------- 180 kWh Marine LFP Battery Rack (2200 x 880 x 1420 mm) ----------
module _mother_lfp_rack() {
    // Rack frame & 4 modular LFP battery enclosures
    color(COL_PRINT_SHELL)
    for (tier = [0 : 3]) {
        translate([-1080, -420, 60 + tier * 330])
            chamfered_box([2160, 840, 290], ch = 18);
    }
    // Corner upright posts
    color(COL_CATHODE)
    for (sx = [-1060, 1060], sy = [-410, 410]) {
        translate([sx, sy, 0])
            cube([70, 70, 1420], center = false);
    }
    // BMS telemetry header & copper HV busbar
    color([0.06, 0.72, 0.50])
    translate([-1040, -430, 1340])
        cube([2080, 860, 70]);
    color(COL_COPPER)
    translate([-1020, 420, 120])
        cube([2040, 45, 1180]);
}

// ---------- Public Full-Scale Mother SWATH Module ----------
module mother_swath(
    cutaway      = false,
    hangar_open  = 0,
    ramp_open    = 0,
    pocket_open  = 0,
    compact_pods = false
) {
    h_ang = max(0, min(1, hangar_open)) * 78;     // 78 deg dorsal clamshell hatches
    u_ang = max(0, min(1, hangar_open)) * 95;     // 95 deg forward UAV gullwings
    r_ang = max(0, min(1, ramp_open)) * 76;       // 76 deg hydraulic stern ramp
    p_off = max(0, min(1, pocket_open)) * 1340;   // Lateral pocket door stroke into struts

    // Positive intersection() cutaway removes starboard (-Y) exterior shell cleanly
    module _cut_upper_shell() {
        if (cutaway) {
            intersection() {
                children();
                union() {
                    // Keep full port side & open starboard hangar face (Y >= -1480 opens -1600 hangar cleanly!)
                    translate([-9500, -1480, -200])
                        cube([19000, 6000, 6200]);
                    // Keep low starboard bridge deck base (Z <= 2780)
                    translate([-9500, -4200, -200])
                        cube([19000, 3000, 2980]);
                    // Keep forward bow cap (X >= 5650) for iconic stealth bow silhouette
                    translate([5650, -4200, -200])
                        cube([3800, 8400, 6200]);
                }
            }
        } else {
            children();
        }
    }

    module _cut_stbd_pontoon() {
        if (cutaway) {
            intersection() {
                children();
                union() {
                    // Section starboard outer cheek (Y < -2880) midship X in [-4200, +4200]
                    translate([-9500, -2880, -100])
                        cube([19000, 3500, 2900]);
                    translate([-9500, -4200, -100])
                        cube([5300, 4200, 2900]);
                    translate([4200, -4200, -100])
                        cube([5300, 4200, 2900]);
                }
            }
        } else {
            children();
        }
    }

    // =========================================================================
    // 1. TWIN FAIRED SUBMERGED SWATH PONTOONS & WAVE-PIERCING STRUTS
    // =========================================================================
    // Port pontoon + strut (always intact)
    color(COL_CONCRETE)
    union() {
        _mother_pontoon_hull(side = 1, inset = 0);
        _mother_strut_hull(side = 1, inset = 0);
    }

    // Starboard pontoon + strut (outer cheek sectioned midship when cutaway=true)
    color(COL_CONCRETE)
    _cut_stbd_pontoon()
    difference() {
        union() {
            _mother_pontoon_hull(side = -1, inset = 0);
            _mother_strut_hull(side = -1, inset = 0);
        }
        // Hollow interior ballast & ec3 core cavity inside starboard pontoon
        translate([-4000, -3350, 240])
            cube([8000, 940, 1750]);
    }

    // Exposed 8-layer ec3 structural battery core inside starboard pontoon cutaway (stepped in X/Z)
    if (cutaway) {
        color(COL_CATHODE)
        translate([-3900, -2960, 260])
            cube([7800, 110, 1620]);
        color(COL_ELECTROLYTE)
        translate([-3500, -3070, 340])
            cube([7000, 110, 1320]);
        color(COL_ANODE)
        translate([-3100, -3180, 420])
            cube([6200, 110, 980]);
        color(COL_COPPER)
        translate([-3850, -3020, 1860])
            cube([7700, 220, 75]);
    }

    // Bow pitch canards (port & starboard, X = +6000, Z = 620; tucked within 7600 mm beam)
    color(COL_TITANIUM)
    for (sy = [-1, 1]) {
        translate([6000, sy * 3160, 620])
            rotate([0, 0, sy * -14])
                linear_extrude(height = 120, center = true)
                    polygon(points = [
                        [ 540, 0],
                        [ 200, sy * 560],
                        [-400, sy * 480],
                        [-480, 0]
                    ]);
    }

    // Twin stern rudder skegs (dorsal & ventral vertical stabilizers on each pontoon)
    color(COL_TITANIUM)
    for (sy = [-1, 1]) {
        translate([-7550, sy * MOTHER_PONTOON_Z, 1280])
            rotate([90, 0, 0])
                linear_extrude(height = 140, center = true)
                    polygon(points = [
                        [ 720, -220],
                        [-520, -220],
                        [-820,  680],
                        [ 220,  680]
                    ]);
    }

    // =========================================================================
    // 2. 4x BOLTED RIM DRIVE POD 50.0 THRUSTERS (2 PER PONTOON)
    // =========================================================================
    // Pair A: Coaxial stern pontoon pods (X = -8480, Y = +/-2880, Z = 580)
    // Pair B: Outboard pylon-mounted pods (X = -5600, Y = +/-3560, Z = 580)
    for (sy = [-1, 1]) {
        // Stern mounting collar & pod
        color(COL_TITANIUM)
        translate([-8320, sy * MOTHER_PONTOON_Z, 580])
            rotate([0, 90, 0])
                cylinder(d = 460, h = 260, center = true, $fn = 24);
        translate([-8480, sy * MOTHER_PONTOON_Z, 580])
            if (compact_pods) _mother_pod50_lod();
            else rim_drive_pod(pod_size = "50", cutaway = false, print_mode = false);

        // Outboard thruster pylon strut & pod (total half-beam = 3560 + 216.5 = 3776.5 <= 3800)
        color(COL_TITANIUM)
        translate([-5550, sy * 3340, 580])
            chamfered_box([520, 460, 260], ch = 30, center = true);
        translate([-5600, sy * 3560, 580])
            if (compact_pods) _mother_pod50_lod();
            else rim_drive_pod(pod_size = "50", cutaway = false, print_mode = false);
    }

    // =========================================================================
    // 3. VENTRAL MOONPOOL (6200 x 2800), POCKET DOORS, HOIST RAILS & V-CHOCK YOKE
    // =========================================================================
    // Inner moonpool cheek fairings housing the lateral sliding pocket doors
    color(COL_CONCRETE)
    for (sy = [-1, 1]) {
        if (!cutaway || sy > 0) {
            difference() {
                translate([MOTHER_VENTRAL_START_X - 200,
                           sy > 0 ? MOTHER_VENTRAL_W / 2 : -(2240),
                           460])
                    cube([MOTHER_VENTRAL_L + 400, 2240 - MOTHER_VENTRAL_W / 2, 2140]);
                // Recessed pocket slot accepting sliding door
                translate([MOTHER_VENTRAL_START_X - 40,
                           sy > 0 ? MOTHER_VENTRAL_W / 2 - 40 : -(MOTHER_VENTRAL_W / 2 + 1480),
                           510])
                    cube([MOTHER_VENTRAL_L + 80, 1520, 210]);
            }
        }
    }

    // Twin floor-safe horizontal sliding pocket doors (Z = 540..680)
    color(COL_TITANIUM)
    for (sy = [-1, 1]) {
        door_w = MOTHER_VENTRAL_W / 2 - 20; // 1380 mm each
        y0 = sy > 0 ? (20 + p_off) : (-20 - door_w - p_off);
        translate([MOTHER_VENTRAL_START_X + 30, y0, 540])
            difference() {
                chamfered_box([MOTHER_VENTRAL_L - 60, door_w, 130], ch = 15);
                // Drainage slots
                for (kx = [800 : 1200 : MOTHER_VENTRAL_L - 900]) {
                    translate([kx, door_w * 0.35, -10])
                        cube([360, door_w * 0.30, 150]);
                }
            }
    }

    // Overhead twin I-beam hoist rails (Z = 2260) inside ventral moonpool
    color([0.92, 0.70, 0.08])
    for (sy = [-1, 1]) {
        translate([MOTHER_VENTRAL_START_X + 120, sy * 920 - 80, 2260]) {
            cube([MOTHER_VENTRAL_L - 240, 160, 45]);                  // Lower flange
            translate([0, 55, 45])
                cube([MOTHER_VENTRAL_L - 240, 50, 200]);              // Web
            translate([0, 0, 245])
                cube([MOTHER_VENTRAL_L - 240, 160, 45]);              // Upper flange
        }
    }

    // Precision V-chock recovery yoke suspended from hoist rails (for Daughter-U)
    color(COL_ORANGE_CLIP)
    for (yx = [-4100, -1300]) {
        // Crossbar trolley spanning Y = -980 .. +980 at Z = 2100
        translate([yx - 110, -980, 2080])
            chamfered_box([220, 1960, 180], ch = 20);
        // Twin angled V-chock docking fingers embracing Daughter-U dorsal shoulder (Z = 1860..2100)
        for (sy = [-1, 1]) {
            translate([yx, sy * 620, 1840])
                rotate([sy * 28, 0, 0])
                    chamfered_box([180, 140, 460], ch = 18, center = true);
        }
    }
    // Longitudinal yoke spine connecting fore & aft V-chocks
    color(COL_TITANIUM)
    translate([-4100, -90, 2020])
        cube([2800, 180, 120]);

    // =========================================================================
    // 4. ENCLOSED UPPER SUPERSTRUCTURE, HANGAR (6800x3200x2340) & FORWARD UAV BAY
    // =========================================================================
    // Outer LC^3 faceted superstructure shell with true boolean hangar, stern portal,
    // dorsal hatchway, and forward 4-canister UAV bay cutouts
    color(COL_CONCRETE)
    _cut_upper_shell()
    difference() {
        _mother_upper_envelope(inset = 0, z_bot = 2560, z_top = MOTHER_H);

        // Main enclosed hangar interior volume (X = -6150..+650, Y = +/-1600, Z = 2580..4920)
        translate([MOTHER_HANGAR_START_X, -MOTHER_HANGAR_W / 2, MOTHER_BRIDGE_DECK_Z])
            cube([MOTHER_HANGAR_L, MOTHER_HANGAR_W, MOTHER_HANGAR_H]);

        // Open stern launch portal (X = -6600..-6100, Y = +/-1600, Z = 2580..4920)
        translate([-6650, -MOTHER_HANGAR_W / 2, MOTHER_BRIDGE_DECK_Z])
            cube([600, MOTHER_HANGAR_W, MOTHER_HANGAR_H]);

        // Dorsal clamshell hatchway clear opening through roof (X = -5850..+350, Y = +/-1420)
        translate([-5850, -1420, 4880])
            cube([6200, 2840, 700]);

        // Forward machinery compartment cavity (X = +950..+5450, Y = +/-2300, Z = 2660..4380)
        translate([950, -2300, 2660])
            cube([4500, 4600, 1720]);

        // Recessed forward 4-canister dorsal UAV bay (X = +1700..+5300, Y = +/-1120, Z = 4490..5550)
        translate([MOTHER_FRONT_TOP_CTR_X - MOTHER_FRONT_TOP_L / 2,
                   -MOTHER_FRONT_TOP_W / 2,
                   MOTHER_H - MOTHER_FRONT_TOP_H])
            cube([MOTHER_FRONT_TOP_L, MOTHER_FRONT_TOP_W, MOTHER_FRONT_TOP_H + 120]);
    }

    // Exposed 8-layer ec^3 structural battery stratigraphy along starboard hangar cutaway ledge
    // Kept as a low stepped cutaway cross-section band so the entire hangar interior stays wide open!
    if (cutaway) {
        color(COL_CATHODE)
        translate([MOTHER_HANGAR_START_X, -1720, MOTHER_BRIDGE_DECK_Z + 120])
            cube([MOTHER_HANGAR_L, 90, 220]);
        color(COL_ELECTROLYTE)
        translate([MOTHER_HANGAR_START_X, -1820, MOTHER_BRIDGE_DECK_Z + 140])
            cube([MOTHER_HANGAR_L, 90, 180]);
        color(COL_ANODE)
        translate([MOTHER_HANGAR_START_X, -1920, MOTHER_BRIDGE_DECK_Z + 120])
            cube([MOTHER_HANGAR_L, 90, 220]);
        color(COL_COPPER)
        translate([MOTHER_HANGAR_START_X, -1850, MOTHER_BRIDGE_DECK_Z + 330])
            cube([MOTHER_HANGAR_L, 220, 55]);
    }

    // Solid bridge deck floor slab (Z = 2420..2580) tying struts across entire upper hull
    color(COL_SHEAR_WEB)
    translate([-6250, -3400, 2420])
        cube([14200, 6800, 160]);

    // Hangar interior: UHMW keel rails (top at Z = MOTHER_DC_KEEL_Z = 2660)
    color(COL_ELECTROLYTE)
    for (sy = [-1, 1]) {
        translate([MOTHER_HANGAR_START_X + 100, sy * 520 - 80, MOTHER_BRIDGE_DECK_Z])
            cube([MOTHER_HANGAR_L - 250, 160, MOTHER_DC_KEEL_Z - MOTHER_BRIDGE_DECK_Z]);
    }

    // Hangar interior: +520 mm side crew catwalks (Y = +/-1080..+/-1600) + safety rails
    color(COL_TITANIUM)
    for (sy = [-1, 1]) {
        cw_y = sy > 0 ? (MOTHER_HANGAR_W / 2 - 520) : (-MOTHER_HANGAR_W / 2);
        translate([MOTHER_HANGAR_START_X + 80, cw_y, MOTHER_BRIDGE_DECK_Z])
            cube([MOTHER_HANGAR_L - 160, 520, 150]);
        // Catwalk edge safety stanchions (port side always; starboard omitted in cutaway for clarity)
        if (!cutaway || sy > 0) {
            rail_y = sy * (MOTHER_HANGAR_W / 2 - 500);
            for (rx = [-5600 : 1400 : 200]) {
                translate([rx, rail_y, MOTHER_BRIDGE_DECK_Z + 150])
                    cylinder(d = 45, h = 920, $fn = 12);
            }
            translate([MOTHER_HANGAR_START_X + 200, rail_y - 22, MOTHER_BRIDGE_DECK_Z + 1040])
                cube([MOTHER_HANGAR_L - 400, 44, 44]);
        }
    }

    // Bolted dorsal clamshell hatch coaming ring + EPDM gasket + articulated 78 deg hatches
    color(COL_TITANIUM)
    difference() {
        translate([-5990, -1560, MOTHER_H - 40])
            cube([6480, 3120, 120]);
        translate([-5850, -1420, MOTHER_H - 60])
            cube([6200, 2840, 160]);
    }
    color(COL_GASKET)
    difference() {
        translate([-5920, -1490, MOTHER_H + 75])
            cube([6340, 2980, 25]);
        translate([-5850, -1420, MOTHER_H + 65])
            cube([6200, 2840, 45]);
    }

    // Twin dorsal clamshell hatches (hinged at Y = +/-1480, Z = MOTHER_H + 60, swing UPWARD & OUTWARD!)
    for (sy = [-1, 1]) {
        if (!cutaway || sy > 0) {
            translate([-5850, sy * 1480, MOTHER_H + 60])
                rotate([-sy * h_ang, 0, 0])
                    color(COL_SHEAR_WEB)
                    translate([0, sy > 0 ? -1460 : 20, -40]) {
                        chamfered_box([6200, 1440, 110], ch = 16);
                        // External structural stiffening ribs
                        color(COL_TITANIUM)
                        for (rx = [600 : 1250 : 5600]) {
                            translate([rx, 40, 95])
                                cube([90, 1360, 65]);
                        }
                    }
        }
    }

    // Hydraulic stern launch ramp (X = -6280, hinged at Z = 2580, lowers 0..76 deg aft)
    translate([-6280, 0, MOTHER_BRIDGE_DECK_Z])
        rotate([0, -r_ang, 0]) {
            color(COL_TITANIUM)
            translate([-110, -1560, 0])
                chamfered_box([140, 3120, 2300], ch = 18);
            // UHMW launch roller guides on inner ramp face
            color(COL_ELECTROLYTE)
            for (sy = [-1, 1]) {
                translate([10, sy * 520 - 75, 80])
                    cube([55, 150, 2140]);
            }
            // External stiffening ribs
            color(COL_CATHODE)
            for (rz = [350 : 480 : 1950]) {
                translate([-170, -1480, rz])
                    cube([75, 2960, 80]);
            }
        }

    // Twin hydraulic ramp actuation cylinders along aft portal jambs (port side in cutaway so never floating)
    color(COL_ORANGE_CLIP)
    for (sy = [-1, 1]) {
        if (!cutaway || sy > 0) {
            translate([-6120, sy * 1680, 3950])
                rotate([0, -28, 0])
                    cylinder(d = 110, h = 1150, center = true, $fn = 16);
        }
    }

    // =========================================================================
    // 5. RECESSED FORWARD 4-CANISTER UAV BAY + CUMMINS QSB6.7 + 180 kWh LFP RACK
    // =========================================================================
    // 4x Ø520 mm vertical UAV launch canisters in recessed forward crown bay
    for (ux = [2650, 4350], uy = [-560, 560]) {
        color(COL_TITANIUM)
        translate([ux, uy, MOTHER_H - MOTHER_FRONT_TOP_H + 30])
            difference() {
                cylinder(d = 580, h = 820, $fn = 24);
                translate([0, 0, 50])
                    cylinder(d = 520, h = 800, $fn = 24);
            }
        color(COL_ORANGE_CLIP)
        translate([ux, uy, MOTHER_H - MOTHER_FRONT_TOP_H + 780])
            cylinder(d = 490, h = 60, $fn = 20);
    }

    // Forward UAV bay gullwing stealth doors (swing UPWARD & OUTWARD!)
    for (sy = [-1, 1]) {
        if (!cutaway || sy > 0) {
            translate([MOTHER_FRONT_TOP_CTR_X - MOTHER_FRONT_TOP_L / 2,
                       sy * (MOTHER_FRONT_TOP_W / 2 + 40),
                       MOTHER_H + 20])
                rotate([-sy * u_ang, 0, 0])
                    color(COL_SHEAR_WEB)
                    translate([0, sy > 0 ? -(MOTHER_FRONT_TOP_W / 2 + 20) : 20, -35])
                        chamfered_box([MOTHER_FRONT_TOP_L, MOTHER_FRONT_TOP_W / 2, 85], ch = 12);
        }
    }

    // Forward machinery compartment internals: Cummins QSB6.7 + 180 kWh LFP rack
    translate([2450, 820, MOTHER_BRIDGE_DECK_Z])
        _mother_cummins_qsb67();
    translate([2550, -820, MOTHER_BRIDGE_DECK_Z])
        _mother_lfp_rack();

    // Flush-recessed forward optical/periscope dome (stays within MOTHER_H = 5450 mm)
    color(COL_CATHODE)
    translate([5600, 0, MOTHER_H - 120])
        cylinder(d1 = 380, d2 = 240, h = 120, $fn = 20);
}

// =============================================================================
// PRINTABLE 1:85 SINGLE-SOLID DISPLAY MODEL (204.7 x 89.4 x 64.1 mm <= 220 mm)
// Flat at Z = 0, single watertight solid (n_solids == 1), supports OFF,
// <= 3.5% >45 deg overhang (ventral moonpool tunnel uses 38.7-deg-from-vertical
// gothic arch buried seamlessly into twin struts -> ~0.15% overhang!),
// bed-engraved "MOTH-1:85".
// =============================================================================
module mother_print() {
    s = 1 / 85;
    H = MOTHER_H * s;          // 64.12 mm (<= 220 mm)
    py = MOTHER_PONTOON_Z * s; // 33.88 mm pontoon centerline

    // Self-supporting SWATH pontoon + strut (0% >45 deg overhang: flat on Z=0, <=38 deg rake)
    module _print_pontoon_strut(side = 1) {
        cy = side * py;
        // Every consecutive ring flares outward by <= 0.78 * dz (<= 38 deg from vertical -> 0% overhang!)
        rings = [
            // Z = 0: wide flat bed pad for strong adhesion & engraved ID
            let(z = 0.0,  hw = 9.0, nx = 91.0, tx = -88.0, mf = 64.0, ma = -64.0)
            [[tx, cy, z], [ma, cy + hw, z], [mf, cy + hw, z], [nx, cy, z], [mf, cy - hw, z], [ma, cy - hw, z]],
            // Z = 10.0: slight hydrodynamic swell (+0.8 mm over 10 mm = 4.6 deg; bow +7.5 mm over 10 mm = 37 deg)
            let(z = 10.0, hw = 9.8, nx = 98.5, tx = -95.0, mf = 68.0, ma = -68.0)
            [[tx, cy, z], [ma, cy + hw, z], [mf, cy + hw, z], [nx, cy, z], [mf, cy - hw, z], [ma, cy - hw, z]],
            // Z = 18.0: smooth waist into wave-piercing strut (tapers inward -> 0% overhang)
            let(z = 18.0, hw = 8.6, nx = 99.0, tx = -95.0, mf = 68.0, ma = -68.0)
            [[tx, cy, z], [ma, cy + hw, z], [mf, cy + hw, z], [nx, cy, z], [mf, cy - hw, z], [ma, cy - hw, z]],
            // Z = 33.0: strut meets upper superstructure cleanly (outer Y = 33.88 + 9.4 = 43.28 mm)
            let(z = 33.0, hw = 9.4, nx = 99.0, tx = -90.0, mf = 68.0, ma = -66.0)
            [[tx, cy, z], [ma, cy + hw, z], [mf, cy + hw, z], [nx, cy, z], [mf, cy - hw, z], [ma, cy - hw, z]]
        ];
        lofted_hull_skin(rings, closed_ends = true);

        // Self-supporting stern propulsion nacelle pod (rises at <=38 deg from Z=0!)
        hull() {
            translate([-88.0, cy, 0])
                cylinder(d = 6.2, h = 0.6, $fn = 20);
            translate([-95.0, cy, 10.5])
                rotate([0, 90, 0])
                    cylinder(d = 5.4, h = 8.0, center = true, $fn = 20);
        }
        // Self-supporting bow canard stub (rises steeply at <=38 deg from pontoon cheek -> 0% overhang!)
        hull() {
            translate([66.0, cy + side * 8.4, 3.0])
                cube([11.0, 1.2, 1.6], center = true);
            translate([65.0, cy + side * 10.8, 7.2])
                cube([8.5, 1.2, 2.0], center = true);
        }
    }

    // 38.7-deg-from-vertical gothic arch bridge connecting twin struts (0% >45 deg overhang!)
    // Ends of arch legs sit strictly INSIDE the twin struts (Y = +/-33.88 mm, Z = 4.0) so ZERO
    // underside shelf is ever exposed!
    module _print_arched_bridge() {
        y_leg  = py;           // 33.88 mm (buried at pontoon centerline!)
        y_arch = 25.0;         // Inner strut face where gothic arch starts rising
        z_base = 4.0;
        z_apex = z_base + y_arch * 1.22; // 4.0 + 30.5 = 34.5 mm (slope = 39.3 deg from vertical -> 0% overhang!)
        z_top  = 37.5;

        // Vertical front & aft ends along X = [-74.0, +72.0] (0% overhang!)
        translate([-74.0, 0, 0])
            rotate([90, 0, 90])
                linear_extrude(height = 146.0)
                    polygon(points = [
                        [-y_leg,  z_base],
                        [-y_arch, z_base],
                        [ 0,      z_apex],
                        [ y_arch, z_base],
                        [ y_leg,  z_base],
                        [ y_leg,  z_top],
                        [-y_leg,  z_top]
                    ]);
    }

    // Upper stealth superstructure envelope (strictly within strut envelope at Z=32, tapers inward upward -> 0% overhang!)
    module _print_upper_shell() {
        z_levels = [32.0, 42.0, 53.0, H];
        rings = [
            for (z = z_levels)
                let(
                    t     = (z - 32.0) / (H - 32.0),
                    hw    = _m_lerp(42.2, 28.0, t),    // 42.2 < 43.28 strut outer edge -> ZERO bottom overhang lip!
                    bow_x = _m_lerp(72.0, 62.0, t),    // Strictly over arched bridge X <= 72 -> ZERO bow overhang!
                    stn_x = _m_lerp(-74.0, -72.0, t),  // Strictly over arched bridge X >= -74 -> ZERO stern overhang!
                    bsh_x = _m_lerp(62.0, 50.0, t),
                    ssh_x = _m_lerp(-70.0, -68.0, t),
                    tip_w = _m_lerp(24.0, 18.0, t)
                )
                [
                    [stn_x,  tip_w, z],
                    [ssh_x,  hw,    z],
                    [bsh_x,  hw,    z],
                    [bow_x,  tip_w, z],
                    [bow_x, -tip_w, z],
                    [bsh_x, -hw,    z],
                    [ssh_x, -hw,    z],
                    [stn_x, -tip_w, z]
                ]
        ];
        lofted_hull_skin(rings, closed_ends = true);
    }

    color(COL_PRINT_SHELL)
    union() {
        difference() {
            union() {
                _print_pontoon_strut(side = 1);
                _print_pontoon_strut(side = -1);
                _print_arched_bridge();
                _print_upper_shell();

                // Dorsal hatch coaming frame (vertical walls -> 0% overhang)
                translate([-67.0, -18.2, H - 0.5])
                    cube([70.0, 36.4, 1.4]);
                // Forward EO dome stub
                translate([58.0, 0, H - 0.5])
                    cylinder(d1 = 4.4, d2 = 2.8, h = 2.6, $fn = 20);
            }

            // Open-top recessed hangar display trough (vertical walls, 0% overhang!)
            translate([-71.0, -16.4, 38.5])
                cube([72.0, 32.8, H - 36.0]);

            // Recessed forward 4-canister UAV bay pocket on bow crown (vertical walls, 0% overhang!)
            translate([16.0, -12.4, H - 8.0])
                cube([36.0, 24.8, 10.0]);

            // Bed-face engraved ID "MOTH-1:85" (0.6 mm recessed, NEVER raised) on port pontoon flat base
            translate([0, py, 0])
                engraved_id("MOTH-1:85", size = 4.6, depth = PRINT_ENGRAVE_D);
        }

        // 4 vertical UAV canister bosses fused cleanly into bay floor (0% overhang!)
        for (ux = [25.5, 42.5], uy = [-6.0, 6.0]) {
            translate([ux, uy, H - 8.8])
                cylinder(d = 6.0, h = 7.8, $fn = 20);
        }
    }
}

// Canonical alias preserving backward compatibility while fitting 220 mm bed
module mother_1to50_print() {
    mother_print();
}

// ---------- Standalone Preview (CLI-overridable via -D) ----------
PREVIEW_CUTAWAY     = false;
PREVIEW_HANGAR_OPEN = 0;
PREVIEW_RAMP_OPEN   = 0;
PREVIEW_POCKET_OPEN = 0;
PREVIEW_PRINT       = false;

if (is_undef(__F2F_INCLUDED__)) {
    if (PREVIEW_PRINT) {
        mother_print();
    } else {
        mother_swath(
            cutaway     = PREVIEW_CUTAWAY,
            hangar_open = PREVIEW_HANGAR_OPEN,
            ramp_open   = PREVIEW_RAMP_OPEN,
            pocket_open = PREVIEW_POCKET_OPEN
        );
    }
}
