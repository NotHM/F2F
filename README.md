# F2F — 3DCP Naval CAD Workbench

![F2F Fleet Cutaway](public/scad/renders/01_fleet_hero.png)

Interactive 3D Concrete Printing (3DCP) naval CAD engineering workbench and parametric OpenSCAD hardware co-design pack for the **Turtle, Mother & Daughter** fleet and its fabrication yards, built with React, TypeScript, Tailwind CSS, Three.js, and OpenSCAD (Manifold).

**Live Demo:** https://nothm.github.io/F2F/

## Fleet & Facilities

| Asset | Dimensions / Role |
| --- | --- |
| **Coastal 4-Station Giga-Yard (v2)** | 290 m × 110 m 4-station precast & 3DCP coastal production line |
| **Subsea Factory (v1)** | Stationary underwater seabed vault (`-36 m`) with dewatering drain & 5-stage print/test/launch/reprint cycle |
| **Turtle** | 48 m grand mothership carrying up to 8× 40-ft stacked ISO containers, flight deck, elevated 8-crew habitation, and twin flow-through well-decks for 2× Mother SWATH vessels |
| **Mother** | SWATH carrier housing 1× Daughter-U in a ventral moonpool and 1× Daughter-C in an internal upper hangar |
| **Daughter-U** | Unmanned submersible sized for 20-ft (1×) and 40-ft (2× tandem) ISO 668 shipping containers |
| **Daughter-C (4P SCUBA)** | Manned 4-person SCUBA submersible sized for 20-ft (1×) and 40-ft (2× tandem) ISO 668 shipping containers |

## Features

- **Real-Time 3D CAD Viewport** — Procedural Three.js vessel and facility assemblies with layer-by-layer 3DCP print progression, cutaway plane, X-ray, wireframe, dimension callouts, force vectors, and ion-flow overlays.
- **Precision OpenSCAD STL Mode & Co-Design Inspector** — Switch between live animated procedural assemblies and manifold-verified binary STLs (`Turtle`, `Mother`, `Daughter-U`, `Daughter-C`, `Giga-Yard`, `ec³ Brick`, `POD 75`, and `Test Coupon`), browse the 10-render verification gallery and 2-sheet IKEA assembly manual, inspect Gate-0 COTS swap tables, and download the complete build pack.
- **Part Inspector & Isolation** — Select, focus, isolate, and toggle individual hull, structural battery, rim-drive pod / turbopump, habitation, and cargo assemblies.
- **Kinematic Bay Actuators & Safety Interlocks** — Animate sea gates, gantry stowing, moonpool doors, hangar hatches, stern ramps, container stacks, and thruster throttle with automated anti-collision interlocks.
- **Hydrostatic Dive Tank Simulation** — Interactive ballast control, dive presets, reserve buoyancy, and metacentric stability (`GM_T`) telemetry.
- **Structural Concrete Battery Models** — Compare peer-reviewed chemistries (`ec³ NaCl`, `ec³ Organic`, `Ni-Fe Cement`, and `CF-LFP 2024`) across hull volumes and charge/discharge states.
- **Manufacturing Specs, Economics & Hydro/Aero Modal** — Compare v1 Subsea Vault vs. v2 Coastal Giga-Yard unit cost and takt times, inspect ITTC-1957 drag/range curves, browse COTS hardware & literature citations, and export full JSON specification dossiers.
- **Automated Engineering Verification** — Built-in fit checks (11 ISO 668 & inter-vessel envelope checks), geometric anti-collision audits (12 checks), mass-balance/hydrostatic invariants, and strict SCAD-to-TypeScript parity checks.

## OpenSCAD Render Gallery

| Turtle Cutaway | Mother SWATH Cutaway | Daughter-U Cutaway |
| :---: | :---: | :---: |
| ![Turtle Cutaway](public/scad/renders/02_turtle_cutaway.png) | ![Mother SWATH Cutaway](public/scad/renders/03_mother_swath_cutaway.png) | ![Daughter-U Cutaway](public/scad/renders/04_daughter_u_cutaway.png) |

| Daughter-C SCUBA Cutaway | `ec³` Structural Battery Brick | Rim Drive POD 75.0 Detail |
| :---: | :---: | :---: |
| ![Daughter-C SCUBA Cutaway](public/scad/renders/05_daughter_c_scuba_cutaway.png) | ![ec3 Structural Battery Brick](public/scad/renders/06_ec3_battery_brick_cutaway.png) | ![Rim Drive POD 75 Detail](public/scad/renders/07_rim_drive_pod75_detail.png) |

| Giga-Yard Station 1 & 4 Lock | Flat-Bed Z=0 Print Plates | Gate-0a Test Coupon (`F2F-C1`) |
| :---: | :---: | :---: |
| ![Giga-Yard Station 4 Lock](public/scad/renders/08_gigayard_station4_lock.png) | ![Print Plates Overview](public/scad/renders/09_print_plates_overview.png) | ![Test Coupon Closeup](public/scad/renders/10_test_coupon_closeup.png) |

