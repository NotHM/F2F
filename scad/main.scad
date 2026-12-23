// =============================================================================
// scad/main.scad — F2F 3DCP Naval CAD Workbench Top-Level Customizer Entry
//
// Coordinates: OpenSCAD Z-up right-handed, millimeters (mm), keel/bed at Z = 0.
// Supports interactive OpenSCAD Customizer inspection plus scripted CLI builds
// via scad/build.sh (--backend=Manifold --export-format=binstl).
// =============================================================================

__F2F_INCLUDED__ = true;

include <params.scad>;
use <lib/marine_utils.scad>;
use <modules/ec3_battery_brick.scad>;
use <modules/rim_drive_pod.scad>;
use <modules/test_coupon.scad>;
use <modules/daughter_u.scad>;
use <modules/daughter_c.scad>;
use <modules/daughter_plates.scad>;
use <modules/mother_swath.scad>;
use <modules/turtle_mothership.scad>;
use <modules/gigayard_station.scad>;

/* [Model Selection] */
// Select vessel, component, print plate, or dual-frame assembly part
target_model = "fleet_hero"; // [fleet_hero, turtle, mother, daughter_u, daughter_c, ec3_brick, rim_drive_pod, gigayard, test_coupon, print_plate_overview, du_hull_fore_print, du_hull_aft_print, du_dorsal_door_print, du_ventral_door_print, du_dive_plane_print, dc_hull_print, dc_floor_hatch_print, mother_print, turtle_print, cradle_t200_print, cradle_2212_print, rim_drive_pod75_print, ec3_brick_print, du_body_asm, du_dorsal_door_asm, du_ventral_door_asm, du_dive_plane_asm, dc_body_asm, dc_floor_hatch_asm]

// Presentation / sectioning mode
view_mode = "cutaway_section"; // [assembled, cutaway_section, exploded, print_plate]

/* [Articulation & Loadout] */
// Upper hatch / canopy / flight-deck hatch opening fraction (0..1)
hatch_open = 0; // [0:0.05:1]

// Floodgate / ventral moonpool pocket / ventral bay opening fraction (0..1)
gate_open = 0; // [0:0.05:1]

// Mother stern launch ramp opening fraction (0..1)
ramp_open = 0; // [0:0.05:1]

// Daughter-C internal cabin floor hatch opening fraction (0..1)
floor_hatch = 0; // [0:0.05:1]

// Daughter-U X-stern dive plane deflection angle (deg)
dive_plane_deg = 0; // [-30:5:30]

// Turtle ISO cargo well container count (0, 4 Tier-1, or 8 Tier-1+2)
container_count = 4; // [0, 4, 8]

/* [Manufacturing & Export Options] */
// Gate-0a print dry-fit slip tolerance (mm)
print_slip = 0.25; // [0.15:0.05:0.40]

// Use compact-LOD rim drive pods inside multi-pod full-scale fleet web STLs
compact_pods = false;

// Validate master millimeter parameter assertions at parse time
assert_f2f_params();

_is_cut   = (view_mode == "cutaway_section");
_is_exp   = (view_mode == "exploded");
_is_print = (view_mode == "print_plate");

// =============================================================================
// FLEET HERO SCENE (Turtle + Docked/Deployed Mothers + Daughter-C + Daughter-U)
// =============================================================================
module f2f_fleet_hero(
    cutaway      = true,
    hatches      = 0.60,
    gates        = 0.85,
    ramp         = 0.75,
    floor_h      = 0.75,
    compact      = false,
    exploded     = false
) {
    exp_y = exploded ? 6000 : 0;
    exp_z = exploded ? 3200 : 0;

    // 1. Turtle Grand Mothership (48.0 x 23.8 x 18.6 m) at origin
    turtle_mothership(
        cutaway         = cutaway,
        hatches_open    = hatches,
        gates_open      = gates,
        container_count = container_count,
        compact_pods    = compact
    );

    // 2. Mother #1 docked inside Turtle's Port flow-through well-deck (exact fitCheck coords!)
    translate([0, TURTLE_MOTHER_Z, TURTLE_MOTHER_SKID_Z])
        mother_swath(
            cutaway      = false,
            hangar_open  = 0,
            ramp_open    = 0,
            pocket_open  = 0,
            compact_pods = compact
        );

    // 3. Mother #2 staged deployed in cutaway alongside Turtle's starboard beam
    translate([2000, -(19200 + exp_y), exp_z * 0.4])
        mother_swath(
            cutaway      = cutaway,
            hangar_open  = hatches,
            ramp_open    = ramp,
            pocket_open  = gates,
            compact_pods = compact
        );

    // 4. Daughter-C (4P SCUBA Wet-Sub, 5.75m) deployed aft of Mother #2's open stern ramp
    translate([-13500, -(18800 + exp_y), exp_z * 0.6])
        daughter_c(
            cutaway          = cutaway,
            canopy_open      = hatches,
            floor_hatch_open = floor_h,
            print_scale      = false
        );

    // 5. Daughter-U (Autonomous Drone, 4.80m) deployed forward-starboard in echelon
    translate([16500, -(19200 + exp_y), exp_z * 0.8])
        daughter_u(
            cutaway        = cutaway,
            dorsal_open    = hatches,
            ventral_open   = gates,
            dive_plane_deg = dive_plane_deg,
            print_scale    = false
        );
}

// =============================================================================
// COMBINED FLAT-BED Z=0 PRINT PLATES OVERVIEW (ALL 14 PRINTABLE PARTS)
// Arranged in a compact 4:3 studio grid with zero overlap across Z = 0
// =============================================================================
module f2f_print_plate_overview() {
    // Top-Left: All 7 Daughter-U & Daughter-C printable parts (220x220 bed)
    translate([-118, 122, 0])
        daughter_print_plates_overview();

