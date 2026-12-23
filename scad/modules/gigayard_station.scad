// =============================================================================
// scad/modules/gigayard_station.scad — Coastal Giga-Yard v2 (Station 1 + 4)
//
// Architectural cutaway assembly pairing:
//   - Station 1 (West Apron): 2.8m precast tilt-up Turtle ring mold, stripped
//     match-cast ring on SPMT rails, twin LC^3 concrete silos, carbon-black &
//     seawater batch tanks, and automated ec^3 battery brick press + hi-pot line
//   - Station 4 (East Harbor): Stepped open-top flood test lock pit
//     (exact 56000 x 26800 x 11500 mm = GIGAYARD_LOCK_{L,W,D}), contoured
//     permanent displacement benches (~4,200 m^3 seawater savings),
//     6x winch-retrievable Xylem Flygt PL 7101 vertical column pumps
//     (Ø1200 mm = FLYGT_COL_D) in service sleeves + retrieval gantry, and
//     equalized east launch caisson gate
//
// Coordinate frame (Z-up right-handed, mm, base slab flat at Z = 0):
//   Lock floor at Z = 2000 mm, coastal quay deck at Z = 13500 mm (depth = 11500)
//   Station 4 lock spans X = -22000 .. +34000 (56000 mm), Y = -13400 .. +13400
//   Station 1 cast/print apron spans X = -58000 .. -22000 (36000 mm)
// =============================================================================

include <../params.scad>;
use <../lib/marine_utils.scad>;

// ---------- Helper: Single 2.8m Match-Cast Segmental Precast Turtle Ring ----------
module _gigayard_precast_ring(len_x = 2800) {
    color(COL_CONCRETE)
    union() {
        // Port & starboard outer sponson walls (Z = 0 .. 6900)
        for (sy = [-1, 1]) {
            translate([-len_x / 2, sy * 10400 - 1450, 0])
                cube([len_x, 2900, 6900]);
            // Angled upper carapace flank wall (Z = 6900 .. 13800)
            hull() {
                translate([-len_x / 2, sy * 10800 - 900, 6800])
                    cube([len_x, 1800, 200]);
                translate([-len_x / 2, sy * 7600 - 700, 13600])
                    cube([len_x, 1400, 200]);
            }
        }
        // Central boarding pier
        translate([-len_x / 2, -600, 0])
            cube([len_x, 1200, 6900]);
        // Bridge deck spanning twin well-decks
        translate([-len_x / 2, -11400, 6700])
            cube([len_x, 22800, 650]);
        // Upper flight deck crown (with cargo well slot opening!)
        for (sy = [-1, 1]) {
            translate([-len_x / 2, sy > 0 ? 2900 : -8200, 13300])
                cube([len_x, 5300, 500]);
        }
    }
    // Exposed cyan ec^3 battery brick core band embedded in bridge deck
    color(COL_ELECTROLYTE)
    translate([-len_x / 2 - 40, -8200, 7050])
        cube([len_x + 80, 16400, 280]);
}

// ---------- Helper: Single Winch-Retrievable Xylem Flygt PL 7101 Column Pump ----------
// Vertical Ø1200 mm (FLYGT_COL_D) column in concrete service sleeve + discharge elbow
module _flygt_pl7101_column(floor_z = 2000, deck_z = 13500) {
    col_d = FLYGT_COL_D; // 1200 mm
    col_h = deck_z - floor_z + 1800; // 13300 mm total column height

    // Concrete/steel service sleeve liner embedded in lock wall (cutaway open on -Y pit face!)
    color(COL_SHEAR_WEB)
    translate([0, 0, floor_z + 1200])
        difference() {
            cylinder(d = col_d + 440, h = deck_z - floor_z - 1100, $fn = 24);
            translate([0, 0, -50])
                cylinder(d = col_d + 100, h = deck_z - floor_z - 1000, $fn = 24);
            // Open inspection front window facing -Y lock pit so blue column shaft is fully visible!
            translate([-(col_d + 600) / 2, -(col_d + 600), -50])
                cube([col_d + 600, col_d + 600, deck_z - floor_z - 900]);
        }

    // Flygt blue Ø1200 mm vertical steel column riser + suction bell
    color(COL_RIM_BLUE) {
        translate([0, 0, floor_z + 450])
            cylinder(d = col_d, h = col_h, $fn = 24);
        // Flared bottom suction bellmouth above sump floor
        translate([0, 0, floor_z + 250])
            cylinder(d1 = col_d * 1.42, d2 = col_d, h = 680, $fn = 24);
    }

