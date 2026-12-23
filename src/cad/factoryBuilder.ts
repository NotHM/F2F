import * as THREE from 'three';
import { createMarineBmsUnit } from './batteryWall';
import {
  buildFactoryLayerContours,
  buildFactoryOuterFootprintShape,
  buildFactoryWallCapShape,
  getFactorySection,
} from './geometry';
import { FACTORY_LAYOUT, TURTLE_LAYOUT, VESSEL_SPECS, WORLD_CONSTANTS } from './specs';
import { createScaledTurbopumpAssembly } from './turbopump';
import {
  addDimensionCallout,
  buildLayeredBatteryHull,
  buildTurtleAssembly,
  buildZonedBallastVolumes,
  createBatteryWallPartDefs,
  createClippedSteelMat,
  createPartDef,
  createPlanDeckSlab,
  createTendonMat,
  registerToPart,
  type RuntimePart,
  type SharedCadMaterials,
  type VesselBuildResult,
} from './vesselBuilders';

/**
 * Builds Tier-0 Stationary Entirely-Underwater Seabed 3DCP Pressure-Vault Factory (78.0m × 40.0m × 28.0m).
 * Permanently anchored on 8 rock-socketed coastal bedrock piers at -36m seabed depth (NOT a floating ship!):
 * 100% submerged beneath the coastal ocean surface (+8.0m overhead water column), fed by rigid subsea shore
 * pipelines, and capable of draining bone-dry (1-atm) for printing/reprinting or flooding to full -36m ambient
 * ocean pressure for hydrostatic leak testing, dive qualification, and subsea pressure-lock launch!
 */
