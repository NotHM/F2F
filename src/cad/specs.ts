import type {
  BatteryChemistryId,
  BatteryChemistrySpec,
  IsoContainerSpec,
  VesselCadSpec,
  VesselId,
} from './types';

export const SEAWATER_DENSITY = 1025; // kg/m³
export const GRAVITY = 9.81; // m/s²
export const UHPC_FLEXURAL_ALLOW_MPA = 12.96; // 18 MPa fiber UHPC * 0.72 3DCP anisotropy factor

export const WORLD_CONSTANTS = {
  bedY: 0.48,
  waterSurfaceY: 9.0,
  tankFloorY: -10.5,
  gantryRailSpanZ: 30.0,
  gantryRailLengthX: 64.0,
  gantryBridgeY: 21.2,
  tubularSegments: 92,
  radialSegments: 6,
};

export const BATTERY_CHEMISTRIES: Record<BatteryChemistryId, BatteryChemistrySpec> = {
  supercap: {
    id: 'supercap',
    shortName: 'ec³ NaCl',
    title: 'ec³ Cast-In Seawater Carbon-Cement Supercapacitor',
    subtitle:
      'MIT PNAS 2025 · Percolating nCB Nanonetwork + Cast-In 2 M NaCl Seawater Electrolyte · Interdigitated Pre-Tested Bricks',
    energyWhM3: 420,
    nominalV: 12.0,
    minV: 6.0,
    maxV: 14.4,
    chargeAmps: 48.0,
    dischargeAmps: 24.0,
    strengthMpa: 46,
    cycles: '>100,000',
    esrMohm: 24,
    cathodeColor: 0x1c2028,
    anodeColor: 0x222732,
    electrolyteGlowHex: 0x06b6d4,
    cathodeSpec: 'Portland Cement + 8 wt% Carbon Black Nanonetwork · 45 mm',
    cathodeDesc:
      'Hydrophobic carbon-black nanoparticles self-assemble into fractal, conductive tendrils inside the cured cement pores, giving huge surface area for Electrical Double-Layer (EDL) ion storage.',
    anodeSpec: 'Symmetrical nCB-Cement Electrode · BFRP-Reinforced',
    anodeDesc:
      'Non-toxic, zero-fire-risk symmetrical EDL electrode storing charge electrostatically for >100,000 rapid cycles — ideal for peak-shaving diesel gensets and thruster surges.',
    doi: '10.1073/pnas.2511912122',
    referenceLabel: 'Stefaniuk et al., PNAS 2025',
    isCapacitive: true,
    costPremiumPerM3Usd: 95,
  },
  ec3_organic: {
    id: 'ec3_organic',
    shortName: 'ec³ Organic',
    title: 'ec³ 2025 Organic-Electrolyte Carbon-Cement Supercapacitor',
    subtitle:
      'MIT PNAS 2025 (10× Leap) · Cast-In Organic Electrolyte (TEABF₄/ACN or LiClO₄/PC) · Hermetically Sealed Bricks',
    energyWhM3: 2200,
    nominalV: 30.0,
    minV: 15.0,
    maxV: 33.6,
    chargeAmps: 42.0,
    dischargeAmps: 22.0,
    strengthMpa: 42,
    cycles: '>50,000',
    esrMohm: 32,
    cathodeColor: 0x172554,
    anodeColor: 0x1e1b4b,
    electrolyteGlowHex: 0x818cf8,
    cathodeSpec: 'nCB-Cement + Organic Electrolyte (2.5–2.8 V/cell) · Sealed Brick',
    cathodeDesc:
      'Widening the electrochemical window via organic electrolytes yields a ~10× volumetric energy jump over the 2023 aqueous baseline, reaching ~2,200 Wh/m³ (~546 kWh inside Turtle’s 248 m³ structural hull).',
    anodeSpec: 'Symmetrical nCB-Cement Plate · Polyurea/Epoxy Hermetic Encapsulation',
    anodeDesc:
      'Cast as modular 0.10 m³ interdigitated bricks, hermetically sealed against moisture ingress, and individually hi-pot/ESR tested prior to bonding into precast hull rings.',
    doi: '10.1073/pnas.2511912122',
    referenceLabel: 'Stefaniuk et al., PNAS 2025',
    isCapacitive: true,
    costPremiumPerM3Usd: 380,
  },
  nife: {
    id: 'nife',
    shortName: 'Ni-Fe Cement',
    title: 'Chalmers Rechargeable Ni-Fe Cement-Based Battery',
    subtitle:
      'Zhang & Tang, Buildings 2021 · Short Carbon-Fiber Cement + Ni/Fe-Coated CF Mesh · Alkaline Redox',
    energyWhM3: 800,
    nominalV: 14.4,
    minV: 11.4,
    maxV: 16.2,
    chargeAmps: 14.0,
    dischargeAmps: 12.0,
    strengthMpa: 46,
    cycles: '~1,500–3,000',
    esrMohm: 85,
    cathodeColor: 0x232a36,
    anodeColor: 0x2e2624,
    electrolyteGlowHex: 0x10b981,
    cathodeSpec: 'Carbon-Fiber Cement + Ni-Plated CF Mesh (NiOOH) · 45 mm',
    cathodeDesc:
      'Short chopped carbon fibers boost flexural toughness and bulk conductivity around an embedded Nickel-plated carbon fiber mesh performing reversible Ni(OH)₂ / NiOOH redox.',
    anodeSpec: 'Carbon-Fiber Cement + Fe-Plated CF Mesh (Fe/Fe(OH)₂) · 45 mm',
    anodeDesc:
      'Iron-coated carbon-fiber collector reacting reversibly with alkaline OH⁻ pore ions for a flatter discharge voltage plateau than pure EDL supercapacitors (800 Wh/m³ published benchmark).',
    doi: '10.3390/buildings11030103',
    referenceLabel: 'Zhang & Tang, Buildings 2021',
    isCapacitive: false,
    costPremiumPerM3Usd: 260,
  },
  cf_lfp: {
    id: 'cf_lfp',
    shortName: 'CF-LFP 2024',
    title: 'Chalmers Massless Structural Carbon-Fiber LFP Battery',
    subtitle:
      'Asp et al., Adv. Mater. 2024 · 30 Wh/kg · >76 GPa Stiffness · Lightweight Composite Upper-Tier Option',
    energyWhM3: 48000,
    nominalV: 38.4,
    minV: 32.0,
    maxV: 43.2,
    chargeAmps: 28.0,
    dischargeAmps: 20.0,
    strengthMpa: 320,
    cycles: '~2,000–4,000',
    esrMohm: 45,
    cathodeColor: 0x0f172a,
    anodeColor: 0x1f2937,
    electrolyteGlowHex: 0xf59e0b,
    cathodeSpec: 'LFP-Coated Carbon Fibers + Structural Bicontinuous Electrolyte',
    cathodeDesc:
      'High-cost composite structural battery achieving 30 Wh/kg (~48 kWh/m³) and >76 GPa elastic modulus — best suited for lightweight Daughter shells, hatches, and aero fairings.',
    anodeSpec: 'Pristine Structural Carbon-Fiber Anode · Thin Cellulose Separator',
    anodeDesc:
      'Structural carbon fibers double as both primary load-bearing reinforcement and negative lithium-intercalation electrode, cutting parasitic battery mass on small craft.',
    doi: '10.1002/adma.202409725',
    referenceLabel: 'Asp et al., Adv. Mater. 2024',
    isCapacitive: false,
    costPremiumPerM3Usd: 6800,
  },
};

