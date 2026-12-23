# F2F — 3DCP Naval CAD Workbench

Interactive 3D Concrete Printing (3DCP) naval CAD engineering workbench for the **Turtle, Mother & Daughter** fleet and its fabrication yards, built with React, TypeScript, Tailwind CSS, and Three.js.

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
- **Part Inspector & Isolation** — Select, focus, isolate, and toggle individual hull, structural battery, turbopump, habitation, and cargo assemblies.
- **Kinematic Bay Actuators & Safety Interlocks** — Animate sea gates, gantry stowing, moonpool doors, hangar hatches, stern ramps, container stacks, and turbopump throttle with automated anti-collision interlocks.
- **Hydrostatic Dive Tank Simulation** — Interactive ballast control, dive presets, reserve buoyancy, and metacentric stability (`GM_T`) telemetry.
- **Structural Concrete Battery Models** — Compare peer-reviewed chemistries (`ec³ NaCl`, `ec³ Organic`, `Ni-Fe Cement`, and `CF-LFP 2024`) across hull volumes and charge/discharge states.
- **Manufacturing Specs, Economics & Hydro/Aero Modal** — Compare v1 Subsea Vault vs. v2 Coastal Giga-Yard unit cost and takt times, inspect ITTC-1957 drag/range curves, browse COTS hardware & literature citations, and export full JSON specification dossiers.
- **Automated Engineering Verification** — Built-in fit checks (11 ISO 668 & inter-vessel envelope checks), geometric anti-collision audits (12 checks), and mass-balance/hydrostatic invariants.

## Getting Started

**Prerequisites:** [Bun](https://bun.sh/) (or Node.js 22+)

```bash
# Install dependencies
bun install

# Start the development server (http://localhost:3000)
bun run dev
```

## Scripts

```bash
bun run dev      # Start Vite dev server on port 3000
bun run build    # Build production static bundle to dist/
bun run preview  # Preview the production build locally
bun run lint     # TypeScript typecheck (tsc --noEmit)
bun run test     # Run CAD fit, anti-collision, hydrostatics & physics tests
bun run verify   # Print full fleet fit, collision, BOM, vault & hydro audit report
```

## Project Structure

```text
F2F/
├── src/
│   ├── App.tsx                       # Main workbench state & layout
│   ├── cad/
│   │   ├── specs.ts                  # Vessel dimensions, ISO envelopes & battery chemistries
│   │   ├── vesselBuilders.ts         # Turtle, Mother, Daughter-U & Daughter-C 3D builders
│   │   ├── factoryBuilder.ts         # Subsea v1 seabed factory builder
│   │   ├── gigaYardBuilder.ts        # Coastal v2 4-station Giga-Yard builder
│   │   ├── turtleInterior.ts         # Crew quarters, well-decks & internal layouts
│   │   ├── batteryWall.ts            # Structural concrete battery wall visuals
│   │   ├── turbopump.ts              # Water-cooled turbopump & manifold assemblies
│   │   ├── antiCollision.ts          # Geometric collision audit & actuator interlocks
│   │   ├── fitCheck.ts               # ISO 668 fit checks, BOM & hydrostatics
│   │   ├── fitCheck.test.ts          # Automated engineering verification suite
│   │   ├── manufacturingModel.ts     # v1 vs v2 economics, vault loads & ITTC-1957 hydro/aero
│   │   └── manufacturingCatalog.ts   # COTS hardware catalog & literature citations
│   └── components/                   # CAD viewport, HUD panels, controls & specs modal
├── scripts/
│   └── verify-cad-specs.ts           # CLI verification & summary report
└── .github/workflows/
    └── deploy-pages.yml              # CI checks + GitHub Pages deployment
```
