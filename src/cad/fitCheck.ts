import { runGeometryCollisionAudit } from './antiCollision';
import {
  BATTERY_CHEMISTRIES,
  FACTORY_LAYOUT,
  GRAVITY,
  ISO_CONTAINERS,
  MOTHER_LAYOUT,
  SEAWATER_DENSITY,
  TURTLE_LAYOUT,
  UHPC_FLEXURAL_ALLOW_MPA,
  VESSEL_SPECS,
} from './specs';
import type {
  DiveTelemetry,
  FitCheckResult,
  ManufacturingBomSummary,
  VesselId,
} from './types';

/**
 * Verifies every structural & payload dimensional envelope across the 6-craft fleet (1 Turtle + 2 Mothers
 * + 2 Daughter-U below + 2 Daughter-C inside), 8-crew habitation & ISO 668 shipping containers.
 */
export function runFleetFitChecks(): FitCheckResult[] {
  const factory = VESSEL_SPECS.factory;
  const turtle = VESSEL_SPECS.turtle;
  const mother = VESSEL_SPECS.mother;
  const du = VESSEL_SPECS.daughter_u;
  const dc = VESSEL_SPECS.daughter_c;
  const c40 = ISO_CONTAINERS.iso_40ft;
  const c20 = ISO_CONTAINERS.iso_20ft;

  const turtleTopDeck = turtle.bays[0];
  const collisions = runGeometryCollisionAudit();
  const results: FitCheckResult[] = [];

  // 0. Stationary Entirely-Underwater Seabed 3DCP Factory Vault vs 48m Turtle (with Captain's Deck!)
  const factoryAudit = collisions.find((c) => c.id === 'factory_basin_vs_turtle');
  const fClearL = +(FACTORY_LAYOUT.basinLengthM - turtle.hullLengthM).toFixed(3);
  const fClearW = +(FACTORY_LAYOUT.basinWidthM - turtle.hullBeamM).toFixed(3);
  const fClearH = +(
    FACTORY_LAYOUT.gantryRailOffsetY -
    (FACTORY_LAYOUT.turtleSkidTopOffsetY + turtle.hullHeightM + TURTLE_LAYOUT.bridgeMastTopOffsetM)
  ).toFixed(3);
  results.push({
    name: 'Stationary Underwater Seabed Factory vs 48m Turtle + Captain’s Deck',
    hostVessel: factory.shortName,
    payloadItem: `1× Turtle (${turtle.hullLengthM.toFixed(1)}×${turtle.hullBeamM.toFixed(1)}×${(turtle.hullHeightM + TURTLE_LAYOUT.bridgeMastTopOffsetM).toFixed(1)}m mast)`,
    hostEnvelopeM: [FACTORY_LAYOUT.basinLengthM, FACTORY_LAYOUT.basinWidthM, 24.4],
    payloadEnvelopeM: [turtle.hullLengthM, turtle.hullBeamM, +(turtle.hullHeightM + TURTLE_LAYOUT.bridgeMastTopOffsetM).toFixed(2)],
    clearanceM: [fClearL, fClearW, fClearH],
    fits: fClearL >= 8.0 && fClearW >= 3.5 && fClearH >= 1.2 && (factoryAudit?.collisionFree ?? true),
    utilizationPct: Math.round(
      ((turtle.hullLengthM * turtle.hullBeamM) / (FACTORY_LAYOUT.basinLengthM * FACTORY_LAYOUT.basinWidthM)) * 100
    ),
    notes: 'Stationary 78×40×28m bedrock-anchored seabed vault (-36m depth, 100% underwater) prints dry at 1-atm, floods to -36m for leak/dive check, launches via subsea lock, and drains bone-dry in 28 min for reprinting',
  });

  // 1. Turtle Flight Deck & Cargo Well vs 4× Flush / 8× Stacked (2-High) 40-ft ISO Containers + Heavy-Lift Helo
  const req40Len = c40.lengthM * 2 + 0.36;
  const req40Wid = c40.widthM * 2 + 0.32;
  const shroudAudit = collisions.find((c) => c.id === 'turtle_shroud_vs_containers');
  const c40ClearX = +(turtleTopDeck.lengthM - req40Len).toFixed(3);
  const c40ClearZ = +(turtleTopDeck.widthM - req40Wid).toFixed(3);
  const c40ClearY = shroudAudit
    ? +(shroudAudit.axisClearanceMm[1] / 1000).toFixed(3)
    : +(turtleTopDeck.heightM - c40.heightM).toFixed(3);
  results.push({
    name: 'Turtle Flight Deck & Cargo Well vs 4× Flush / 8× Stacked 40-ft ISO',
    hostVessel: turtle.shortName,
    payloadItem: '4× Flush / 8× 2-High 40-ft ISO + Heavy-Lift Helo',
    hostEnvelopeM: [turtleTopDeck.lengthM, turtleTopDeck.widthM, turtleTopDeck.heightM],
    payloadEnvelopeM: [+(c40.lengthM * 2).toFixed(3), +(c40.widthM * 2).toFixed(3), c40.heightM],
    clearanceM: [c40ClearX, c40ClearZ, c40ClearY],
    fits: c40ClearX >= 0 && c40ClearZ >= 0 && c40ClearY >= 0.1 && (shroudAudit?.collisionFree ?? true),
    utilizationPct: Math.round(
      ((c40.lengthM * 2 * c40.widthM * 2) / (turtleTopDeck.lengthM * turtleTopDeck.widthM)) * 100
    ),
    notes: 'Flush closed Flight Deck (Ø13m H) lands heavy-lift helos (+7.2m rotor clearance from Captain’s Deck); 108° open hatches stack 8× 40ft containers 2-high by helicopter',
  });

  // 2. Turtle Top Deck vs 4x 20-ft ISO Containers (2x2)
  const c20ClearX = +(turtleTopDeck.lengthM - (c20.lengthM * 2 + 0.36)).toFixed(3);
  const c20ClearZ = +(turtleTopDeck.widthM - (c20.widthM * 2 + 0.32)).toFixed(3);
  results.push({
    name: 'Turtle Top Deck vs 4× 20-ft ISO Containers (2×2)',
    hostVessel: turtle.shortName,
    payloadItem: '4× 20-ft ISO 668 (2W × 2L)',
    hostEnvelopeM: [turtleTopDeck.lengthM, turtleTopDeck.widthM, turtleTopDeck.heightM],
    payloadEnvelopeM: [+(c20.lengthM * 2).toFixed(3), +(c20.widthM * 2).toFixed(3), c20.heightM],
    clearanceM: [c20ClearX, c20ClearZ, c40ClearY],
    fits: c20ClearX >= 0 && c20ClearZ >= 0 && c40ClearY >= 0.1 && (shroudAudit?.collisionFree ?? true),
    utilizationPct: Math.round(
      ((c20.lengthM * 2 * c20.widthM * 2) / (turtleTopDeck.lengthM * turtleTopDeck.widthM)) * 100
    ),
    notes: 'Leaves 12.92m aft deck helicopter/crane staging area when carrying 20-ft containers',
  });

  // 3. Turtle Twin Flow-Through Well-Decks vs 2x Real Mother SWATH (Bow & Stern Transit)
  const hangarAudit = collisions.find((c) => c.id === 'turtle_hangar_vs_two_mothers');
  const mClearX = +(TURTLE_LAYOUT.wellLengthM - mother.hullLengthM).toFixed(3);
  const mClearZ = +(TURTLE_LAYOUT.wellWidthEachM - mother.hullBeamM).toFixed(3);
  const mClearY = hangarAudit
    ? +(hangarAudit.axisClearanceMm[1] / 1000).toFixed(3)
    : +(TURTLE_LAYOUT.bridgeBeamBottomOffsetY - TURTLE_LAYOUT.motherSkidTopOffsetY - mother.hullHeightM).toFixed(3);
  results.push({
    name: 'Turtle Flow-Through Well-Decks vs 2× Real Mother SWATH',
    hostVessel: turtle.shortName,
    payloadItem: `2× Mother SWATH (${mother.hullLengthM.toFixed(1)}×${mother.hullBeamM.toFixed(1)}×${mother.hullHeightM.toFixed(2)}m)`,
    hostEnvelopeM: [TURTLE_LAYOUT.wellLengthM, +(TURTLE_LAYOUT.wellWidthEachM * 2).toFixed(2), 6.15],
    payloadEnvelopeM: [mother.hullLengthM, +(mother.hullBeamM * 2).toFixed(2), mother.hullHeightM],
    clearanceM: [mClearX, +(mClearZ * 2).toFixed(3), mClearY],
    fits: mClearX >= 20.0 && mClearZ >= 0.5 && mClearY >= 0.5 && (hangarAudit?.collisionFree ?? true),
    utilizationPct: Math.round(
      ((mother.hullLengthM * mother.hullBeamM) / (TURTLE_LAYOUT.wellLengthM * TURTLE_LAYOUT.wellWidthEachM)) * 100
    ),
    notes: '44.4m bow-to-stern tunnels launch 2× real Mothers forward OR backward (+350 mm/side, +700 mm overhead, +13.36m bow & stern run-out)',
  });

  // 4. Turtle Elevated Forward Habitation Deck (Above Bow Tunnel) vs 8-Crew Racks, Galley/Food & 2x Showers/Heads
  const habAudit = collisions.find((c) => c.id === 'turtle_habitation_and_engine_rooms');
  const habLen = +(TURTLE_LAYOUT.habEndX - TURTLE_LAYOUT.habStartX).toFixed(3); // 13.4m
  const habW = +(TURTLE_LAYOUT.habHalfW * 2).toFixed(3); // 15.2m
  const habH = +(TURTLE_LAYOUT.habCeilingOffsetY - TURTLE_LAYOUT.habFloorOffsetY).toFixed(3); // 3.1m
  results.push({
    name: 'Turtle Elevated Upper Deck vs 8-Crew Quarters, Galley & Showers',
    hostVessel: turtle.shortName,
    payloadItem: '8 Racks + Galley/Reefer/Mess + 2× Showers/Heads',
    hostEnvelopeM: [habLen, habW, habH],
    payloadEnvelopeM: [11.8, 14.8, 2.28],
    clearanceM: [+(habLen - 11.8).toFixed(3), +(habW - 14.8).toFixed(3), +(habH - 2.28).toFixed(3)],
    fits: habLen > 12.0 && habW > 15.0 && habH >= 2.8 && (habAudit?.collisionFree ?? true),
    utilizationPct: 84,
    notes: 'Elevated cleanly above bow tunnel (3.10m headroom): 8 sleeping racks, galley/reefer/mess, 2× showers/heads & twin 31m engine rooms',
  });

  // 5. Mother Ventral Moonpool vs 1x Real Daughter-U (Drone Below)
  const ventralAudit = collisions.find((c) => c.id === 'mother_ventral_vs_daughter_u');
  const duClearX = +(MOTHER_LAYOUT.ventralLengthM - du.hullLengthM).toFixed(3);
  const duClearZ = +(MOTHER_LAYOUT.ventralWidthM - du.hullBeamM).toFixed(3);
  const duClearY = ventralAudit
    ? +(ventralAudit.axisClearanceMm[1] / 1000).toFixed(3)
    : +(1.72 - du.hullHeightM).toFixed(3);
  results.push({
    name: 'Mother Ventral Moonpool vs 1× Real Daughter-U (Below)',
    hostVessel: mother.shortName,
    payloadItem: `1× Daughter-U Drone (${du.hullLengthM.toFixed(1)}×${du.hullBeamM.toFixed(2)}m)`,
    hostEnvelopeM: [MOTHER_LAYOUT.ventralLengthM, MOTHER_LAYOUT.ventralWidthM, 1.72],
    payloadEnvelopeM: [du.hullLengthM, du.hullBeamM, du.hullHeightM],
    clearanceM: [duClearX, duClearZ, duClearY],
    fits: duClearX >= 0.5 && duClearZ >= 0.5 && duClearY >= 0.1 && (ventralAudit?.collisionFree ?? true),
    utilizationPct: Math.round(
      ((du.hullLengthM * du.hullBeamM) / (MOTHER_LAYOUT.ventralLengthM * MOTHER_LAYOUT.ventralWidthM)) * 100
    ),
    notes: 'Suspended on overhead V-chock hoist yoke beneath Mother above floor-safe horizontal sliding pocket doors',
  });

  // 6. Mother Internal Upper Hangar vs 1x Real Daughter-C (Manned 2-4P Inside)
  const hangarDcAudit = collisions.find((c) => c.id === 'mother_hangar_vs_daughter_c');
  const dcClearX = +(MOTHER_LAYOUT.hangarLengthM - dc.hullLengthM).toFixed(3);
  const dcClearZ = +(MOTHER_LAYOUT.hangarWidthM - dc.hullBeamM).toFixed(3);
  const dcClearY = +(MOTHER_LAYOUT.hangarHeightM - dc.hullHeightM).toFixed(3);
  results.push({
    name: 'Mother Internal Upper Hangar vs 1× Real Daughter-C (Inside)',
    hostVessel: mother.shortName,
    payloadItem: `1× Daughter-C Manned (${dc.hullLengthM.toFixed(1)}×${dc.hullBeamM.toFixed(2)}m)`,
    hostEnvelopeM: [MOTHER_LAYOUT.hangarLengthM, MOTHER_LAYOUT.hangarWidthM, MOTHER_LAYOUT.hangarHeightM],
    payloadEnvelopeM: [dc.hullLengthM, dc.hullBeamM, dc.hullHeightM],
    clearanceM: [dcClearX, dcClearZ, dcClearY],
    fits: dcClearX >= 0.6 && dcClearZ >= 0.8 && dcClearY >= 0.35 && (hangarDcAudit?.collisionFree ?? true),
    utilizationPct: Math.round(
      ((dc.hullLengthM * dc.hullBeamM) / (MOTHER_LAYOUT.hangarLengthM * MOTHER_LAYOUT.hangarWidthM)) * 100
    ),
    notes: '100% enclosed inside Mother with +520 mm/side crew boarding walkways, dorsal hatches & open stern launch ramp',
  });

  // 7. 20-ft ISO Container vs 1x Daughter-U
  const duStowedH = 1.28;
  const du20L = +(c20.internalLengthM - du.hullLengthM).toFixed(3);
  const du20W = +(c20.doorWidthM - du.hullBeamM).toFixed(3);
  const du20H = +(c20.doorHeightM - duStowedH).toFixed(3);
  results.push({
    name: '20-ft ISO Shipping Container vs 1× Daughter-U',
    hostVessel: '20-ft ISO 668',
    payloadItem: `1× Daughter-U (${du.hullLengthM.toFixed(1)}×${du.hullBeamM.toFixed(2)}m)`,
    hostEnvelopeM: [c20.internalLengthM, c20.doorWidthM, c20.doorHeightM],
    payloadEnvelopeM: [du.hullLengthM, du.hullBeamM, duStowedH],
    clearanceM: [du20L, du20W, du20H],
    fits: du20L >= 0.1 && du20W >= 0.1 && du20H >= 0.1,
    utilizationPct: Math.round(((du.hullLengthM * du.hullBeamM) / (c20.internalLengthM * c20.internalWidthM)) * 100),
    notes: 'Fits through 2.340m × 2.280m ISO rear door on low-profile steel ISO roller skids',
  });

  // 8. 40-ft ISO Container vs 2x Daughter-U (Tandem)
  const du40L = +(c40.internalLengthM - (du.hullLengthM * 2 + 0.2)).toFixed(3);
  results.push({
    name: '40-ft ISO Shipping Container vs 2× Daughter-U (Tandem)',
    hostVessel: '40-ft ISO 668',
    payloadItem: '2× Daughter-U (Tandem)',
    hostEnvelopeM: [c40.internalLengthM, c40.doorWidthM, c40.doorHeightM],
    payloadEnvelopeM: [+(du.hullLengthM * 2 + 0.2).toFixed(3), du.hullBeamM, duStowedH],
    clearanceM: [du40L, du20W, du20H],
    fits: du40L >= 0.2 && du20W >= 0.1 && du20H >= 0.1,
    utilizationPct: Math.round(
      (((du.hullLengthM * 2 + 0.2) * du.hullBeamM) / (c40.internalLengthM * c40.internalWidthM)) * 100
    ),
    notes: 'Two Daughter-U pack end-to-end inside one 40-ft container with 2.23m spare gear room',
  });

  // 9. 20-ft ISO Container vs 1x Daughter-C (4P SCUBA Wet-Sub)
  const dcStowedH = 1.78;
  const dc20L = +(c20.internalLengthM - dc.hullLengthM).toFixed(3);
  const dc20W = +(c20.doorWidthM - dc.hullBeamM).toFixed(3);
  const dc20H = +(c20.doorHeightM - dcStowedH).toFixed(3);
  results.push({
    name: '20-ft ISO Shipping Container vs 1× Daughter-C (4P SCUBA)',
    hostVessel: '20-ft ISO 668',
    payloadItem: `1× SCUBA Daughter-C (${dc.hullLengthM.toFixed(2)}×${dc.hullBeamM.toFixed(2)}×${dc.hullHeightM.toFixed(2)}m)`,
    hostEnvelopeM: [c20.internalLengthM, c20.doorWidthM, c20.doorHeightM],
    payloadEnvelopeM: [dc.hullLengthM, dc.hullBeamM, dcStowedH],
    clearanceM: [dc20L, dc20W, dc20H],
    fits: dc20L >= 0.08 && dc20W >= 0.1 && dc20H >= 0.2,
    utilizationPct: Math.round(((dc.hullLengthM * dc.hullBeamM) / (c20.internalLengthM * c20.internalWidthM)) * 100),
    notes: '5.75m × 2.16m × 1.78m SCUBA craft rolls through 2.34×2.28m ISO door (+180 mm W, +500 mm H)',
  });

  // 10. 40-ft ISO Container vs 2x Daughter-C (Tandem)
  const dc40L = +(c40.internalLengthM - (dc.hullLengthM * 2 + 0.2)).toFixed(3);
  results.push({
    name: '40-ft ISO Shipping Container vs 2× Daughter-C (Tandem)',
    hostVessel: '40-ft ISO 668',
    payloadItem: '2× SCUBA Daughter-C (Tandem)',
    hostEnvelopeM: [c40.internalLengthM, c40.doorWidthM, c40.doorHeightM],
    payloadEnvelopeM: [+(dc.hullLengthM * 2 + 0.2).toFixed(3), dc.hullBeamM, dcStowedH],
    clearanceM: [dc40L, dc20W, dc20H],
    fits: dc40L >= 0.2 && dc20W >= 0.1 && dc20H >= 0.2,
    utilizationPct: Math.round(
      (((dc.hullLengthM * 2 + 0.2) * dc.hullBeamM) / (c40.internalLengthM * c40.internalWidthM)) * 100
    ),
    notes: 'Two 4-diver SCUBA craft travel end-to-end inside a single 40-ft ISO container (+332 mm lash margin)',
  });

  return results;
}

