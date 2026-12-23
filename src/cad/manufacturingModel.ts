import { GIGAYARD_LAYOUT, MATERIAL_UNIT_COSTS_USD } from './manufacturingCatalog';
import {
  BATTERY_CHEMISTRIES,
  FACTORY_LAYOUT,
  GRAVITY,
  SEAWATER_DENSITY,
  VESSEL_SPECS,
} from './specs';
import type {
  BatteryChemistryId,
  CameraPose,
  GigaYardStationId,
  HydroAeroPerformance,
  ManufacturingEconomicsSummary,
  ManufacturingMode,
  VaultStructuralLoadAudit,
  VesselId,
} from './types';

const KINEMATIC_VISCOSITY_SW = 1.188e-6; // m²/s at ~15 °C seawater
const AIR_DENSITY = 1.225; // kg/m³
const KT_TO_MS = 0.514444;
const DIESEL_DENSITY_KG_PER_L = 0.84;

/**
 * Evaluates ITTC-1957 hydrodynamic drag, roughness allowance (smooth precast + Hempaguard vs.
 * raw unground 3DCP ridges), aerodynamic headwind drag, shaft power, fuel burn, and range.
 */
export function computeHydroAeroPerformance(
  vesselId: VesselId,
  speedKt: number,
  headwindKt: number,
  finish: 'precast_hempaguard' | 'raw_3dcp',
  chemistry: BatteryChemistryId
): HydroAeroPerformance {
  const spec = VESSEL_SPECS[vesselId];
  const isFactory = vesselId === 'factory';
  const vMs = Math.max(0.5, speedKt) * KT_TO_MS;
  const vRelAirMs = Math.max(0, speedKt + headwindKt) * KT_TO_MS;
  const L = spec.hullLengthM;
  const S = spec.wettedSurfaceM2 ?? (isFactory ? 3600 : 120);
  const A = spec.frontalAeroAreaM2 ?? 0;
  const k = spec.formFactorK ?? 0.14;
  const cdAero = spec.cdAero ?? 0;

  const Rn = (vMs * L) / KINEMATIC_VISCOSITY_SW;
  const cf = 0.075 / Math.pow(Math.log10(Rn) - 2, 2);
  // Hempel Hempaguard (AHR < 100 µm) ~0.00015 vs unground ridged 3DCP filament surface (+0.00135)
  const deltaCf = finish === 'precast_hempaguard' ? 0.00015 : 0.00135;

  // Froude-scaled wave-making coefficient Cw (SWATH low-waterplane strut profile; 0 for submerged Daughters)
  const Fn = vMs / Math.sqrt(GRAVITY * L);
  let cw = 0;
  if (vesselId === 'turtle') {
    cw = 0.00022 + 0.0095 * Math.pow(Math.max(0, Fn - 0.12), 2.1);
  } else if (vesselId === 'mother') {
    cw = 0.00028 + 0.0068 * Math.pow(Math.max(0, Fn - 0.2), 2.0);
  }

  const ct = (1 + k) * (cf + deltaCf) + cw;
  const rHydroN = isFactory ? 0 : 0.5 * SEAWATER_DENSITY * vMs * vMs * S * ct;
  const rAeroCalmN = isFactory ? 0 : 0.5 * AIR_DENSITY * vMs * vMs * A * cdAero;
  const rAeroN = isFactory ? 0 : 0.5 * AIR_DENSITY * vRelAirMs * vRelAirMs * A * cdAero;

  const etaProp = vesselId === 'mother' ? 0.6 : 0.62; // rim-drive motor >90% × open-water ducted prop × hull/rotative
  const pEffKw = ((rHydroN + rAeroN) * vMs) / 1000;
  const pShaftKw = pEffKw / etaProp;
  const headwindPowerPenaltyKw = ((rAeroN - rAeroCalmN) * vMs) / 1000 / etaProp;

  const fuelCapKg = spec.fuelCapacityKg ?? 0;
  // Cummins QSK19/QSB6.7 locked at 75-85% BSFC sweet spot (215 g/kWh) thanks to ec³/LFP hybrid buffer
  const bsfcGkwh = 215;
  const fuelKgHr = fuelCapKg > 0 && pShaftKw > 0 ? (pShaftKw * bsfcGkwh) / 1000 : 0;
  const fuelBurnLhr = fuelKgHr / DIESEL_DENSITY_KG_PER_L;
  const hybridFuelRangeNm = fuelKgHr > 0 ? (fuelCapKg / fuelKgHr) * speedKt : 0;

  const chem = BATTERY_CHEMISTRIES[chemistry];
  const structuralKwh = (spec.concreteBatteryActiveVolM3 * chem.energyWhM3) / 1000;
  const lfpKwh = spec.lfpBufferKwh ?? 0;
  const usableCombinedKwh = structuralKwh * 0.9 + lfpKwh * 0.85;
  const electricCombinedRangeNm = pShaftKw > 0 ? (usableCombinedKwh / pShaftKw) * speedKt : 0;
  const structuralOnlyRangeNm = pShaftKw > 0 ? ((structuralKwh * 0.9) / pShaftKw) * speedKt : 0;

  return {
    vesselId,
    speedKt,
    headwindKt,
    finish,
    reynoldsNumber: Math.round(Rn),
    cfIttc57: +cf.toFixed(5),
    deltaCfRoughness: deltaCf,
    rHydroKn: +(rHydroN / 1000).toFixed(2),
    rAeroKn: +(rAeroN / 1000).toFixed(2),
    pEffectiveKw: +pEffKw.toFixed(1),
    pShaftKw: +pShaftKw.toFixed(1),
    fuelBurnLhr: +fuelBurnLhr.toFixed(1),
    hybridFuelRangeNm: Math.round(hybridFuelRangeNm),
    electricCombinedRangeNm: +electricCombinedRangeNm.toFixed(1),
    structuralOnlyRangeNm: +structuralOnlyRangeNm.toFixed(1),
    headwindPowerPenaltyKw: +headwindPowerPenaltyKw.toFixed(1),
  };
}