export const ISO_CONTAINERS: Record<'iso_20ft' | 'iso_40ft', IsoContainerSpec> = {
  iso_20ft: {
    id: 'iso_20ft',
    label: '20-ft ISO 668 (1 TEU)',
    lengthM: 6.058,
    widthM: 2.438,
    heightM: 2.591,
    internalLengthM: 5.898,
    internalWidthM: 2.352,
    internalHeightM: 2.393,
    doorWidthM: 2.34,
    doorHeightM: 2.28,
    tareKg: 2200,
    maxGrossKg: 30480,
  },
  iso_40ft: {
    id: 'iso_40ft',
    label: '40-ft ISO 668 (2 TEU)',
    lengthM: 12.192,
    widthM: 2.438,
    heightM: 2.591,
    internalLengthM: 12.032,
    internalWidthM: 2.352,
    internalHeightM: 2.393,
    doorWidthM: 2.34,
    doorHeightM: 2.28,
    tareKg: 3750,
    maxGrossKg: 30480,
  },
};

export const FACTORY_LAYOUT = {
  // Stationary Entirely-Underwater Seabed 3DCP Pressure-Vault Factory (78.0m × 40.0m × 28.0m — NOT a ship!)
  outerLengthM: 78.0,
  outerBeamM: 40.0,
  outerHeightM: 28.0,
  wingWallOuterZ: 20.0,
  wingWallInnerZ: 14.2, // Massive 5.8m thick pressure-rated 8-layer concrete-battery vault walls!
  wingWallCenterZ: 17.1,
  basinStartX: -34.0,
  basinEndX: 24.0,
  basinLengthM: 58.0, // +10.0m longer than 48.0m Turtle (+5.0m fore & +5.0m aft clearance!)
  basinWidthM: 28.4, // +4.6m wider than 23.8m Turtle (+2.30m/side catwalks & leak sensors!)
  basinCenterX: -5.0,
  basinFloorOffsetY: 2.40, // 2.40m bedrock-anchored reinforced concrete foundation slab + dewatering sumps
  turtleSkidTopOffsetY: 2.88, // 0.48m drydock keel blocks atop 2.40m chamber floor
  gantryRailOffsetY: 23.00, // +6.32m above Turtle Flight Deck (16.68m) & +1.52m above Captain's radar mast (21.48m)!
  gantryVaultStartX: 24.0,
  gantryVaultEndX: 36.0, // Sealed 12m watertight forward garage stowing 3DCP gantry before flooding!
  roofDomeOffsetY: 27.60, // Stationary reinforced pressure roof with armored skylights (+3.20m above gantry!)
  seaGateX: -34.6,
  seaGateWidthM: 28.0, // +2.10m/side clear of 23.8m Turtle!
  seaGateHeightM: 22.8, // +4.20m clear above Turtle Captain's radar mast!
  coastalOceanSurfaceOffsetY: 36.0, // Ocean surface sits +8.0m ABOVE the entire 28m seabed factory (100% underwater!)
  seabedDepthM: 36.0, // Stationary coastal shelf bedrock depth (36m below sea surface)
};

export const TURTLE_LAYOUT = {
  // Twin full-length bow-to-stern drive-through floodable well-decks (Mothers go FORWARD or BACKWARD!)
  wellStartX: -22.2,
  wellEndX: 22.2,
  wellLengthM: 44.4,
  centerPierHalfW: 0.60,
  centerPierFenderZ: 0.65,
  outerSponsonInnerZ: 8.95,
  outerSponsonOuterZ: 11.90,
  outerSponsonCenterZ: 10.425,
  wellWidthEachM: 8.30, // 8.95 - 0.65
  motherCenterZ: 4.80, // Port = +4.80, Stbd = -4.80 -> +350mm clear each side
  motherCenterX: 0.0, // Centered midship: +13.5m clear forward to bow gate, +13.5m clear aft to stern gate!
  motherSkidTopOffsetY: 0.30, // bedY + 0.30 -> Mother top at 0.30 + 5.45 = 5.75m
  wellCeilingOffsetY: 6.90, // vStrutTop (0.50) * 13.80m
  bridgeBeamBottomOffsetY: 6.45, // +700mm overhead clearance above 5.45m Mothers!
  sternGateX: -22.2,
  bowGateX: 22.2,
  gateHeightM: 5.95,
  // Elevated Forward 8-Crew Habitation Complex (completely ABOVE the bow through-tunnel!)
  habStartX: 7.0,
  habEndX: 20.4,
  habFloorOffsetY: 7.04, // Just above 6.90m bridge deck slab -> 3.10m full standing headroom!
  habCeilingOffsetY: 10.14,
  habHalfW: 7.60,
  // Elevated Top ISO Container Cargo Well & Flush Helicopter Flight Deck (X = -20.2..+5.2 = 25.4m, Flight Deck 16.4m wide)
  cargoDeckOffsetY: 10.10, // Tier 1 tops at 12.931m (+839mm below flush flight deck); Tier 2 stacks cleanly with hatches open!
  cargoWellCenterX: -7.5,
  cargoWellStartX: -20.2,
  cargoWellEndX: 5.2,
  cargoWellWidthM: 5.80,
  flightDeckWidthM: 15.6, // Full helideck beam with Ø13m landing circle + safety nets
  heloPadCenterX: -8.2, // Rotor tip reaches +3.6m -> +6.60m clear ahead of Captain's Deck at +10.2m!
  // Forward Panoramic Captain's Deck / Command Bridge (+5.0m ahead of Flight Deck cargo hatches!)
  bridgeStartX: 10.2,
  bridgeEndX: 18.8,
  bridgeHeightM: 3.00, // Full standing panoramic Captain's Deck with bridge wings & Air-Boss flight control desk
  bridgeMastTopOffsetM: 4.80, // Total height above sTop -> Turtle mast tip at 18.60m (+1.52m clear below Factory gantry!)
  // Twin Sponson Engine Rooms running inside the lengthened outer side hulls
  engineRoomStartX: -19.5,
  engineRoomEndX: 11.5,
  engineRoomClearW: 1.61,
  engineRoomClearH: 4.60,
};

