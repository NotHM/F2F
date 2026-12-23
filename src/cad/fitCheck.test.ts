import test from 'node:test';
import assert from 'node:assert/strict';
import {
  measureCurveEnvelope,
  runGeometryCollisionAudit,
  stepSafeBayActuators,
} from './antiCollision';
import {
  computeHydrostatics,
  computeManufacturingBom,
  computeMassBalanceCheck,
  runFleetFitChecks,
} from './fitCheck';
import { LITERATURE_CITATIONS } from './manufacturingCatalog';
import {
  computeHydroAeroPerformance,
  computeManufacturingEconomics,
  computeVaultStructuralLoads,
} from './manufacturingModel';
import {
  BATTERY_CHEMISTRIES,
  computeFleetConcreteEnergyKwh,
  ISO_CONTAINERS,
  VESSEL_SPECS,
} from './specs';
import type { BayActuatorState } from './types';

test('Stationary Entirely-Underwater Seabed Factory sits above Turtle at -36m with bone-dry drain & 5-stage reprint specs', () => {
  const factory = VESSEL_SPECS.factory;
  const turtle = VESSEL_SPECS.turtle;

  assert.ok(factory.hullLengthM >= 78.0, 'Stationary seabed factory must enclose 48m Turtle + forward vault');
  assert.ok(factory.hullBeamM >= 40.0, 'Seabed factory beam must enclose Turtle + twin 5.8m pressure walls');
  assert.ok(factory.hullHeightM >= 28.0, 'Seabed factory height must clear Turtle Captain’s Deck + 3DCP gantry + arch roof');
  assert.ok(factory.offshoreFactory, 'Factory must define stationary underwater seabed drain/reprint specs');
  assert.equal(factory.offshoreFactory.cycleStages.length, 5, 'Factory must define all 5 print/leak/dive/launch/reprint stages');
  assert.ok(factory.offshoreFactory.totalDrainFlowLpm >= 150000, 'Dewatering pumps must rapidly drain chamber bone-dry');
  assert.ok(factory.offshoreFactory.maxSubmergeDepthM >= 36, 'Stationary seabed vault must sit permanently underwater at -36m');

  const fits = runFleetFitChecks();
  const factoryFit = fits.find((f) => f.name.includes('Stationary Underwater Seabed Factory'));
  assert.ok(factoryFit && factoryFit.fits, 'Stationary underwater seabed factory must cleanly fit 48m Turtle + Captain’s Deck');
});

test('Turtle carries Captain’s Deck, Flight Deck (H), up to 8× 40ft stacked containers & 2× Mothers (Bow/Stern)', () => {
  const turtle = VESSEL_SPECS.turtle;
  const topBay = turtle.bays[0];
  const c40 = ISO_CONTAINERS.iso_40ft;

  assert.equal(turtle.crewCapacity, 8, 'Turtle must accommodate 8 crew on racks');
  assert.ok(turtle.hullLengthM >= 48.0, 'Turtle must be lengthened to >= 48m for flow-through bow/stern launch');
  assert.ok(turtle.hullHeightM >= 13.8, 'Turtle must be taller (>= 13.8m) to elevate habitation above bow tunnel');
  assert.ok(topBay.widthM >= c40.widthM * 2, 'Top deck width must fit >= 2 shipping containers wide');
  assert.ok(topBay.lengthM >= c40.lengthM * 2, 'Top deck length must fit >= 2x 40ft containers long');

  const fits = runFleetFitChecks();
  const c40Fit = fits.find((f) => f.name.includes('8× Stacked 40-ft'));
  const twoMothersFit = fits.find((f) => f.name.includes('2× Real Mother'));
  const habFit = fits.find((f) => f.name.includes('8-Crew Quarters'));
  assert.ok(c40Fit && c40Fit.fits, '4× flush / 8× stacked 40-ft ISO containers & Helo must fit on Turtle Flight Deck');
  assert.ok(twoMothersFit && twoMothersFit.fits, '2x real Mother SWATH carriers must fit inside Turtle flow-through well-decks');
  assert.ok(habFit && habFit.fits, '8-crew berthing, galley/food & showers must fit inside Turtle elevated upper deck');
});