export function buildFactoryVessel(
  scene: THREE.Scene,
  mats: SharedCadMaterials,
  anisotropy = 4
): VesselBuildResult {
  const spec = VESSEL_SPECS.factory;
  const root = new THREE.Group();
  root.visible = false;
  scene.add(root);

  const parts: RuntimePart[] = [];
  const wallParts = createBatteryWallPartDefs(
    parts,
    spec,
    'Stationary 8-Layer Subsea Concrete-Battery Vault Walls',
    '78.0m × 40.0m × 28.0m stationary rectangular concrete gravity-base seabed vault anchored at -36m depth (NOT a ship!). Massive 5.8m thick watertight 8-layer concrete battery walls store 1,029 kWh (ec³) / 4,042.5 kWh (Ni-Fe) while resisting full coastal ocean hydrostatic pressure.'
  );

  const pFoundation = createPartDef(parts, {
    id: 'seabed_foundation',
    name: '8× Bedrock Anchor Piers, Raft Floor & Drydock Blocks',
    category: 'Seabed Anchors',
    color: '#64748b',
    dimensionsMm: '8× [4,800 × 3,800 × 4,800 mm] Bedrock Piers · 78×40×2.4m Raft',
    materialSpec: 'Rock-Socketed Gravity-Base Concrete Piers + Buttresses + Sumps',
    toleranceSpec: 'Zero wave motion · Permanently fixed at -36m coastal seabed',
    description:
      'Eight massive rock-socketed concrete foundation piers and exterior counterfort buttresses permanently fix the stationary seabed factory to coastal bedrock beneath ocean waves, with recessed dewatering sumps and Turtle keel blocks inside.',
  });
  const pPressureRoof = createPartDef(parts, {
    id: 'pressure_roof',
    name: 'Stationary Pressure Vault Roof & Acrylic Skylights',
    category: 'Pressure Roof',
    color: '#94a3b8',
    dimensionsMm: '58,600 × 29,200 mm Arch-Ribbed Concrete Roof · 4× Acrylic Skylights',
    materialSpec: 'Reinforced UHPC Arch Pressure Vault + 220mm Acrylic Viewports',
    toleranceSpec: 'Rated 4.5 bar (-36m ocean depth) · Toggle Cutaway for clear top view',
    description:
      'Fixed arched reinforced-concrete pressure vault roof holding back 8m+ of coastal seawater above the dry print chamber, fitted with four thick armored acrylic observation skylights and interior chamber floodlights.',
  });
  const pGantryVault = createPartDef(parts, {
    id: 'gantry_vault',
    name: 'Retractable 3DCP Gantry & Watertight Forward Vault',
    category: '3DCP Printer',
    color: '#eab308',
    dimensionsMm: '28.4m Span Bridge at +23.0m · 12m Sealed Garage + Reprint Laser',
    materialSpec: 'Twin-Girder 3DCP Bridge + 2K Print/Scarify Head + Bulkhead Door',
    toleranceSpec: '+1.52m clear above Turtle Captain’s Mast · Auto-stows before flood',
    description:
      'Internal 3D concrete printer gantry riding wing-wall rails at +23.0m (+6.32m above Turtle Flight Deck, +1.52m above Captain’s radar mast), retracting behind a pressure-tight bulkhead before flooding and re-deploying after draining dry for scarify/reprint repairs.',
  });
  const pSeaGate = createPartDef(parts, {
    id: 'sea_lock_gate',
    name: 'Subsea Pressure-Lock Launch Gate & Equalizing Sluices',
    category: 'Subsea Lock',
    color: '#f97316',
    dimensionsMm: '28,000 × 22,800 × 950 mm Pressure-Lock Door (91° Open)',
    materialSpec: 'Duplex Marine Steel & UHPC Subsea Lock Gate (4.5 bar rated)',
    toleranceSpec: '+2.10m/side & +3.72m overhead clear of Turtle · Flood-equalized',
    description:
      'Massive west-end subsea pressure-lock door holding back -36m coastal ocean pressure during dry printing; equalizes at 100% chamber flood and opens flat so certified Turtles swim directly out underwater.',
  });
  const pBatching = createPartDef(parts, {
    id: 'subsea_shore_plant',
    name: 'Subsea Shore Conduit Manifold, Wing Silos & Crusher',
    category: 'Factory Plant',
    color: '#38bdf8',
    dimensionsMm: '4× Subsea Shore Pipes · Enclosed Wing-Wall 2K Silos · Crusher · Airlock',
    materialSpec: 'Rigid Seabed Slurry/HV/Air Conduits + Pressure-Rated 2K Batching',
    toleranceSpec: 'Closed-loop shore supply + concrete crushing/reprinting + 4 MWh BMS',
    description:
      'Rigid coastal seabed pipelines feed UHPC slurry, carbon-cement, 13.8 kV shore power, and 4,500 PSI air directly into enclosed pressure-rated wing-wall batching galleries, aggregate recycler, 4 MWh concrete-battery BMS, and personnel wet-transfer airlock.',
  });
  const pDewater = createPartDef(parts, {
    id: 'turbopump_system',
    name: '4× FC-2400WC High-Head Subsea Dewatering Turbopumps',
    category: 'Hydraulics',
    color: '#0ea5e9',
    dimensionsMm: '4× Ø2,400 × 3,100 mm · 192,000 L/min Against -36m Ocean Head',
    materialSpec: 'Wing-Wall High-Head Centrifugal Turbopumps & Equalizing Headers',
    toleranceSpec: 'Drains 58×28.4×24m chamber bone-dry in 28 min · Floods in 18 min',
    description:
      'Four high-head dewatering turbopumps embedded inside the 5.8m thick vault wing walls pump the entire print chamber bone-dry against full -36m coastal ocean hydrostatic head for dry inspection and reprinting.',
  });
  const pBasinWater = createPartDef(parts, {
    id: 'basin_water',
    name: 'Floodable Chamber Water & Acoustic Leak-Test Ring',
    category: 'Testing',
    color: '#06b6d4',
    dimensionsMm: '58,000 × 28,400 × 24,200 mm Controlled Subsea Wet-Test Volume',
    materialSpec: 'Pressurized Seawater Test Volume + Hydrophone/Dielectric Scan Ring',
    toleranceSpec: '0% Bone-Dry → 60% Leak Test → 100% (-36m) Pressurized Dive Check',
    description:
      'Independent interior test chamber water volume that floods to 60% for flotation/seepage leak checks and 100% (-36m full ambient pressure) for submerged dive verification, then drains completely dry for hull reprinting.',
  });
  const pDockedTurtle = createPartDef(parts, {
    id: 'docked_turtle',
    name: 'Real 48m Turtle (with Captain’s & Flight Deck) in Vault',
    category: 'Deployed Asset',
    color: '#10b981',
    dimensionsMm: '48,000 × 23,800 × 18,600 mm (incl. Captain’s Deck & Radar Mast)',
    materialSpec: 'Full 8-Layer Concrete Battery Turtle + 2× Mothers + 4× Daughters',
    toleranceSpec: '+5.0m fore/aft · +2.30m/side · +1.52m below gantry rail',
    description:
      'Reuses the actual 48m flow-through Turtle (complete with panoramic Captain’s Deck, marked Flight Deck, 2× Mothers, and 4× Daughters!) undergoing dry 3DCP printing, flooded leak testing, -36m dive testing, subsea launch, or dry reprinting.',
  });
  const pBallast = createPartDef(parts, {
    id: 'ballast_zones',
    name: '3-Zone Gravity-Base Pressure Wall Chambers (22,600t)',
    category: 'Hydrostatics',
    color: '#22d3ee',
    dimensionsMm: 'Z1 Foundation Raft (9,800t) · Z2 Wing Vaults (9,400t) · Z3 Trim (3,400t)',
    materialSpec: 'Permanently Flooded Gravity-Base Concrete/Seawater Counterweight',
    toleranceSpec: 'Resists upward buoyancy even when 58×28.4m chamber is pumped bone-dry',
    description:
      'Massive gravity-base rock-ballast and flooded counterweight chambers inside the stationary concrete walls anchor the entire vault down against upward buoyancy force when the interior print hall is pumped completely bone-dry at -36m depth.',
  });

  const cradleGroup = new THREE.Group();
  root.add(cradleGroup);

  const hullGroup = new THREE.Group();
  root.add(hullGroup);

  const steelMat = createClippedSteelMat(mats.hullClipPlane);
  const tendonMat = createTendonMat(mats.hullClipPlane);
  const stealthMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.45,
    metalness: 0.62,
    clippingPlanes: [mats.hullClipPlane],
  });
  const deckSteelMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.65,
    metalness: 0.52,
    clippingPlanes: [mats.hullClipPlane],
  });
  const bedrockPierMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.9,
    metalness: 0.12,
    clippingPlanes: [mats.hullClipPlane],
  });
  const yellowMat = new THREE.MeshStandardMaterial({
    color: 0xeab308,
    roughness: 0.36,
    metalness: 0.4,
    clippingPlanes: [mats.hullClipPlane],
  });
  const amberMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.32,
    metalness: 0.65,
    clippingPlanes: [mats.hullClipPlane],
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.25,
    metalness: 0.88,
    clippingPlanes: [mats.hullClipPlane],
  });
  const siloMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.5,
    metalness: 0.55,
    clippingPlanes: [mats.hullClipPlane],
  });
  const carbonSiloMat = new THREE.MeshStandardMaterial({
    color: 0x1c2028,
    roughness: 0.55,
    metalness: 0.35,
    clippingPlanes: [mats.hullClipPlane],
  });
  const cyanGlowMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.58,
    clippingPlanes: [mats.hullClipPlane],
  });
  const chamberLightMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xe0f2fe,
    emissiveIntensity: 0.85,
    clippingPlanes: [mats.hullClipPlane],
  });
  const emeraldGlowMat = new THREE.MeshBasicMaterial({
    color: 0x10b981,
    transparent: true,
    opacity: 0.85,
    clippingPlanes: [mats.hullClipPlane],
  });
  const reprintLaserMat = new THREE.MeshBasicMaterial({
    color: 0xf97316,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    clippingPlanes: [mats.hullClipPlane],
  });
  const skylightGlassMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0369a1,
    emissiveIntensity: 0.14,
    roughness: 0.08,
    metalness: 0.18,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    side: THREE.DoubleSide,
    clippingPlanes: [mats.hullClipPlane],
  });

  // 1. Build Watertight 8-Layer Structural Concrete Battery Rectangular Pressure-Vault Walls (78 × 40 × 28 m)
  const { layers, ionSystem } = buildLayeredBatteryHull({
    vesselId: 'factory',
    spec,
    mats,
    hullGroup,
    mode: 'full',
    wallParts,
    shearZigzags: 58,
    lightTopThresholdV: 0.9,
    getLayerContours: (v) => ({
      outer: buildFactoryLayerContours(v, 0),
      inner: buildFactoryLayerContours(v, spec.wallOffset ?? 1.15),
    }),
  });

  // 2. Stationary Gravity-Base Bedrock Foundation Piers, Counterfort Buttresses, Floor Raft & Drydock Blocks
  const deckGroup = new THREE.Group();
  hullGroup.add(deckGroup);
  const basinFloorY = WORLD_CONSTANTS.bedY + FACTORY_LAYOUT.basinFloorOffsetY; // bedY + 2.40m
  const topWallY = WORLD_CONSTANTS.bedY + spec.hullHeightM; // bedY + 28.0m

  const keelRaftSlab = createPlanDeckSlab(
    buildFactoryOuterFootprintShape(0.0, 0.02),
    FACTORY_LAYOUT.basinFloorOffsetY + WORLD_CONSTANTS.bedY,
    basinFloorY,
    mats.concreteInnerMat
  );
  deckGroup.add(keelRaftSlab);

  const topWallCap = createPlanDeckSlab(
    buildFactoryWallCapShape(1.0, 0.02),
    0.42,
    topWallY + 0.04,
    mats.lightConcreteTopMat
  );
  deckGroup.add(topWallCap);

  // 8 Massive Rock-Socketed Concrete Bedrock Anchor Piers + Exterior Hydrostatic Counterfort Buttresses!
  for (const px of [-31.0, -8.0, 16.0, 40.0]) {
    for (const side of [-1, 1]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(5.2, 4.4, 5.2), bedrockPierMat);
      pier.position.set(px, WORLD_CONSTANTS.bedY - 1.6, side * (FACTORY_LAYOUT.wingWallOuterZ + 0.6));
      pier.receiveShadow = true;
      deckGroup.add(pier);

      // Exterior diagonal concrete counterfort buttress bracing the 28m pressure wall against -36m seawater!
      const buttress = new THREE.Mesh(new THREE.BoxGeometry(2.4, 24.5, 2.2), bedrockPierMat);
      buttress.position.set(px, WORLD_CONSTANTS.bedY + 12.2, side * (FACTORY_LAYOUT.wingWallOuterZ + 0.95));
      deckGroup.add(buttress);
    }
  }
  // Wide bedrock concrete apron skirt grounding the entire 78×40m facility flush to coastal seabed (Y = 0)
  const bedrockApron = new THREE.Mesh(new THREE.BoxGeometry(84.0, 1.2, 46.5), bedrockPierMat);
  bedrockApron.position.set(4.1, -0.35, 0);
  bedrockApron.receiveShadow = true;
  deckGroup.add(bedrockApron);

  // Recessed Steel Dewatering Drain Trenches, Sump Grates, Maintenance Catwalks & Post-Tension Tendons
  for (const side of [-1, 1]) {
    const drainTrench = new THREE.Mesh(new THREE.BoxGeometry(55.0, 0.08, 1.45), stealthMat);
    drainTrench.position.set(FACTORY_LAYOUT.basinCenterX, basinFloorY + 0.02, side * 6.9);
    deckGroup.add(drainTrench);

    for (let gx = -30.0; gx <= 20.0; gx += 10.0) {
      const sumpGrate = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.1, 1.2), cyanGlowMat);
      sumpGrate.position.set(gx, basinFloorY + 0.03, side * 6.9);
      deckGroup.add(sumpGrate);
    }

    // Inner wing-wall maintenance catwalk + bright dry-chamber LED light strip!
    const sideWalk = new THREE.Mesh(new THREE.BoxGeometry(56.8, 0.2, 1.2), deckSteelMat);
    sideWalk.position.set(FACTORY_LAYOUT.basinCenterX, basinFloorY + 11.2, side * (FACTORY_LAYOUT.wingWallInnerZ - 0.6));
    deckGroup.add(sideWalk);

    const wallLedStrip = new THREE.Mesh(new THREE.BoxGeometry(55.5, 0.24, 0.28), chamberLightMat);
    wallLedStrip.position.set(FACTORY_LAYOUT.basinCenterX, topWallY - 2.6, side * (FACTORY_LAYOUT.wingWallInnerZ - 0.16));
    deckGroup.add(wallLedStrip);

    // Post-tension longitudinal tie-tendons running inside the 5.8m concrete pressure walls
    const sLow = getFactorySection(0.14, 0.55);
    const sHigh = getFactorySection(0.92, 0.55);
    for (const s of [sLow, sHigh]) {
      const bar = new THREE.Mesh(
        new THREE.TubeGeometry(
          new THREE.LineCurve3(
            new THREE.Vector3(-33.5, s.y, side * FACTORY_LAYOUT.wingWallCenterZ),
            new THREE.Vector3(41.0, s.y, side * FACTORY_LAYOUT.wingWallCenterZ)
          ),
          2,
          0.08,
          6,
          false
        ),
        tendonMat
      );
      deckGroup.add(bar);
    }
  }

  // Fitted Drydock Keel Blocks on Chamber Floor matching Turtle's twin outer sponsons & center pier!
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x78502e,
    roughness: 0.9,
    clippingPlanes: [mats.hullClipPlane],
  });
  for (let x = -25.0; x <= 15.0; x += 8.0) {
    for (const side of [-1, 1]) {
      const block = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.48, 2.35), woodMat);
      block.position.set(x, basinFloorY + 0.24, side * TURTLE_LAYOUT.outerSponsonCenterZ);
      deckGroup.add(block);
    }
    const cBlock = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.48, 1.1), woodMat);
    cBlock.position.set(x, basinFloorY + 0.24, 0);
    deckGroup.add(cBlock);
  }
  registerToPart('factory', pFoundation, deckGroup);

  // 3. Watertight Forward 3DCP Gantry Vault (X = +24..+36m) & Retractable Internal 3DCP Gantry Bridge (+23.0m!)
  const gantryVaultGroup = new THREE.Group();
  hullGroup.add(gantryVaultGroup);
  const railY = WORLD_CONSTANTS.bedY + FACTORY_LAYOUT.gantryRailOffsetY; // bedY + 23.00m (+1.52m above Turtle Captain's Mast!)

  for (const side of [-1, 1]) {
    const railBeam = new THREE.Mesh(new THREE.BoxGeometry(66.5, 0.72, 0.56), deckSteelMat);
    railBeam.position.set(1.0, railY - 0.36, side * (FACTORY_LAYOUT.wingWallInnerZ - 0.28));
    gantryVaultGroup.add(railBeam);

    const railTrack = new THREE.Mesh(new THREE.BoxGeometry(66.5, 0.14, 0.24), chromeMat);
    railTrack.position.set(1.0, railY + 0.04, side * (FACTORY_LAYOUT.wingWallInnerZ - 0.28));
    gantryVaultGroup.add(railTrack);
  }

  // Watertight Forward Gantry Vault Header + Vertical Pressure Bulkhead Door at X = +24.2m
  const vaultHeader = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.6, 28.6), stealthMat);
  vaultHeader.position.set(FACTORY_LAYOUT.gantryVaultStartX + 0.2, topWallY - 0.8, 0);
  gantryVaultGroup.add(vaultHeader);

  const vaultSill = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.55, 28.6), amberMat);
  vaultSill.position.set(FACTORY_LAYOUT.gantryVaultStartX + 0.2, railY - 3.6, 0);
  gantryVaultGroup.add(vaultSill);

  const factoryVaultDoor = new THREE.Group();
  const vaultDoorOpenY = topWallY - 0.15;
  const vaultDoorClosedY = railY - 0.35;
  factoryVaultDoor.position.set(FACTORY_LAYOUT.gantryVaultStartX + 0.1, vaultDoorOpenY, 0);
  const vDoorPlate = new THREE.Mesh(new THREE.BoxGeometry(0.46, 6.4, 28.0), stealthMat);
  factoryVaultDoor.add(vDoorPlate);
  const vDoorStripe = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.38, 27.6), amberMat);
  vDoorStripe.position.set(0, -2.85, 0);
  factoryVaultDoor.add(vDoorStripe);
  gantryVaultGroup.add(factoryVaultDoor);

  // Retractable Subsea 3DCP Twin-Girder Printer Bridge (X = -5.0m print -> +30.0m stowed in sealed vault!)
  const factoryGantryBridge = new THREE.Group();
  factoryGantryBridge.position.set(FACTORY_LAYOUT.basinCenterX, railY + 0.45, 0);
  gantryVaultGroup.add(factoryGantryBridge);

  for (const dx of [-0.66, 0.66]) {
    const girder = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.1, 27.8), yellowMat);
    girder.position.set(dx, 0.38, 0);
    factoryGantryBridge.add(girder);
  }
  for (const side of [-1, 1]) {
    const endTruck = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.78, 0.88), stealthMat);
    endTruck.position.set(0, -0.02, side * (FACTORY_LAYOUT.wingWallInnerZ - 0.4));
    factoryGantryBridge.add(endTruck);
  }

  const factoryGantryTrolley = new THREE.Group();
  factoryGantryBridge.add(factoryGantryTrolley);
  const trolleyBox = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.78, 1.9), stealthMat);
  trolleyBox.position.set(0, 0.34, 0);
  factoryGantryTrolley.add(trolleyBox);

  const mastCol = new THREE.Mesh(new THREE.BoxGeometry(0.4, 4.2, 0.4), chromeMat);
  mastCol.position.set(0, -2.0, 0);
  factoryGantryTrolley.add(mastCol);

  const nozzleHead = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.24, 0.95, 14), yellowMat);
  nozzleHead.position.set(0, -4.2, 0);
  factoryGantryTrolley.add(nozzleHead);

  const factoryReprintBeam = new THREE.Mesh(new THREE.ConeGeometry(1.9, 6.2, 16, 1, true), reprintLaserMat);
  factoryReprintBeam.position.set(0, -7.6, 0);
  factoryReprintBeam.visible = false;
  factoryGantryTrolley.add(factoryReprintBeam);
  registerToPart('factory', pGantryVault, gantryVaultGroup);

  // 4. Stationary Armored Pressure Vault Roof with 4 Thick Acrylic Observation Skylights (Toggleable Cutaway!)
  const factoryVaultRoof = new THREE.Group();
  hullGroup.add(factoryVaultRoof);
  const roofY = WORLD_CONSTANTS.bedY + FACTORY_LAYOUT.roofDomeOffsetY; // bedY + 27.60m

  // Massive Concrete-Steel Transverse Pressure Vault Arch Ribs resisting -36m coastal ocean pressure
  const ribSpanZ = FACTORY_LAYOUT.basinWidthM + 2.2; // 30.6m spanning across both 5.8m wing walls
  for (let rx = -34.0; rx <= 24.0; rx += 11.6) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.35, ribSpanZ), mats.lightConcreteTopMat);
    rib.position.set(rx, roofY + 0.45, 0);
    factoryVaultRoof.add(rib);

    const archCap = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.48, ribSpanZ - 1.2), stealthMat);
    archCap.position.set(rx, roofY + 1.15, 0);
    factoryVaultRoof.add(archCap);
  }
  // Longitudinal steel skylight framing spine along centerline & wing edges
  for (const lz of [-14.4, 0, 14.4]) {
    const spine = new THREE.Mesh(new THREE.BoxGeometry(59.4, 0.72, 0.92), stealthMat);
    spine.position.set(FACTORY_LAYOUT.basinCenterX, roofY + 0.35, lz);
    factoryVaultRoof.add(spine);
  }
  // 4×2 Thick Armored Acrylic Subsea Observation Skylight Panes (so you can see right into the dry illuminated chamber!)
  const skylightPane = new THREE.Mesh(
    new THREE.BoxGeometry(FACTORY_LAYOUT.basinLengthM + 0.4, 0.24, FACTORY_LAYOUT.basinWidthM + 0.4),
    skylightGlassMat
  );
  skylightPane.position.set(FACTORY_LAYOUT.basinCenterX, roofY + 0.28, 0);
  factoryVaultRoof.add(skylightPane);

  // Illuminated Perimeter Pressure-Seal Status Strip around the entire skylight roof
  for (const side of [-1, 1]) {
    const roofLed = new THREE.Mesh(new THREE.BoxGeometry(58.4, 0.16, 0.26), cyanGlowMat);
    roofLed.position.set(FACTORY_LAYOUT.basinCenterX, roofY + 0.82, side * 14.4);
    factoryVaultRoof.add(roofLed);
  }
  registerToPart('factory', pPressureRoof, factoryVaultRoof);

  // Permanent Solid Concrete Pressure Roof over East Forward Gantry Garage & Plant Vault (X = +24..+42.85m)
  const eastGarageRoof = new THREE.Mesh(new THREE.BoxGeometry(19.0, 0.85, 39.8), mats.lightConcreteTopMat);
  eastGarageRoof.position.set(33.4, topWallY + 0.25, 0);
  deckGroup.add(eastGarageRoof);

  // 5. Full-Width West Subsea Pressure-Lock Launch Gate (Hinged at X = -34.6m, Y = bedY + 2.15m)
  const seaGateGroup = new THREE.Group();
  hullGroup.add(seaGateGroup);
  const factorySeaGate = new THREE.Group();
  factorySeaGate.position.set(FACTORY_LAYOUT.seaGateX, WORLD_CONSTANTS.bedY + 2.15, 0);
  const sgH = FACTORY_LAYOUT.seaGateHeightM + 0.4;
  const sgW = FACTORY_LAYOUT.seaGateWidthM + 0.2;
  const gateLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.95, sgH, sgW), stealthMat);
  gateLeaf.position.set(0, sgH * 0.5, 0);
  factorySeaGate.add(gateLeaf);
  for (let ry = 3.5; ry <= 21.0; ry += 3.5) {
    const stiffener = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.48, sgW - 0.4), deckSteelMat);
    stiffener.position.set(0, ry, 0);
    factorySeaGate.add(stiffener);
  }
  const gateStripe = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.54, sgW - 0.6), amberMat);
  gateStripe.position.set(0, sgH - 0.72, 0);
  factorySeaGate.add(gateStripe);
  // Dual Pressure-Equalizing Bypass Sluice Valves on the Subsea Lock Door
  for (const sz of [-7.5, 7.5]) {
    const sluice = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 1.35, 14), cyanGlowMat);
    sluice.rotation.z = Math.PI / 2;
    sluice.position.set(0, 4.2, sz);
    factorySeaGate.add(sluice);
  }
  seaGateGroup.add(factorySeaGate);
  registerToPart('factory', pSeaGate, seaGateGroup);

  // 6. Subsea Shore Pipeline Manifold, Enclosed Pressure-Rated Wing-Wall Silos, Crusher & Wet-Transfer Airlock!
  // ZERO ship superstructure, ZERO surface helipad, ZERO mooring fairleads!
  const outfittingGroup = new THREE.Group();
  hullGroup.add(outfittingGroup);
  const portZ = FACTORY_LAYOUT.wingWallCenterZ; // +17.1m
  const stbdZ = -FACTORY_LAYOUT.wingWallCenterZ; // -17.1m

  // Armored Subsea Shore Conduit Bulkhead Manifold on East Back Wall (X = +42.85m, receiving coastal seabed pipes!)
  const manifoldBlock = new THREE.Mesh(new THREE.BoxGeometry(2.4, 9.5, 18.0), stealthMat);
  manifoldBlock.position.set(43.6, WORLD_CONSTANTS.bedY + 6.5, 0);
  outfittingGroup.add(manifoldBlock);
  const shorePipeConfigs: [number, number, THREE.Material][] = [
    [-6.0, 0.58, siloMat], // Basalt-UHPC Dry Slurry Shore Line
    [-2.0, 0.52, carbonSiloMat], // Carbon-Cement Slurry Shore Line
    [2.0, 0.42, amberMat], // 13.8 kV High-Voltage Shore Power Umbilical
    [6.0, 0.46, cyanGlowMat], // 4,500 PSI Dewatering / Blowback Air Line
  ];
  for (const [pz, pRad, pMat] of shorePipeConfigs) {
    const flange = new THREE.Mesh(new THREE.CylinderGeometry(pRad + 0.25, pRad + 0.25, 1.2, 16), chromeMat);
    flange.rotation.z = Math.PI / 2;
    flange.position.set(45.1, WORLD_CONSTANTS.bedY + 4.8, pz);
    outfittingGroup.add(flange);
    const valve = new THREE.Mesh(new THREE.TorusGeometry(pRad + 0.35, 0.12, 8, 16), amberMat);
    valve.rotation.y = Math.PI / 2;
    valve.position.set(45.6, WORLD_CONSTANTS.bedY + 4.8, pz);
    outfittingGroup.add(valve);
    const stub = new THREE.Mesh(new THREE.CylinderGeometry(pRad, pRad, 4.5, 14), pMat);
    stub.rotation.z = Math.PI / 2;
    stub.position.set(47.2, WORLD_CONSTANTS.bedY + 4.8, pz);
    outfittingGroup.add(stub);
  }

  // Low-Profile Pressure-Rated Subsea 2K Silo Vault Domes & Aggregate Crusher recessed atop the 5.8m Port Wing Wall
  for (const sx of [16.0, 6.0]) {
    const uhpcVault = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.2, 3.6, 20), siloMat);
    uhpcVault.position.set(sx, topWallY + 1.8, portZ);
    outfittingGroup.add(uhpcVault);
    const domeCap = new THREE.Mesh(new THREE.SphereGeometry(2.1, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), amberMat);
    domeCap.position.set(sx, topWallY + 3.6, portZ);
    outfittingGroup.add(domeCap);
  }
  const carbonVault = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 1.95, 3.2, 18), carbonSiloMat);
  carbonVault.position.set(-4.0, topWallY + 1.6, portZ);
  outfittingGroup.add(carbonVault);
  const elecVault = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.65, 2.8, 16), cyanGlowMat);
  elecVault.position.set(-12.5, topWallY + 1.4, portZ);
  outfittingGroup.add(elecVault);

  // Enclosed Subsea Concrete Aggregate Crusher & Reprint Recycling Chamber (Port Aft Wing)
  const crusherVault = new THREE.Mesh(new THREE.BoxGeometry(7.2, 3.2, 3.8), stealthMat);
  crusherVault.position.set(-23.0, topWallY + 1.6, portZ);
  outfittingGroup.add(crusherVault);
  const crusherStripe = new THREE.Mesh(new THREE.BoxGeometry(7.3, 0.35, 3.9), amberMat);
  crusherStripe.position.set(-23.0, topWallY + 2.8, portZ);
  outfittingGroup.add(crusherStripe);

  // Armored Subsea Telemetry Pod, Acoustic Transponders & Personnel Wet-Transfer Airlock on East Roof (100% Underwater!)
  const subseaCtrlDome = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.8, 3.0, 20), stealthMat);
  subseaCtrlDome.position.set(33.5, topWallY + 1.8, -6.5);
  outfittingGroup.add(subseaCtrlDome);
  const subseaViewport = new THREE.Mesh(new THREE.CylinderGeometry(4.32, 4.32, 0.72, 20), cyanGlowMat);
  subseaViewport.position.set(33.5, topWallY + 2.2, -6.5);
  outfittingGroup.add(subseaViewport);

  // Subsea Personnel Rescue / Dry-Transfer Docking Airlock Skirt (for Submarine/ROV crew transfer!)
  const airlockTrunk = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.5, 2.6, 18), deckSteelMat);
  airlockTrunk.position.set(33.5, topWallY + 1.6, 7.5);
  outfittingGroup.add(airlockTrunk);
  const airlockRing = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.18, 8, 22), yellowMat);
  airlockRing.rotation.x = Math.PI / 2;
  airlockRing.position.set(33.5, topWallY + 2.95, 7.5);
  outfittingGroup.add(airlockRing);

  // Corner Subsea Navigation / Acoustic Positioning Transponder Beacons (green subsea strobes)
  for (const bx of [-33.5, 41.5]) {
    for (const side of [-1, 1]) {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 2.6, 10), deckSteelMat);
      mast.position.set(bx, topWallY + 1.5, side * (FACTORY_LAYOUT.wingWallOuterZ - 1.2));
      outfittingGroup.add(mast);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), emeraldGlowMat);
      beacon.position.set(bx, topWallY + 2.95, side * (FACTORY_LAYOUT.wingWallOuterZ - 1.2));
      outfittingGroup.add(beacon);
    }
  }

  // High-Voltage 4 MWh Concrete-Battery Subsea BMS Substation
  const factoryBms = createMarineBmsUnit(mats.hullClipPlane, 2.6);
  factoryBms.position.set(33.0, topWallY + 1.5, 0);
  outfittingGroup.add(factoryBms);

  // Starboard Wing-Wall High-Pressure Dewatering Surge Tanks
  for (const tx of [-18.0, -4.0, 10.0]) {
    const hpaTank = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 9.5, 16), amberMat);
    hpaTank.rotation.z = Math.PI / 2;
    hpaTank.position.set(tx, topWallY + 1.4, stbdZ);
    outfittingGroup.add(hpaTank);
  }
  registerToPart('factory', pBatching, outfittingGroup);
  registerToPart('factory', wallParts.pCollectors, factoryBms);

  // 7. 4× FC-2400WC High-Head Subsea Dewatering Turbopumps inside the 5.8m Wing Walls
  const turbopumpGroup = new THREE.Group();
  hullGroup.add(turbopumpGroup);
  const factoryPumpImpellers: THREE.Object3D[] = [];
  const factoryPumpPlumes: THREE.Object3D[] = [];

  for (const side of [-1, 1]) {
    const wz = side * FACTORY_LAYOUT.wingWallCenterZ;
    for (const px of [-26.0, 12.0]) {
      const fPump = createScaledTurbopumpAssembly({
        diameterM: 2.3,
        lengthM: 2.9,
        clip: mats.hullClipPlane,
        finCount: 8,
        includeJetPlume: true,
        detailLevel: 'compact',
      });
      fPump.group.position.set(px, WORLD_CONSTANTS.bedY + 4.6, wz);
      turbopumpGroup.add(fPump.group);
      factoryPumpImpellers.push(fPump.impeller);
      factoryPumpPlumes.push(fPump.jetPlume);
    }
    const headerPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 54.0, 12), cyanGlowMat);
    headerPipe.rotation.z = Math.PI / 2;
    headerPipe.position.set(-5.0, WORLD_CONSTANTS.bedY + 4.6, side * (FACTORY_LAYOUT.wingWallInnerZ + 1.1));
    turbopumpGroup.add(headerPipe);
  }
  registerToPart('factory', pDewater, turbopumpGroup);

  // 8. Independent Floodable Chamber Water Volume (0% Bone-Dry ↔ 100% -36m Full Flood!) + Leak-Test Scan Ring!
  const basinWaterGroup = new THREE.Group();
  hullGroup.add(basinWaterGroup);
  const basinWaterMaxH = 24.4;
  const basinWaterGeo = new THREE.BoxGeometry(
    FACTORY_LAYOUT.basinLengthM - 0.3,
    basinWaterMaxH,
    FACTORY_LAYOUT.basinWidthM - 0.35
  );
  basinWaterGeo.translate(0, basinWaterMaxH * 0.5, 0);
  const factoryBasinWater = new THREE.Mesh(
    basinWaterGeo,
    new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      emissive: 0x075985,
      emissiveIntensity: 0.34,
      roughness: 0.14,
      metalness: 0.22,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
      clippingPlanes: [mats.hullClipPlane],
      side: THREE.DoubleSide,
    })
  );
  factoryBasinWater.position.set(FACTORY_LAYOUT.basinCenterX, basinFloorY + 0.04, 0);
  factoryBasinWater.scale.y = 0.001;
  factoryBasinWater.visible = false;
  basinWaterGroup.add(factoryBasinWater);

  // Acoustic Hydrophone & Dielectric Leak-Test Scan Ring sweeping vertically around Turtle!
  const factoryLeakRing = new THREE.Group();
  factoryLeakRing.position.set(FACTORY_LAYOUT.basinCenterX, basinFloorY + 5.0, 0);
  factoryLeakRing.visible = false;
  const ringL = 50.6;
  const ringW = 25.4;
  for (const side of [-1, 1]) {
    const barX = new THREE.Mesh(new THREE.BoxGeometry(ringL, 0.26, 0.26), emeraldGlowMat);
    barX.position.set(0, 0, side * ringW * 0.5);
    factoryLeakRing.add(barX);
    const barZ = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, ringW), emeraldGlowMat);
    barZ.position.set(side * ringL * 0.5, 0, 0);
    factoryLeakRing.add(barZ);
  }
  basinWaterGroup.add(factoryLeakRing);
  registerToPart('factory', pBasinWater, basinWaterGroup);

  // 9. REAL REUSED 48m FLOW-THROUGH TURTLE (WITH CAPTAIN'S DECK & MARKED FLIGHT DECK!) INSIDE THE SUBSEA VAULT!
  const dockedTurtleGroup = new THREE.Group();
  hullGroup.add(dockedTurtleGroup);
  const turtleBasePos = new THREE.Vector3(
    FACTORY_LAYOUT.basinCenterX,
    WORLD_CONSTANTS.bedY + FACTORY_LAYOUT.turtleSkidTopOffsetY,
    0
  );
  const dockedTurtleWrap = new THREE.Group();
  dockedTurtleWrap.position.copy(turtleBasePos);
  const realTurtle = buildTurtleAssembly(mats, 'docked', anisotropy);
  realTurtle.hullGroup.position.y = -WORLD_CONSTANTS.bedY;
  dockedTurtleWrap.add(realTurtle.hullGroup);
  dockedTurtleGroup.add(dockedTurtleWrap);
  registerToPart('factory', pDockedTurtle, dockedTurtleGroup);
  factoryPumpImpellers.push(...(realTurtle.bayRig.pumpImpellers as THREE.Object3D[]));
  factoryPumpPlumes.push(...(realTurtle.bayRig.pumpPlumes as THREE.Object3D[]));

  // 10. 3-Zone Gravity-Base Counterweight Ballast Chambers (22,600t)
  const ballastMeshes = buildZonedBallastVolumes(hullGroup, spec, mats);
  ballastMeshes.forEach((bm) => registerToPart('factory', pBallast, bm));

  // 11. Architectural CAD Dimension Callouts
  const dimensionGroup = new THREE.Group();
  hullGroup.add(dimensionGroup);
  addDimensionCallout(
    dimensionGroup,
    new THREE.Vector3(-34.6, topWallY + 1.8, 21.2),
    new THREE.Vector3(42.85, topWallY + 1.8, 21.2),
    'STATIONARY SEABED VAULT 78.000 m (-36m DEPTH)',
    0x38bdf8,
    '#38bdf8',
    new THREE.Vector3(0, 1.3, 0.4),
    1.8
  );
  addDimensionCallout(
    dimensionGroup,
    new THREE.Vector3(44.8, topWallY + 1.8, -20.0),
    new THREE.Vector3(44.8, topWallY + 1.8, 20.0),
    'WIDTH 40.000 m (5.8m PRESSURE WALLS)',
    0xf59e0b,
    '#fbbf24',
    new THREE.Vector3(1.0, 1.3, 0),
    1.8
  );
  addDimensionCallout(
    dimensionGroup,
    new THREE.Vector3(-36.5, WORLD_CONSTANTS.bedY, 21.0),
    new THREE.Vector3(-36.5, topWallY, 21.0),
    'HEIGHT 28.000 m (100% UNDERWATER)',
    0xa78bfa,
    '#c4b5fd',
    new THREE.Vector3(-2.8, 0, 0.4),
    1.65
  );
  addDimensionCallout(
    dimensionGroup,
    new THREE.Vector3(FACTORY_LAYOUT.basinStartX, topWallY + 2.0, -14.2),
    new THREE.Vector3(FACTORY_LAYOUT.basinEndX, topWallY + 2.0, -14.2),
    'DRAINABLE PRINT/TEST VAULT 58.0×28.4m',
    0x10b981,
    '#34d399',
    new THREE.Vector3(0, 1.4, 0),
    1.65
  );

  const iso20Group = new THREE.Group();
  const iso40Group = new THREE.Group();
  iso20Group.visible = false;
  iso40Group.visible = false;
  hullGroup.add(iso20Group, iso40Group);

  const bayRig = {
    gantryVaultGroup,
    factoryVaultDoor,
    vaultDoorOpenY,
    vaultDoorClosedY,
    factoryGantryBridge,
    factoryGantryTrolley,
    factoryReprintBeam,
    factoryVaultRoof,
    roofBaseY: 0,
    seaGateGroup,
    factorySeaGate,
    basinWaterGroup,
    factoryBasinWater,
    basinWaterMaxH,
    basinFloorY,
    factoryLeakRing,
    dockedTurtleGroup,
    dockedTurtleWrap,
    turtleBasePos,
    turbopumpGroup,
    pumpImpellers: factoryPumpImpellers,
    pumpPlumes: factoryPumpPlumes,
  };

  return {
    spec,
    root,
    cradleGroup,
    hullGroup,
    dimensionGroup,
    iso20Group,
    iso40Group,
    layers,
    deckGroup,
    outfittingGroup,
    ballastMeshes,
    ionSystem,
    parts,
    bayRig,
  };
}
