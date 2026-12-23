// =============================================================================
// scad/params.scad — F2F 3DCP Naval CAD Workbench Master Parameters
// Mirrors exact millimeter dimensions from src/cad/specs.ts and
// src/cad/manufacturingCatalog.ts, plus hardware-skill-codesign print &
// 1:12 RC tank-demonstrator actuator/thruster constants.
//
// Units: millimeters (mm) everywhere (full-scale naval fleet = 1:1 mm).
// Coordinate Convention (OpenSCAD Z-up right-handed):
//   +X = Forward (Bow)     | -X = Aft (Stern)
//   +Y = Port              | -Y = Starboard
//   +Z = Vertical Up (Keel / Print Bed rests at Z = 0)
//   Note: TURTLE_MOTHER_Z and MOTHER_PONTOON_Z preserve the exact symbol names
//   from src/cad/specs.ts (Three.js Z-beam -> OpenSCAD lateral Y offset).
// =============================================================================

// ---------- 1. Turtle Grand Mothership (48.0m x 23.8m x 13.8m) ----------
TURTLE_L                  = 48000;
TURTLE_B                  = 23800;
TURTLE_H                  = 13800;
TURTLE_WALL_OUTER         = 92;
TURTLE_WALL_INNER         = 66;
TURTLE_WELL_L             = 44400;
TURTLE_WELL_W             = 8300;
TURTLE_MOTHER_Z           = 4800;   // Lateral center offset of twin Mothers (+/-4800 mm)
TURTLE_CARGO_WELL_L       = 25400;
TURTLE_CARGO_WELL_W       = 5800;
TURTLE_FLIGHT_DECK_W      = 15600;
TURTLE_BRIDGE_L           = 8600;
TURTLE_BRIDGE_H           = 3000;
TURTLE_MAST_H             = 4800;

// Derived / companion Turtle layout coordinates (mm)
TURTLE_DRAFT              = 6100;
TURTLE_BEAD_R             = 92;
TURTLE_WALL_OFFSET        = 580;
TURTLE_VPONTOON_TOP       = 0.16;
TURTLE_VSTRUT_TOP         = 0.50;
TURTLE_WELL_START_X       = -22200;
TURTLE_WELL_END_X         = 22200;
TURTLE_CENTER_PIER_HALF_W = 600;
TURTLE_OUTER_SPONSON_IN   = 8950;
TURTLE_OUTER_SPONSON_OUT  = 11900;
TURTLE_OUTER_SPONSON_CTR  = 10425;
TURTLE_MOTHER_SKID_Z      = 300;
TURTLE_WELL_CEILING_Z     = 6900;
TURTLE_BRIDGE_BEAM_BOT_Z  = 6450;
TURTLE_GATE_H             = 5950;
TURTLE_HAB_START_X        = 7000;
TURTLE_HAB_END_X          = 20400;
TURTLE_HAB_FLOOR_Z        = 7040;
TURTLE_HAB_CEIL_Z         = 10140;
TURTLE_HAB_HALF_W         = 7600;
TURTLE_CARGO_DECK_Z       = 10100;
TURTLE_CARGO_WELL_CTR_X   = -7500;
TURTLE_CARGO_WELL_START_X = -20200;
TURTLE_CARGO_WELL_END_X   = 5200;
TURTLE_HELO_PAD_CTR_X     = -8200;
TURTLE_HELO_PAD_D         = 13000;
TURTLE_BRIDGE_START_X     = 10200;
TURTLE_BRIDGE_END_X       = 18800;
TURTLE_ACTIVE_VOL_M3      = 248.0;

// ---------- 2. Mother SWATH Carrier (17.4m x 7.6m x 5.45m) ----------
MOTHER_L                  = 17400;
MOTHER_B                  = 7600;
MOTHER_H                  = 5450;
MOTHER_PONTOON_Z          = 2880;   // Lateral center offset of twin pontoons (+/-2880 mm)
MOTHER_VENTRAL_L          = 6200;
MOTHER_VENTRAL_W          = 2800;
MOTHER_HANGAR_L           = 6800;
MOTHER_HANGAR_W           = 3200;
MOTHER_HANGAR_H           = 2340;