test('Mother carries 1x real Daughter-U (drone) below and 1x real SCUBA Daughter-C (manned) inside simultaneously', () => {
  const fits = runFleetFitChecks();
  const duBelow = fits.find((f) => f.name.includes('1× Real Daughter-U (Below)'));
  const dcInside = fits.find((f) => f.name.includes('1× Real Daughter-C (Inside)'));
  assert.ok(duBelow && duBelow.fits, 'Mother ventral moonpool must fit 1x real Daughter-U below');
  assert.ok(dcInside && dcInside.fits, 'Mother internal upper hangar must fit 1x real SCUBA Daughter-C inside');
});

test('Fleet passes all 11 Factory, inter-vessel, habitation & ISO 668 fit checks with positive clearances', () => {
  const fits = runFleetFitChecks();
  assert.equal(fits.length, 11);
  for (const fit of fits) {
    assert.equal(fit.fits, true, `Expected fit check to pass: ${fit.name} (${fit.notes})`);
    assert.ok(
      fit.clearanceM[0] > 0 && fit.clearanceM[1] > 0 && fit.clearanceM[2] > 0,
      `Expected positive L/W/H clearance for ${fit.name}, got ${fit.clearanceM.join(', ')}`
    );
  }
});

test('All 12 geometric Factory, docking, SCUBA tank, internal floor-hatch, rebar & anti-collision checks pass', () => {
  const collisions = runGeometryCollisionAudit();
  assert.equal(collisions.length, 12);
  for (const chk of collisions) {
    assert.equal(chk.collisionFree, true, `Expected collision check to pass: ${chk.id} (${chk.details})`);
    assert.ok(
      chk.minClearanceMm > 0,
      `Expected positive min clearance mm for ${chk.id}, got ${chk.minClearanceMm}`
    );
  }

  const motherVentral = collisions.find((c) => c.id === 'mother_ventral_vs_daughter_u');
  assert.ok(motherVentral && motherVentral.minClearanceMm >= 100);

  const motherHangar = collisions.find((c) => c.id === 'mother_hangar_vs_daughter_c');
  assert.ok(motherHangar && motherHangar.minClearanceMm >= 300);

  const dcScubaGuard = collisions.find((c) => c.id === 'daughter_c_cabin_clearances');
  assert.ok(dcScubaGuard && dcScubaGuard.minClearanceMm >= 30);
});

test('Both Daughter-U and SCUBA Daughter-C (4P) pass ISO 668 20-ft (1x) and 40-ft (2x) door & length envelopes', () => {
  const c20 = ISO_CONTAINERS.iso_20ft;
  const c40 = ISO_CONTAINERS.iso_40ft;

  for (const id of ['daughter_u', 'daughter_c'] as const) {
    const env = measureCurveEnvelope(id);
    const measuredL = env.maxX - env.minX;
    const measuredW = env.maxZ - env.minZ;
    const spec = VESSEL_SPECS[id];

    assert.ok(measuredL <= spec.hullLengthM + 0.03, `${id} curve LOA ${measuredL} exceeds spec ${spec.hullLengthM}`);
    assert.ok(measuredW <= spec.hullBeamM + 0.03, `${id} curve beam ${measuredW} exceeds spec ${spec.hullBeamM}`);
    assert.ok(measuredW < c20.doorWidthM - 0.1, `${id} beam ${measuredW} must clear 2.34m ISO door`);
    assert.ok(measuredL < c20.internalLengthM - 0.08, `${id} length ${measuredL} must fit 20-ft container`);
    assert.ok(measuredL * 2 + 0.2 < c40.internalLengthM, `${id} x2 tandem must fit 40-ft container`);
  }
});