### 2-Sheet Visual Assembly Manual (IKEA-Style)

| Sheet 1/2 — Prep, Gate-0a Coupon & Hull Assembly | Sheet 2/2 — Actuators, Wiring & Safe First Boot |
| :---: | :---: |
| ![IKEA Sheet 1](public/scad/manuals/ikea_sheet_1_prep_and_hull.png) | ![IKEA Sheet 2](public/scad/manuals/ikea_sheet_2_actuators_and_test.png) |

## `/hardware-skill-codesign` Verification Scorecard

| Verification Gate | Result | Verified Metrics |
| --- | --- | --- |
| **OpenSCAD Manifold Build** (`scad/build.sh`) | **28/28 PASS** | 28/28 binary STLs positive signed volume + `f2f_fleet_hero.3mf` (1.22 MB, 93,926 facets) + 10/10 1400×1050 ClearSky renders |
| **Printable Z=0 Parts** (`scad/exports/print/`) | **14/14 PASS** | Watertight, `is_volume`, `n_solids = 1`, `z_min = 0.00 mm`, `<= 220 mm` bed, bed contact `>= 159.7 mm²`, overhang **`0.17%–2.54%`** (`0.166%–2.535%`, gate `<= 3.5%`, supports OFF) |
| **M3 Hole-Wall Ligaments** (`>= 2.0 mm`) | **30/30 PASS** | All 30 bores `8/8` inside solid (`test_coupon`, `cradle_t200`, `cradle_2212`, `rim_drive_pod75`, `du_hull_fore`, `du_hull_aft`) |
| **Screwdriver Access Sweeps** (`Ø8×55 mm`) | **30/30 PASS** | Straight-in clearance sweep **`0.0000 mm³`** overlap across all 30 fastener locations |
| **Dual-Frame ROM & Pairwise Sweeps** | **7/7 PASS** | `du_dorsal` `[0,41,82°]`, `du_ventral` `[0,39,78°]`, `du_dive_plane` `[-30,0,30°]`, `dc_floor_hatch` `[0,40,81°]` + 3 pairwise sweeps: all **`0.0000 mm³`** (gate `<= 0.05 mm³`) |
| **Electrical ERC & Stall Droop** (`erc_check.py`) | **9/9 PASS** | `ngspice-47` (`verification_tier: ngspice_verified`, 0 violations; `0.22 Ω` → `V5 = 4.090 V / V3V3 = 3.300 V`, `0.60 Ω` → brownout `2.341 V`) |
| **Safe Controller Dry-Run** (`--dry-run`) | **7/7 PASS** | Staggered boot, 12V mixed-bus refusal, ROM clamps, `ILK-01`/`ILK-02`, thermal/LVC/overcurrent aborts, neutral teardown |
| **SCAD–TypeScript Parity** (`REQUIRE_SCAD_AUDIT=1`) | **5/5 PASS** | `src/cad/scadParity.test.ts` 5/5 green (17/17 total with `fitCheck.test.ts`); `public/scad/` web bundle `8.81 MB` (`< 15.0 MB` budget) |

> **Honest Verification Status (Rule 7):**
> - **CSG / Manifold3D / Ngspice-Verified:** All parametric OpenSCAD solids, Z=0 printability gates, M3 ligaments, screwdriver access sweeps, dual-frame ROM sweeps, `ngspice-47` transient power-bus droop, controller dry-run interlocks, and TypeScript spec parity checks are digitally verified (`all_gates_passed: true`).
> - **Physically Verified (Pending Print):** `physically_verified: false`. Physical benchtop and wet-tank validation remains pending until Gate-0a (`test_coupon.stl` dry-fit), Gate-0b (wiring/PSU check), and subsequent hardware stop-gates pass on printed parts and real hardware (see [`hardware/PRINT_AND_BUILD_README.txt`](hardware/PRINT_AND_BUILD_README.txt)).

## Getting Started