// Derived / companion Mother layout coordinates (mm)
MOTHER_DRAFT              = 2700;
MOTHER_WALL_OUTER         = 56;
MOTHER_WALL_INNER         = 42;
MOTHER_WALL_OFFSET        = 440;
MOTHER_VPONTOON_TOP       = 0.21;
MOTHER_VSTRUT_TOP         = 0.45;
MOTHER_VENTRAL_START_X    = -5800;
MOTHER_VENTRAL_END_X      = 400;
MOTHER_VENTRAL_CTR_X      = -2700;
MOTHER_VENTRAL_H          = 1720;
MOTHER_DU_KEEL_Z          = 780;
MOTHER_BRIDGE_DECK_Z      = 2580;
MOTHER_HANGAR_START_X     = -6150;
MOTHER_HANGAR_END_X       = 650;
MOTHER_HANGAR_CTR_X       = -2750;
MOTHER_DC_KEEL_Z          = 2660;
MOTHER_FRONT_TOP_CTR_X    = 3500;
MOTHER_FRONT_TOP_L        = 3600;
MOTHER_FRONT_TOP_W        = 2240;
MOTHER_FRONT_TOP_H        = 960;
MOTHER_ACTIVE_VOL_M3      = 21.5;

// ---------- 3. Daughter-U Uncrewed Drone (4.80m x 1.75m x 1.18m) ----------
DU_L                      = 4800;
DU_B                      = 1750;
DU_H                      = 1180;
DU_TOP_BAY_L              = 1500;
DU_TOP_BAY_W              = 580;
DU_TOP_BAY_H              = 260;
DU_BOT_BAY_L              = 1440;
DU_BOT_BAY_W              = 520;
DU_BOT_BAY_H              = 240;
DU_CORE_D                 = 480;

// Derived / companion Daughter-U dimensions (mm)
DU_DRAFT                  = 680;
DU_WALL_OUTER             = 32;
DU_WALL_INNER             = 26;
DU_VBILGE                 = 0.34;
DU_VSHEER                 = 0.72;
DU_TOP_BAY_START_X        = -650;
DU_TOP_BAY_END_X          = 850;
DU_TOP_BAY_CTR_X          = 100;
DU_BOT_BAY_START_X        = -670;
DU_BOT_BAY_END_X          = 770;
DU_BOT_BAY_CTR_X          = 50;
DU_STOWED_H               = 1280;   // On ISO roller skids (fitCheck.ts)
DU_ACTIVE_VOL_M3          = 1.05;

// ---------- 4. Daughter-C 4P SCUBA Wet-Sub (5.75m x 2.16m x 1.72m) ----------
DC_L                      = 5750;
DC_B                      = 2160;
DC_H                      = 1720;
DC_CABIN_L                = 3100;
DC_FLOOR_HATCH_L          = 720;
DC_FLOOR_HATCH_W          = 620;
DC_BOT_BAY_L              = 1180;
DC_BOT_BAY_W              = 720;
DC_BOT_BAY_H              = 420;
DC_SCUBA_D                = 184;
DC_SCUBA_H                = 660;

// Derived / companion Daughter-C dimensions (mm)
DC_DRAFT                  = 920;
DC_WALL_OUTER             = 36;
DC_WALL_INNER             = 28;
DC_VBILGE                 = 0.30;
DC_VSHEER                 = 0.74;
DC_CABIN_START_X          = -1850;
DC_CABIN_END_X            = 1250;
DC_CABIN_W                = 1380;
DC_CABIN_H                = 1220;
DC_CABIN_FLOOR_Z          = 500;
DC_FRONT_SEAT_X           = 420;
DC_FRONT_TANK_X           = 40;
DC_AFT_SEAT_X             = -1060;
DC_AFT_TANK_X             = -1460;
DC_SEAT_Y                 = 340;
DC_FLOOR_HATCH_START_X    = -820;
DC_FLOOR_HATCH_END_X      = -100;
DC_BOT_BAY_CTR_X          = -460;
DC_GEAR_BAY_CTR_X         = 1600;
DC_GEAR_BAY_L             = 520;
DC_GEAR_BAY_W             = 540;
DC_STOWED_H               = 1780;   // On ISO roller skids (fitCheck.ts)
DC_ACTIVE_VOL_M3          = 1.95;

// ---------- 5. ISO 668 Containers & ISO 1161 Corner Castings ----------
ISO20_L                   = 6058;
ISO20_W                   = 2438;
ISO20_H                   = 2591;
ISO20_INT_L               = 5898;
ISO20_INT_W               = 2352;
ISO20_INT_H               = 2393;
ISO20_DOOR_W              = 2340;
ISO20_DOOR_H              = 2280;

ISO40_L                   = 12192;
ISO40_W                   = 2438;
ISO40_H                   = 2591;
ISO40_INT_L               = 12032;
ISO40_INT_W               = 2352;
ISO40_INT_H               = 2393;