    // Top bolted motor drive head & winch lifting bail
    color(COL_CATHODE)
    translate([0, 0, deck_z + 1800])
        cylinder(d1 = col_d * 1.24, d2 = col_d * 1.08, h = 1550, $fn = 24);
    color(COL_ORANGE_CLIP)
    translate([0, 0, deck_z + 3350])
        difference() {
            cube([780, 180, 620], center = true);
            cube([460, 240, 320], center = true);
        }

    // Horizontal discharge elbow header emptying into outfall culvert (+Y)
    color(COL_TITANIUM)
    translate([0, 1800, deck_z + 820])
        rotate([90, 0, 0])
            cylinder(d = 840, h = 3600, center = true, $fn = 20);
    // Bolted discharge flange ring
    color(COL_TITANIUM)
    translate([0, 3550, deck_z + 820])
        rotate([90, 0, 0])
            cylinder(d = 1120, h = 180, center = true, $fn = 20);
}

// ---------- Public Giga-Yard v2 (Station 1 + Station 4 Lock) Module ----------
module gigayard_station(cutaway = false) {
    // Exact Station 4 Test Lock dimensions from params.scad
    lock_l  = GIGAYARD_LOCK_L;  // 56000 mm
    lock_w  = GIGAYARD_LOCK_W;  // 26800 mm
    lock_d  = GIGAYARD_LOCK_D;  // 11500 mm
    half_w  = lock_w / 2;       // 13400 mm

    floor_z = 2000;             // Lock floor slab thickness (base at Z = 0)
    deck_z  = floor_z + lock_d; // 13500 mm coastal quay deck elevation

    lock_x0 = -22000;           // West lock headwall
    lock_x1 = lock_x0 + lock_l; // +34000 mm East harbor caisson gate
    st1_x0  = -58000;           // Station 1 west boundary
    quay_hw = 23500;            // Total half-width (47.0 m coastal quay section)

    // =========================================================================
    // 1. COASTAL QUAY SLAB & STEPPED OPEN-TOP FLOOD TEST LOCK PIT (56 x 26.8 x 11.5m)
    // =========================================================================
    color([0.38, 0.42, 0.47])
    difference() {
        // Monolithic coastal concrete quay structure resting flat on Z = 0..13500
        translate([st1_x0, -quay_hw, 0])
            cube([(lock_x1 + 2600) - st1_x0, 2 * quay_hw, deck_z]);

        // Station 4 stepped open-top flood test lock excavation (56000 x 26800 x 11500)
        translate([lock_x0, -half_w, floor_z])
            cube([lock_l + 3000, lock_w, lock_d + 200]);

        // Pump suction sump gallery recesses along North (+Y) lock wall (open vertical service bays!)
        for (p = [0 : 5]) {
            px = lock_x0 + 6200 + p * 8500;
            translate([px, half_w + 1500, floor_z + 100])
                cylinder(d = FLYGT_COL_D + 520, h = lock_d + 400, $fn = 24);
            // Full-height cutaway service alcove facing lock pit so all 6 vertical Flygt shafts & suction bells read clearly!
            translate([px - 950, half_w - 400, floor_z + 120])
                cube([1900, 2100, cutaway ? (lock_d + 400) : 1850]);
        }

        // Cutaway section removes South (-Y) lock wall down to Z = 3600 for dramatic pit view!
        if (cutaway) {
            translate([lock_x0 + 1800, -(quay_hw + 500), floor_z + 1600])
                cube([lock_l + 1500, quay_hw - half_w + 700, lock_d + 500]);
        }
    }

    // Contoured Permanent Displacement Benches inside Station 4 Lock (~4,200 m^3 savings!)
    color(COL_CONCRETE) {
        // Port & Starboard stepped side displacement benches (2200 mm wide x 3200 mm tall)
        for (sy = [-1, 1]) {
            by = sy > 0 ? (half_w - 2200) : (-half_w);
            translate([lock_x0 + 800, by, floor_z])
                chamfered_box([lock_l - 2200, 2200, 3200], ch = 220);
        }
        // Central permanent displacement bench between Turtle's outer sponsons (6200 mm wide x 2200 mm tall)
        translate([lock_x0 + 1800, -3100, floor_z])
            chamfered_box([lock_l - 4200, 6200, 2200], ch = 220);
    }

    // Drydock keel-block arrays along the twin sponson troughs (ready to seat 48m Turtle)
    color(COL_CATHODE)
    for (sy = [-1, 1], kx = [lock_x0 + 4500 : 4800 : lock_x1 - 4500]) {
        translate([kx - 550, sy * 10200 - 1100, floor_z])
            cube([1100, 2200, 560]);
    }