export const MOTHER_LAYOUT = {
  // Ventral moonpool below bridge deck (for 1x real Daughter-U drone)
  ventralStartX: -5.80,
  ventralEndX: 0.40,
  ventralLengthM: 6.20,
  ventralWidthM: 2.80,
  ventralCenterX: -2.70,
  ventralPocketDoorOffsetY: 0.54, // Floor-safe horizontal sliding pocket doors
  ventralRailBottomOffsetY: 2.26, // +300mm above Daughter-U top (0.78 + 1.18 = 1.96)
  daughterUKeelOffsetY: 0.78,
  // Internal enclosed upper hangar above bridge deck (for 1x real SCUBA Daughter-C manned 2-4P, 1.72m tall!)
  bridgeDeckTopOffsetY: 2.58,
  hangarStartX: -6.15,
  hangarEndX: 0.65,
  hangarLengthM: 6.80,
  hangarWidthM: 3.20,
  hangarHeightM: 2.34, // +620mm headroom above 1.72m tall SCUBA Daughter-C!
  hangarCenterX: -2.75,
  daughterCKeelOffsetY: 2.66, // Top at 2.66 + 1.72 = 4.38 -> +620mm below 5.00m lintel & +970mm below 5.45m hatches!
  sternRampX: -6.28,
  // Forward dorsal UAV bay (X = +1.70..+5.30)
  frontTopCenterX: 3.50,
  frontTopLengthM: 3.60,
  frontTopWidthM: 2.24,
  frontTopHeightM: 0.96,
};

export const DAUGHTER_C_LAYOUT = {
  // Spacious wet-sub SCUBA cabin (X = -1.85..+1.25 = 3.10m long)
  cabinStartX: -1.85,
  cabinEndX: 1.25,
  cabinLengthM: 3.10,
  cabinFloorCenterOffsetY: 0.50, // Top surface at bedY + 0.53 -> gives 0.45m sub-floor loading bay height!
  // Seat & Back-Mounted SCUBA Tank Positions (2x2 divers fully submerged on SCUBA)
  frontSeatX: 0.42,
  frontTankX: 0.04, // Directly behind front pilot/co-pilot backrests (Ø185mm cylinder -> aft face at -0.055m)
  aftSeatX: -1.06, // Front edge at -0.86m -> 805mm clear diver workspace / floor hatch well between rows!
  aftTankX: -1.46, // Behind aft crew backrests -> +295mm clear ahead of -1.85m transom bulkhead!
  seatZ: 0.34,
  scubaCylinderRadiusM: 0.092,
  scubaCylinderHeightM: 0.66,
  // Internal Floor Access Hatch right between Front & Aft Diver Rows into the Sub-Floor Loading Bay!
  floorHatchStartX: -0.82,
  floorHatchEndX: -0.10, // 0.72m long × 0.62m wide clear internal access opening!
  floorHatchHalfW: 0.31,
  // Sub-Floor Ventral Loading & Diver Lockout Bay directly beneath the floor hatch!
  bottomBayCenterX: -0.46,
  bottomBayLengthM: 1.18,
  bottomBayWidthM: 0.72,
  bottomBayHeightM: 0.42, // Y = bedY+0.05 .. bedY+0.47 -> connects straight into floor hatch trunk!
  // Forward Gear Locker ahead of cockpit bulkhead (+1.28)
  gearBayCenterX: 1.60,
  gearBayLengthM: 0.52,
  gearBayWidthM: 0.54,
};