ISO_CORNER_L              = 178;    // ISO 1161 standard corner casting (mm)
ISO_CORNER_W              = 162;
ISO_CORNER_H              = 118;

// ---------- 6. COTS Rim Drive Propulsion & ec3 Battery Brick ----------
POD75_OD                  = 470;
POD75_L                   = 315;
POD75_FLANGE_PCD          = 520;

POD50_OD                  = 341;
POD50_L                   = 240;
POD50_FLANGE_PCD          = 385;

// Standardized 0.10 m^3 interdigitated ec^3 Battery Brick (0.5 x 0.4 x 0.5 m)
EC3_BRICK_L               = 500;
EC3_BRICK_W               = 400;
EC3_BRICK_H               = 500;
EC3_SHELL_T               = 40;     // Outer LC^3 marine concrete armor thickness
EC3_DIELECTRIC_T          = 10;     // Polyurea/epoxy dielectric encapsulation
EC3_TENDON_D              = 48;     // 2x BFRP segmental post-tensioning tendon ducts
EC3_KEY_NECK              = 50;     // Dovetail shear-key neck width (10.0 mm at 1:5)
EC3_KEY_TIP               = 70;     // Dovetail shear-key tip width (14.0 mm at 1:5)
EC3_KEY_DEPTH             = 35;     // Dovetail shear-key protrusion (7.0 mm at 1:5)

// ---------- 7. Giga-Yard v2 & Seabed Factory ----------
GIGAYARD_LOCK_L           = 56000;
GIGAYARD_LOCK_W           = 26800;
GIGAYARD_LOCK_D           = 11500;
FLYGT_COL_D               = 1200;

GIGAYARD_TOTAL_L          = 290000;
GIGAYARD_TOTAL_W          = 110000;
GIGAYARD_ST1_X            = -98000;
GIGAYARD_ST2_X            = -34000;
GIGAYARD_ST3_X            = 30000;
GIGAYARD_ST4_X            = 102000;

FACTORY_L                 = 78000;
FACTORY_B                 = 40000;
FACTORY_H                 = 28000;
FACTORY_BASIN_L           = 58000;
FACTORY_BASIN_W           = 28400;
FACTORY_SKID_Z            = 2880;
FACTORY_GANTRY_RAIL_Z     = 23000;

// ---------- 8. Printable & Hardware-Skill-Codesign Constants (mm) ----------
PRINT_BED_MAX             = 220;
PRINT_SLIP                = 0.25;
PRINT_M3_CLEAR_D          = 3.4;
PRINT_M3_PILOT_D          = 2.85;
PRINT_M3_CBORE_D          = 6.2;
PRINT_M3_CBORE_H          = 3.2;
PRINT_MIN_LIGAMENT        = 2.2;
PRINT_ENGRAVE_D           = 0.6;
DRIVER_ACCESS_D           = 8.0;
DRIVER_ACCESS_L           = 55.0;
SNAP_TOOTH_H              = 0.8;

SCALE_DU_PRINT            = 1 / 20;
SCALE_DU_RC               = 1 / 12;
SCALE_DC_PRINT            = 1 / 20;
SCALE_MOTHER_PRINT        = 1 / 50;
SCALE_TURTLE_PRINT        = 1 / 100;
SCALE_EC3_PRINT           = 1 / 5;

// Calibration test coupon envelope (mm)
COUPON_L                  = 74.0;
COUPON_W                  = 46.0;
COUPON_H                  = 10.0;

// ---------- 9. 1:12 Tank Demonstrator Actuator & Thruster Pockets (mm) ----------
// MG90S / SG92R 9g micro-servo envelope (covers both MG90S 22.8x12.2 & SG92R 22.4x12.5)
SERVO_MG90S_L             = 22.8;
SERVO_MG90S_W             = 12.5;
SERVO_MG90S_H             = 22.5;
SERVO_MG90S_FLANGE_L      = 32.5;
SERVO_MG90S_FLANGE_T      = 2.5;
SERVO_MG90S_FLANGE_Z      = 16.0;
SERVO_MG90S_EAR_PITCH     = 27.5;
SERVO_MG90S_WIRE_NOTCH_W  = 5.0;
SERVO_MG90S_WIRE_NOTCH_H  = 4.0;

// Keyed standard single-arm micro-servo horn recess
SERVO_HORN_HUB_D          = 7.4;
SERVO_HORN_ARM_L          = 19.5;
SERVO_HORN_TIP_W          = 4.2;
SERVO_HORN_T              = 2.2;
SERVO_HORN_SCREW_D        = 2.4;