test('Subsea Factory, Turtle Flight Deck/Helo/Stacking & Bow/Stern interlocks protect all portals', () => {
  const initial: BayActuatorState = {
    factoryRoofCutaway: 0,
    factoryGantryStow: 0,
    factoryBasinFlood: 0,
    factorySeaGate: 0,
    factoryVesselLaunch: 0,
    factoryVesselDiveTest: 0,
    factoryLeakScan: 0,
    factoryReprintMode: 0,
    turtleContainerLoad: 4,
    turtleTopShroud: 0,
    turtleHeloMode: 'off',
    turtleBowGatePort: 0,
    turtleBowGateStbd: 0,
    turtleSternGatePort: 0,
    turtleSternGateStbd: 0,
    turtleMotherPortTravel: 0,
    turtleMotherStbdTravel: 0,
    motherFrontTop: 0,
    motherBottomPocketDoor: 0,
    motherReleaseDaughterU: 0,
    motherHangarHatch: 0,
    motherSternRamp: 0,
    motherReleaseDaughterC: 0,
    duTop: 0,
    duBottom: 0,
    dcCanopy: 0,
    dcFloorHatch: 0,
    dcTop: 0,
    dcBottom: 0,
    pumpThrottle: 0,
  };
  // Request simultaneous Subsea Factory flood & lock (while gantry deployed!) + 8× 40ft Helo Sling + Turtle split launch!
  const target: BayActuatorState = {
    ...initial,
    factoryGantryStow: 1,
    factoryBasinFlood: 1,
    factorySeaGate: 1,
    turtleContainerLoad: 8,
    turtleHeloMode: 'deliver',
    turtleTopShroud: 0, // Interlock must override & force Flight Deck hatches OPEN (108°) for 8× stacked / Helo sling!
    turtleMotherPortTravel: 1,
    turtleMotherStbdTravel: -1,
    motherReleaseDaughterU: 1,
    motherReleaseDaughterC: 1,
    dcFloorHatch: 1,
  };

  const step1 = stepSafeBayActuators(initial, target, 0.1);
  assert.equal(step1.safety.interlockActive, true);
  assert.equal(step1.next.factoryBasinFlood, 0, 'Subsea Factory must NOT flood chamber until 3DCP gantry is stowed in vault');
  assert.equal(step1.next.factorySeaGate, 0, 'Subsea Lock Gate must NOT open until -36m chamber pressure is equalized');
  assert.ok(step1.next.factoryGantryStow > 0, 'Factory gantry must automatically retract toward forward vault');
  assert.ok(step1.next.turtleTopShroud > 0, 'Flight Deck hatches must auto-open 108° for 8× 40ft stack & Helo sling delivery');
  assert.equal(step1.next.turtleMotherPortTravel, 0, 'Port Mother must wait until Port Bow Gate >= 0.88');
  assert.equal(step1.next.turtleMotherStbdTravel, 0, 'Stbd Mother must wait until Stbd Stern Gate >= 0.88');
  assert.equal(step1.next.motherReleaseDaughterU, 0, 'Daughter-U must wait until pocket doors >= 0.85');
  assert.equal(step1.next.motherReleaseDaughterC, 0, 'Daughter-C must wait until stern ramp >= 0.85');
  assert.ok(step1.next.turtleBowGatePort > 0, 'Port Bow Gate must start opening for forward launch');
  assert.ok(step1.next.turtleSternGateStbd > 0, 'Stbd Stern Gate must start opening for backward launch');
  assert.ok(step1.next.dcFloorHatch > 0, 'Daughter-C internal floor hatch must animate open');

  // Step until vault stows, chamber floods 100%, Subsea Lock opens, Flight Deck opens 108% & Mothers launch bidirectionally!
  let state = step1.next;
  for (let i = 0; i < 35; i++) {
    state = stepSafeBayActuators(state, target, 0.1).next;
  }
  assert.ok(state.factoryGantryStow >= 0.9 && state.factoryBasinFlood >= 0.9 && state.factorySeaGate > 0.5, 'Subsea Factory must equalize to 100% flood and open Subsea Lock once gantry is stowed');
  assert.ok(state.turtleTopShroud >= 0.95, 'Flight Deck hatches must stay fully open for 8× stack & Helo sling');
  assert.ok(state.turtleBowGatePort >= 0.88 && state.turtleMotherPortTravel > 0.2, 'Port Mother must launch forward out Bow');
  assert.ok(state.turtleSternGateStbd >= 0.88 && state.turtleMotherStbdTravel < -0.2, 'Stbd Mother must launch backward out Stern');

  // Command Helicopter Landing on Flight Deck -> must seal hatches flush (0) automatically!
  const landTarget: BayActuatorState = {
    ...state,
    turtleContainerLoad: 4,
    turtleHeloMode: 'landed',
    turtleTopShroud: 1, // Interlock must override & seal hatches flush before touchdown!
  };
  for (let i = 0; i < 10; i++) {
    state = stepSafeBayActuators(state, landTarget, 0.1).next;
  }
  assert.equal(state.turtleTopShroud, 0, 'Flight Deck hatches must auto-seal flush for helicopter touchdown');

  // Now command Drain Bone-Dry & Reprint: gantry must WAIT stowed until Subsea Lock seals & chamber pumps dry!
  const drainTarget: BayActuatorState = {
    ...state,
    factoryGantryStow: 0,
    factoryBasinFlood: 0,
    factorySeaGate: 0,
    factoryReprintMode: 1,
  };
  const drainStep1 = stepSafeBayActuators(state, drainTarget, 0.1);
  assert.equal(drainStep1.next.factoryGantryStow, 1, 'Gantry must remain stowed while Subsea Lock closes & chamber drains');
  for (let i = 0; i < 40; i++) {
    state = stepSafeBayActuators(state, drainTarget, 0.1).next;
  }
  assert.ok(state.factorySeaGate <= 0.02 && state.factoryBasinFlood <= 0.02 && state.factoryGantryStow < 0.2, 'Subsea Factory must seal lock, drain bone-dry, and re-deploy 3DCP gantry for reprinting');
});