export function computeMassBalanceCheck(vesselId: VesselId): {
  sumKg: number;
  dryMassKg: number;
  errorKg: number;
  floatsLightship: boolean;
  canSubmerge: boolean;
  reserveBuoyancyPct: number;
  valid: boolean;
} {
  const spec = VESSEL_SPECS[vesselId];
  const mb = spec.massBudget;
  const sumKg = mb
    ? mb.concreteKg +
      mb.reinforcementKg +
      mb.lfpBatteryKg +
      mb.enginesKg +
      mb.thrustersKg +
      mb.isoModulesKg +
      mb.outfittingKg
    : spec.dryMassKg;
  const errorKg = Math.round(Math.abs(sumKg - spec.dryMassKg));
  const ballastSum = spec.zoneCapKg[0] + spec.zoneCapKg[1] + spec.zoneCapKg[2];
  const floatsLightship = spec.dryMassKg < spec.maxDispKg;
  const canSubmerge = spec.dryMassKg + ballastSum > spec.maxDispKg;
  const reserveBuoyancyPct = +(((spec.maxDispKg - spec.dryMassKg) / spec.maxDispKg) * 100).toFixed(1);
  return {
    sumKg: Math.round(sumKg),
    dryMassKg: spec.dryMassKg,
    errorKg,
    floatsLightship,
    canSubmerge,
    reserveBuoyancyPct,
    valid: errorKg <= 10 && floatsLightship && canSubmerge,
  };
}

