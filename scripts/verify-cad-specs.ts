import { runGeometryCollisionAudit } from '../src/cad/antiCollision';
import { computeManufacturingBom, computeMassBalanceCheck, runFleetFitChecks } from '../src/cad/fitCheck';
import {
  computeHydroAeroPerformance,
  computeManufacturingEconomics,
  computeVaultStructuralLoads,
} from '../src/cad/manufacturingModel';
import { computeFleetConcreteEnergyKwh, VESSEL_SPECS } from '../src/cad/specs';
import type { VesselId } from '../src/cad/types';

const fits = runFleetFitChecks();
const collisions = runGeometryCollisionAudit();
const scEnergy = computeFleetConcreteEnergyKwh('supercap');
const orgEnergy = computeFleetConcreteEnergyKwh('ec3_organic');
const nfEnergy = computeFleetConcreteEnergyKwh('nife');
const vault = computeVaultStructuralLoads();

console.log(`=== FLEET & ISO 668 FIT VERIFICATION (${fits.length} CHECKS) ===`);
for (const fit of fits) {
  console.log(
    `[${fit.fits ? 'PASS' : 'FAIL'}] ${fit.name} | Clearance (L/W/H): ${fit.clearanceM.join('m / ')}m | Utilization: ${fit.utilizationPct}%`
  );
}

console.log(`\n=== GEOMETRIC ANTI-COLLISION & DOCKING AUDIT (${collisions.length} CHECKS) ===`);
for (const chk of collisions) {
  console.log(
    `[${chk.collisionFree ? 'PASS' : 'FAIL'}] ${chk.pairName} | minMargin=+${chk.minClearanceMm}mm | axis=${chk.axisClearanceMm.join('/')}mm`
  );
}

console.log('\n=== MASS BALANCE, BATTERY & REALISTIC BOM SUMMARY ===');
const ids: VesselId[] = ['factory', 'turtle', 'mother', 'daughter_u', 'daughter_c'];
let massFailed = false;
for (const id of ids) {
  const spec = VESSEL_SPECS[id];
  const bom = computeManufacturingBom(id);
  const mb = computeMassBalanceCheck(id);
  if (!mb.valid) massFailed = true;
  console.log(
    `[${mb.valid ? 'PASS' : 'FAIL'}] ${spec.shortName.padEnd(22)} | ${spec.concreteMaxVolM3}m³ | ` +
      `dry=${(mb.dryMassKg / 1000).toFixed(1)}t / disp=${(spec.maxDispKg / 1000).toFixed(1)}t (res=${mb.reserveBuoyancyPct}%) | ` +
      `ec³NaCl=${bom.batterySupercapKwh} / ec³Org=${bom.batteryEc3OrganicKwh} / NiFe=${bom.batteryNiFeKwh} kWh (+${bom.lfpBufferKwh} LFP)`
  );
}
console.log(
  `Fleet Structural Total: ec³ NaCl=${scEnergy.fleetTotal} | ec³ Organic=${orgEnergy.fleetTotal} | Ni-Fe=${nfEnergy.fleetTotal} kWh`
);

console.log('\n=== v1 SUBSEA VAULT VS v2 COASTAL GIGA-YARD (ECONOMICS & HYDROSTATICS) ===');
const tV1 = computeManufacturingEconomics('turtle', 'subsea_v1', 'supercap');
const tV2 = computeManufacturingEconomics('turtle', 'gigayard_v2', 'supercap');
console.log(
  `Turtle v1: $${(tV1.estimatedUnitCostUsd / 1e6).toFixed(2)}M (Idiot Index ${tV1.idiotIndex}×) | takt=${tV1.taktDaysPerUnit}d (${tV1.annualUnitsPerLine}/yr)`
);
console.log(
  `Turtle v2: $${(tV2.estimatedUnitCostUsd / 1e6).toFixed(2)}M (Idiot Index ${tV2.idiotIndex}×) | takt=${tV2.taktDaysPerUnit}d (${tV2.annualUnitsPerLine}/yr)`
);
console.log(
  `Vault Loads: v1 roof=${vault.v1RoofDownwardLoadTonnes}t | gate=${vault.v1GateHorizontalLoadTonnes}t | uplift=${vault.v1NetDryUpliftTonnes}t | ` +
    `drain v1=${vault.v1DrainTimeWithTurtleMin}min vs v2=${vault.v2DrainTimeMin}min (${vault.v2PumpCount}× ${vault.v2PumpModel})`
);

const hSmooth12 = computeHydroAeroPerformance('turtle', 12, 0, 'precast_hempaguard', 'ec3_organic');
const hRough12 = computeHydroAeroPerformance('turtle', 12, 0, 'raw_3dcp', 'ec3_organic');
const hSmooth8 = computeHydroAeroPerformance('turtle', 8, 0, 'precast_hempaguard', 'ec3_organic');
console.log('\n=== ITTC-1957 HYDRO/AERO SUMMARY (TURTLE 48m) ===');
console.log(` 8 kt Smooth Precast: ${hSmooth8.pShaftKw} kW | ${hSmooth8.fuelBurnLhr} L/hr | range=${hSmooth8.hybridFuelRangeNm} nm (${hSmooth8.electricCombinedRangeNm} nm elec)`);
console.log(`12 kt Smooth Precast: ${hSmooth12.pShaftKw} kW | ${hSmooth12.fuelBurnLhr} L/hr | range=${hSmooth12.hybridFuelRangeNm} nm`);
console.log(`12 kt Raw 3DCP Ridge: ${hRough12.pShaftKw} kW | ${hRough12.fuelBurnLhr} L/hr | range=${hRough12.hybridFuelRangeNm} nm`);

if (fits.some((f) => !f.fits) || collisions.some((c) => !c.collisionFree) || massFailed) {
  process.exit(1);
}