test('All 4 peer-reviewed structural battery chemistries match published ordering & DOIs', () => {
  const sc = computeFleetConcreteEnergyKwh('supercap');
  const nf = computeFleetConcreteEnergyKwh('nife');
  const org = computeFleetConcreteEnergyKwh('ec3_organic');
  const cf = computeFleetConcreteEnergyKwh('cf_lfp');

  assert.ok(sc.factory > 1000 && sc.turtle > 90 && sc.mother > 7 && sc.daughter_c > 0.7 && sc.daughter_u > 0.35);
  assert.ok(sc.fleetTotal < nf.fleetTotal, 'Chalmers Ni-Fe (800 Wh/m³) > ec³ NaCl (420 Wh/m³)');
  assert.ok(nf.fleetTotal < org.fleetTotal, 'MIT ec³ 2025 Organic (2,200 Wh/m³) > Chalmers Ni-Fe (800 Wh/m³)');
  assert.ok(org.fleetTotal < cf.fleetTotal, 'Chalmers CF-LFP (48,000 Wh/m³) > ec³ Organic (2,200 Wh/m³)');

  for (const cid of ['supercap', 'ec3_organic', 'nife', 'cf_lfp'] as const) {
    assert.ok(BATTERY_CHEMISTRIES[cid].doi.startsWith('10.'), `${cid} must have a valid peer-reviewed DOI`);
  }
  assert.ok(LITERATURE_CITATIONS.length >= 6);

  for (const id of ['factory', 'turtle', 'mother', 'daughter_u', 'daughter_c'] as const) {
    const bom = computeManufacturingBom(id);
    assert.ok(bom.totalLayers >= 36);
    assert.ok(bom.carbonConductiveKg > 100);
    assert.ok(bom.batteryEc3OrganicKwh > bom.batteryNiFeKwh);
    assert.ok(bom.batteryNiFeKwh > bom.batterySupercapKwh);
    assert.ok(bom.safetyFactorAt20m >= 1.5, `${id} plate SF at 20m should be >= 1.5, got ${bom.safetyFactorAt20m}`);
  }
});

test('All fleet vessels satisfy strict mass-budget closure, lightship reserve buoyancy & submergence', () => {
  for (const id of ['factory', 'turtle', 'mother', 'daughter_u', 'daughter_c'] as const) {
    const mb = computeMassBalanceCheck(id);
    assert.equal(mb.valid, true, `${id} mass balance failed: sum=${mb.sumKg}, dry=${mb.dryMassKg}, floats=${mb.floatsLightship}, sub=${mb.canSubmerge}`);
    assert.ok(mb.errorKg <= 10, `${id} mass budget error ${mb.errorKg} kg exceeds 10 kg`);
  }
});