export function computeManufacturingBom(vesselId: VesselId): ManufacturingBomSummary {
  const spec = VESSEL_SPECS[vesselId];
  const concreteMass = spec.concreteMaxVolM3 * spec.concreteDensityKgM3;
  const beadAreaM2 = Math.PI * spec.beadRadiusM * spec.beadRadiusM * 0.85;
  const estimatedPathLengthM = Math.round(spec.concreteMaxVolM3 / Math.max(0.0005, beadAreaM2));
  const kinematicPrintHours = +(estimatedPathLengthM / (spec.printSpeedMmS / 1000) / 3600).toFixed(1);
  // Real industrial 3DCP (e.g. COBOD BOD3) is slump/pump-limited to ~2.8–3.2 m³/hr per single nozzle head
  const realisticPrintHoursSingleHead = +(spec.concreteMaxVolM3 / 3.0).toFixed(1);
  const estimatedPrintHours = Math.max(kinematicPrintHours, realisticPrintHoursSingleHead);
  const pressureAt20m = SEAWATER_DENSITY * GRAVITY * 20;
  const maxPanelStressAt20mMpa = +(
    (0.3078 * pressureAt20m * Math.pow(spec.panelSpanM / spec.panelThickM, 2)) /
    1e6
  ).toFixed(2);
  const safetyFactorAt20m = +(UHPC_FLEXURAL_ALLOW_MPA / Math.max(0.05, maxPanelStressAt20mMpa)).toFixed(2);
  const batterySupercapKwh = +(
    (spec.concreteBatteryActiveVolM3 * BATTERY_CHEMISTRIES.supercap.energyWhM3) /
    1000
  ).toFixed(2);
  const batteryEc3OrganicKwh = +(
    (spec.concreteBatteryActiveVolM3 * BATTERY_CHEMISTRIES.ec3_organic.energyWhM3) /
    1000
  ).toFixed(2);
  const batteryNiFeKwh = +(
    (spec.concreteBatteryActiveVolM3 * BATTERY_CHEMISTRIES.nife.energyWhM3) /
    1000
  ).toFixed(2);
  const batteryCfLfpKwh = +(
    (spec.concreteBatteryActiveVolM3 * BATTERY_CHEMISTRIES.cf_lfp.energyWhM3) /
    1000
  ).toFixed(2);
  const massCheck = computeMassBalanceCheck(vesselId);

  return {
    vesselId,
    totalLayers: spec.totalLayers,
    layerHeightMm: spec.layerHeightMm,
    beadWidthMm: spec.beadWidthMm,
    estimatedPathLengthM,
    estimatedPrintHours,
    uhpcMixMassKg: Math.round(concreteMass),
    fibersBasaltKg: Math.round(spec.concreteMaxVolM3 * 38),
    xypexAdmixtureKg: Math.round(spec.concreteMaxVolM3 * 12.5),
    carbonConductiveKg: Math.round(concreteMass * 0.048), // ~8 wt% in active electrode zones (~60% wall volume)
    tendonSteelKg: spec.steelKg,
    turbopumpMassKg: spec.turbopump?.massKg ?? 0,
    turbopumpFlowLpm: spec.turbopump?.ratedFlowLpm ?? 0,
    turbopumpHeadKpa: spec.turbopump?.maxHeadKpa ?? 0,
    batterySupercapKwh,
    batteryEc3OrganicKwh,
    batteryNiFeKwh,
    batteryCfLfpKwh,
    lfpBufferKwh: spec.lfpBufferKwh ?? 0,
    realisticPrintHoursSingleHead,
    totalDryMassKg: spec.dryMassKg,
    submergedDisplacementKg: spec.maxDispKg,
    massBudgetSumKg: massCheck.sumKg,
    massBalanceErrorKg: massCheck.errorKg,
    maxPanelStressAt20mMpa,
    safetyFactorAt20m,
  };
}

