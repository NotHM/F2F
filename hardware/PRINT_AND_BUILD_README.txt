================================================================================
F2F 1:12 DAUGHTER-U BENCHTOP / TANK DEMONSTRATOR — PRINT & BUILD README
================================================================================
Start-Here Hobbyist Guide (hardware-skill-codesign §6 + Rule 7 Honest Status)
Vessel Scale : 1:12 Daughter-U (400.0 x 145.8 x 98.3 mm, split flat-bed shells)
Companion Files:
  - hardware/parts_manifest.json               (Gate-0 electrical contract, BOM & swap map)
  - hardware/electrical/power_bus_stall.cir    (Ngspice 15ms stall + ESC step netlist)
  - hardware/electrical/erc_check.py           (Typed-Python ERC + analytical droop checker)
  - hardware/software/daughter_u_controller.py (Safe controller + --dry-run verification)

[HONEST STATUS NOTICE]
  - Digital ERC, analytical cable-droop math, ngspice-47 transient simulation
    (power_bus_stall.cir; automatic typed_python_erc_analytical fallback when
    ngspice is absent), and controller --dry-run tests are VERIFIED digitally.
  - Physical build & wet-tank verification is NOT complete until YOU pass every
    stop-gate 0a through 0f below on your own printed parts and hardware!

--------------------------------------------------------------------------------
1. PRINTER-AGNOSTIC SLICING SETTINGS (WORKS ON ANY >= 220x220 mm FDM PRINTER)
--------------------------------------------------------------------------------
Never lock slicing to a single printer brand — apply these exact parameters in
your slicer of choice (PrusaSlicer, OrcaSlicer, Cura, Bambu Studio, etc.):

  * Minimum Bed Size : >= 220 x 220 mm (Z >= 150 mm)
  * Nozzle Diameter  : 0.4 mm
  * Layer Height     : 0.20 mm
  * Wall Perimeters  : 3 walls (1.2 mm solid shell around >= 2.2 mm M3 ligaments)
  * Top / Bottom     : 4-5 layers (0.8-1.0 mm)
  * Infill           : 20% Gyroid (isotropic strength + predictable buoyancy mass)
  * Supports         : OFF (every STL sits flat at Z=0, <= 3.5% >45 deg overhang)
  * Bed-Face Text    : 0.6 mm ENGRAVED (never raised — print directly on smooth
                       or textured PEI without rafts)
  * Filament Material: PETG recommended for water-tank splash & warm servos
                       (PLA+ is acceptable for dry benchtop demonstrations)

IKEA High-Contrast Filament Color Key:
  * LIGHT GRAY       : Main hull shells & structural bulkheads (makes screw holes,
                       recesses, and alignments pop clearly in photos!)
  * BRIGHT ORANGE    : Snap keeper clips, <8g MCU trays, <11g thruster swap pods,
                       servo cradles, and UBEC clip (signals "modular / removable")

--------------------------------------------------------------------------------
2. FASTENER & HARDWARE SIMPLICITY KEY (HAVE VS BUY)
--------------------------------------------------------------------------------
  * ONE structural screw size ONLY: M3 x 12 mm SHCS (316 stainless steel, 16 used)
      - Clearance holes = 3.40 mm | Direct-thread pilot holes = 2.85 mm
      - Minimum wall ligament around every M3 hole >= 2.20 mm
      - Straight-in screwdriver clearance = Ø8 x 55 mm (use a 2.5 mm hex driver)
  * REUSE bundled MG90S center horn screws (4x) inside keyed horn recess pockets
      - ZERO extra M2 screw packs to buy
      - ZERO M2 servo ear screws (servos drop into cradles + orange snap keepers)
      - ZERO glue, ZERO heat-set brass inserts, ZERO custom soldered PCBs

Assembly Arrow Color Key (matches IKEA manual & CAD overlays):
  * BLUE       = M3 x 12 mm SHCS structural screw
  * GOLD/PINK  = Bundled MG90S center horn screw
  * GREEN      = Press-to-snap orange keeper clip (listen for crisp click)

--------------------------------------------------------------------------------
3. MANDATORY FAIL-EARLY CHECKLIST (STOP-GATES 0a - 0f)
--------------------------------------------------------------------------------
Catch problems at the cheapest possible step. Do NOT skip a gate!

