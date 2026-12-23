// =============================================================================
// scad/modules/turtle_mothership.scad — Turtle Grand Mothership (48.0 x 23.8 m)
//
// Envelope (Z-up right-handed, mm):
//   Main Hull:       48000 x 23800 x 13800 mm (X in [-24000, +24000], keel Z=0)
//   Captain's Deck:  8000 x 10800 x 3000 mm   (Z = 13800 .. 16800) + bridge wings
//   Radar/Satcom Mast: rises to Z = 18600 mm  (+4800 mm above main deck)
//
// Features:
//   - v2 segmental 2.8m precast concrete ring grooves, post-tensioned tendon ribs,
//     and exposed ec^3 structural battery wall cutaway when cutaway=true
//   - Twin full-length 44.4m flow-through well-decks (8.30m wide each) with bow &
//     stern hydraulic floodgates (91 deg), UHMW keel tracks, center pier, and
//     twin outer sponson engine rooms (2x Cummins QSK19-DM, 2 MWh LFP banks) +
//     12x clustered Rim Drive POD 75.0 outboard pods
//   - Elevated 25.4 x 5.8m ISO container cargo well with 16x ISO 1161 corner
//     twist-lock sockets (iso_corner_casting), 108 deg folding CAP-437 flight
//     deck hatches, corrugated 40-ft ISO containers (0/4/8), and panoramic
//     glazed Captain's Deck with bridge wings, helm consoles & 4.8m mast
//   - turtle_print() / turtle_1to100_print(): 1:240 single-solid printable
//     (200.0 x 99.2 x 77.5 mm <= 220 mm bed), flat at Z=0, supports OFF,
//     <= 3.5% >45 deg overhang, bed-engraved "TURT-240"
// =============================================================================

include <../params.scad>;
use <../lib/marine_utils.scad>;
use <rim_drive_pod.scad>;

function _t_smooth(t) = let(c = max(0, min(1, t))) c * c * (3 - 2 * c);
function _t_lerp(a, b, t) = a + (b - a) * t;

// ---------- Compact LOD Rim Drive POD 75 (for lean web STL export) ----------
module _turtle_pod75_lod() {
    od    = POD75_OD;          // 470
    L     = POD75_L;           // 315
    pcd   = POD75_FLANGE_PCD;  // 520
    r_out = od / 2;
    r_in  = od * 0.382;
    fn    = 18;

    color(COL_RIM_BLUE)
    rotate([0, 90, 0])
        rotate_extrude($fn = fn)
            polygon(points = [
                [r_in + 8,   -L/2],
                [r_out,      -L*0.30],
                [r_out,       L*0.34],
                [r_in + 12,   L/2],
                [r_in,        L*0.35],
                [r_in,       -L*0.35],
                [r_in + 3,   -L/2]
            ]);

    color(COL_TITANIUM)
    rotate([0, 90, 0])
        translate([0, 0, L * 0.14])
            difference() {
                cylinder(d = pcd + 58, h = 28, $fn = fn);
                translate([0, 0, -1])
                    cylinder(r = r_out - 3, h = 30, $fn = fn);
            }

    color(COL_TITANIUM)
    rotate([0, 90, 0]) {
        difference() {
            translate([0, 0, -L * 0.14])
                cylinder(r = r_in - 3, h = L * 0.28, $fn = fn);
            translate([0, 0, -L * 0.16])
                cylinder(r = r_in - 18, h = L * 0.32, $fn = fn);
        }
        for (b = [0 : 4]) {
            rotate([0, 0, b * 72])
                translate([r_in * 0.56, 0, 0])
                    rotate([36, 0, 0])
                        cube([r_in * 0.72, 16, L * 0.24], center = true);
        }
    }
    color(COL_TITANIUM)
    translate([-20, 0, r_out + 16])
        cube([105, 74, 44], center = true);
}

// ---------- Lofted Outer Sponson (Z = 0 .. 6960) ----------
module _turtle_sponson(side = 1) {
    z_levels = [0, 1100, 2300, 4600, 6960];
    rings = [
        for (z = z_levels)
            let(
                fl    = _t_smooth(min(1, z / 2200)),
                y_out = side * _t_lerp(11350, 11880, fl),
                y_in  = side * _t_lerp(9120,  8960, fl),
                y_mid = (y_out + y_in) / 2,
                bow_x = _t_lerp(23200, 23980, fl),
                stn_x = _t_lerp(-23200, -23980, fl),
                mf_x  = 20600,
                ma_x  = -20600
            )
            [
                [stn_x, y_mid, z],
                [ma_x,  y_out, z],
                [mf_x,  y_out, z],
                [bow_x, y_mid, z],
                [mf_x,  y_in,  z],
                [ma_x,  y_in,  z]
            ]
    ];
    lofted_hull_skin(rings, closed_ends = true);
}