/**
 * Exact hydrostatic structural load & dewatering time comparison between the v1 (-36m subsea vault)
 * and the v2 open-top stepped coastal test lock (with contoured displacement blocks).
 */
export function computeVaultStructuralLoads(): VaultStructuralLoadAudit {
  const fSpec = VESSEL_SPECS.factory;
  const tSpec = VESSEL_SPECS.turtle;
  const chamberH = 24.4;
  const v1EmptyVol = FACTORY_LAYOUT.basinLengthM * FACTORY_LAYOUT.basinWidthM * chamberH;
  const turtleDispM3 = tSpec.maxDispKg / SEAWATER_DENSITY;
  // Lightship Turtle immersed draft displaces ~dryMassKg / SEAWATER_DENSITY; use ~1,054 m³ nominal loaded
  const v1NetVol = v1EmptyVol - Math.min(1054, turtleDispM3);

  const roofDepthM = FACTORY_LAYOUT.coastalOceanSurfaceOffsetY - FACTORY_LAYOUT.outerHeightM; // 8.0 m
  const roofPressurePa = SEAWATER_DENSITY * GRAVITY * roofDepthM;
  const roofAreaM2 = FACTORY_LAYOUT.basinLengthM * FACTORY_LAYOUT.basinWidthM;
  const roofLoadTonnes = (roofPressurePa * roofAreaM2) / (GRAVITY * 1000);

  // West Pressure-Lock Gate (28.0 × 22.8 m) from -10.8 m to -33.6 m (centroid -22.2 m)
  const gateCentroidDepthM = FACTORY_LAYOUT.seabedDepthM - (2.4 + FACTORY_LAYOUT.seaGateHeightM * 0.5);
  const gateAreaM2 = FACTORY_LAYOUT.seaGateWidthM * FACTORY_LAYOUT.seaGateHeightM;
  const gateLoadTonnes = (SEAWATER_DENSITY * GRAVITY * gateCentroidDepthM * gateAreaM2) / (GRAVITY * 1000);

  const outerVolM3 = FACTORY_LAYOUT.outerLengthM * FACTORY_LAYOUT.outerBeamM * FACTORY_LAYOUT.outerHeightM;
  const grossUpliftTonnes = (outerVolM3 * SEAWATER_DENSITY) / 1000;
  const downWeightTonnes = fSpec.dryMassKg / 1000 + (fSpec.offshoreFactory?.wingBallastCapacityTonnes ?? 23800);
  const netUpliftTonnes = Math.max(0, grossUpliftTonnes - downWeightTonnes);
  const tensionPerPierTonnes = netUpliftTonnes / 8;

  const v1FlowM3Min = (fSpec.offshoreFactory?.totalDrainFlowLpm ?? 192000) / 1000;
  const v1DrainEmptyMin = v1EmptyVol / v1FlowM3Min;
  const v1DrainWithTurtleMin = v1NetVol / v1FlowM3Min;

  // v2 Stepped Open-Top Coastal Test Lock (56 × 26.8 × 11.5 m minus Turtle & displacement blocks)
  const v2GrossVol = GIGAYARD_LAYOUT.lockLengthM * GIGAYARD_LAYOUT.lockWidthM * GIGAYARD_LAYOUT.lockDepthM;
  const v2NetVol = Math.max(1000, v2GrossVol - 1080 - GIGAYARD_LAYOUT.displacementBlockVolM3);
  const v2FlowM3Min = GIGAYARD_LAYOUT.flygtPumpCount * GIGAYARD_LAYOUT.flygtEffectiveFlowM3PerSec * 60;
  const v2DrainMin = v2NetVol / v2FlowM3Min;

  return {
    v1EmptyVolumeM3: Math.round(v1EmptyVol),
    v1NetVolumeWithTurtleM3: Math.round(v1NetVol),
    v1RoofDepthM: roofDepthM,
    v1RoofPressureBar: +(roofPressurePa / 1e5).toFixed(2),
    v1RoofDownwardLoadTonnes: Math.round(roofLoadTonnes),
    v1GateHorizontalLoadTonnes: Math.round(gateLoadTonnes),
    v1GrossUpliftTonnes: Math.round(grossUpliftTonnes),
    v1NetDryUpliftTonnes: Math.round(netUpliftTonnes),
    v1TensionPerPierTonnes: Math.round(tensionPerPierTonnes),
    v1DrainTimeEmptyMin: Math.round(v1DrainEmptyMin),
    v1DrainTimeWithTurtleMin: Math.round(v1DrainWithTurtleMin),
    v2LockNetVolumeM3: Math.round(v2NetVol),
    v2MaxPumpHeadM: GIGAYARD_LAYOUT.lockDepthM,
    v2PumpCount: GIGAYARD_LAYOUT.flygtPumpCount,
    v2PumpModel: 'Xylem Flygt PL 7101',
    v2DrainTimeMin: Math.round(v2DrainMin),
  };
}