**Prerequisites:** [Bun](https://bun.sh/) (or Node.js 22+)

```bash
# Install dependencies
bun install

# Start the development server (http://localhost:3000)
bun run dev
```

## Scripts

### Web Workbench & CI Verification

```bash
bun run dev      # Start Vite dev server on port 3000
bun run build    # Build production static bundle to dist/
bun run preview  # Preview the production build locally
bun run lint     # TypeScript typecheck (tsc --noEmit)
bun run test     # Run fitCheck.test.ts + scadParity.test.ts with REQUIRE_SCAD_AUDIT=1 (17/17)
bun run verify   # Print full fleet fit, collision, BOM, vault & hydro audit report
```

### OpenSCAD & Hardware Co-Design Toolchain

```bash
# Rebuild all 28 STLs, f2f_fleet_hero.3mf, 10 renders & public/scad/ web bundle (requires OpenSCAD w/ Manifold)
./scad/build.sh

# Run strict Manifold3D / Trimesh printability, ligament, screwdriver & dual-frame ROM audit
uv run --with trimesh --with manifold3d --with numpy --with scipy scripts/verify_scad_codesign.py --strict

# Run typed-Python Electrical Rules Check + ngspice transient droop simulation
python3 hardware/electrical/erc_check.py

# Run 1:12 Daughter-U safe controller verification suite
python3 hardware/software/daughter_u_controller.py --dry-run

# Regenerate the 2-sheet IKEA-style visual assembly manual
uv run --with pillow scripts/generate_ikea_manual.py
```

## Project Structure

```text
F2F/
├── scad/
│   ├── params.scad                         # Master parametric dimensions (parity-checked against TS specs)
│   ├── main.scad                           # Top-level scene, cutaway & plate dispatcher
│   ├── build.sh                            # OpenSCAD Manifold build, render & web-bundle sync script
│   ├── lib/marine_utils.scad               # Reusable fillets, chamfered ducts, M3 bosses & dovetails
│   ├── modules/                            # Turtle, Mother, Daughter-U, Daughter-C, plates, ec³ brick, POD 75, Giga-Yard & coupon
│   ├── exports/                            # 28 compiled binary STLs (hero, print/ & asm/) + f2f_fleet_hero.3mf
│   └── renders/                            # 10 ClearSky OpenSCAD verification renders (1400×1050)
├── hardware/
│   ├── parts_manifest.json                 # Gate-0 COTS BOM, drop-in alternatives, netlist & <15g repair map
│   ├── codesign_audit.json                 # Manifold3D/Trimesh printability, ligament, driver & ROM audit
│   ├── PRINT_AND_BUILD_README.txt          # Printer-agnostic slicer profile & fail-early stop-gates 0a–0f
│   ├── electrical/
│   │   ├── power_bus_stall.cir             # Ngspice 15 ms stall + ESC startup transient netlist
│   │   ├── erc_check.py                    # 9-rule ERC + analytical & ngspice droop checker
│   │   └── erc_report.json                 # Verified ngspice-47 ERC report
│   ├── software/
│   │   └── daughter_u_controller.py        # Safe actuator controller + 7-check --dry-run harness
│   └── manuals/                            # 2-sheet 2400×1600 IKEA-style assembly manuals
├── public/scad/                            # Curated <15 MB web bundle mirrored into dist/scad/ (8.81 MB)
│   ├── models/                             # 8 hero cutaway STLs, T200/2212 cradles & f2f_fleet_hero.3mf
│   ├── renders/                            # 10 verification renders
│   ├── manuals/                            # 2 IKEA assembly sheets
│   └── *.json / PRINT_AND_BUILD_README.txt # Live audit, manifest, ERC & build guide payloads
├── scripts/
│   ├── verify-cad-specs.ts                 # CLI fleet fit, collision, BOM, vault & hydro audit report
│   ├── verify_scad_codesign.py             # Strict Manifold3D/Trimesh geometry, ligament, driver & ROM verifier
│   └── generate_ikea_manual.py             # Pillow renderer for the 2-sheet visual assembly manual
├── src/
│   ├── App.tsx                             # Main workbench state & layout
│   ├── cad/
│   │   ├── specs.ts                        # Vessel dimensions, ISO envelopes & battery chemistries
│   │   ├── vesselBuilders.ts               # Turtle, Mother, Daughter-U & Daughter-C 3D builders
│   │   ├── factoryBuilder.ts               # Subsea v1 seabed factory builder
│   │   ├── gigaYardBuilder.ts              # Coastal v2 4-station Giga-Yard builder
│   │   ├── turtleInterior.ts               # Crew quarters, well-decks & internal layouts
│   │   ├── batteryWall.ts                  # Structural concrete battery wall visuals
│   │   ├── turbopump.ts                    # Rim Drive POD & water-cooled turbopump assemblies
│   │   ├── scadCatalog.ts                  # BASE_URL-aware catalog of STLs, renders, manuals & JSON audits
│   │   ├── scadLoader.ts                   # Cached Three.js STLLoader, Z-up→Y-up transform & turntable plinth
│   │   ├── antiCollision.ts                # Geometric collision audit & actuator interlocks
│   │   ├── fitCheck.ts                     # ISO 668 fit checks, BOM & hydrostatics
│   │   ├── fitCheck.test.ts                # Automated engineering verification suite (12 tests)
│   │   ├── scadParity.test.ts              # Strict SCAD/manifest/ERC/audit parity suite (5 tests)
│   │   ├── manufacturingModel.ts           # v1 vs v2 economics, vault loads & ITTC-1957 hydro/aero
│   │   └── manufacturingCatalog.ts         # COTS hardware catalog & literature citations
│   └── components/                         # CAD viewport, HUD panels, controls & specs/co-design modal
└── .github/workflows/
    └── deploy-pages.yml                    # CI checks (lint, test, verify, build) + GitHub Pages deploy
```