[GATE 0a] Print 15-Minute test_coupon.stl & Caliper Dry-Fit (BEFORE full plates!)
  1. Slice & print `test_coupon.stl` (~8 g, ~15 min, 74 x 46 x 10 mm, supports OFF,
     bed engraving reads `F2F-C1` and `S025`).
  2. Dry-fit your real parts into the coupon:
       - M3x12 screw slides freely through 3.4 mm hole and threads cleanly into
         2.85 mm pilot hole.
       - 1x MG90S/SG92R body slides snugly into the servo pocket.
       - 1x single-arm servo horn drops flush into the keyed horn recess.
       - Orange snap-catch rib clicks positively into the receiver slot.
       - ec3 brick dovetail interlock slides smoothly without forcing.
  3. Measure any tight or sloppy pocket with digital calipers. Adjust ONLY the
     single `PRINT_SLIP` constant (default 0.25 mm) in `scad/params.scad` and
     reprint the 15-minute coupon until dry-fit is crisp.
  STOP-GATE: Do NOT print full hull plates until `test_coupon.stl` dry-fits!

[GATE 0b] Pre-Power Actuator Sticker, Wiring & PSU Photo Check
  1. Place all 4x micro-servos, PCA9685 board, XIAO ESP32-S3 (or Pico 2 W),
     5V/5A UBEC, 1N5819 Schottky diode, thruster ESC, and 4S LiFePO4 pack on a
     well-lit desk and take ONE clear photo showing EVERY voltage sticker/label.
  2. Verify ALL FOUR servos are rated 4.8-6.0 V (MG90S / SG92R / MG90D).
     *** HARD STOP if ANY lookalike 12V micro-servo is present! ***
     Never mix 5V and 12V actuators on the same bus.
  3. Verify the THREE critical electrical wiring rules before connecting power:
       (a) PCA9685 `VCC` pin MUST connect ONLY to `3V3` (NEVER 5V!) so onboard
           10 kOhm I2C pull-ups never over-voltage 3.3V MCU SDA/SCL pins.
       (b) PCA9685 `V+` terminal block connects ONLY to external `5V / 5A UBEC`
           with a 1000 uF 16V low-ESR bulk capacitor across V+ / GND.
       (c) Use SHORT THICK power leads (14 AWG XT60 main, 18 AWG UBEC <= 0.22 ohm).
           NEVER use skinny 26-28 AWG USB/bench jumper cords (~0.60 ohm):
           erc_check.py proves a 0.60 ohm cord collapses the 3.3V MCU rail below
           3.00 V brownout during a 15 ms simultaneous stall even with 1000 uF!
       (d) Verify 1N5819 Schottky diode orientation: silver cathode band faces
           XIAO ESP32-S3 `5V VIN`, anode faces `5V UBEC` output.

[GATE 0c] Post-Print #1..#N Flat-Lay Photo Check
  1. Remove all prints from the bed, clear any wisps or elephant's-foot edge
     around screw holes, and arrange EVERY part flat on a bright desk in one
     overhead photo (`#1..#N`).
  2. Confirm:
       - All light-gray shells and bright-orange clips/adapters accounted for.
       - Engraved bed-face part IDs (`MCU-XIAO`, `SRV-BAY`, `POD-T200`, etc.)
         are sharp and unobstructed.
       - Every M3 hole has intact >= 2.2 mm wall ligaments (no delaminated walls).

[GATE 0d] Multimeter Continuity, Polarity & USB-C Unplug Check (BEFORE energizing!)
  *** MANDATORY USB-C RULE: UNPLUG YOUR LAPTOP USB-C CABLE BEFORE CONNECTING ***
  *** THE 4S LiFePO4 BATTERY OR EXTERNAL 5V UBEC!                             ***
  1. Battery DISCONNECTED, multimeter in Continuity / Ohms mode:
       - Probe `12.8V+` to `GND`: MUST be open / high-Z (NO dead short!).
       - Probe `5V_UBEC` to `GND`: MUST be open / high-Z (capacitor chirp OK,
         then rising resistance; NO continuous beep!).
       - Probe `3V3` to `GND`: MUST be open / high-Z.
  2. Unplug all 4 servos; connect 4S LiFePO4 battery (through 15A inline fuse);
     switch multimeter to DC Volts (20V range):
       - Main bus at ESC input     : 12.0 - 14.6 V (+ on red, - on black!)
       - UBEC / PCA9685 `V+` block : 4.95 - 5.10 V (verify polarity!)
       - XIAO `5V VIN` (post-1N5819): 4.55 - 4.75 V
       - PCA9685 `VCC`, `SDA`, `SCL`: 3.25 - 3.35 V (HARD STOP if > 3.6 V!)
  STOP-GATE: Do NOT plug in servos or thruster until every reading is in spec!