/**
 * Computes transparent v1 (monolithic 3DCP + subsea vault) vs v2 (4-station Giga-Yard precast + COTS)
 * economics, Idiot Index (finished cost ÷ raw commodity cost), cure/takt times, and annual throughput.
 */
export function computeManufacturingEconomics(
  vesselId: VesselId,
  mode: ManufacturingMode,
  chemistry: BatteryChemistryId
): ManufacturingEconomicsSummary {
  const spec = VESSEL_SPECS[vesselId];
  const chem = BATTERY_CHEMISTRIES[chemistry];
  const c = MATERIAL_UNIT_COSTS_USD;
  const vol = spec.concreteMaxVolM3;
  const steelKg = spec.steelKg;
  const wetArea = spec.wettedSurfaceM2 ?? (vesselId === 'factory' ? 3600 : 120);
  const lfpKwh = spec.lfpBufferKwh ?? 0;

  // Raw commodity baseline (bulk LC³ concrete + standard BFRP/steel + BNEF raw LFP pack + bulk carbon black)
  const rawCommodityCostUsd = Math.round(
    vol * c.lc3MarineConcretePerM3 +
      steelKg * 2.1 +
      lfpKwh * c.rawLfpPackPerKwh +
      vol * 100 * c.carbonBlackPerKg * 0.55 +
      wetArea * 18 +
      (vesselId === 'turtle' ? 140000 : vesselId === 'mother' ? 35000 : vesselId === 'factory' ? 1800000 : 4500)
  );

  const brickCount = Math.max(1, Math.round(spec.concreteBatteryActiveVolM3 / c.brickVolumeM3));
  const isDaughter = vesselId === 'daughter_u' || vesselId === 'daughter_c';

  if (mode === 'subsea_v1') {
    const concreteMixCostUsd = Math.round(vol * c.uhpcConcretePerM3);
    const reinforcementCostUsd = Math.round(steelKg * c.cfrpAnd316LPerKg);
    const structuralBatteryPremiumUsd = Math.round(vol * (chem.costPremiumPerM3Usd + 420));
    const lfpPackCostUsd = 0;
    const propulsionAndEnginesCostUsd =
      vesselId === 'factory'
        ? 6800000
        : vesselId === 'turtle'
        ? 2950000
        : vesselId === 'mother'
        ? 480000
        : vesselId === 'daughter_c'
        ? 92000
        : 64000;
    const modulesAndOutfittingCostUsd =
      vesselId === 'factory'
        ? 42000000
        : vesselId === 'turtle'
        ? 3800000
        : vesselId === 'mother'
        ? 520000
        : vesselId === 'daughter_c'
        ? 110000
        : 58000;
    const coatingCostUsd = Math.round(wetArea * (c.polyureaDielectricPerM2 + 28));
    // Bespoke serial-bay labor, QA rework risk, subsea vault overhead multiplier
    const directSum =
      concreteMixCostUsd +
      reinforcementCostUsd +
      structuralBatteryPremiumUsd +
      propulsionAndEnginesCostUsd +
      modulesAndOutfittingCostUsd +
      coatingCostUsd;
    const laborAndOverhead = Math.round(directSum * (vesselId === 'factory' ? 4.8 : 0.95));
    const estimatedUnitCostUsd = directSum + laborAndOverhead;

    // Realistic industrial single-head 3DCP (~2.8 m³/hr before slump) + 14-day ambient cure
    const fabricationHours = +(vol / 2.8).toFixed(1);
    const cureHours = 336; // 14 days ambient before post-tensioning/flooding
    const outfittingHours =
      vesselId === 'factory' ? 4800 : vesselId === 'turtle' ? 720 : vesselId === 'mother' ? 180 : 48;
    const testHours = vesselId === 'factory' ? 360 : vesselId === 'turtle' ? 96 : 36;
    const endToEndLeadDays = +((fabricationHours + cureHours + outfittingHours + testHours) / 24).toFixed(1);
    const taktDaysPerUnit =
      vesselId === 'factory' ? 540 : vesselId === 'turtle' ? 52 : vesselId === 'mother' ? 18 : isDaughter ? 4.5 : 10;

    return {
      vesselId,
      mode,
      chemistry,
      methodLabel: 'Monolithic 3DCP + Ambient Cure (Serial Single Bay)',
      concreteMixCostUsd,
      reinforcementCostUsd,
      structuralBatteryPremiumUsd,
      lfpPackCostUsd,
      propulsionAndEnginesCostUsd,
      modulesAndOutfittingCostUsd,
      coatingCostUsd,
      rawCommodityCostUsd,
      estimatedUnitCostUsd,
      idiotIndex: +(estimatedUnitCostUsd / Math.max(1, rawCommodityCostUsd)).toFixed(1),
      fabricationHours,
      cureHours,
      outfittingHours,
      testHours,
      endToEndLeadDays,
      taktDaysPerUnit,
      annualUnitsPerLine: +(330 / taktDaysPerUnit).toFixed(1),
      factoryCapexMinUsdM: 300,
      factoryCapexMaxUsdM: 1000,
      brickCount,
      commonHullSavingsPct: 0,
    };
  }

  // v2 Coastal 4-Station Giga-Yard (Match-Cast Precast Rings + Tested ec³ Bricks + ≤65 °C Steam Cure + COTS)
  const concreteMixCostUsd = Math.round(vol * c.lc3MarineConcretePerM3 + vol * 0.03 * c.uhpcConcretePerM3);
  const reinforcementCostUsd = Math.round(steelKg * c.bfrpAndPtStrandPerKg);
  const structuralBatteryPremiumUsd = Math.round(vol * chem.costPremiumPerM3Usd);
  const lfpPackCostUsd = Math.round(lfpKwh * c.marineLfpIntegratedPerKwh);
  const propulsionAndEnginesCostUsd =
    vesselId === 'factory'
      ? 510000 // 6× Xylem Flygt PL 7101 @ $85k
      : vesselId === 'turtle'
      ? 2 * 115000 + 12 * 22000 // 2× Cummins QSK19-DM + 12× Rim Drive POD 75.0
      : vesselId === 'mother'
      ? 38000 + 4 * 16000 // 1× Cummins QSB6.7 + 4× Rim Drive POD 50.0
      : vesselId === 'daughter_c'
      ? 2 * 16000 // 2× Rim Drive POD 50.0
      : 16000; // 1× Rim Drive POD 50.0
  const modulesAndOutfittingCostUsd =
    vesselId === 'factory'
      ? 6200000 // Stepped graving dock, Sprung tent, 2 batch plants, Goliath crane, 6× Flygt
      : vesselId === 'turtle'
      ? 3 * 55000 + 290000 // 3× turnkey ISO modules + fairing gates, flight deck, harnesses, skids
      : vesselId === 'mother'
      ? 68000
      : vesselId === 'daughter_c'
      ? 14500
      : 8200;
  const coatingCostUsd = Math.round(wetArea * (c.polyureaDielectricPerM2 + c.hempaguardAppliedPerM2));
  const commonHullSavingsPct = isDaughter ? 18 : 0;

  const directSum =
    concreteMixCostUsd +
    reinforcementCostUsd +
    structuralBatteryPremiumUsd +
    lfpPackCostUsd +
    propulsionAndEnginesCostUsd +
    modulesAndOutfittingCostUsd +
    coatingCostUsd;
  const laborAndOverhead = Math.round(directSum * (vesselId === 'factory' ? 0.65 : 0.24));
  const estimatedUnitCostUsd = Math.round((directSum + laborAndOverhead) * (1 - commonHullSavingsPct / 100));

  const fabricationHours =
    vesselId === 'factory' ? 680 : vesselId === 'turtle' ? 16 : vesselId === 'mother' ? 5.5 : 0.35;
  const cureHours = 14; // ≤65 °C DEF-safe steam-cure tunnel
  const outfittingHours =
    vesselId === 'factory' ? 420 : vesselId === 'turtle' ? 20 : vesselId === 'mother' ? 6 : 1.0;
  const testHours = vesselId === 'factory' ? 48 : vesselId === 'turtle' ? 12 : vesselId === 'mother' ? 4 : 0.75;
  const endToEndLeadDays = +((fabricationHours + cureHours + outfittingHours + testHours) / 24).toFixed(2);
  // Decoupled 4-station takt time (bottleneck station sets cadence)
  const taktDaysPerUnit =
    vesselId === 'factory' ? 150 : vesselId === 'turtle' ? 3.5 : vesselId === 'mother' ? 1.0 : 0.08;

  const methodLabel =
    vesselId === 'factory'
      ? 'Slip-Form / Precast Stepped Coastal Graving Yard'
      : vesselId === 'turtle' || vesselId === 'mother'
      ? 'Match-Cast 2.8m Precast Rings + ec³ Bricks + 65 °C Steam Cure'
      : '2-Piece Clamshell Mold (Common-Hull Cartridge) + 65 °C Steam Cure';

  return {
    vesselId,
    mode,
    chemistry,
    methodLabel,
    concreteMixCostUsd,
    reinforcementCostUsd,
    structuralBatteryPremiumUsd,
    lfpPackCostUsd,
    propulsionAndEnginesCostUsd,
    modulesAndOutfittingCostUsd,
    coatingCostUsd,
    rawCommodityCostUsd,
    estimatedUnitCostUsd,
    idiotIndex: +(estimatedUnitCostUsd / Math.max(1, rawCommodityCostUsd)).toFixed(1),
    fabricationHours,
    cureHours,
    outfittingHours,
    testHours,
    endToEndLeadDays,
    taktDaysPerUnit,
    annualUnitsPerLine: +(330 / taktDaysPerUnit).toFixed(1),
    factoryCapexMinUsdM: 12,
    factoryCapexMaxUsdM: 25,
    brickCount,
    commonHullSavingsPct,
  };
}

/**
 * Camera viewpoint poses for inspecting each station of the v2 4-Station Coastal Giga-Yard.
 */
export function getGigaYardStationPose(station: GigaYardStationId): CameraPose {
  const g = GIGAYARD_LAYOUT;
  switch (station) {
    case 'cast_print':
      return { theta: 0.62, phi: 0.92, radius: 74, target: [g.station1CastX, 9, 4] };
    case 'steam_cure':
      return { theta: 0.48, phi: 0.96, radius: 68, target: [g.station2SteamX, 9, 0] };
    case 'assembly_drop':
      return { theta: 0.56, phi: 0.9, radius: 78, target: [g.station3AssemblyX, 11, 0] };
    case 'test_lock':
      return { theta: -0.68, phi: 0.88, radius: 92, target: [g.station4TestLockX + 6, 6, 0] };
    case 'rework':
      return { theta: 0.72, phi: 0.96, radius: 58, target: [g.reworkPadX, 8, g.reworkPadZ] };
    case 'overview':
    default:
      return { theta: 0.42, phi: 0.78, radius: 275, target: [0, 8, 6] };
  }
}