test('ITTC-1957 hydro/aero drag, v1 vault loads & v2 Giga-Yard economics obey physics invariants', () => {
  const smooth8 = computeHydroAeroPerformance('turtle', 8, 0, 'precast_hempaguard', 'ec3_organic');
  const smooth12 = computeHydroAeroPerformance('turtle', 12, 0, 'precast_hempaguard', 'ec3_organic');
  const rough12 = computeHydroAeroPerformance('turtle', 12, 0, 'raw_3dcp', 'ec3_organic');
  const wind12 = computeHydroAeroPerformance('turtle', 12, 25, 'precast_hempaguard', 'ec3_organic');

  assert.ok(smooth12.pShaftKw > smooth8.pShaftKw * 3.0, 'Power at 12 kt must scale super-linearly (>3×) vs 8 kt');
  assert.ok(rough12.pShaftKw > smooth12.pShaftKw * 1.25, 'Raw 3DCP ridges must incur substantial drag penalty vs smooth precast');
  assert.ok(wind12.headwindPowerPenaltyKw > 50, '25 kt headwind must add measurable aero power penalty');
  assert.ok(smooth8.hybridFuelRangeNm > 8000, 'Turtle economy hybrid transit should exceed 8,000 nm');

  const vault = computeVaultStructuralLoads();
  assert.ok(vault.v1DrainTimeEmptyMin >= 200 && vault.v1DrainTimeEmptyMin <= 220, `v1 empty drain must be ~209 min, got ${vault.v1DrainTimeEmptyMin}`);
  assert.ok(vault.v1RoofDownwardLoadTonnes > 12000, 'v1 flat roof load at -8m must exceed 12,000 t');
  assert.ok(vault.v1GateHorizontalLoadTonnes > 13000, 'v1 West lock gate load must exceed 13,000 t');
  assert.ok(vault.v1NetDryUpliftTonnes > 45000, 'v1 net dry uplift must exceed 45,000 t');
  assert.ok(vault.v2DrainTimeMin < 30, `v2 stepped lock drain must be < 30 min, got ${vault.v2DrainTimeMin}`);

  for (const id of ['turtle', 'mother', 'daughter_u', 'daughter_c'] as const) {
    const v1 = computeManufacturingEconomics(id, 'subsea_v1', 'supercap');
    const v2 = computeManufacturingEconomics(id, 'gigayard_v2', 'supercap');
    assert.ok(v2.estimatedUnitCostUsd < v1.estimatedUnitCostUsd, `${id} v2 cost must beat v1`);
    assert.ok(v2.idiotIndex < v1.idiotIndex, `${id} v2 Idiot Index must beat v1`);
    assert.ok(v2.taktDaysPerUnit < v1.taktDaysPerUnit, `${id} v2 takt time must beat v1`);
  }
});

test('Hydrostatics reports positive GM_T when bottom-weighted and negative GM_T when top-heavy', () => {
  const goodTurtle = computeHydrostatics('turtle', [1, 0.5, 0], 4.8, 4500, false);
  assert.ok(goodTurtle.gmT > 0, `Expected positive GM_T for bottom-weighted turtle, got ${goodTurtle.gmT}`);

  const goodMother = computeHydrostatics('mother', [1, 0.5, 0], 2.5, 4500, false);
  assert.ok(goodMother.gmT > 0, `Expected positive GM_T for bottom-weighted mother, got ${goodMother.gmT}`);

  const topHeavy = computeHydrostatics('daughter_u', [0, 0.9, 1.0], 2.0, 4500, false);
  assert.ok(topHeavy.gmT < 0, `Expected negative GM_T for top-heavy daughter_u, got ${topHeavy.gmT}`);
  assert.equal(topHeavy.stabilityTag, 'UNSTABLE ROLL (GM < 0)');
});

test('Water-cooled turbopump specs scale proportionally across Turtle, Mother, Daughter-C, and Daughter-U', () => {
  const tPump = VESSEL_SPECS.turtle.turbopump;
  const mPump = VESSEL_SPECS.mother.turbopump;
  const dcPump = VESSEL_SPECS.daughter_c.turbopump;
  const duPump = VESSEL_SPECS.daughter_u.turbopump;

  assert.ok(tPump && mPump && dcPump && duPump, 'All 4 vessels must define scaled turbopump specs');
  assert.ok(
    tPump.diameterMm > mPump.diameterMm &&
      mPump.diameterMm > dcPump.diameterMm &&
      dcPump.diameterMm > duPump.diameterMm
  );
  assert.ok(
    tPump.ratedFlowLpm > mPump.ratedFlowLpm &&
      mPump.ratedFlowLpm > dcPump.ratedFlowLpm &&
      dcPump.ratedFlowLpm > duPump.ratedFlowLpm
  );
});
