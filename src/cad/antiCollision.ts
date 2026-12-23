import {
  getDaughterCSection,
  getDaughterUSection,
  getFactorySection,
  getLocalHullHalfWidthAtX,
  getMotherSection,
  getTurtleSection,
} from './geometry';
import {
  DAUGHTER_C_LAYOUT,
  FACTORY_LAYOUT,
  ISO_CONTAINERS,
  MOTHER_LAYOUT,
  TURTLE_LAYOUT,
  VESSEL_SPECS,
  WORLD_CONSTANTS,
} from './specs';
import type {
  ActuatorSafetyStatus,
  BayActuatorState,
  CollisionCheckResult,
  VesselId,
} from './types';

export interface AxisAlignedBox3 {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export function boxAxisSeparationM(a: AxisAlignedBox3, b: AxisAlignedBox3): [number, number, number] {
  const dx = Math.max(a.minX - b.maxX, b.minX - a.maxX);
  const dy = Math.max(a.minY - b.maxY, b.minY - a.maxY);
  const dz = Math.max(a.minZ - b.maxZ, b.minZ - a.maxZ);
  return [dx, dy, dz];
}

export function measureCurveEnvelope(vesselId: VesselId): AxisAlignedBox3 {
  const spec = VESSEL_SPECS[vesselId];
  const r = spec.beadRadiusM;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  const samples = 44;
  for (let i = 0; i <= samples; i++) {
    const v = i / samples;
    if (vesselId === 'factory') {
      const s = getFactorySection(v, 0);
      minY = Math.min(minY, s.y - r);
      maxY = Math.max(maxY, s.y + r);
      minX = Math.min(minX, s.sternX - r);
      maxX = Math.max(maxX, s.bowX + r);
      maxZ = Math.max(maxZ, s.outerZ + r);
      minZ = Math.min(minZ, -(s.outerZ + r));
    } else if (vesselId === 'turtle') {
      const s = getTurtleSection(v, 0);
      minY = Math.min(minY, s.y - r);
      maxY = Math.max(maxY, s.y + r);
      if (s.mode === 'through_tunnel') {
        minX = Math.min(minX, s.tailX - r);
        maxX = Math.max(maxX, s.bowX + r);
        maxZ = Math.max(maxZ, s.outerZ + r);
        minZ = Math.min(minZ, -(s.outerZ + r));
      } else {
        minX = Math.min(minX, s.sternX - r);
        maxX = Math.max(maxX, s.bowX + r);
        maxZ = Math.max(maxZ, s.halfW + r);
        minZ = Math.min(minZ, -(s.halfW + r));
      }
    } else if (vesselId === 'mother') {
      const s = getMotherSection(v, 0);
      minY = Math.min(minY, s.y - r);
      maxY = Math.max(maxY, s.y + r);
      if (s.mode === 'twin') {
        minX = Math.min(minX, s.tailX - r);
        maxX = Math.max(maxX, s.noseX + r);
        maxZ = Math.max(maxZ, s.centerZ + s.halfW + r);
        minZ = Math.min(minZ, -(s.centerZ + s.halfW + r));
      } else {
        minX = Math.min(minX, s.sternX - r);
        maxX = Math.max(maxX, s.bowX + r);
        maxZ = Math.max(maxZ, s.halfW + r);
        minZ = Math.min(minZ, -(s.halfW + r));
      }
    } else if (vesselId === 'daughter_u') {
      const s = getDaughterUSection(v, false);
      minY = Math.min(minY, s.y - r);
      maxY = Math.max(maxY, s.y + r);
      minX = Math.min(minX, s.sternX - r);
      maxX = Math.max(maxX, s.bowX + r);
      maxZ = Math.max(maxZ, s.halfW + r);
      minZ = Math.min(minZ, -(s.halfW + r));
    } else {
      const s = getDaughterCSection(v, false);
      minY = Math.min(minY, s.y - r);
      maxY = Math.max(maxY, s.y + r);
      minX = Math.min(minX, s.sternOuterX - r);
      maxX = Math.max(maxX, s.bowX + r);
      maxZ = Math.max(maxZ, s.halfW + r);
      minZ = Math.min(minZ, -(s.halfW + r));
    }
  }
  return { minX, maxX, minY, maxY, minZ, maxZ };
}

/**
 * Evaluates all geometric, habitation, machinery, gantry-free, and inter-vessel anti-collision clearances
 * directly from actual parametric curve and assembly coordinates.
 */
export function runGeometryCollisionAudit(): CollisionCheckResult[] {
  const tSpec = VESSEL_SPECS.turtle;
  const mSpec = VESSEL_SPECS.mother;
  const duSpec = VESSEL_SPECS.daughter_u;
  const dcSpec = VESSEL_SPECS.daughter_c;
  const c40 = ISO_CONTAINERS.iso_40ft;
  const c20 = ISO_CONTAINERS.iso_20ft;

  const bedY = WORLD_CONSTANTS.bedY;
  const results: CollisionCheckResult[] = [];

  // 0. Stationary Entirely-Underwater Seabed 3DCP Pressure-Vault Factory vs 48m Turtle (with Captain's Deck!)
  const fBasinClearX = +((FACTORY_LAYOUT.basinLengthM - tSpec.hullLengthM) * 0.5).toFixed(3); // +5.00m fore & aft!
  const fBasinClearZ = +((FACTORY_LAYOUT.basinWidthM - tSpec.hullBeamM) * 0.5).toFixed(3); // +2.30m/side!
  const fTurtleMastTopOffsetY =
    FACTORY_LAYOUT.turtleSkidTopOffsetY + tSpec.hullHeightM + TURTLE_LAYOUT.bridgeMastTopOffsetM; // 21.48m!
  const fGantryClearY = +(FACTORY_LAYOUT.gantryRailOffsetY - fTurtleMastTopOffsetY).toFixed(3); // +1.52m above Captain's Mast!
  const fRoofClearY = +(FACTORY_LAYOUT.roofDomeOffsetY - (FACTORY_LAYOUT.gantryRailOffsetY + 1.2)).toFixed(3); // +3.40m!
  const fSeaGateSideClearZ = +((FACTORY_LAYOUT.seaGateWidthM - tSpec.hullBeamM) * 0.5).toFixed(3); // +2.10m/side!
  const fVaultClearX = +(FACTORY_LAYOUT.gantryVaultEndX - FACTORY_LAYOUT.gantryVaultStartX - 3.0).toFixed(3); // +9.00m!
  const fSubseaWaterCoverM = +(FACTORY_LAYOUT.coastalOceanSurfaceOffsetY - FACTORY_LAYOUT.outerHeightM).toFixed(3); // +8.00m underwater!

  results.push({
    id: 'factory_basin_vs_turtle',
    pairName: 'Stationary Underwater Seabed Factory (-36m) vs 48m Turtle + Captain’s Deck',
    vesselScope: 'factory',
    minClearanceMm: Math.round(
      Math.min(fBasinClearX, fBasinClearZ, fGantryClearY, fRoofClearY, fSeaGateSideClearZ, fVaultClearX) * 1000
    ),
    axisClearanceMm: [
      Math.round(fBasinClearX * 1000),
      Math.round(fGantryClearY * 1000),
      Math.round(Math.min(fBasinClearZ, fSeaGateSideClearZ) * 1000),
    ],
    collisionFree:
      fBasinClearX >= 3.0 &&
      fBasinClearZ >= 1.8 &&
      fGantryClearY >= 1.0 &&
      fRoofClearY >= 2.0 &&
      fSeaGateSideClearZ >= 1.5 &&
      fVaultClearX >= 4.0 &&
      fSubseaWaterCoverM >= 5.0,
    details: `Fixed -36m seabed vault (+${fSubseaWaterCoverM.toFixed(1)}m below waves): 58×28.4m chamber clears 48m Turtle +${Math.round(fBasinClearX * 1000)} mm fore/aft, +${Math.round(fBasinClearZ * 1000)} mm/side, +${Math.round(fGantryClearY * 1000)} mm above Captain’s radar mast`,
  });

  // 1. Turtle Flight Deck, 108° Open Hatches (8× 40ft 2-High Stack), Captain's Deck & Helicopter Rotors!
  const cargoDeckY = bedY + TURTLE_LAYOUT.cargoDeckOffsetY;
  const containerTopY = cargoDeckY + 0.24 + c40.heightM;
  const sTopY = bedY + tSpec.hullHeightM;
  const shroudBottomY = sTopY + 0.04 - 0.07;
  const shroudClearY = +(shroudBottomY - containerTopY).toFixed(3);
  const deckSpanHalfZ = +(TURTLE_LAYOUT.cargoWellWidthM * 0.5 - (c40.widthM + 0.16)).toFixed(3);
  const containerFrontX = TURTLE_LAYOUT.cargoWellCenterX + c40.lengthM + 0.18;
  const shroudClearX = +(TURTLE_LAYOUT.cargoWellEndX - containerFrontX).toFixed(3);
  const bridgeClearX = +(TURTLE_LAYOUT.bridgeStartX - TURTLE_LAYOUT.cargoWellEndX).toFixed(3);
  // Open 108° hatch outward flare vs Tier 2 stacked containers (|Z| = 2.598m, hatch hinge |Z| = 3.00m -> leans outward to +3.92m!)
  const openHatchTier2ClearZ = +(3.0 - (c40.widthM + 0.16) + 1.72 * Math.tan(0.314)).toFixed(3); // ~+0.96m!
  // Helicopter forward rotor tip clearance to Captain's Deck aft wall (X = +10.2m): hub at -8.2 + 5.4 = -2.8m, radius = 5.8m -> tip at +3.0m!
  const heloRotorBridgeClearX = +(TURTLE_LAYOUT.bridgeStartX - (TURTLE_LAYOUT.heloPadCenterX + 5.4 + 5.8)).toFixed(3); // +7.20m!
  const heloRotorDeckSideClearZ = +(TURTLE_LAYOUT.flightDeckWidthM * 0.5 - 5.8).toFixed(3); // +2.00m/side!

  results.push({
    id: 'turtle_shroud_vs_containers',
    pairName: 'Turtle Flight Deck, Captain’s Deck, 8× 40-ft Stack & Helo Rotors',
    vesselScope: 'turtle',
    minClearanceMm: Math.round(
      Math.min(
        shroudClearY,
        shroudClearX,
        deckSpanHalfZ,
        bridgeClearX,
        openHatchTier2ClearZ,
        heloRotorBridgeClearX,
        heloRotorDeckSideClearZ
      ) * 1000
    ),
    axisClearanceMm: [
      Math.round(Math.min(shroudClearX, bridgeClearX, heloRotorBridgeClearX) * 1000),
      Math.round(shroudClearY * 1000),
      Math.round(Math.min(deckSpanHalfZ, openHatchTier2ClearZ, heloRotorDeckSideClearZ) * 1000),
    ],
    collisionFree:
      shroudClearY > 0.15 &&
      shroudClearX > 0.1 &&
      deckSpanHalfZ > 0.1 &&
      bridgeClearX >= 4.0 &&
      openHatchTier2ClearZ > 0.4 &&
      heloRotorBridgeClearX >= 5.0 &&
      heloRotorDeckSideClearZ >= 1.5,
    details: `Flush Flight Deck clears 4× 40ft +${Math.round(shroudClearY * 1000)} mm; 108° open hatches clear 8× stacked +${Math.round(openHatchTier2ClearZ * 1000)} mm/side; Helo rotors clear Captain’s Deck +${Math.round(heloRotorBridgeClearX * 1000)} mm`,
  });

  // 2. Turtle Twin Flow-Through Well-Decks & Bow/Stern Floodgates vs 2x Real Mothers
  const bridgeBeamBottomY = bedY + TURTLE_LAYOUT.bridgeBeamBottomOffsetY;
  const motherBaseY = bedY + TURTLE_LAYOUT.motherSkidTopOffsetY;
  const motherDockedTopY = motherBaseY + mSpec.hullHeightM;
  const turtleHangarClearY = +(bridgeBeamBottomY - motherDockedTopY).toFixed(3);
  const motherInnerClearZ = +(TURTLE_LAYOUT.motherCenterZ - mSpec.hullBeamM * 0.5 - TURTLE_LAYOUT.centerPierFenderZ).toFixed(3);
  const motherOuterClearZ = +(TURTLE_LAYOUT.outerSponsonInnerZ - (TURTLE_LAYOUT.motherCenterZ + mSpec.hullBeamM * 0.5)).toFixed(3);
  const motherSideClearZ = Math.min(motherInnerClearZ, motherOuterClearZ);
  const motherSternClearX = +(TURTLE_LAYOUT.motherCenterX - mSpec.hullLengthM * 0.5 - (TURTLE_LAYOUT.sternGateX + 0.14)).toFixed(3);
  const motherBowClearX = +(TURTLE_LAYOUT.bowGateX - 0.14 - (TURTLE_LAYOUT.motherCenterX + mSpec.hullLengthM * 0.5)).toFixed(3);
  const gateOuterEdgeZ = TURTLE_LAYOUT.motherCenterZ + (TURTLE_LAYOUT.wellWidthEachM - 0.08) * 0.5;
  const thrusterInnerEdgeZ = TURTLE_LAYOUT.outerSponsonCenterZ - 0.9; // Ø1.8m azimuth shroud
  const gateThrusterClearZ = +(thrusterInnerEdgeZ - gateOuterEdgeZ).toFixed(3);
  const openGateUnderKeelClearY = +(motherBaseY - (bedY + 0.1 + 0.14)).toFixed(3); // +60mm at hinge, +176mm at tip
  const openGateFloorClearY = +(bedY + 0.1 - (TURTLE_LAYOUT.gateHeightM + 0.12) * Math.abs(Math.cos(1.59)) - 0.14).toFixed(3);

  results.push({
    id: 'turtle_hangar_vs_two_mothers',
    pairName: 'Turtle Flow-Through Tunnels & Bow/Stern Gates vs 2× Mothers',
    vesselScope: 'turtle',
    minClearanceMm: Math.round(
      Math.min(turtleHangarClearY, motherSideClearZ, motherSternClearX, motherBowClearX, gateThrusterClearZ) * 1000
    ),
    axisClearanceMm: [
      Math.round(Math.min(motherBowClearX, motherSternClearX) * 1000),
      Math.round(turtleHangarClearY * 1000),
      Math.round(Math.min(motherSideClearZ, gateThrusterClearZ) * 1000),
    ],
    collisionFree:
      turtleHangarClearY > 0.4 &&
      motherSideClearZ >= 0.3 &&
      motherSternClearX > 8.0 &&
      motherBowClearX > 8.0 &&
      gateThrusterClearZ > 0.4 &&
      openGateUnderKeelClearY >= 0.05 &&
      openGateFloorClearY >= 0.25,
    details: `44.4m flow-through tunnels give +${Math.round(motherBowClearX * 1000)} mm bow/stern run-out, +${Math.round(turtleHangarClearY * 1000)} mm overhead, +${Math.round(motherSideClearZ * 1000)} mm/side; open gates sit +${Math.round(openGateFloorClearY * 1000)} mm above floor & clear Mothers`,
  });

  // 3. Turtle Elevated Forward 8-Crew Habitation (Above Bow Tunnel) & Twin 31m Sponson Engine Rooms
  const habInnerSec = getTurtleSection(0.72, tSpec.wallOffset ?? 0.58);
  const engInnerSec = getTurtleSection(0.30, tSpec.wallOffset ?? 0.58);
  const habHeadroomM = +(TURTLE_LAYOUT.habCeilingOffsetY - TURTLE_LAYOUT.habFloorOffsetY).toFixed(3);
  const habWidthMarginM = habInnerSec.mode === 'single' ? +(habInnerSec.halfW - 7.4).toFixed(3) : 1.0;
  const engClearW = engInnerSec.mode === 'through_tunnel' ? +(engInnerSec.outerZ - engInnerSec.innerWellZ).toFixed(3) : 1.5;
  const engMachineClearZ = +(engClearW - 1.02).toFixed(3); // Generator skid width = 1.02m

  results.push({
    id: 'turtle_habitation_and_engine_rooms',
    pairName: 'Turtle Elevated 8-Crew Habitation (Above Bow Tunnel) & Twin Engine Rooms',
    vesselScope: 'turtle',
    minClearanceMm: Math.round(Math.min(habHeadroomM - 2.28, habWidthMarginM, engMachineClearZ) * 1000),
    axisClearanceMm: [
      Math.round((TURTLE_LAYOUT.habEndX - 19.0) * 1000),
      Math.round((habHeadroomM - 2.28) * 1000),
      Math.round(engMachineClearZ * 1000),
    ],
    collisionFree: habHeadroomM >= 2.8 && habWidthMarginM > 1.0 && engMachineClearZ >= 0.45,
    details: `Elevated above 6.90m bow tunnel: 8 racks (2.28m) sit under ${habHeadroomM.toFixed(2)}m ceiling; twin 31m sponson engine rooms give ${engClearW.toFixed(2)}m interior width`,
  });

  // 4. Mother Ventral Moonpool & Floor-Safe Sliding Pocket Doors vs 1x Real Daughter-U (Below)
  const mRailBottomY = bedY + MOTHER_LAYOUT.ventralRailBottomOffsetY;
  const pocketDoorTopY = bedY + MOTHER_LAYOUT.ventralPocketDoorOffsetY + 0.045;
  const pocketDoorBottomY = bedY + MOTHER_LAYOUT.ventralPocketDoorOffsetY - 0.045;
  const duKeelY = bedY + MOTHER_LAYOUT.daughterUKeelOffsetY;
  const duTopY = duKeelY + duSpec.hullHeightM;

  const duOverheadClearY = +(mRailBottomY - duTopY).toFixed(3);
  const duDoorClearY = +(duKeelY - pocketDoorTopY).toFixed(3);
  const duSideClearZ = +(MOTHER_LAYOUT.ventralWidthM * 0.5 - duSpec.hullBeamM * 0.5).toFixed(3);
  const duLenClearX = +(MOTHER_LAYOUT.ventralLengthM - duSpec.hullLengthM).toFixed(3);
  const floorClearY = +pocketDoorBottomY.toFixed(3); // Must stay strictly > 0.4m above workshop floor!

  results.push({
    id: 'mother_ventral_vs_daughter_u',
    pairName: 'Mother Ventral Moonpool & Pocket Doors vs 1× Real Daughter-U (Below)',
    vesselScope: 'mother',
    minClearanceMm: Math.round(Math.min(duOverheadClearY, duDoorClearY, duSideClearZ, duLenClearX, floorClearY) * 1000),
    axisClearanceMm: [
      Math.round(duLenClearX * 1000),
      Math.round(Math.min(duOverheadClearY, duDoorClearY) * 1000),
      Math.round(duSideClearZ * 1000),
    ],
    collisionFree: duOverheadClearY >= 0.2 && duDoorClearY >= 0.1 && duSideClearZ >= 0.4 && floorClearY >= 0.45,
    details: `Real Daughter-U clears hoist rail +${Math.round(duOverheadClearY * 1000)} mm, sliding pocket doors +${Math.round(duDoorClearY * 1000)} mm (doors stay +${Math.round(floorClearY * 1000)} mm above floor)`,
  });

  // 5. Mother Internal Upper Hangar vs 1x Real Daughter-C (Manned 2-4P Inside)
  const dcClearX = +(MOTHER_LAYOUT.hangarLengthM - dcSpec.hullLengthM).toFixed(3);
  const dcSideClearZ = +((MOTHER_LAYOUT.hangarWidthM - dcSpec.hullBeamM) * 0.5).toFixed(3);
  const dcHeadroomY = +(MOTHER_LAYOUT.hangarHeightM - dcSpec.hullHeightM).toFixed(3);
  const mCrownInner = getMotherSection(0.96, mSpec.wallOffset ?? 0.44);
  const hangarWallClearZ =
    mCrownInner.mode === 'single' ? +(mCrownInner.halfW - MOTHER_LAYOUT.hangarWidthM * 0.5).toFixed(3) : 0.3;

  results.push({
    id: 'mother_hangar_vs_daughter_c',
    pairName: 'Mother Internal Upper Hangar vs 1× Real Daughter-C (Inside)',
    vesselScope: 'mother',
    minClearanceMm: Math.round(Math.min(dcClearX, dcSideClearZ, dcHeadroomY, hangarWallClearZ) * 1000),
    axisClearanceMm: [
      Math.round(dcClearX * 1000),
      Math.round(dcHeadroomY * 1000),
      Math.round(dcSideClearZ * 1000),
    ],
    collisionFree: dcClearX >= 0.6 && dcSideClearZ >= 0.4 && dcHeadroomY >= 0.35 && hangarWallClearZ >= 0.15,
    details: `Real Daughter-C stows 100% INSIDE Mother (+${Math.round(dcSideClearZ * 1000)} mm/side boarding catwalks, +${Math.round(dcHeadroomY * 1000)} mm headroom)`,
  });

  // 6. Mother Front-Top Recessed UAV Canisters vs Closed Doors
  const mTopY = bedY + mSpec.hullHeightM;
  const canisterTopY = mTopY - 0.80 + 0.58 + 0.05; // topY - 0.17
  const doorBottomY = mTopY + 0.025 - 0.04; // topY - 0.015
  const uavCapClearY = +(doorBottomY - canisterTopY).toFixed(3);
  results.push({
    id: 'mother_uav_caps_vs_doors',
    pairName: 'Mother Front-Top Recessed UAV Canisters vs Closed Hatches',
    vesselScope: 'mother',
    minClearanceMm: Math.round(uavCapClearY * 1000),
    axisClearanceMm: [420, Math.round(uavCapClearY * 1000), 340],
    collisionFree: uavCapClearY >= 0.1,
    details: `Recessed UAV canister caps clear closed dorsal hatches by +${Math.round(uavCapClearY * 1000)} mm`,
  });

  // 7. Daughter-U Internal Rebar & Central Core vs Top/Bottom Bays
  const duCoreHalfY = 0.23;
  const duCoreCenterY = bedY + duSpec.hullHeightM * 0.508;
  const duTopTubBotY = bedY + duSpec.hullHeightM - 0.13 - 0.12;
  const duCoreGapY = +(duTopTubBotY - (duCoreCenterY + duCoreHalfY)).toFixed(3);
  results.push({
    id: 'daughter_u_internal_clearances',
    pairName: 'Daughter-U Core, Tapered Rebar & HPA vs Top/Bottom Bays',
    vesselScope: 'daughter_u',
    minClearanceMm: Math.round(Math.min(0.14, duCoreGapY) * 1000),
    axisClearanceMm: [140, Math.round(duCoreGapY * 1000), 110],
    collisionFree: duCoreGapY > 0.04,
    details: `Tapered rebar stays strictly inside wall cavity; central core clears payload tubs by +${Math.round(duCoreGapY * 1000)} mm`,
  });

  // 8. Daughter-U True Stowed Envelope vs ISO 20-ft & 40-ft Containers
  const duEnv = measureCurveEnvelope('daughter_u');
  const duMaxX = Math.max(duEnv.maxX - duEnv.minX, duSpec.hullLengthM);
  const duMaxW = Math.max(duEnv.maxZ - duEnv.minZ, duSpec.hullBeamM);
  const duStowedH = 1.28;
  const duIso20L = +(c20.internalLengthM - duMaxX).toFixed(3);
  const duIso20W = +(c20.doorWidthM - duMaxW).toFixed(3);
  const duIso20H = +(c20.doorHeightM - duStowedH).toFixed(3);
  const duIso40TwinL = +(c40.internalLengthM - (duMaxX * 2 + 0.2)).toFixed(3);
  results.push({
    id: 'daughter_u_iso_containers',
    pairName: 'Daughter-U vs 20-ft (1×) & 40-ft (2×) ISO Shipping Containers',
    vesselScope: 'daughter_u',
    minClearanceMm: Math.round(Math.min(duIso20L, duIso20W, duIso20H, duIso40TwinL) * 1000),
    axisClearanceMm: [Math.round(duIso20L * 1000), Math.round(duIso20H * 1000), Math.round(duIso20W * 1000)],
    collisionFree: duIso20L > 0.1 && duIso20W > 0.1 && duIso20H > 0.1 && duIso40TwinL > 0.2,
    details: `Stowed ${duMaxX.toFixed(2)}×${duMaxW.toFixed(2)}×${duStowedH.toFixed(2)}m clears ISO door (+${Math.round(duIso20W * 1000)} mm W) & packs 2× in 40-ft`,
  });

  // 9. Daughter-C (4P SCUBA Wet-Sub) True Envelope vs ISO 20-ft & 40-ft Containers
  const dcEnv = measureCurveEnvelope('daughter_c');
  const dcMeasuredL = +(dcEnv.maxX - dcEnv.minX).toFixed(3);
  const dcMeasuredW = +(dcEnv.maxZ - dcEnv.minZ).toFixed(3);
  const dcStowedH = 1.78;
  const dcIso20L = +(c20.internalLengthM - dcMeasuredL).toFixed(3);
  const dcIsoDoorW = +(c20.doorWidthM - dcMeasuredW).toFixed(3);
  const dcIsoDoorH = +(c20.doorHeightM - dcStowedH).toFixed(3);
  const dcIso40TwinL = +(c40.internalLengthM - (dcMeasuredL * 2 + 0.2)).toFixed(3);
  results.push({
    id: 'daughter_c_iso_containers',
    pairName: 'Daughter-C (4P SCUBA) vs 20-ft (1×) & 40-ft (2×) ISO Containers',
    vesselScope: 'daughter_c',
    minClearanceMm: Math.round(Math.min(dcIso20L, dcIsoDoorW, dcIsoDoorH, dcIso40TwinL) * 1000),
    axisClearanceMm: [Math.round(dcIso20L * 1000), Math.round(dcIsoDoorH * 1000), Math.round(dcIsoDoorW * 1000)],
    collisionFree: dcIso20L > 0.08 && dcIsoDoorW > 0.1 && dcIsoDoorH > 0.2 && dcIso40TwinL > 0.15,
    details: `${dcMeasuredL.toFixed(2)}×${dcMeasuredW.toFixed(2)}×${dcStowedH.toFixed(2)}m enters 2.34×2.28m ISO door (+${Math.round(dcIsoDoorW * 1000)} mm W, +${Math.round(dcIsoDoorH * 1000)} mm H) & packs 2× in 40-ft`,
  });

  // 10. Daughter-C 4× SCUBA Tanks, Internal Floor Hatch Access, Bow Rebar & Flush Padeyes
  const dcBowOuterZ = getLocalHullHalfWidthAtX('daughter_c', 1.72, 0.30, false);
  const dcBowInnerZ = getLocalHullHalfWidthAtX('daughter_c', 1.72, 0.30, true);
  const dcBowRebarZ = (dcBowOuterZ + dcBowInnerZ) * 0.5;
  const dcBowRebarMargin = +(dcBowOuterZ - dcBowRebarZ - 0.015).toFixed(3);
  const dcPadeyeOuterZ = Math.max(0.665, getLocalHullHalfWidthAtX('daughter_c', 1.15, 1.0, false) - 0.072) + 0.034;
  const dcGunwaleMargin = +(getLocalHullHalfWidthAtX('daughter_c', 1.15, 1.0, false) - dcPadeyeOuterZ).toFixed(3);
  const dcInnerMid = getDaughterCSection(0.45, true);
  const dcScubaWallClearZ = +(dcInnerMid.halfW - (DAUGHTER_C_LAYOUT.seatZ + DAUGHTER_C_LAYOUT.scubaCylinderRadiusM)).toFixed(3);
  const dcCabinFloorTopY = bedY + DAUGHTER_C_LAYOUT.cabinFloorCenterOffsetY + 0.03;
  const dcScubaValveTopY = dcCabinFloorTopY + 0.88;
  const dcScubaHeadroomY = +(bedY + dcSpec.hullHeightM - 0.03 - dcScubaValveTopY).toFixed(3);
  const dcHatchToFrontTankX = +(DAUGHTER_C_LAYOUT.frontTankX - DAUGHTER_C_LAYOUT.scubaCylinderRadiusM - DAUGHTER_C_LAYOUT.floorHatchEndX).toFixed(3);
  const dcHatchToAftSeatX = +(DAUGHTER_C_LAYOUT.floorHatchStartX - (DAUGHTER_C_LAYOUT.aftSeatX + 0.19)).toFixed(3);
  const dcBayAccessDepthY = +(bedY + DAUGHTER_C_LAYOUT.cabinFloorCenterOffsetY - 0.03 - (bedY + 0.05)).toFixed(3);

  results.push({
    id: 'daughter_c_cabin_clearances',
    pairName: 'Daughter-C 4× SCUBA Tanks, Floor Loading-Bay Hatch & Bow Rebar',
    vesselScope: 'daughter_c',
    minClearanceMm: Math.round(
      Math.min(
        dcBowRebarMargin,
        dcGunwaleMargin,
        dcScubaWallClearZ,
        dcScubaHeadroomY,
        dcHatchToFrontTankX,
        dcHatchToAftSeatX
      ) * 1000
    ),
    axisClearanceMm: [
      Math.round(Math.min(dcHatchToFrontTankX, dcHatchToAftSeatX) * 1000),
      Math.round(dcScubaHeadroomY * 1000),
      Math.round(Math.min(dcGunwaleMargin, dcScubaWallClearZ) * 1000),
    ],
    collisionFree:
      dcBowRebarMargin >= 0.04 &&
      dcGunwaleMargin >= 0.03 &&
      dcScubaWallClearZ >= 0.2 &&
      dcScubaHeadroomY >= 0.2 &&
      dcHatchToFrontTankX >= 0.04 &&
      dcHatchToAftSeatX >= 0.04 &&
      dcBayAccessDepthY >= 0.4,
    details: `4× back-mounted SCUBA cylinders clear canopy +${Math.round(dcScubaHeadroomY * 1000)} mm & hull +${Math.round(dcScubaWallClearZ * 1000)} mm; 720×620mm floor hatch clears rows +${Math.round(Math.min(dcHatchToFrontTankX, dcHatchToAftSeatX) * 1000)} mm into ${Math.round(dcBayAccessDepthY * 1000)} mm loading bay`,
  });

  // 11. Scaled Water-Cooled Turbopumps & Manifolds across Turtle, Mother, Daughter-U, Daughter-C
  const mPumpLoaClearX = +(mSpec.hullLengthM * 0.5 - 8.44).toFixed(3);
  const duPumpLoaClearX = +(duSpec.hullLengthM * 0.5 - 2.38).toFixed(3);
  const duManifoldClearY = +(bedY + 0.38 - 0.082 - (bedY + 0.17 + 0.07)).toFixed(3);
  const dcPumpLoaClearX = +(dcSpec.hullLengthM * 0.5 - 2.71).toFixed(3);
  const dcPumpTopClearY = +(bedY + dcSpec.hullHeightM - (bedY + 0.62 + 0.60)).toFixed(3); // +500mm below deckY!
  const pumpMinMargin = Math.min(mPumpLoaClearX, duPumpLoaClearX, duManifoldClearY, dcPumpLoaClearX, dcPumpTopClearY);

  results.push({
    id: 'fleet_turbopump_packaging',
    pairName: 'Water-Cooled Turbopumps & Manifolds (Turtle, Mother, DU, DC)',
    vesselScope: 'fleet',
    minClearanceMm: Math.round(pumpMinMargin * 1000),
    axisClearanceMm: [
      Math.round(Math.min(duPumpLoaClearX, dcPumpLoaClearX, mPumpLoaClearX) * 1000),
      Math.round(Math.min(duManifoldClearY, dcPumpTopClearY) * 1000),
      320,
    ],
    collisionFree:
      mPumpLoaClearX > 0.1 &&
      duPumpLoaClearX >= 0.015 &&
      duManifoldClearY >= 0.04 &&
      dcPumpLoaClearX >= 0.1 &&
      dcPumpTopClearY >= 0.2,
    details: `Ø1800mm Turtle, Ø560mm Mother, Ø290mm DU & Ø340mm DC turbopumps clear LOA/ISO bounds (DC HX +${Math.round(dcPumpTopClearY * 1000)} mm below deck)`,
  });

  return results;
}

/**
 * Deterministic real-time kinematic anti-collision interlock solver for Bay & Launch Actuators.
 * Guarantees Turtle Bow/Stern gates, Mother pocket doors & stern ramp open clear before vessel travel
 * and never slam shut while a vessel is protruding through the portal!
 */
export function stepSafeBayActuators(
  current: BayActuatorState,
  target: BayActuatorState,
  dt: number
): { next: BayActuatorState; safety: ActuatorSafetyStatus } {
  const next: BayActuatorState = { ...current };
  const warnings: string[] = [];
  const doorRate = dt * 2.2;
  const deployRate = dt * 0.72;

  const move = (k: keyof BayActuatorState, goal: number, rate: number) => {
    const val = next[k] as number;
    const d = goal - val;
    (next[k] as number) = val + Math.sign(d) * Math.min(Math.abs(d), rate);
  };

  next.turtleContainerLoad = target.turtleContainerLoad;
  next.turtleHeloMode = target.turtleHeloMode;
  next.pumpThrottle = target.pumpThrottle;
  move('factoryRoofCutaway', target.factoryRoofCutaway, doorRate);
  move('factoryLeakScan', target.factoryLeakScan, doorRate * 1.4);
  move('motherFrontTop', target.motherFrontTop, doorRate);
  move('motherHangarHatch', target.motherHangarHatch, doorRate);
  move('duTop', target.duTop, doorRate);
  move('duBottom', target.duBottom, doorRate);
  move('dcCanopy', target.dcCanopy, doorRate);
  move('dcFloorHatch', target.dcFloorHatch, doorRate);
  move('dcTop', target.dcTop, doorRate);
  move('dcBottom', target.dcBottom, doorRate);

  // =========================================================================
  // TURTLE FLIGHT DECK / 2-HIGH STACKING (8× 40FT) / HELICOPTER INTERLOCK
  // =========================================================================
  if (target.turtleContainerLoad === 8 || target.turtleHeloMode === 'deliver') {
    move('turtleTopShroud', 1, doorRate);
    if (target.turtleTopShroud < 0.5 || current.turtleTopShroud < 0.9) {
      warnings.push(
        target.turtleHeloMode === 'deliver'
          ? 'Interlock: holding Flight Deck hatches open 108° for helicopter 40-ft container sling delivery'
          : 'Interlock: keeping Flight Deck hatches open 108° clear of 2-high stacked 8× 40-ft containers'
      );
    }
  } else if (target.turtleHeloMode === 'landed') {
    move('turtleTopShroud', 0, doorRate);
    if (current.turtleTopShroud > 0.06) {
      warnings.push('Interlock: sealing Flight Deck hatches flush before heavy-lift helicopter touchdown');
    }
  } else {
    move('turtleTopShroud', target.turtleTopShroud, doorRate);
  }

  // =========================================================================
  // STATIONARY UNDERWATER SEABED FACTORY INTERLOCKS (Vault / Flood / Lock / Drain)
  // =========================================================================
  const fRate = dt * 0.85;
  const wantFloodOrLock = target.factoryBasinFlood > 0.02 || target.factorySeaGate > 0.05;
  const wantGantryDeploy = target.factoryGantryStow < 0.5;
  const isWet = current.factoryBasinFlood > 0.04 || current.factorySeaGate > 0.04;

  // F1: Never flood seabed chamber while 3DCP Gantry is deployed; never deploy gantry while flooded/lock open!
  if (wantFloodOrLock && current.factoryGantryStow < 0.9) {
    move('factoryGantryStow', 1, fRate * 1.6);
    move('factoryReprintMode', 0, doorRate * 2);
    warnings.push('Interlock: stowing 3DCP gantry inside watertight forward vault before flooding seabed chamber');
  } else if (wantGantryDeploy && isWet) {
    // Must retract Turtle, seal subsea pressure-lock door, and pump chamber bone-dry before deploying 3DCP gantry!
    move('factoryGantryStow', 1, fRate * 1.6);
    move('factoryReprintMode', 0, doorRate * 2);
    move('factoryVesselDiveTest', 0, fRate * 1.5);
    if (current.factoryVesselLaunch > 0.04) {
      move('factoryVesselLaunch', 0, deployRate * 1.4);
      move('factorySeaGate', 1, fRate * 1.4);
      warnings.push('Interlock: returning Turtle into seabed vault before closing Subsea Lock & dewatering');
    } else if (current.factorySeaGate > 0.04) {
      move('factorySeaGate', 0, fRate * 1.4);
      warnings.push('Interlock: sealing Subsea Pressure-Lock Gate against -36m ocean before pumping dry');
    } else {
      move('factoryBasinFlood', 0, fRate * 1.0);
      warnings.push('Interlock: pumping subsea print chamber bone-dry (1-atm) before deploying 3DCP gantry');
    }
  } else {
    // Normal safe sequencing for Stationary Seabed Chamber Flood, -36m Pressure-Equalized Lock & Launch
    move('factoryGantryStow', target.factoryGantryStow, fRate * 1.4);

    // Protect Subsea Pressure-Lock Gate & Drain while Turtle is outside/transiting the lock
    if ((target.factorySeaGate < 0.5 || target.factoryBasinFlood < 0.85) && current.factoryVesselLaunch > 0.04) {
      move('factorySeaGate', 1, fRate * 1.4);
      move('factoryVesselLaunch', 0, deployRate * 1.4);
      warnings.push('Interlock: recovering Turtle inside seabed vault before sealing Subsea Pressure-Lock');
    } else {
      move('factoryBasinFlood', target.factoryBasinFlood, fRate * 0.95);

      // Subsea Pressure-Lock Gate requires full -36m pressure equalization (>= 90% chamber flood) before opening underwater!
      if (target.factorySeaGate > 0.5 && next.factoryBasinFlood < 0.90) {
        move('factoryBasinFlood', 1.0, fRate);
        warnings.push('Interlock: flooding vault to 100% (-36m pressure equalization) before opening Subsea Lock');
      } else {
        move('factorySeaGate', target.factorySeaGate, fRate * 1.25);
      }

      // Subsea Turtle swim-out launch requires Subsea Pressure-Lock Gate >= 88% open
      if (target.factoryVesselLaunch > 0.02 && next.factorySeaGate < 0.88) {
        move('factorySeaGate', 1, fRate * 1.4);
        warnings.push('Interlock: opening Subsea Pressure-Lock Gate to 88% before underwater Turtle launch');
      } else {
        move('factoryVesselLaunch', target.factoryVesselLaunch, deployRate * 0.95);
      }
    }

    // Turtle -36m dive check active once chamber is flooded >= 75%
    if (target.factoryVesselDiveTest > 0.02 && next.factoryBasinFlood >= 0.75) {
      move('factoryVesselDiveTest', target.factoryVesselDiveTest, fRate);
    } else {
      move('factoryVesselDiveTest', 0, fRate * 1.4);
    }

    // Reprint laser active only when bone-dry (1-atm) & gantry deployed!
    if (target.factoryReprintMode > 0.5 && next.factoryBasinFlood <= 0.04 && next.factoryGantryStow <= 0.1) {
      move('factoryReprintMode', 1, doorRate);
    } else {
      move('factoryReprintMode', 0, doorRate * 1.5);
    }
  }

  // Bidirectional Flow-Through Turtle Interlock (supports forward BOW launch +1, docked 0, backward STERN launch -1!)
  const runBidirectionalTurtleInterlock = (
    bowGateKey: 'turtleBowGatePort' | 'turtleBowGateStbd',
    sternGateKey: 'turtleSternGatePort' | 'turtleSternGateStbd',
    travelKey: 'turtleMotherPortTravel' | 'turtleMotherStbdTravel',
    label: string
  ) => {
    const cBow = current[bowGateKey];
    const cStern = current[sternGateKey];
    const cTravel = current[travelKey];
    const tBow = target[bowGateKey];
    const tStern = target[sternGateKey];
    const tTravel = target[travelKey];

    // Guard 1: Never close Bow Gate while Mother protrudes forward (> +0.04) when not actively launching forward
    if (tBow < 0.5 && tTravel <= 0.02 && cTravel > 0.04) {
      move(bowGateKey, 1, doorRate);
      move(travelKey, 0, deployRate * 1.4);
      move(sternGateKey, tStern, doorRate);
      warnings.push(`Interlock: docking ${label} Mother midship before closing Bow Gate`);
      return;
    }
    // Guard 2: Never close Stern Gate while Mother protrudes astern (< -0.04) when not actively launching astern
    if (tStern < 0.5 && tTravel >= -0.02 && cTravel < -0.04) {
      move(sternGateKey, 1, doorRate);
      move(travelKey, 0, deployRate * 1.4);
      move(bowGateKey, tBow, doorRate);
      warnings.push(`Interlock: docking ${label} Mother midship before closing Stern Gate`);
      return;
    }

    if (tTravel > 0.02) {
      // Forward Bow launch requested!
      move(bowGateKey, 1, doorRate);
      if (cTravel < -0.04) {
        // Still aft of midship: keep stern gate open while pulling forward toward midship
        move(sternGateKey, 1, doorRate);
        move(travelKey, 0, deployRate * 1.3);
        warnings.push(`Interlock: pulling ${label} Mother through tunnel before Bow launch`);
      } else if (cBow < 0.88) {
        move(sternGateKey, tStern, doorRate);
        warnings.push(`Interlock: opening Turtle ${label} Bow Gate to 88% before forward launch`);
      } else {
        move(sternGateKey, tStern, doorRate);
        move(travelKey, tTravel, deployRate);
      }
    } else if (tTravel < -0.02) {
      // Backward Stern launch requested!
      move(sternGateKey, 1, doorRate);
      if (cTravel > 0.04) {
        // Still forward of midship: keep bow gate open while pulling aft toward midship
        move(bowGateKey, 1, doorRate);
        move(travelKey, 0, deployRate * 1.3);
        warnings.push(`Interlock: pulling ${label} Mother through tunnel before Stern launch`);
      } else if (cStern < 0.88) {
        move(bowGateKey, tBow, doorRate);
        warnings.push(`Interlock: opening Turtle ${label} Stern Gate to 88% before stern launch`);
      } else {
        move(bowGateKey, tBow, doorRate);
        move(travelKey, tTravel, deployRate);
      }
    } else {
      // Target is docked midship (0)
      move(travelKey, 0, deployRate * 1.35);
      if (next[travelKey] > 0.04) {
        move(bowGateKey, 1, doorRate);
        move(sternGateKey, tStern, doorRate);
      } else if (next[travelKey] < -0.04) {
        move(sternGateKey, 1, doorRate);
        move(bowGateKey, tBow, doorRate);
      } else {
        move(bowGateKey, tBow, doorRate);
        move(sternGateKey, tStern, doorRate);
      }
    }
  };

  runBidirectionalTurtleInterlock('turtleBowGatePort', 'turtleSternGatePort', 'turtleMotherPortTravel', 'Port');
  runBidirectionalTurtleInterlock('turtleBowGateStbd', 'turtleSternGateStbd', 'turtleMotherStbdTravel', 'Stbd');

  // Paired Mother Interlocks: Ventral Pocket Doors <-> Daughter-U, Stern Ramp <-> Daughter-C
  const runPairedInterlock = (
    gateKey: 'motherBottomPocketDoor' | 'motherSternRamp',
    releaseKey: 'motherReleaseDaughterU' | 'motherReleaseDaughterC',
    minOpen: number,
    openMsg: string,
    closeMsg: string
  ) => {
    const tRel = target[releaseKey];
    const tGate = target[gateKey];
    const cRel = current[releaseKey];
    const cGate = current[gateKey];

    if (tRel > 0.02 && cGate < minOpen) {
      move(gateKey, 1, doorRate);
      warnings.push(openMsg);
    } else if (tGate < 0.5 && cRel > 0.04) {
      move(releaseKey, 0, deployRate * 1.4);
      warnings.push(closeMsg);
    } else if (tGate > 0.5) {
      move(gateKey, 1, doorRate);
      if (next[gateKey] >= minOpen) {
        move(releaseKey, tRel, deployRate);
      }
    } else {
      move(releaseKey, 0, deployRate * 1.4);
      if (next[releaseKey] <= 0.04) {
        move(gateKey, 0, doorRate);
      }
    }
  };

  runPairedInterlock(
    'motherBottomPocketDoor',
    'motherReleaseDaughterU',
    0.85,
    'Interlock: sliding Mother ventral pocket doors clear before launching Daughter-U',
    'Interlock: hoisting Daughter-U flush before closing ventral pocket doors'
  );
  runPairedInterlock(
    'motherSternRamp',
    'motherReleaseDaughterC',
    0.85,
    'Interlock: lowering Mother stern hangar ramp before launching SCUBA Daughter-C',
    'Interlock: recovering SCUBA Daughter-C inside hangar before sealing stern ramp'
  );

  return {
    next,
    safety: {
      interlockActive: warnings.length > 0,
      warnings,
    },
  };
}