// BlueRobotics T200 thruster mounting bracket & nozzle reference
T200_SHROUD_OD            = 100.0;
T200_L                    = 113.0;
T200_MOUNT_PITCH          = 19.0;   // 4x M3 square bracket hole pattern (19 x 19 mm)
T200_FOOT_W               = 26.0;
T200_FOOT_L               = 33.0;

// Drop-in alternative: 2212 1000KV waterproof brushless motor
MOTOR2212_OD              = 27.8;
MOTOR2212_L               = 30.0;
MOTOR2212_PCD_A           = 16.0;   // 2x M3 at 16 mm PCD
MOTOR2212_PCD_B           = 19.0;   // 2x M3 at 19 mm PCD (orthogonal)
MOTOR2212_SHAFT_CLEAR_D   = 8.0;    // Rear circlip/shaft clearance bore

// Shared 1:12 Daughter-U transom thruster swap cradle & cartridge interface
RC_CRADLE_FLANGE_L        = 48.0;
RC_CRADLE_FLANGE_W        = 44.0;
RC_CRADLE_FLANGE_T        = 4.6;
RC_CRADLE_MOUNT_X         = 36.0;   // 4x M3x12 hull-mount pattern (+/-18.0, +/-14.5)
RC_CRADLE_MOUNT_Y         = 29.0;
RC_CARTRIDGE_D            = 18.0;   // Keyed transom cartridge alignment spigot / socket
RC_CARTRIDGE_KEY_W        = 4.0;
RC_CARTRIDGE_KEY_D        = 1.5;

// ---------- 10. Color Palette Constants ----------
COL_CONCRETE              = [0.64, 0.66, 0.68];
COL_CATHODE               = [0.11, 0.13, 0.16];
COL_ANODE                 = [0.15, 0.17, 0.22];
COL_ELECTROLYTE           = [0.02, 0.71, 0.83];
COL_SHEAR_WEB             = [0.76, 0.78, 0.79];
COL_COPPER                = [0.82, 0.46, 0.24];
COL_TITANIUM              = [0.70, 0.73, 0.77];
COL_RIM_BLUE              = [0.09, 0.42, 0.76];
COL_ORANGE_CLIP           = [0.95, 0.42, 0.08];
COL_PRINT_SHELL           = [0.82, 0.84, 0.86];
COL_ZINC                  = [0.78, 0.82, 0.85];
COL_GLASS                 = [0.45, 0.74, 0.86, 0.42];
COL_SCUBA_YELLOW          = [0.95, 0.78, 0.12];
COL_DIELECTRIC            = [0.18, 0.24, 0.29];
COL_GASKET                = [0.12, 0.13, 0.14];

// ---------- 11. Compile-Time Fleet, ISO & Printability Assertions ----------
// Evaluated at parse time whenever params.scad is included.
_ASSERT_FLEET_TURTLE_MOTHER =
    assert(TURTLE_WELL_L - MOTHER_L >= 20000,
           str("Turtle well length margin too small: ", TURTLE_WELL_L - MOTHER_L))
    assert(TURTLE_WELL_W - MOTHER_B >= 500,
           str("Turtle well width margin too small: ", TURTLE_WELL_W - MOTHER_B))
    assert(TURTLE_BRIDGE_BEAM_BOT_Z - TURTLE_MOTHER_SKID_Z - MOTHER_H >= 500,
           str("Turtle overhead clearance for Mother too small: ",
               TURTLE_BRIDGE_BEAM_BOT_Z - TURTLE_MOTHER_SKID_Z - MOTHER_H))
    true;

_ASSERT_FLEET_TURTLE_ISO =
    assert(TURTLE_CARGO_WELL_L >= ISO40_L * 2 + 360,
           str("Turtle cargo well cannot hold 2x 40-ft ISO end-to-end"))
    assert(TURTLE_CARGO_WELL_W >= ISO40_W * 2 + 320,
           str("Turtle cargo well cannot hold 2x 40-ft ISO side-by-side"))
    true;

_ASSERT_FLEET_MOTHER_DAUGHTERS =
    assert(MOTHER_VENTRAL_L - DU_L >= 500 && MOTHER_VENTRAL_W - DU_B >= 500 &&
           MOTHER_VENTRAL_H - DU_H >= 100,
           "Daughter-U exceeds Mother ventral moonpool clearances")
    assert(MOTHER_HANGAR_L - DC_L >= 600 && MOTHER_HANGAR_W - DC_B >= 800 &&
           MOTHER_HANGAR_H - DC_H >= 350,
           "Daughter-C exceeds Mother internal hangar clearances")
    true;