// ---------- Lofted Upper Armored Carapace (Z = 6860 .. 13800) ----------
module _turtle_carapace(inset = 0) {
    z_levels = [6860, 8600, 10400, 12200, TURTLE_H];
    rings = [
        for (z = z_levels)
            let(
                t     = (z - 6860) / (TURTLE_H - 6860),
                hw    = max(4500, _t_lerp(11840, 8200, t) - inset),
                bow_x = _t_lerp(23950, 20800, t) - inset * 1.1,
                stn_x = _t_lerp(-23950, -21800, t) + inset * 1.05,
                bsh_x = _t_lerp(20600, 18600, t) - inset * 0.55,
                ssh_x = _t_lerp(-21800, -20600, t) + inset * 0.55,
                tip_w = max(2200, _t_lerp(6400, 4800, t) - inset * 0.55)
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

// ---------- Corrugated 40-ft ISO 668 Container (12192 x 2438 x 2591 mm) ----------
module _turtle_iso40_container(col = [0.08, 0.38, 0.62]) {
    L = ISO40_L;
    W = ISO40_W;
    H = ISO40_H;
    color(col)
    union() {
        // Main box core (slightly inset so corrugation ribs stand proud cleanly)
        translate([-L/2 + 120, -W/2 + 35, 90])
            cube([L - 240, W - 70, H - 180]);
        // Top & bottom longitudinal corner rails (inset 4 mm in Y so castings & ribs never share coplanar edges)
        for (sy = [-1, 1], sz = [0, H - 150]) {
            translate([-L/2, sy * (W/2 - 79) - 75, sz])
                cube([L, 150, 150]);
        }
        // 4 vertical corner posts
        for (sx = [-1, 1], sy = [-1, 1]) {
            translate([sx * (L/2 - 90) - 90, sy * (W/2 - 89) - 85, 0])
                cube([180, 170, H]);
        }
        // Corrugated steel sidewall ribs (14 bold trapezoidal ribs per side)
        for (rx = [-L/2 + 520 : 840 : L/2 - 520]) {
            translate([rx - 140, -W/2, 160])
                cube([280, W, H - 320]);
        }
    }
    // High-contrast steel corner castings
    color(COL_TITANIUM)
    for (sx = [-1, 1], sy = [-1, 1], sz = [0, H - ISO_CORNER_H]) {
        translate([sx * (L/2 - ISO_CORNER_L/2), sy * (W/2 - ISO_CORNER_W/2), sz + ISO_CORNER_H/2])
            cube([ISO_CORNER_L + 12, ISO_CORNER_W + 12, ISO_CORNER_H + 8], center = true);
    }
}

// ---------- Cummins QSK19-DM + Stamford Genset (500 kWe, 4200 x 1450 x 2100 mm) ----------
module _turtle_cummins_qsk19() {
    color(COL_CATHODE)
    translate([-2100, -720, 0])
        chamfered_box([4200, 1440, 260], ch = 30);
    // Red 19L I6 diesel block + cylinder head bank
    color([0.78, 0.14, 0.12]) {
        translate([-250, -520, 260])
            chamfered_box([2200, 1040, 1320], ch = 55);
        translate([-180, -380, 1560])
            chamfered_box([2060, 760, 320], ch = 35);
    }
    // Stamford marine alternator
    color(COL_TITANIUM)
    translate([-1220, 0, 960])
        rotate([0, 90, 0])
            cylinder(d = 1180, h = 1520, center = true, $fn = 20);
    // Exhaust turbo & seawater heat exchanger
    color(COL_COPPER)
    translate([1650, 0, 1180])
        rotate([90, 0, 0])
            cylinder(d = 420, h = 1120, center = true, $fn = 16);
}

// ---------- Sponson 1 MWh LFP Battery Bank (per side = 2 MWh total) ----------
module _turtle_lfp_bank() {
    for (k = [0 : 3]) {
        bx = -3600 + k * 2150;
        color(COL_PRINT_SHELL)
        translate([bx, -620, 0])
            chamfered_box([1920, 1240, 2950], ch = 35);
        color([0.06, 0.72, 0.50])
        translate([bx + 40, -640, 2720])
            cube([1840, 1280, 150]);
    }
    // Overhead copper HV DC busbar
    color(COL_COPPER)
    translate([-3600, -140, 3020])
        cube([8380, 280, 120]);
}

// ---------- Public Full-Scale Turtle Grand Mothership Module ----------
module turtle_mothership(
    cutaway         = false,
    hatches_open    = 0,
    gates_open      = 0,
    container_count = 4,
    compact_pods    = false
) {
    h_open = (container_count > 4 && hatches_open < 0.85) ? 1.0 : max(0, min(1, hatches_open));
    h_ang  = h_open * 108;                       // 108 deg folding CAP-437 flight deck hatches
    g_ang  = max(0, min(1, gates_open)) * 91;    // 91 deg bow & stern hydraulic floodgates

    module _cut_stbd_carapace() {
        if (cutaway) {
            intersection() {
                children();
                union() {
                    // Keep full port side & open starboard cargo well (Y >= -2760 opens -2900 well cleanly!)
                    translate([-26000, -2760, -500])
                        cube([52000, 16500, 16000]);
                    // Keep low bridge-deck floor shelf across starboard (Z <= 7350)
                    translate([-26000, -13000, -500])
                        cube([52000, 11000, 7850]);
                    // Keep bow nose cap (X >= 18800) & stern transom cap (X <= -20400)
                    translate([18800, -13000, -500])
                        cube([7000, 26000, 16000]);
                    translate([-26000, -13000, -500])
                        cube([5600, 26000, 16000]);
                }
            }
        } else {
            children();
        }
    }

    module _cut_stbd_sponson() {
        if (cutaway) {
            intersection() {
                children();
                union() {
                    // Keep inner half of starboard sponson (Y >= -10425)
                    translate([-26000, -10425, -500])
                        cube([52000, 12000, 8000]);
                    // Keep bow & stern sponson caps (X >= 11200 or X <= -18800)
                    translate([11200, -13000, -500])
                        cube([14800, 13000, 8000]);
                    translate([-26000, -13000, -500])
                        cube([7200, 13000, 8000]);
                    // Keep lower sponson bilge keel (Z <= 1150)
                    translate([-26000, -13000, -500])
                        cube([52000, 13000, 1650]);
                }
            }
        } else {
            children();
        }
    }

    // =========================================================================
    // 1. LOWER FLOW-THROUGH HULL: TWIN OUTER SPONSONS, CENTER PIER & KEEL TRACKS
    // =========================================================================
    // Port sponson (intact) with 2.8m precast ring grooves & hollowed engine hall
    color(COL_CONCRETE)
    difference() {
        _turtle_sponson(side = 1);
        // Hollow interior port engine room
        translate([-19500, 9620, 1100])
            cube([31000, 1610, 4600]);
        // v2 2.8m segmental precast ring grooves along outer hull flank
        for (rx = [-19600 : 2800 : 19600]) {
            translate([rx - 50, 11780, -100])
                cube([100, 250, 7200]);
        }
    }

    // Starboard sponson (outer flank sectioned in cutaway=true to show QSK19, LFP & ec3 wall!)
    color(COL_CONCRETE)
    _cut_stbd_sponson()
    difference() {
        _turtle_sponson(side = -1);
        translate([-19500, -11230, 1100])
            cube([31000, 1610, 4600]);
        for (rx = [-19600 : 2800 : 19600]) {
            translate([rx - 50, -12030, -100])
                cube([100, 250, 7200]);
        }
    }

    // Central full-length boarding pier dividing Port & Starboard 44.4m well-decks
    color(COL_CONCRETE)
    translate([TURTLE_WELL_START_X + 200, -TURTLE_CENTER_PIER_HALF_W, 0])
        chamfered_box([TURTLE_WELL_L - 400, 2 * TURTLE_CENTER_PIER_HALF_W, 6960], ch = 80);

    // Well-deck submerged tie-slab & twin UHMW keel tracks (top at TURTLE_MOTHER_SKID_Z = 300)
    color(COL_SHEAR_WEB)
    translate([TURTLE_WELL_START_X, -9050, 0])
        cube([TURTLE_WELL_L, 18100, 180]);

    color(COL_ELECTROLYTE)
    for (well_side = [-1, 1]) {
        wy = well_side * TURTLE_MOTHER_Z; // +/-4800 mm
        for (py = [-MOTHER_PONTOON_Z, MOTHER_PONTOON_Z]) {
            translate([TURTLE_WELL_START_X + 400, wy + py - 240, 140])
                cube([TURTLE_WELL_L - 800, 480, TURTLE_MOTHER_SKID_Z - 140]);
        }
    }

    // Exposed ec^3 structural battery wall cutaway stratigraphy (offset cleanly off inner wall -> zero Z-fighting!)
    if (cutaway) {
        // Sponson lower structural battery wall ledge along starboard machinery hall (X = -18200..+10500)
        color(COL_CATHODE)
        translate([-18200, -9740, 1180])
            cube([28700, 110, 4200]);
        color(COL_ELECTROLYTE)
        translate([-17800, -9840, 1340])
            cube([27900, 95, 3600]);
        color(COL_COPPER)
        translate([-18200, -9820, 5360])
            cube([28700, 260, 110]);

        // Exposed segmental ec^3 battery wall stratigraphy band along starboard upper cutaway deck ledge
        color(COL_CATHODE)
        translate([-18800, -3260, 7320])
            cube([37200, 140, 520]);
        color(COL_ELECTROLYTE)
        translate([-18600, -3400, 7400])
            cube([36800, 120, 360]);
        color(COL_ANODE)
        translate([-18400, -3520, 7320])
            cube([36400, 120, 520]);
        color(COL_COPPER)
        translate([-18800, -3480, 7840])
            cube([37200, 340, 95]);
    }

    // =========================================================================
    // 2. TWIN SPONSON ENGINE ROOMS: 2x CUMMINS QSK19-DM + 2 MWh LFP BANKS
    // =========================================================================
    for (sy = [-1, 1]) {
        // Cummins QSK19-DM genset (aft sponson machinery hall)
        translate([-12800, sy * TURTLE_OUTER_SPONSON_CTR, 1160])
            _turtle_cummins_qsk19();
        // 1 MWh LFP battery bank (mid-forward sponson machinery hall)
        translate([-800, sy * TURTLE_OUTER_SPONSON_CTR, 1160])
            _turtle_lfp_bank();
        // BMS switchgear & 4500 PSI HPA rack (forward machinery hall)
        color(COL_ORANGE_CLIP)
        translate([8600, sy * TURTLE_OUTER_SPONSON_CTR, 1160])
            chamfered_box([2400, 1280, 2600], ch = 40, center = false);
    }

    // =========================================================================
    // 3. 12x CLUSTERED RIM DRIVE POD 75.0 OUTBOARD PODS (6 PER SIDE)
    // =========================================================================
    // 2 vertical tiers x 3 aft outboard pods per sponson = 12x POD 75.0 (900 kW total!)
    // Mounted in bolted outer flank saddles so total beam stays cleanly ~23.8m
    for (sy = [-1, 1]) {
        for (px = [-21200, -19600, -18000], pz = [1480, 2580]) {
            // Mounting fairing boss into outer sponson hull
            color(COL_TITANIUM)
            translate([px + 30, sy * 11480, pz])
                chamfered_box([460, 420, 380], ch = 35, center = true);
            translate([px, sy * 11620, pz])
                if (compact_pods) _turtle_pod75_lod();
                else rim_drive_pod(pod_size = "75", cutaway = false, print_mode = false);
        }
    }

    // =========================================================================
    // 4. BOW & STERN HYDRAULIC FLOODGATES (91 DEG, PORT & STARBOARD WELLS)
    // =========================================================================
    // Side-hinged on outer sponson jambs (Y = +/-8900) swinging 91 deg OUTWARD
    // so Mothers deploy straight forward OR straight backward with zero interference!
    for (gx = [TURTLE_WELL_START_X, TURTLE_WELL_END_X]) {
        is_bow = (gx > 0);
        for (sy = [-1, 1]) {
            // Positive +Z rotation swings bow port (-Y) outward to +X; mirror cleanly across bow/stern & port/stbd
            rot_z = (is_bow ? sy : -sy) * g_ang;
            translate([gx, sy * 8900, 320])
                rotate([0, 0, rot_z]) {
                    color(COL_TITANIUM)
                    translate([-190, sy > 0 ? -8160 : 0, 0])
                        chamfered_box([380, 8160, TURTLE_GATE_H], ch = 35);
                    // Horizontal cellular stiffening ribs
                    color(COL_CATHODE)
                    for (rz = [800 : 1200 : 5200]) {
                        translate([-260, sy > 0 ? -8080 : 80, rz])
                            cube([520, 8000, 160]);
                    }
                    // Safety hazard stripe at top of floodgate
                    color(COL_ORANGE_CLIP)
                    translate([-210, sy > 0 ? -8100 : 60, TURTLE_GATE_H - 360])
                        cube([420, 8040, 220]);
                }
        }
    }

    // =========================================================================
    // 5. UPPER ARMORED CARAPACE, 2.8m RING GROOVES, TENDON RIBS & HABITATION DECK
    // =========================================================================
    color(COL_CONCRETE)
    _cut_stbd_carapace()
    difference() {
        _turtle_carapace(inset = 0);

        // Elevated ISO Container Cargo Well cutout (25400 x 5800 mm, Z = 10100 .. 14000)
        translate([TURTLE_CARGO_WELL_START_X, -TURTLE_CARGO_WELL_W / 2, TURTLE_CARGO_DECK_Z])
            cube([TURTLE_CARGO_WELL_L, TURTLE_CARGO_WELL_W, 4200]);

        // Elevated Forward 8-Crew Habitation Complex (X = +7000..+20400, Y = +/-7600, Z = 7040..10140)
        translate([TURTLE_HAB_START_X, -TURTLE_HAB_HALF_W, TURTLE_HAB_FLOOR_Z])
            cube([TURTLE_HAB_END_X - TURTLE_HAB_START_X, 2 * TURTLE_HAB_HALF_W,
                  TURTLE_HAB_CEIL_Z - TURTLE_HAB_FLOOR_Z]);

        // v2 Segmental 2.8m Precast Concrete Ring Shadow Grooves around upper carapace
        for (rx = [-19600 : 2800 : 19600]) {
            difference() {
                translate([rx - 48, -12400, 6820])
                    cube([96, 24800, 7100]);
                translate([rx - 100, -7600, 7000])
                    cube([200, 15200, 6650]);
            }
        }
    }

    // Post-tensioned longitudinal BFRP/PT tendon anchor ribs along carapace flanks
    color(COL_SHEAR_WEB)
    for (sy = [-1, 1]) {
        if (!cutaway || sy > 0) {
            for (tz = [8400, 11200]) {
                y_pos = sy * _t_lerp(11760, 8250, (tz - 6860) / (TURTLE_H - 6860));
                translate([-20200, y_pos - 120, tz - 110])
                    cube([39600, 240, 220]);
            }
        }
    }

    // Elevated Forward 8-Crew Habitation Complex Furniture (visible in cutaway!)
    color(COL_SHEAR_WEB)
    translate([TURTLE_HAB_START_X, -TURTLE_HAB_HALF_W, TURTLE_HAB_FLOOR_Z - 140])
        cube([12800, 2 * TURTLE_HAB_HALF_W, 140]);
    // 4x double bunk stacks (8 crew berths, port forward)
    for (bx = [9200, 12400], by = [2600, 5600]) {
        color(COL_TITANIUM)
        translate([bx, by, TURTLE_HAB_FLOOR_Z])
            cube([2100, 920, 2250]);
        color(COL_RIM_BLUE)
        for (bz = [550, 1520]) {
            translate([bx + 80, by + 60, TURTLE_HAB_FLOOR_Z + bz])
                cube([1940, 800, 220]);
        }
    }
    // Starboard mess table & stainless galley island (exposed cleanly in cutaway!)
    color([0.60, 0.42, 0.24])
    translate([10200, -4800, TURTLE_HAB_FLOOR_Z + 760])
        cube([3400, 1450, 95]);
    color(COL_TITANIUM)
    translate([15200, -5600, TURTLE_HAB_FLOOR_Z])
        cube([3200, 1100, 950]);

    // =========================================================================
    // 6. ISO CARGO WELL: 16x ISO 1161 CORNER SOCKETS, 40-ft CONTAINERS & HATCHES
    // =========================================================================
    // 4 base container bay footprints (2 fore/aft x 2 port/stbd)
    iso_bay_xs = [-13800, -1200];
    iso_bay_ys = [-1380, 1380];

    // 16x ISO 1161 Corner Twist-Lock Sockets (iso_corner_casting) on cargo deck floor!
    color(COL_ORANGE_CLIP)
    for (cx = iso_bay_xs, cy = iso_bay_ys) {
        for (sx = [-1, 1], sy = [-1, 1]) {
            translate([cx + sx * (ISO40_L / 2 - ISO_CORNER_L / 2) - ISO_CORNER_L / 2,
                       cy + sy * (ISO40_W / 2 - ISO_CORNER_W / 2) - ISO_CORNER_W / 2,
                       TURTLE_CARGO_DECK_Z - 8])
                iso_corner_casting(scale_f = 1);
        }
    }

    // Corrugated 40-ft ISO Containers (0, 4, or 8)
    iso_colors = [
        [0.08, 0.38, 0.62],
        [0.09, 0.48, 0.44],
        [0.72, 0.34, 0.10],
        [0.24, 0.34, 0.48]
    ];
    if (container_count >= 4) {
        // Tier 1: 4x 40-ft ISO containers locked onto ISO 1161 sockets (+991 mm below flight deck!)
        for (ix = [0 : 1], iy = [0 : 1]) {
            idx = ix * 2 + iy;
            translate([iso_bay_xs[ix], iso_bay_ys[iy], TURTLE_CARGO_DECK_Z + ISO_CORNER_H - 16])
                _turtle_iso40_container(col = iso_colors[idx]);
        }
    }
    if (container_count >= 8) {
        // Tier 2: 4x stacked 40-ft ISO containers (flight deck hatches folded 108 deg open!)
        for (ix = [0 : 1], iy = [0 : 1]) {
            idx = (ix * 2 + iy + 2) % 4;
            translate([iso_bay_xs[ix], iso_bay_ys[iy],
                       TURTLE_CARGO_DECK_Z + ISO_CORNER_H + ISO40_H - 24])
                _turtle_iso40_container(col = iso_colors[idx]);
        }
    }

    // 108 deg Folding CAP-437 Flight Deck Hatches (hinged at Y = +/-2960, Z = TURTLE_H, swing UPWARD & OUTWARD!)
    for (sy = [-1, 1]) {
        if (!cutaway || sy > 0) {
            translate([TURTLE_CARGO_WELL_START_X, sy * 2960, TURTLE_H])
                rotate([-sy * h_ang, 0, 0]) {
                    color(COL_CATHODE)
                    translate([0, sy > 0 ? -2940 : 20, -180])
                        chamfered_box([TURTLE_CARGO_WELL_L, 2920, 180], ch = 20);
                    // Underside deck box-girder stiffening frames
                    color(COL_TITANIUM)
                    for (rx = [1200 : 2800 : TURTLE_CARGO_WELL_L - 1200]) {
                        translate([rx, sy > 0 ? -2860 : 80, -300])
                            cube([180, 2760, 130]);
                    }
                }
        }
    }

    // CAP-437 Helideck Landing Circle (Ø13.0m centered at X = -8200) & Perimeter Safety Nets
    color(COL_SCUBA_YELLOW)
    translate([TURTLE_HELO_PAD_CTR_X, 0, TURTLE_H + 5])
        difference() {
            cylinder(d = TURTLE_HELO_PAD_D, h = 28, $fn = 48);
            translate([0, 0, -5])
                cylinder(d = TURTLE_HELO_PAD_D - 480, h = 40, $fn = 48);
            // Cut away where open hatches swing clear
            if (h_open > 0.05) {
                translate([-14000, -2960, -10])
                    cube([28000, 5920, 60]);
            }
            // In cutaway mode, trim starboard arc cleanly at cutaway plane so no ring floats in air
            if (cutaway) {
                translate([-14000, -14000, -10])
                    cube([28000, 14000 - 2760, 60]);
            }
        }
    // Flight deck perimeter safety net outriggers along port & starboard weather deck edges
    color(COL_TITANIUM)
    for (sy = [-1, 1]) {
        if (!cutaway || sy > 0) {
            translate([-20500, sy * 8200, TURTLE_H - 80])
                rotate([sy * 12, 0, 0])
                    cube([26500, sy > 0 ? 1150 : -1150, 65]);
        }
    }

    // =========================================================================
    // 7. PANORAMIC GLAZED CAPTAIN'S DECK (8.0 x 10.8 x 3.0 m) & 4.8m RADAR MAST
    // =========================================================================
    br_x0 = 10500;
    br_l  = 8000;   // 8.0m long
    br_w  = 10800;  // 10.8m main bridgehouse beam
    br_h  = TURTLE_BRIDGE_H; // 3000 mm (Z = 13800 .. 16800)

    // Lower armored coaming plinth (Z = 13800 .. 14950)
    color(COL_CONCRETE)
    translate([br_x0, -br_w / 2, TURTLE_H - 40])
        chamfered_box([br_l, br_w, 1200], ch = 80);

    // Bridge overhang roof canopy (Z = 16420 .. 16800)
    color(COL_CONCRETE)
    translate([br_x0 - 280, -(br_w / 2 + 260), TURTLE_H + br_h - 380])
        chamfered_box([br_l + 680, br_w + 520, 380], ch = 70);

    // Corner & intermediate raked stealth mullions
    color(COL_CATHODE)
    for (mx = [br_x0 + 250, br_x0 + 2800, br_x0 + 5400, br_x0 + br_l - 250]) {
        for (sy = [-1, 1]) {
            translate([mx - 120, sy * (br_w / 2 - 220) - 120, TURTLE_H + 1080])
                cube([240, 240, 1620]);
        }
    }
    for (my = [-3600, -1200, 1200, 3600]) {
        translate([br_x0 + br_l - 260, my - 110, TURTLE_H + 1080])
            cube([240, 220, 1620]);
    }

    // Panoramic bridge glazing (translucent marine glass, starboard pane omitted in cutaway)
    color(COL_GLASS)
    difference() {
        translate([br_x0 + 180, -(br_w / 2 - 180), TURTLE_H + 1140])
            cube([br_l - 360, br_w - 360, 1480]);
        translate([br_x0 + 280, -(br_w / 2 - 280), TURTLE_H + 1060])
            cube([br_l - 560, br_w - 560, 1640]);
        if (cutaway) {
            translate([br_x0 - 200, -br_w, TURTLE_H + 1000])
                cube([br_l + 400, br_w, 1800]);
        }
    }

    // Port & Starboard cantilevered Bridge Wings (extending to Y = +/-7400)
    color(COL_SHEAR_WEB)
    for (sy = [-1, 1]) {
        hull() {
            translate([br_x0 + 2200, sy * (br_w / 2 - 100), TURTLE_H])
                cube([3200, 200, 1180]);
            translate([br_x0 + 2500, sy * (br_w / 2 + 2000), TURTLE_H + 620])
                cube([2600, 200, 560]);
        }
    }

    // Interior Helm Consoles, Captain's Chair & Aft Air-Boss Flight Control Desk
    color(COL_CATHODE) {
        // Forward curved helm console
        translate([br_x0 + 5800, -3200, TURTLE_H + 180])
            chamfered_box([1250, 6400, 1080], ch = 50);
        // Aft Air-Boss flight deck control desk overlooking helideck
        translate([br_x0 + 750, -2200, TURTLE_H + 180])
            chamfered_box([980, 4400, 1020], ch = 45);
    }
    color(COL_ELECTROLYTE)
    translate([br_x0 + 6200, -2800, TURTLE_H + 1240])
        rotate([0, -28, 0])
            cube([480, 5600, 80]);
    color(COL_ORANGE_CLIP)
    for (cy = [-1400, 0, 1400]) {
        translate([br_x0 + 4600, cy, TURTLE_H + 620])
            chamfered_box([720, 640, 820], ch = 50, center = true);
    }

    // Integrated 4.8m Radar / Satcom Mast Assembly (Z = 16800 .. 18600 = +4800 mm above main deck!)
    mast_x = br_x0 + 3600;
    mast_z0 = TURTLE_H + br_h;          // 16800
    mast_top = TURTLE_H + TURTLE_MAST_H; // 18600
    color(COL_CATHODE) {
        // Tapered composite mast pylon
        hull() {
            translate([mast_x, 0, mast_z0 - 120])
                cube([1350, 1450, 160], center = true);
            translate([mast_x - 120, 0, mast_top - 420])
                cube([520, 620, 160], center = true);
        }
        // Horizontal yardarm crosstree
        translate([mast_x - 80, 0, mast_top - 720])
            cube([320, 3800, 160], center = true);
        // Top X-band marine radar scanner bar
        translate([mast_x - 120, 0, mast_top - 120])
            chamfered_box([320, 2600, 240], ch = 35, center = true);
    }
    // Twin white SATCOM radomes on yardarm tips
    color(COL_PRINT_SHELL)
    for (sy = [-1, 1]) {
        translate([mast_x - 80, sy * 1650, mast_top - 420])
            sphere(d = 760, $fn = 20);
    }
    // Forward EO/IR FLIR turret on bridge brow
    color(COL_TITANIUM)
    translate([br_x0 + br_l + 180, 0, TURTLE_H + br_h - 140])
        sphere(d = 520, $fn = 18);
}

// =============================================================================
// PRINTABLE 1:240 SINGLE-SOLID DISPLAY MODEL (200.0 x 99.2 x 77.5 mm <= 220 mm)
// Flat at Z = 0, single watertight solid (n_solids == 1), supports OFF,
// <= 3.5% >45 deg overhang (twin flow-through well-deck tunnels use 42-deg
// gothic arches so ceiling closes cleanly with 0% overhang!), engraved "TURT-240".
// =============================================================================
module turtle_print() {
    s = 1 / 240;
    L = TURTLE_L * s;                      // 200.00 mm (<= 220 mm)
    B = TURTLE_B * s;                      //  99.17 mm (<= 220 mm)
    H_hull = TURTLE_H * s;                 //  57.50 mm
    H_br   = (TURTLE_H + TURTLE_BRIDGE_H) * s; // 70.00 mm
    H_tot  = (TURTLE_H + TURTLE_MAST_H) * s;   // 77.50 mm (<= 220 mm)

    // Twin flow-through lower hull: outer sponsons + center pier + 42-deg tunnel arches!
    // Each well spans Y in [2.6, 37.2] -> half-span = 17.3 mm.
    // Arch slopes inward at dz/dy = 1.15 (41 deg from vertical -> 0% >45 deg overhang!)
    // Starting at Z = 9.0, arch apex closes at Z = 9.0 + 17.3 * 1.15 = 28.9 mm (~6936 mm full scale!).
    module _print_lower_tunnels() {
        // Sponson outer flanks & center pier in YZ extruded along X via lofted_hull_skin
        // Outer sponsons taper cleanly at bow/stern (vertical ends -> 0% overhang)
        z_arch0 = 9.0;
        z_ceil  = 29.2;
        y_pier  = 2.6;
        y_in    = 37.2;
        y_out   = B / 2; // 49.58 mm
        y_mid_t = (y_pier + y_in) / 2; // 19.9 mm

        // 1. Twin outer sponsons (flat on Z=0, vertical/steep sides -> 0% overhang)
        for (sy = [-1, 1]) {
            linear_extrude(height = z_ceil + 1.0)
                polygon(points = [
                    [-L/2,        sy * ((y_in + y_out) / 2)],
                    [-85.8,       sy * y_out],
                    [ 85.8,       sy * y_out],
                    [ L/2,        sy * ((y_in + y_out) / 2)],
                    [ 85.8,       sy * y_in],
                    [-85.8,       sy * y_in]
                ]);
        }

        // 2. Center boarding pier (flat on Z=0, full tunnel length)
        translate([-92.5, -y_pier, 0])
            cube([185.0, 2 * y_pier, z_ceil + 1.0]);

        // 3. Self-supporting 40-deg arched tunnel bridge ceiling spanning twin well-decks!
        // Arch feet overlap 1.2 mm INSIDE the sponsons & center pier (zero coplanar pinch lines!)
        // and inset X slightly inside [-92.5, +92.5] to guarantee strictly 1 watertight solid!
        translate([-91.5, 0, 0])
            rotate([90, 0, 90])
                linear_extrude(height = 183.0)
                    polygon(points = [
                        [-y_out + 2.0, z_arch0 - 1.2],
                        [-y_in  - 1.2, z_arch0 - 1.2],
                        [-y_mid_t,     z_arch0 + (y_mid_t - y_pier) * 1.18],
                        [-y_pier + 1.0, z_arch0 - 1.2],
                        [ y_pier - 1.0, z_arch0 - 1.2],
                        [ y_mid_t,     z_arch0 + (y_mid_t - y_pier) * 1.18],
                        [ y_in  + 1.2, z_arch0 - 1.2],
                        [ y_out - 2.0, z_arch0 - 1.2],
                        [ y_out - 2.0, z_ceil + 2.0],
                        [-y_out + 2.0, z_ceil + 2.0]
                    ]);
    }

    // Upper armored carapace (tapers inward upward -> 0% overhang!)
    module _print_carapace() {
        z_levels = [28.6, 36.0, 44.0, 51.0, H_hull];
        rings = [
            for (z = z_levels)
                let(
                    t     = (z - 28.6) / (H_hull - 28.6),
                    hw    = _t_lerp(B / 2, 34.2, t),
                    bow_x = _t_lerp(92.5, 86.7, t),
                    stn_x = _t_lerp(-92.5, -90.8, t),
                    bsh_x = _t_lerp(85.8, 77.5, t),
                    ssh_x = _t_lerp(-85.8, -85.8, t),
                    tip_w = _t_lerp(26.5, 20.0, t)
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

    // Captain's Deck + 42-deg corbeled bridge wings + self-supporting radar mast (0% overhang!)
    module _print_bridge_and_mast() {
        bx0 = 43.8;
        bl  = 33.3;
        bw  = 45.0;

        // Main Captain's Deck block (tapers slightly inward upward -> 0% overhang)
        hull() {
            translate([bx0, -bw/2, H_hull - 0.5])
                cube([bl, bw, 0.8]);
            translate([bx0 + 1.0, -(bw/2 - 1.2), H_br])
                cube([bl - 2.0, bw - 2.4, 0.4]);
        }

        // 42-deg self-supporting bridge wings (rise 1.15x run from main deck -> 0% overhang!)
        for (sy = [-1, 1]) {
            hull() {
                translate([bx0 + 8.0, sy * (bw/2 - 1.5), H_hull - 0.5])
                    cube([14.0, 2.0, 0.8], center = true);
                translate([bx0 + 8.0, sy * (bw/2 + 6.0), H_hull + 8.8])
                    cube([11.0, 2.5, 3.4], center = true);
            }
        }

        // Self-supporting tapered radar/satcom mast pylon (H_br = 70.0 .. H_tot = 77.5)
        mx = bx0 + 15.0;
        hull() {
            translate([mx, 0, H_br - 0.5])
                cube([6.4, 8.2, 1.0], center = true);
            translate([mx - 0.6, 0, H_tot - 0.2])
                cube([2.4, 3.2, 0.4], center = true);
        }
        // Self-supporting V-angled yardarm & top scanner (slopes <= 42 deg from vertical -> 0% overhang!)
        hull() {
            translate([mx - 0.3, 0, H_br + 0.5])
                cube([2.2, 4.0, 1.0], center = true);
            translate([mx - 0.5, 0, H_tot - 1.4])
                cube([2.0, 14.5, 1.4], center = true);
        }
    }

    color(COL_PRINT_SHELL)
    union() {
        difference() {
            union() {
                _print_lower_tunnels();
                _print_carapace();
                _print_bridge_and_mast();

                // Subtle CAP-437 helideck raised perimeter ring on upper flight deck
                translate([TURTLE_HELO_PAD_CTR_X * s, 0, H_hull - 0.4])
                    difference() {
                        cylinder(d = TURTLE_HELO_PAD_D * s, h = 1.0, $fn = 40);
                        translate([0, 0, -0.2])
                            cylinder(d = (TURTLE_HELO_PAD_D - 960) * s, h = 1.4, $fn = 40);
                    }

                // Sleek self-supporting outboard pod fairings along aft sponson flanks (flat on Z=0!)
                for (sy = [-1, 1], px = [-88.0, -80.0, -72.0]) {
                    hull() {
                        translate([px - 2.2, sy * (B / 2 - 2.2) - 1.4, 0])
                            cube([4.4, 2.8, 0.5]);
                        translate([px - 2.2, sy * (B / 2 - 1.2) - 1.1, 5.5])
                            cube([4.4, 2.2, 8.0]);
                    }
                }
            }

            // Open-top recessed ISO Container Cargo Well (vertical walls -> 0% overhang!)
            translate([TURTLE_CARGO_WELL_START_X * s, -(TURTLE_CARGO_WELL_W * s) / 2, H_hull - 10.5])
                cube([TURTLE_CARGO_WELL_L * s, TURTLE_CARGO_WELL_W * s, 12.0]);

            // Shallow v2 2.8m precast ring V-grooves on upper carapace deck (vertical cut -> 0% overhang!)
            for (rx = [-81.7 : 11.67 : 81.7]) {
                translate([rx - 0.35, -36.0, H_hull - 0.6])
                    cube([0.7, 72.0, 1.2]);
            }

            // Bed-face engraved ID "TURT-240" (0.6 mm recessed, NEVER raised) on port sponson flat base
            translate([0, 43.4, 0])
                engraved_id("TURT-240", size = 4.6, depth = PRINT_ENGRAVE_D);
        }

        // 4 miniature 40-ft ISO container blocks fused cleanly into recessed cargo well floor (0% overhang!)
        for (cx = [-57.5, -5.0], cy = [-5.8, 5.8]) {
            translate([cx - 24.8, cy - 4.9, H_hull - 11.2])
                cube([49.6, 9.8, 10.0]);
        }
    }
}

// Canonical alias preserving backward compatibility while fitting 220 mm bed
module turtle_1to100_print() {
    turtle_print();
}

// ---------- Standalone Preview (CLI-overridable via -D) ----------
PREVIEW_CUTAWAY         = false;
PREVIEW_HATCHES_OPEN    = 0;
PREVIEW_GATES_OPEN      = 0;
PREVIEW_CONTAINER_COUNT = 4;
PREVIEW_PRINT           = false;

if (is_undef(__F2F_INCLUDED__)) {
    if (PREVIEW_PRINT) {
        turtle_print();
    } else {
        turtle_mothership(
            cutaway         = PREVIEW_CUTAWAY,
            hatches_open    = PREVIEW_HATCHES_OPEN,
            gates_open      = PREVIEW_GATES_OPEN,
            container_count = PREVIEW_CONTAINER_COUNT
        );
    }
}