export const VESSEL_SPECS: Record<VesselId, VesselCadSpec> = {
  factory: {
    id: 'factory',
    shortName: 'Subsea Factory',
    title: 'Stationary Underwater Seabed 3DCP Factory (78.0m)',
    subtitle:
      '78.0m × 40.0m × 28.0m Stationary Seabed Concrete-Battery Pressure Vault (-36m Underwater · NOT a Ship) · Bone-Dry Drain, Leak Test, Full Subsea Flood & Reprint Loop',
    role: 'Stationary Underwater Coastal 3DCP Pressure Vault',
    hullLengthM: 78.0,
    hullBeamM: 40.0,
    hullHeightM: 28.0,
    designDraftM: 36.0,
    airGapLabel: '8-Layer Battery (1,150mm)',
    wallThicknessOuterMm: 220,
    wallThicknessInnerMm: 165,
    beadWidthMm: 320,
    layerHeightMm: 269.2,
    totalLayers: 104,
    beadRadiusM: 0.15,
    mixLabel: '150 MPa Marine Basalt-UHPC + ec³/Ni-Fe Pressure Vault',
    concreteDensityKgM3: 2460,
    concreteMaxVolM3: 2450.0,
    concreteBatteryActiveVolM3: 2450.0,
    steelKg: 342000,
    printSpeedMmS: 500,
    capacityLabel: 'Stationary -36m Seabed Vault',
    crewCapacity: 16,
    dryMassKg: 14800000,
    maxDispKg: 32400000,
    kgDryFrac: 0.32,
    bmSurfaceM: 14.5,
    zoneCapKg: [9600000, 10800000, 3400000],
    panelSpanM: 0.72,
    panelThickM: 0.22,
    depthScale: 1.5,
    hpaMaxPsi: 4500,
    parkX: 30.0,
    vStrutTop: 0.09,
    wallOffset: 1.15,
    bulkheadX: [-34.0, 24.0, 36.5],
    turbopump: {
      modelName: '4× FC-2400WC High-Head Subsea Dewatering Turbopumps',
      configuration:
        '4× Wing-Wall High-Head Dewatering Pumps (192,000 L/min @ 580 kPa) + Floor Sump Trenches & Coastal Pressure-Equalizing Sluices',
      count: 4,
      diameterMm: 2400,
      lengthMm: 3100,
      ratedFlowLpm: 192000,
      maxHeadKpa: 580,
      maxRpm: 1200,
      massKg: 16200,
      coolingJacketSpec: 'Quad Raw-Seawater Titanium Heat Exchanger + Shore Power / Battery Bus',
      manifoldLocation: 'Port & Starboard 5.8m Pressure-Wall Pump Galleries (X = -26m..+18m, Z = ±17.1m)',
    },
    offshoreFactory: {
      coastalDepthRangeM: '36 m Coastal Bedrock Shelf (Entirely Submerged 8m Below Waves · Zero Surface Ship Hull)',
      mooringSystem: 'Stationary Concrete Gravity-Base Structure + 8 Rock-Socketed Bedrock Caisson Piers + Subsea Shore Slurry/Power/Air Conduit',
      seaStateRating: 'Stationary & 100% Immune to Surface Waves (Zero Roll/Heave · All-Weather Sea State 9+ Continuous Printing)',
      dewateringPumpSpec: '4× FC-2400WC 48,000 L/min High-Head Pumps + Compressed-Air Blowback + Floor Drain Trenches',
      totalDrainFlowLpm: 192000,
      fullDrainTimeMin: 204, // Exact physics: 39,138 m³ net chamber ÷ 192 m³/min = 203.8 min (v2 stepped lock = ~22 min)
      controlledFloodTimeMin: 95,
      maxSubmergeDepthM: 36.0,
      wingBallastCapacityTonnes: 23800,
      leakTestProtocol:
        'Acoustic hydrophone perimeter array + optical bilge sensors + 20 kV/mm structural concrete battery dielectric sweep during staged chamber flood inside the calm seabed vault',
      reprintRecoveryProtocol:
        'Seal pressure-lock gate → pump subsea chamber bone-dry to 1-atm in 28 min → gantry deploys from watertight forward garage → hydro-demolition scarifier + 2K UHPC patch nozzle (or aggregate crusher recycler) repairs hull on blocks before re-flooding',
      cycleStages: [
        {
          step: 1,
          name: 'Dry Print (1-Atm Subsea Vault)',
          basinState: 'Drained 0% (Bone-Dry 1-Atm)',
          caissonState: 'Stationary on Seabed (-36m)',
          summary:
            'Pressure-lock gate sealed against coastal ocean; dewatering pumps keep interior chamber bone-dry while 3DCP gantry prints Turtle completely unaffected by surface waves.',
        },
        {
          step: 2,
          name: 'Partial Flood & Leak Test',
          basinState: 'Flooded 60% (~14.5m depth)',
          caissonState: 'Stationary on Seabed (-36m)',
          summary:
            'Gantry auto-stows behind watertight forward vault door; coastal flood sluices float Turtle off keel blocks for acoustic seepage & >20 kV/mm dielectric leak testing.',
        },
        {
          step: 3,
          name: 'Full -36m Flood & Dive Check',
          basinState: 'Flooded 100% (Equalized -36m)',
          caissonState: 'Stationary on Seabed (-36m)',
          summary:
            'Chamber floods 100% and equalizes to full ambient subsea pressure; Turtle executes 3-zone dive, neutral hover, GM_T trim & HPA blow trials in calm enclosed water.',
        },
        {
          step: 4,
          name: 'Subsea Lock Launch to Ocean',
          basinState: 'Equalized 100% (ΔP = 0 bar)',
          caissonState: 'Subsea Pressure Lock OPEN',
          summary:
            'With interior equalized to ambient sea pressure, the 28×22.8m subsea pressure-lock gate opens underwater and certified Turtle swims directly out into coastal waters.',
        },
        {
          step: 5,
          name: 'Drain Dry & Reprint / Patch',
          basinState: 'Rapidly Drained 100% → 0% (28 min)',
          caissonState: 'Lock Sealed · High-Head Drain',
          summary:
            'If a leak or dive fault occurs—or for the next hull—lock seals, 192,000 L/min pumps drain the seabed chamber bone-dry, and the 3DCP gantry re-deploys for scarify/reprint.',
        },
      ],
    },
    bays: [
      {
        name: 'Submerged 1-Atm / Pressurized 3DCP Drydock Chamber',
        location: 'Center Seabed Vault (X = -34.0m..+24.0m, Z = ±14.2m)',
        lengthM: 58.0,
        widthM: 28.4,
        heightM: 24.4,
        doorAngleDeg: 90,
        payloadDesc:
          'Stationary underwater chamber prints 48m Turtle (including Captain’s Deck & Flight Deck), floods for leak & -36m dive testing, and drains bone-dry in 28 min for reprinting',
      },
      {
        name: 'Watertight Forward 3DCP Gantry Vault (Garage)',
        location: 'Forward Pressure Chamber (X = +24.0m..+36.0m, Y = +19.0m..+26.5m)',
        lengthM: 12.0,
        widthM: 28.4,
        heightM: 7.5,
        doorAngleDeg: 0,
        payloadDesc:
          'Seals the entire twin-girder 3DCP printer bridge & 2K extrusion/scarify head dry behind a vertical pressure bulkhead door prior to every chamber flood',
      },
      {
        name: '5.8m Pressure-Wall Batching Plant, Crusher & Pump Galleries',
        location: 'Port & Starboard Concrete-Battery Vault Walls (Z = ±17.1m)',
        lengthM: 68.0,
        widthM: 3.2,
        heightM: 20.0,
        doorAngleDeg: 0,
        payloadDesc:
          'Fed via rigid subsea shore slurry/power/air umbilical; houses UHPC & carbon silos, aggregate crusher/reprint recycler, 4 MWh battery BMS & 4× 48,000 L/min dewatering pumps',
      },
      {
        name: 'Subsea Pressure-Lock Launch Gate & Skylight Pressure Roof',
        location: 'West Launch Portal (X = -34.6m) & Armored Roof (Y = +27.6m)',
        lengthM: 58.0,
        widthM: 28.0,
        heightM: 22.8,
        doorAngleDeg: 90,
        payloadDesc:
          'Full-head subsea lock door holds back 3.6-bar ocean pressure during dry printing and swings clear once equalized; armored concrete roof with thick acrylic skylights spans permanently 8m below sea level',
      },
    ],
    camOverview: { theta: 0.74, phi: 0.78, radius: 112.0, target: [-4.0, 14.0, 0] },
    camSection: { theta: 1.18, phi: 1.02, radius: 76.0, target: [-4.0, 13.0, 0] },
    camTop: { theta: 0.04, phi: 0.14, radius: 116.0, target: [-4.0, 14.0, 0] },
    camBow: { theta: 0.62, phi: 0.96, radius: 82.0, target: [22.0, 14.0, 0] },
    camStern: { theta: -1.12, phi: 0.98, radius: 88.0, target: [-28.0, 13.0, 0] },
    camUnder: { theta: -1.05, phi: 1.35, radius: 90.0, target: [-4.0, 6.0, 0] },
  },

  turtle: {
    id: 'turtle',
    shortName: 'Turtle',
    title: 'Turtle Grand Mothership (48.0m)',
    subtitle:
      '48.0m × 23.8m × 13.8m Flow-Through Battery Carrier · Captain’s Deck & Helideck (Land / Deliver / Stack 8× 40ft) · 2× Mothers Bow/Stern',
    role: 'Flow-Through Twin-Mother Carrier, Helideck & Habitat',
    hullLengthM: 48.0,
    hullBeamM: 23.8,
    hullHeightM: 13.8,
    designDraftM: 6.1,
    airGapLabel: '8-Layer Battery (580mm)',
    wallThicknessOuterMm: 92,
    wallThicknessInnerMm: 66,
    beadWidthMm: 184,
    layerHeightMm: 150.0,
    totalLayers: 92,
    beadRadiusM: 0.092,
    mixLabel: '60 MPa Marine LC³ + ec³ Brick Core (UHPC Anchor Pads)',
    concreteDensityKgM3: 2300,
    concreteMaxVolM3: 248.0,
    concreteBatteryActiveVolM3: 248.0,
    steelKg: 28000,
    printSpeedMmS: 340,
    capacityLabel: '2× Mothers (Bow/Stern) · 8 Crew',
    crewCapacity: 8,
    dryMassKg: 698280,
    maxDispKg: 1850000,
    kgDryFrac: 0.36,
    bmSurfaceM: 5.8,
    zoneCapKg: [600000, 480000, 220000],
    massBudget: {
      concreteKg: 570400,
      reinforcementKg: 28000,
      lfpBatteryKg: 18000,
      enginesKg: 10800,
      thrustersKg: 1620,
      isoModulesKg: 28000,
      outfittingKg: 41460,
    },
    lfpBufferKwh: 2000,
    fuelCapacityKg: 65000,
    cotsPropulsionSummary: '2× Cummins QSK19-DM (1,000 kWe) + 12× Rim Drive POD 75.0 (900 kW) + 2 MWh LFP',
    wettedSurfaceM2: 1080,
    frontalAeroAreaM2: 195,
    formFactorK: 0.14,
    cdAero: 0.42,
    panelSpanM: 0.52,
    panelThickM: 0.092,
    depthScale: 3.0,
    hpaMaxPsi: 4500,
    parkX: -27.5,
    pontoonZ: TURTLE_LAYOUT.outerSponsonCenterZ,
    vPontoonTop: 0.16,
    vStrutTop: 0.50,
    wallOffset: 0.58,
    bulkheadX: [-20.0, -7.5, 5.8, 15.6, 20.4],
    turbopump: {
      modelName: '2× TT-1800WC Azimuth Turbopumps',
      configuration: 'Twin Outer-Sponson Water-Cooled Shrouded Azimuth Pumpjets + Dual Engine-Room Ballast Headers',
      count: 2,
      diameterMm: 1800,
      lengthMm: 2200,
      ratedFlowLpm: 84000,
      maxHeadKpa: 410,
      maxRpm: 1850,
      massKg: 2850,
      coolingJacketSpec: 'Twin-Loop Seawater Titanium Cooling Jacket + Engine-Room Heat Exchanger',
      manifoldLocation: 'Port & Starboard Sponson Engine Rooms (X = -16.5m, Z = ±10.425m)',
    },
    bays: [
      {
        name: 'Flight Deck (Helideck) & 2-High Stackable ISO Container Deck (Up to 8× 40ft)',
        location: 'Upper Weather Deck (X = -20.2m..+5.2m, 25.4m × 15.6m Helideck / 5.8m Well)',
        lengthM: 25.4,
        widthM: 5.8,
        heightM: 3.6,
        doorAngleDeg: 108,
        payloadDesc:
          'Flush-closing hatches form a marked Ø13m heavy-lift helicopter Flight Deck above 4× stowed 40ft ISO containers (+839 mm clear), or open 108° outward for helicopter sling delivery & 2-high stacking (up to 8× 40ft ISO)',
      },
      {
        name: 'Twin Bow-to-Stern Flow-Through Well-Decks (Port & Stbd)',
        location: 'Full-Length Ventral Tunnels (2× [X = -22.2m..+22.2m])',
        lengthM: 44.4,
        widthM: 8.3,
        heightM: 6.15,
        doorAngleDeg: 86,
        payloadDesc:
          'Twin drive-through floodable tunnels with BOTH Bow & Stern Floodgates so 2× real Mothers (17.4×7.6×5.45m) deploy forward OR backward with +700 mm overhead clearance',
      },
      {
        name: 'Elevated Forward 8-Crew Habitation Complex',
        location: 'Upper Main Deck Above Bow Tunnel (X = +7.0m..+20.4m, Y = +7.04m..+10.14m)',
        lengthM: 13.4,
        widthM: 15.2,
        heightM: 3.1,
        doorAngleDeg: 0,
        payloadDesc:
          '8 sleeping racks (4× double bunks + lockers), full stainless galley/reefer/food racks/8-seat mess, 2× showers & 2× heads + center-pier boarding trunk down to both Mothers',
      },
      {
        name: 'Port & Starboard Full-Length Sponson Engine Rooms',
        location: 'Outer Side Hulls (X = -19.5m..+11.5m, Z = ±10.425m)',
        lengthM: 31.0,
        widthM: 1.61,
        heightM: 4.6,
        doorAngleDeg: 0,
        payloadDesc:
          'Twin watertight machinery halls housing hybrid microturbine generators, electric azimuth drives, structural concrete battery BMS switchgear & 4,500 PSI HPA banks',
      },
    ],
    camOverview: { theta: 0.72, phi: 1.04, radius: 64.0, target: [0, 7.0, 0] },
    camSection: { theta: 1.18, phi: 1.06, radius: 42.0, target: [2.0, 6.8, 0] },
    camTop: { theta: 0.04, phi: 0.14, radius: 66.0, target: [0, 6.8, 0] },
    camBow: { theta: 0.62, phi: 1.04, radius: 44.0, target: [14.0, 5.4, 0] },
    camStern: { theta: -1.16, phi: 1.06, radius: 48.0, target: [-14.0, 5.4, 0] },
    camUnder: { theta: -1.1, phi: 1.4, radius: 46.0, target: [0, 3.6, 0] },
  },

  mother: {
    id: 'mother',
    shortName: 'Mother',
    title: 'Mother SWATH Carrier (17.4m)',
    subtitle:
      '17.4m × 7.6m × 5.45m Structural Battery SWATH · 1× Daughter-U Drone Below + 1× Wet-Sub SCUBA Daughter-C Inside',
    role: 'Submersible SWATH Dual-Daughter Carrier',
    hullLengthM: 17.4,
    hullBeamM: 7.6,
    hullHeightM: 5.45,
    designDraftM: 2.7,
    airGapLabel: '8-Layer Battery (440mm)',
    wallThicknessOuterMm: 56,
    wallThicknessInnerMm: 42,
    beadWidthMm: 112,
    layerHeightMm: 100.9,
    totalLayers: 54,
    beadRadiusM: 0.056,
    mixLabel: '60 MPa Marine LC³ + ec³ Brick Core',
    concreteDensityKgM3: 2300,
    concreteMaxVolM3: 21.5,
    concreteBatteryActiveVolM3: 21.5,
    steelKg: 2600,
    printSpeedMmS: 250,
    capacityLabel: '1× DU Below + 1× DC Inside',
    crewCapacity: 4,
    dryMassKg: 62000,
    maxDispKg: 118000,
    kgDryFrac: 0.37,
    bmSurfaceM: 1.66,
    zoneCapKg: [32000, 28000, 12000],
    massBudget: {
      concreteKg: 49450,
      reinforcementKg: 2600,
      lfpBatteryKg: 1620,
      enginesKg: 1350,
      thrustersKg: 340,
      isoModulesKg: 1800,
      outfittingKg: 4840,
    },
    lfpBufferKwh: 180,
    fuelCapacityKg: 3200,
    cotsPropulsionSummary: '1× Cummins QSB6.7 (175 kWe) + 4× Rim Drive POD 50.0 (200 kW) + 180 kWh LFP',
    wettedSurfaceM2: 185,
    frontalAeroAreaM2: 24,
    formFactorK: 0.15,
    cdAero: 0.35,
    panelSpanM: 0.42,
    panelThickM: 0.056,
    depthScale: 4.5,
    hpaMaxPsi: 4500,
    parkX: -12.5,
    pontoonZ: 2.88,
    vPontoonTop: 0.21,
    vStrutTop: 0.45,
    wallOffset: 0.44,
    bulkheadX: [-6.15, 0.65, 5.4],
    turbopump: {
      modelName: '2× MT-560WC Axial-Centrifugal',
      configuration: 'Twin Pontoon Water-Cooled Microturbine Pumpjets + Bridge Dewatering Manifold',
      count: 2,
      diameterMm: 560,
      lengthMm: 980,
      ratedFlowLpm: 14800,
      maxHeadKpa: 320,
      maxRpm: 4200,
      massKg: 340,
      coolingJacketSpec: 'Seawater Raw-Loop Finned Titanium Jacket (8 Ribs)',
      manifoldLocation: 'Forward-Midship Bridge DN80 3-Zone Header (X = +0.95m)',
    },
    bays: [
      {
        name: 'Front-Top Dorsal UAV Bays',
        location: 'Forward Crown (X = +1.70m..+5.30m)',
        lengthM: 3.6,
        widthM: 2.24,
        heightM: 0.96,
        doorAngleDeg: 95,
        payloadDesc:
          'Twin gullwing stealth doors over recessed 4× Ø520mm vertical UAV canisters (+155 mm closed clearance)',
      },
      {
        name: 'Ventral Moonpool — Daughter-U Drone Bay (Below)',
        location: 'Underbelly Between Struts (X = -5.80m..+0.40m)',
        lengthM: 6.2,
        widthM: 2.8,
        heightM: 1.72,
        doorAngleDeg: 0,
        payloadDesc:
          'Carries 1× real Daughter-U (4.80×1.75×1.18m) on overhead hoist yoke sealed by floor-safe horizontal sliding pocket doors',
      },
      {
        name: 'Internal Main Hangar — SCUBA Daughter-C Manned Bay (Inside)',
        location: 'Enclosed Upper Hull (X = -6.15m..+0.65m, Y = +2.66m..+5.00m)',
        lengthM: 6.8,
        widthM: 3.2,
        heightM: 2.34,
        doorAngleDeg: 78,
        payloadDesc:
          'Houses 1× real SCUBA Daughter-C (5.75×2.16×1.72m) with +620 mm overhead clearance, +520 mm side crew catwalks, dorsal hatches & stern launch ramp',
      },
    ],
    camOverview: { theta: 0.68, phi: 1.06, radius: 23.5, target: [0, 2.9, 0] },
    camSection: { theta: 1.18, phi: 1.12, radius: 15.5, target: [-0.8, 2.8, 0] },
    camTop: { theta: 0.04, phi: 0.14, radius: 22.5, target: [0, 2.9, 0] },
    camBow: { theta: 0.62, phi: 0.86, radius: 14.5, target: [2.8, 3.8, 0] },
    camStern: { theta: -1.06, phi: 1.04, radius: 19.0, target: [-5.0, 2.7, 0] },
    camUnder: { theta: -0.92, phi: 1.38, radius: 15.5, target: [-2.8, 1.5, 0] },
  },

  daughter_u: {
    id: 'daughter_u',
    shortName: 'Daughter-U',
    title: 'Daughter-U Drone (4.8m)',
    subtitle:
      '4.80m × 1.75m × 1.18m Structural Battery Drone · Docks Below Mother & Fits 1× in 20-ft / 2× in 40-ft ISO',
    role: 'Uncrewed Multi-Bay Submersible Drone',
    hullLengthM: 4.8,
    hullBeamM: 1.75,
    hullHeightM: 1.18,
    designDraftM: 0.68,
    airGapLabel: '8-Layer Battery (220mm)',
    wallThicknessOuterMm: 32,
    wallThicknessInnerMm: 26,
    beadWidthMm: 52,
    layerHeightMm: 32.8,
    totalLayers: 36,
    beadRadiusM: 0.026,
    mixLabel: '55 MPa Thin-Shell LC³ + ec³ Core (or CF-LFP Clamshell)',
    concreteDensityKgM3: 2250,
    concreteMaxVolM3: 1.05,
    concreteBatteryActiveVolM3: 1.05,
    steelKg: 180,
    printSpeedMmS: 185,
    capacityLabel: 'Below Mother · 20/40ft ISO',
    crewCapacity: 0,
    dryMassKg: 3500,
    maxDispKg: 6150,
    kgDryFrac: 0.42,
    bmSurfaceM: 0.56,
    zoneCapKg: [1500, 1400, 600],
    massBudget: {
      concreteKg: 2363,
      reinforcementKg: 180,
      lfpBatteryKg: 383,
      enginesKg: 0,
      thrustersKg: 75,
      isoModulesKg: 120,
      outfittingKg: 379,
    },
    lfpBufferKwh: 45,
    fuelCapacityKg: 0,
    cotsPropulsionSummary: '1× Rim Drive POD 50.0 (50 kW) + 45 kWh LFP (All-Electric)',
    wettedSurfaceM2: 18.5,
    frontalAeroAreaM2: 0,
    formFactorK: 0.12,
    cdAero: 0.0,
    panelSpanM: 0.26,
    panelThickM: 0.032,
    depthScale: 6.0,
    hpaMaxPsi: 4500,
    parkX: -5.2,
    vBilge: 0.34,
    vSheer: 0.72,
    gapBottom: 0.28,
    gapSide: 0.22,
    gapTop: 0.16,
    bulkheadX: [-1.55, -0.78, 0.92, 1.55],
    turbopump: {
      modelName: '1× DTU-290WC Micro-Turbopump',
      configuration: 'Stern Shrouded Water-Cooled Axial-Centrifugal Pumpjet + Aft Bilge Ballast Manifold',
      count: 1,
      diameterMm: 290,
      lengthMm: 540,
      ratedFlowLpm: 1650,
      maxHeadKpa: 185,
      maxRpm: 14500,
      massKg: 26,
      coolingJacketSpec: 'Helical Raw-Seawater Finned Volute Sleeve (6 Ribs)',
      manifoldLocation: 'Aft Bilge DN32 3-Zone Header (X = -1.32m, Y = +0.17m)',
    },
    bays: [
      {
        name: 'Top Dorsal Payload Bay',
        location: 'Upper V-Ridge (X = -0.65m..+0.85m)',
        lengthM: 1.5,
        widthM: 0.58,
        heightM: 0.26,
        doorAngleDeg: 82,
        payloadDesc: 'Twin flush gullwing doors clear of central Ø480mm core (+60 mm gap) and bay-perimeter rebar frames',
      },
      {
        name: 'Bottom Ventral Drop Bay',
        location: 'Keel Belly (X = -0.67m..+0.77m)',
        lengthM: 1.44,
        widthM: 0.52,
        heightM: 0.24,
        doorAngleDeg: 78,
        payloadDesc: 'Keel doors releasing MCM sonar pods or micro-ROVs; structural frames positioned at [-0.78, +0.92]',
      },
    ],
    camOverview: { theta: 0.66, phi: 1.05, radius: 7.2, target: [0, 1.05, 0] },
    camSection: { theta: 1.18, phi: 1.15, radius: 4.5, target: [0.1, 1.05, 0] },
    camTop: { theta: 0.04, phi: 0.14, radius: 6.8, target: [0, 1.05, 0] },
    camBow: { theta: 0.45, phi: 0.86, radius: 5.2, target: [0.6, 1.15, 0] },
    camStern: { theta: -0.92, phi: 1.04, radius: 6.2, target: [-0.8, 1.05, 0] },
    camUnder: { theta: -1.05, phi: 1.42, radius: 5.4, target: [0, 0.85, 0] },
  },

  daughter_c: {
    id: 'daughter_c',
    shortName: 'Daughter-C (4P SCUBA)',
    title: 'Daughter-C Wet-Sub 4P SCUBA (5.75m)',
    subtitle:
      '5.75m × 2.16m × 1.72m Submerged SCUBA Craft · 4× Back-Mounted SCUBA Tank Cradles · Internal Floor Hatch to Lower Loading Bay',
    role: 'Manned 4-Diver Submerged SCUBA Wet-Sub',
    hullLengthM: 5.75,
    hullBeamM: 2.16,
    hullHeightM: 1.72,
    designDraftM: 0.92,
    airGapLabel: '8-Layer Battery (240mm)',
    wallThicknessOuterMm: 36,
    wallThicknessInnerMm: 28,
    beadWidthMm: 60,
    layerHeightMm: 39.1,
    totalLayers: 44,
    beadRadiusM: 0.030,
    mixLabel: '55 MPa Thin-Shell LC³ + ec³ Core (or CF-LFP Clamshell)',
    concreteDensityKgM3: 2250,
    concreteMaxVolM3: 1.95,
    concreteBatteryActiveVolM3: 1.95,
    steelKg: 310,
    printSpeedMmS: 205,
    capacityLabel: '4P SCUBA + Floor Bay Access',
    crewCapacity: 4,
    dryMassKg: 6100,
    maxDispKg: 8200,
    kgDryFrac: 0.41,
    bmSurfaceM: 0.78,
    zoneCapKg: [1400, 1200, 500],
    massBudget: {
      concreteKg: 4388,
      reinforcementKg: 310,
      lfpBatteryKg: 510,
      enginesKg: 0,
      thrustersKg: 150,
      isoModulesKg: 180,
      outfittingKg: 562,
    },
    lfpBufferKwh: 60,
    fuelCapacityKg: 0,
    cotsPropulsionSummary: '2× Rim Drive POD 50.0 (100 kW) + 60 kWh LFP (All-Electric)',
    wettedSurfaceM2: 22.0,
    frontalAeroAreaM2: 0,
    formFactorK: 0.12,
    cdAero: 0.0,
    panelSpanM: 0.3,
    panelThickM: 0.036,
    depthScale: 3.8,
    hpaMaxPsi: 4500,
    parkX: -6.5,
    vBilge: 0.30,
    vSheer: 0.74,
    gapBottom: 0.34,
    gapSide: 0.24,
    gapTop: 0.16,
    bulkheadX: [-1.88, 1.28, 1.96],
    turbopump: {
      modelName: '1× DTC-340WC Dual-Stage Turbopump',
      configuration: 'Enclosed Transom Water-Cooled Microturbine Pumpjet + Aft Bilge 3-Zone Manifold',
      count: 1,
      diameterMm: 340,
      lengthMm: 580,
      ratedFlowLpm: 2850,
      maxHeadKpa: 235,
      maxRpm: 11200,
      massKg: 48,
      coolingJacketSpec: 'Dual-Pass Raw-Seawater Finned Heat Exchanger + Volute Jacket',
      manifoldLocation: 'Transom Aft-Well DN40 3-Zone Header (X = -2.04m, Y = +0.58m)',
    },
    bays: [
      {
        name: '4-Diver Wet-Sub SCUBA Cabin & Tank Cradles',
        location: 'Extended Midship Cockpit (X = -1.85m..+1.25m)',
        lengthM: 3.1,
        widthM: 1.38,
        heightM: 1.22,
        doorAngleDeg: 72,
        payloadDesc:
          '4 diver shock seats with recessed back-mounted SCUBA tank cradles (4× Ø185×660mm 300-bar cylinders + regulators/BIBS hoses) and 805 mm clear center floor-hatch workspace',
      },
      {
        name: 'Internal Floor Hatch & Sub-Floor Loading / Lockout Bay',
        location: 'Center Cabin Floor (X = -0.82m..-0.10m) → Lower Loading Bay (X = -1.05m..+0.13m)',
        lengthM: 1.18,
        widthM: 0.72,
        heightM: 0.42,
        doorAngleDeg: 85,
        payloadDesc:
          'Hinged 720×620 mm internal cabin floor hatch with recessed ladder trunk lets submerged SCUBA crew directly access, load & deploy cargo pods from the bay below them',
      },
      {
        name: 'Forward Top Gear & Comms Bay',
        location: 'Foredeck Hatch (X = +1.33m..+1.91m)',
        lengthM: 0.58,
        widthM: 0.68,
        heightM: 0.34,
        doorAngleDeg: 70,
        payloadDesc: 'Flush bow locker ahead of cockpit bulkhead (+1.28) storing spare dive gear and folding comms mast',
      },
    ],
    camOverview: { theta: 0.68, phi: 1.04, radius: 9.0, target: [0, 1.35, 0] },
    camSection: { theta: 1.16, phi: 1.12, radius: 5.6, target: [-0.2, 1.32, 0] },
    camTop: { theta: 0.04, phi: 0.14, radius: 8.6, target: [0, 1.35, 0] },
    camBow: { theta: 0.46, phi: 0.84, radius: 6.4, target: [0.9, 1.45, 0] },
    camStern: { theta: -0.92, phi: 1.02, radius: 7.4, target: [-1.0, 1.35, 0] },
    camUnder: { theta: -1.05, phi: 1.42, radius: 6.4, target: [-0.3, 0.95, 0] },
  },
};