    // Hazard coping edge bands along top of lock walls
    color(COL_SCUBA_YELLOW)
    for (sy = [-1, 1]) {
        if (!cutaway || sy > 0) {
            translate([lock_x0 - 200, sy > 0 ? (half_w + 120) : -(half_w + 880), deck_z])
                cube([lock_l + 400, 760, 80]);
        }
    }

    // =========================================================================
    // 2. 6x WINCH-RETRIEVABLE XYLEM FLYGT PL 7101 VERTICAL COLUMN PUMPS (Ø1200 mm)
    // =========================================================================
    for (p = [0 : 5]) {
        px = lock_x0 + 6200 + p * 8500;
        translate([px, half_w + 1500, 0])
            _flygt_pl7101_column(floor_z = floor_z, deck_z = deck_z);
    }

    // Overhead winch-retrieval monorail gantry spanning all 6 Flygt PL 7101 columns (~20 min swap!)
    color(COL_SCUBA_YELLOW) {
        // Top I-beam monorail at Z = deck_z + 6400
        translate([lock_x0 + 3000, half_w + 1150, deck_z + 6200])
            cube([lock_l - 6000, 700, 850]);
        // Retrieval A-frame support bents
        for (px = [lock_x0 + 3600, lock_x0 + 21000, lock_x0 + 38000, lock_x1 - 3600]) {
            for (dy = [-1200, 1200]) {
                translate([px - 240, half_w + 1500 + dy - 220, deck_z])
                    cube([480, 440, 6300]);
            }
            translate([px - 280, half_w + 100, deck_z + 5850])
                cube([560, 2800, 520]);
        }
    }
    // Traveling winch trolley over Pump #3
    color(COL_ORANGE_CLIP)
    translate([lock_x0 + 22400, half_w + 800, deck_z + 5200])
        chamfered_box([2200, 1400, 1050], ch = 80);

    // =========================================================================
    // 3. EQUALIZED EAST LAUNCH CAISSON GATE (X = +34000 mm)
    // =========================================================================
    // Cellular steel floating/sliding caisson gate (notched on South end in cutaway)
    color(COL_CATHODE)
    difference() {
        union() {
            translate([lock_x1 - 550, -(half_w + 400), floor_z])
                cube([1350, lock_w + 800, lock_d + 450]);
            // Vertical structural box-girder buttresses on harbor face
            for (gy = [-11200 : 3200 : 11200]) {
                translate([lock_x1 + 750, gy - 240, floor_z + 200])
                    cube([580, 480, lock_d + 150]);
            }
            // Top equalization control bridge walkway
            translate([lock_x1 - 800, -(half_w + 500), deck_z + 320])
                cube([2100, lock_w + 1000, 260]);
        }
        // Dual submerged pressure-equalization sluice valve ports
        for (sy = [-1, 1]) {
            translate([lock_x1 - 900, sy * 6200 - 950, floor_z + 1800])
                cube([2600, 1900, 1900]);
        }
        if (cutaway) {
            // Notch south quarter of caisson gate so lock interior & sill are clearly visible
            translate([lock_x1 - 1200, -(half_w + 800), floor_z + 1800])
                cube([3200, 9200, lock_d + 1200]);
        }
    }
    // Safety amber top coping bar on caisson gate
    color(COL_ORANGE_CLIP)
    translate([lock_x1 - 650, cutaway ? -4200 : -half_w, deck_z + 580])
        cube([1650, cutaway ? (half_w + 4200) : lock_w, 320]);

    // =========================================================================
    // 4. STATION 1 (WEST APRON): 2.8m TILT-UP RING MOLD, LC^3 SILOS & ec^3 PRESS
    // =========================================================================
    // Heavy SPMT transfer rails along Station 1 -> Lock headwall
    color(COL_TITANIUM)
    for (sy = [-1, 1]) {
        translate([st1_x0 + 1500, sy * 10400 - 220, deck_z])
            cube([33500, 440, 220]);
    }

    // 4A. Reusable Steel Tilt-Up 2.8m Precast Ring Mold + Freshly Cast Ring (X = -42500)
    translate([-42500, 0, deck_z + 220])
        _gigayard_precast_ring(len_x = 2800);

    // Amber hinged steel tilt-up formwork clamshells & hydraulic jacks
    color(COL_ORANGE_CLIP)
    for (sy = [-1, 1]) {
        translate([-42500 - 1850, sy * 12450 - 320, deck_z])
            chamfered_box([3700, 640, 14600], ch = 60);
        // Diagonal steel buttress props bracing tilt-up mold
        hull() {
            translate([-42500, sy * 12800, deck_z + 10800])
                cube([2400, 450, 450], center = true);
            translate([-42500, sy * 15600, deck_z + 300])
                cube([2400, 550, 550], center = true);
        }
    }