_ASSERT_GIGAYARD_LOCK =
    assert(GIGAYARD_LOCK_L - TURTLE_L >= 6000 && GIGAYARD_LOCK_W - TURTLE_B >= 2000 &&
           GIGAYARD_LOCK_D >= TURTLE_DRAFT + 3000,
           "Giga-Yard Station 4 lock clearance violation against Turtle")
    true;

_ASSERT_ISO668_FIT =
    assert(ISO20_INT_L - DU_L >= 100 && ISO20_DOOR_W - DU_B >= 100 &&
           ISO20_DOOR_H - DU_STOWED_H >= 100,
           "Daughter-U fails 20-ft ISO 668 fit check")
    assert(ISO40_INT_L - (DU_L * 2 + 200) >= 200,
           "2x Daughter-U tandem fails 40-ft ISO 668 fit check")
    assert(ISO20_INT_L - DC_L >= 80 && ISO20_DOOR_W - DC_B >= 100 &&
           ISO20_DOOR_H - DC_STOWED_H >= 200,
           "Daughter-C fails 20-ft ISO 668 fit check")
    assert(ISO40_INT_L - (DC_L * 2 + 200) >= 200,
           "2x Daughter-C tandem fails 40-ft ISO 668 fit check")
    true;

_ASSERT_EC3_VOLUME =
    assert(abs((EC3_BRICK_L * EC3_BRICK_W * EC3_BRICK_H) / 1e9 - 0.10) < 1e-6,
           "ec3 brick volume must equal exactly 0.10 m^3")
    true;

_ASSERT_PRINT_CODESIGN =
    assert(PRINT_MIN_LIGAMENT >= 2.0,
           str("Minimum hole ligament must be >= 2.0 mm, got ", PRINT_MIN_LIGAMENT))
    assert(COUPON_L <= PRINT_BED_MAX && COUPON_W <= PRINT_BED_MAX && COUPON_H <= PRINT_BED_MAX,
           "Calibration coupon exceeds 220 mm print bed")
    assert(RC_CRADLE_FLANGE_L <= PRINT_BED_MAX && RC_CRADLE_FLANGE_W <= PRINT_BED_MAX,
           "RC thruster swap cradle exceeds 220 mm print bed")
    assert(EC3_BRICK_L * SCALE_EC3_PRINT <= PRINT_BED_MAX &&
           EC3_BRICK_W * SCALE_EC3_PRINT <= PRINT_BED_MAX &&
           EC3_BRICK_H * SCALE_EC3_PRINT <= PRINT_BED_MAX,
           "1:5 ec3 brick exceeds 220 mm print bed")
    // Modular multi-segment hull plates fit standard 220x220 mm beds
    assert(DU_L * SCALE_DU_PRINT / 2 <= PRINT_BED_MAX && DU_B * SCALE_DU_PRINT <= PRINT_BED_MAX,
           "1:20 Daughter-U split hull exceeds 220 mm bed")
    assert(DU_L * SCALE_DU_RC / 2 <= PRINT_BED_MAX && DU_B * SCALE_DU_RC <= PRINT_BED_MAX,
           "1:12 Daughter-U RC split hull exceeds 220 mm bed")
    assert(DC_L * SCALE_DC_PRINT / 2 <= PRINT_BED_MAX && DC_B * SCALE_DC_PRINT <= PRINT_BED_MAX,
           "1:20 Daughter-C split hull exceeds 220 mm bed")
    assert(MOTHER_L * SCALE_MOTHER_PRINT / 2 <= PRINT_BED_MAX &&
           MOTHER_B * SCALE_MOTHER_PRINT <= PRINT_BED_MAX,
           "1:50 Mother split hull exceeds 220 mm bed")
    assert(TURTLE_L * SCALE_TURTLE_PRINT / 3 <= PRINT_BED_MAX &&
           TURTLE_B * SCALE_TURTLE_PRINT / 2 <= PRINT_BED_MAX,
           "1:100 Turtle modular ring segment exceeds 220 mm bed")
    true;

// Callable summary assertion helper for downstream assemblies
module assert_f2f_params() {
    assert(_ASSERT_FLEET_TURTLE_MOTHER && _ASSERT_FLEET_TURTLE_ISO &&
           _ASSERT_FLEET_MOTHER_DAUGHTERS && _ASSERT_GIGAYARD_LOCK &&
           _ASSERT_ISO668_FIT && _ASSERT_EC3_VOLUME && _ASSERT_PRINT_CODESIGN,
           "F2F parameter assertion failure");
}