export function computeHydrostatics(
  vesselId: VesselId,
  ballastFill: [number, number, number],
  keelDepthM: number,
  hpaPsi: number,
  isBlowingHpa: boolean
): DiveTelemetry {
  const spec = VESSEL_SPECS[vesselId];
  const H = spec.hullHeightM;

  const m1 = ballastFill[0] * spec.zoneCapKg[0];
  const m2 = ballastFill[1] * spec.zoneCapKg[1];
  const m3 = ballastFill[2] * spec.zoneCapKg[2];
  const totalMass = spec.dryMassKg + m1 + m2 + m3;

  const subFrac = Math.max(0, Math.min(1, keelDepthM / H));
  const displacedMass = spec.maxDispKg * Math.pow(subFrac, 0.92);
  const netBuoyancyKn = ((displacedMass - totalMass) * GRAVITY) / 1000;

  const kgDry = spec.kgDryFrac * H;
  const z1 = 0.14 * H;
  const z2 = 0.5 * H;
  const z3 = 0.87 * H;
  const KG = (spec.dryMassKg * kgDry + m1 * z1 + m2 * z2 + m3 * z3) / totalMass;
  const KB = subFrac < 0.98 ? 0.34 * H * Math.max(0.25, subFrac) + 0.1 * H : 0.44 * H;
  const surfaceFactor = Math.max(0, 1 - Math.pow(subFrac, 4));
  const BM_T = spec.bmSurfaceM * surfaceFactor;
  const fseCorrection = 0.012 * (ballastFill[1] > 0.05 && ballastFill[1] < 0.95 ? 1 : 0);
  const gmT = KB + BM_T - KG - fseCorrection;

  const pressurePa = SEAWATER_DENSITY * GRAVITY * Math.max(0, keelDepthM);
  const pressureKpa = pressurePa / 1000;
  const pressurePsi = pressurePa / 6894.76;
  const sigmaMaxMpa = (0.3078 * pressurePa * Math.pow(spec.panelSpanM / spec.panelThickM, 2)) / 1e6;
  const safetyFactor = Math.min(99, UHPC_FLEXURAL_ALLOW_MPA / Math.max(0.08, sigmaMaxMpa));

  let stabilityTag: DiveTelemetry['stabilityTag'] = 'SELF-RIGHTING';
  if (gmT < 0) stabilityTag = 'UNSTABLE ROLL (GM < 0)';
  else if (isBlowingHpa) stabilityTag = 'EMERGENCY HPA BLOW';
  else if (subFrac >= 0.99) stabilityTag = 'SUBMERGED STEALTH';

  return {
    keelDepthM,
    pressureKpa,
    pressurePsi,
    netBuoyancyKn,
    gmT,
    sigmaMaxMpa,
    safetyFactor,
    hpaPsi,
    stabilityTag,
  };
}