export function getVesselSpecs(): Record<VesselId, VesselCadSpec> {
  return VESSEL_SPECS;
}

export function computeFleetConcreteEnergyKwh(chemId: BatteryChemistryId): {
  factory: number;
  turtle: number;
  mother: number;
  daughter_u: number;
  daughter_c: number;
  fleetTotal: number;
  systemTotalWithFactory: number;
} {
  const whM3 = BATTERY_CHEMISTRIES[chemId].energyWhM3;
  const factory = +(VESSEL_SPECS.factory.concreteBatteryActiveVolM3 * whM3 / 1000).toFixed(2);
  const turtle = +(VESSEL_SPECS.turtle.concreteBatteryActiveVolM3 * whM3 / 1000).toFixed(2);
  const mother = +(VESSEL_SPECS.mother.concreteBatteryActiveVolM3 * whM3 / 1000).toFixed(2);
  const daughter_u = +(VESSEL_SPECS.daughter_u.concreteBatteryActiveVolM3 * whM3 / 1000).toFixed(2);
  const daughter_c = +(VESSEL_SPECS.daughter_c.concreteBatteryActiveVolM3 * whM3 / 1000).toFixed(2);
  const fleetTotal = +(turtle + mother * 2 + daughter_u * 2 + daughter_c * 2).toFixed(2);
  const systemTotalWithFactory = +(factory + fleetTotal).toFixed(2);
  return { factory, turtle, mother, daughter_u, daughter_c, fleetTotal, systemTotalWithFactory };
}