    // Top-Right: Turtle 1:240 & Mother 1:85 single-solid display hulls
    translate([118, 172, 0])
        turtle_print();
    translate([118, 64, 0])
        mother_print();

    // Bottom-Left: ec^3 Brick 1:5 & Rim Drive POD 75 1:6 (spaced cleanly forward so small doors behind stay 100% visible!)
    translate([-165, -108, 0])
        ec3_battery_brick(cutaway = false, print_scale = true);
    translate([-52, -108, 0])
        rim_drive_pod(pod_size = "75", cutaway = false, print_mode = true);

    // Bottom-Right: Gate-0a Calibration Test Coupon & 1:12 RC Swap Cradles
    translate([22, -128, 0])
        test_coupon(slip = print_slip);
    translate([136, -105, 0])
        rc_thruster_swap_cradle(variant = "t200");
    translate([198, -105, 0])
        rc_thruster_swap_cradle(variant = "2212");
}

// =============================================================================
// TOP-LEVEL DISPATCHER
// =============================================================================
if (target_model == "fleet_hero") {
    f2f_fleet_hero(
        cutaway  = _is_cut || _is_exp,
        hatches  = hatch_open,
        gates    = gate_open,
        ramp     = ramp_open,
        floor_h  = floor_hatch,
        compact  = compact_pods,
        exploded = _is_exp
    );
} else if (target_model == "turtle") {
    if (_is_print) {
        turtle_print();
    } else {
        turtle_mothership(
            cutaway         = _is_cut || _is_exp,
            hatches_open    = _is_exp ? max(hatch_open, 0.9) : hatch_open,
            gates_open      = _is_exp ? max(gate_open, 0.95) : gate_open,
            container_count = container_count,
            compact_pods    = compact_pods
        );
    }
} else if (target_model == "mother") {
    if (_is_print) {
        mother_print();
    } else {
        mother_swath(
            cutaway      = _is_cut || _is_exp,
            hangar_open  = _is_exp ? max(hatch_open, 0.85) : hatch_open,
            ramp_open    = _is_exp ? max(ramp_open, 0.90) : ramp_open,
            pocket_open  = _is_exp ? max(gate_open, 0.95) : gate_open,
            compact_pods = compact_pods
        );
    }
} else if (target_model == "daughter_u") {
    daughter_u(
        cutaway        = _is_cut || _is_exp,
        dorsal_open    = _is_exp ? max(hatch_open, 0.85) : hatch_open,
        ventral_open   = _is_exp ? max(gate_open, 0.85) : gate_open,
        dive_plane_deg = dive_plane_deg,
        print_scale    = _is_print
    );
} else if (target_model == "daughter_c") {
    daughter_c(
        cutaway          = _is_cut || _is_exp,
        canopy_open      = _is_exp ? max(hatch_open, 0.85) : hatch_open,
        floor_hatch_open = _is_exp ? max(floor_hatch, 0.90) : floor_hatch,
        print_scale      = _is_print
    );
} else if (target_model == "ec3_brick") {
    ec3_battery_brick(cutaway = _is_cut, print_scale = _is_print);
} else if (target_model == "rim_drive_pod") {
    rim_drive_pod(pod_size = "75", cutaway = _is_cut, print_mode = _is_print);
} else if (target_model == "gigayard") {
    gigayard_station(cutaway = _is_cut || _is_exp);
} else if (target_model == "test_coupon") {
    test_coupon(slip = print_slip);
} else if (target_model == "print_plate_overview") {
    f2f_print_plate_overview();
} else if (target_model == "du_hull_fore_print") {
    du_hull_fore_print();
} else if (target_model == "du_hull_aft_print") {
    du_hull_aft_print();
} else if (target_model == "du_dorsal_door_print") {
    du_dorsal_door_print();
} else if (target_model == "du_ventral_door_print") {
    du_ventral_door_print();
} else if (target_model == "du_dive_plane_print") {
    du_dive_plane_print();
} else if (target_model == "dc_hull_print") {
    dc_hull_print();
} else if (target_model == "dc_floor_hatch_print") {
    dc_floor_hatch_print();
} else if (target_model == "mother_print") {
    mother_print();
} else if (target_model == "turtle_print") {
    turtle_print();
} else if (target_model == "cradle_t200_print") {
    rc_thruster_swap_cradle(variant = "t200");
} else if (target_model == "cradle_2212_print") {
    rc_thruster_swap_cradle(variant = "2212");
} else if (target_model == "rim_drive_pod75_print") {
    rim_drive_pod(pod_size = "75", cutaway = false, print_mode = true);
} else if (target_model == "ec3_brick_print") {
    ec3_battery_brick(cutaway = false, print_scale = true);
} else if (target_model == "du_body_asm") {
    daughter_u_body_asm_frame();
} else if (target_model == "du_dorsal_door_asm") {
    daughter_u_dorsal_door_asm_frame();
} else if (target_model == "du_ventral_door_asm") {
    daughter_u_ventral_door_asm_frame();
} else if (target_model == "du_dive_plane_asm") {
    daughter_u_dive_plane_asm_frame();
} else if (target_model == "dc_body_asm") {
    daughter_c_body_asm_frame();
} else if (target_model == "dc_floor_hatch_asm") {
    daughter_c_floor_hatch_asm_frame();
} else {
    assert(false, str("Unknown target_model: ", target_model));
}