    // Second freshly stripped match-cast 2.8m ring advancing toward Steam-Cure/Lock (X = -32500)
    translate([-32500, 0, deck_z + 220])
        _gigayard_precast_ring(len_x = 2800);

    // Overhead steel cast-cell portal frame (open in cutaway for clean visibility)
    color(COL_CATHODE)
    for (fx = [-51500, -37500, -25500]) {
        for (sy = [-1, 1]) {
            if (!cutaway || sy > 0) {
                translate([fx - 380, sy * 15400 - 380, deck_z])
                    cube([760, 760, 17800]);
            }
        }
        if (!cutaway) {
            translate([fx - 340, -15800, deck_z + 17400])
                cube([680, 31600, 820]);
        }
    }

    // 4B. Twin COTS LC^3 Marine Concrete Silos + Carbon-Black & Seawater Tanks (North, Y = +18800)
    for (sx = [-53000, -46000]) {
        // Silo support skirt legs
        color(COL_CATHODE)
        for (a = [0 : 90 : 270]) {
            rotate([0, 0, 0])
            translate([sx + 1850 * cos(a), 18800 + 1850 * sin(a), deck_z])
                cylinder(d = 380, h = 4400, $fn = 12);
        }
        // Main white/grey LC^3 silo barrel + hopper + amber dust cap
        color(COL_PRINT_SHELL)
        translate([sx, 18800, deck_z + 4200])
            cylinder(d = 4600, h = 13200, $fn = 24);
        color(COL_SHEAR_WEB)
        translate([sx, 18800, deck_z + 1800])
            cylinder(d1 = 900, d2 = 4600, h = 2450, $fn = 24);
        color(COL_ORANGE_CLIP)
        translate([sx, 18800, deck_z + 17400])
            cylinder(d1 = 4600, d2 = 1100, h = 1900, $fn = 24);
    }
    // Conductive Nano-Carbon Black (nCB) Silo (dark cathode charcoal)
    color(COL_CATHODE)
    translate([-39200, 18800, deck_z])
        cylinder(d = 3600, h = 12400, $fn = 20);
    // Cast-In Seawater Electrolyte Mix Tank (rim blue)
    color(COL_RIM_BLUE)
    translate([-33000, 18800, deck_z])
        cylinder(d = 4000, h = 8400, $fn = 20);

    // 4C. Automated ec^3 Battery Brick Press, Hi-Pot Test Arch & Palletized Bricks (South, Y = -18200)
    // Heavy hydraulic brick extrusion press
    color(COL_CATHODE)
    translate([-54800, -21000, deck_z])
        chamfered_box([8800, 5600, 5200], ch = 120);
    color(COL_ORANGE_CLIP)
    translate([-53200, -19800, deck_z + 5200])
        chamfered_box([5600, 3200, 1400], ch = 80);

    // Automated conveyor line advancing extruded ec^3 bricks eastward
    color(COL_TITANIUM)
    translate([-46000, -19400, deck_z + 1100])
        cube([19500, 2400, 550]);
    for (lx = [-45200 : 4600 : -27000]) {
        color(COL_CATHODE)
        translate([lx, -19200, deck_z])
            cube([380, 2000, 1150]);
    }

    // Cyan 20 kV/mm Hi-Pot & ESR QA Scanner Arch straddling brick conveyor
    color(COL_ELECTROLYTE)
    translate([-37200, -19900, deck_z + 1100])
        difference() {
            cube([2400, 3400, 3800]);
            translate([-200, 550, -100])
                cube([2800, 2300, 2900]);
        }

    // Extruded ec^3 Battery Bricks traveling along conveyor + stacked QA-passed pallets
    for (b = [0 : 4]) {
        color(COL_CATHODE)
        translate([-44600 + b * 3600, -18900, deck_z + 1650])
            cube([1600, 1400, 1100]);
        color(COL_COPPER)
        translate([-44500 + b * 3600, -18800, deck_z + 2750])
            cube([1400, 1200, 120]);
    }
    // QA-Passed Stacked ec^3 Brick Pallets near lock apron
    for (px = [-29200, -25400]) {
        color(COL_CATHODE)
        translate([px, -20600, deck_z])
            cube([3000, 3000, 2400]);
        color([0.06, 0.72, 0.50])
        translate([px - 60, -20660, deck_z + 2100])
            cube([3120, 3120, 240]);
    }
}

// ---------- Standalone Preview (CLI-overridable via -D) ----------
PREVIEW_CUTAWAY = false;

if (is_undef(__F2F_INCLUDED__)) {
    gigayard_station(cutaway = PREVIEW_CUTAWAY);
}