[GATE 0e] Pre-Bolt Bench Flash & 90-Degree Servo Centering (BEFORE bolting horns!)
  1. Disconnect 4S LiFePO4 battery FIRST.
  2. Plug USB-C into XIAO ESP32-S3, flash controller, and run host validation:
       python3 hardware/electrical/erc_check.py
       python3 hardware/software/daughter_u_controller.py --dry-run
     Confirm BOTH exit 0 with zero violations.
  3. Unplug USB-C. Connect 4S LiFePO4 battery.
  4. Plug in servos ONE AT A TIME (`CH0` dorsal -> `CH1` ventral -> `CH2` port
     X-stern -> `CH3` stbd X-stern) and command 90-degree neutral center.
  5. ONLY AFTER every spline is centered at 90 degrees, press each servo horn
     into its keyed orange coupler recess and fasten with the bundled center
     horn screw. If a control surface sits crooked, pull the horn off and
     re-index it by one spline tooth — never force it past its mechanical stop!

[GATE 0f] In-Air First Boot, Interlock Check & 5-Minute Thermal Soak (< 55 C)
  1. Place Daughter-U on an elevated stand SUSPENDED IN THE AIR with the stern
     propeller and dorsal/ventral bay doors 100% clear of fingers and tabletop.
  2. Power on 4S LiFePO4 battery:
       - Verify staggered torque-on boot (servos wake one-by-one 150 ms apart).
       - Run slow ROM sweep:
           * Dorsal Bay Door    :  0 .. +82 deg (smooth, zero hull scrape)
           * Ventral Drop Bay   :  0 .. +78 deg (smooth, zero hull scrape)
           * X-Stern Dive Planes: -30 .. +30 deg (symmetric, zero bind)
       - Test kinematic anti-collision interlock: open Ventral Drop Bay and
         command > 25% throttle -> controller MUST cap/refuse thruster <= 25%!
       - Listen closely for servo buzz or gear scraping (indicates binding —
         power down immediately and re-index the tight horn!).
  3. Run a 5-minute gentle benchtop cycling test while monitoring:
       - Battery voltage `Vin >= 11.2 V` (LVC abort threshold)
       - Total bus current `Isum <= 10.5 A` (over-current abort threshold)
       - Servo, UBEC & ESC case temperature `< 55 C` (IR thermometer or safe
         touch check — abort immediately if >= 55 C!).
  4. Only after Gate 0f passes cleanly, seal electronics hatches and proceed to
     shallow freshwater tank testing (capped <= 50% throttle / <= 8.0 A).

--------------------------------------------------------------------------------
4. PLASTIC-THREAD SNUG-STOP RULE (PROTECT PRINTED PILOT HOLES)
--------------------------------------------------------------------------------
  * Always start M3x12 SHCS screws by hand using a manual 2.5 mm hex driver —
    NEVER use a power drill or electric impact driver on 3D-printed threads!
  * Keep the driver straight along the screw axis (every hole has Ø8x55 mm clear
    access) and turn slowly until the screw head JUST seats snug against the
    printed boss.
  * STOP IMMEDIATELY AT SNUG! An extra quarter-turn strips PETG/PLA threads.
  * If a pilot hole ever strips or a clip cracks, do NOT scrap the main hull —
    reprint ONLY the small < 15 g modular adapter part from Section 5 below!

--------------------------------------------------------------------------------
5. MODULAR < 15g SINGLE-PART REPRINT & SWAP GUIDE
--------------------------------------------------------------------------------
Every actuator pocket, PCB tray, thruster mount, and keeper clip is isolated as
an independently reprintable orange part under 15 g (7-22 min print time):

  Part File (parts/)                Mass    Time    Engraved  Swaps / Repairs
  ------------------------------------------------------------------------------
  test_coupon.stl                   8.0 g   15 min  F2F-C1    Gate-0a slip gauge
  mcu_tray_xiao.stl                 6.2 g   14 min  MCU-XIAO  XIAO ESP32-S3 / C3
  mcu_tray_pico2w.stl               7.4 g   16 min  MCU-PICO  RPi Pico 2 W swap
  pca9685_carrier.stl               7.8 g   16 min  PWM-9685  PCA9685 PWM board
  servo_cradle_bay.stl              5.6 g   12 min  SRV-BAY   Bay MG90S/SG92R/D
  servo_cradle_stern.stl            6.1 g   13 min  SRV-XST   Stern dive servos
  keyed_horn_coupler.stl            2.8 g    7 min  HRN-9G    Horn spline pocket
  rc_thruster_swap_cradle_t200.stl 10.4 g   22 min  POD-T200  BlueRobotics T200
  rc_thruster_swap_cradle_2212.stl  9.8 g   20 min  POD-2212  2212 1000KV BLDC
  ubec_fuse_clip.stl                4.9 g   11 min  PWR-5V    5V UBEC + 1N5819
  bay_hatch_keeper_clip.stl         3.2 g    8 min  CLP-SNAP  Snap catch / strap
  ------------------------------------------------------------------------------
  All MCU trays < 8 g | All thruster swap pods < 11 g | All adapters < 15 g.

================================================================================
END OF PRINT & BUILD README
================================================================================
