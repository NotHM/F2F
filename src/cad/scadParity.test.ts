import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DAUGHTER_C_LAYOUT,
  FACTORY_LAYOUT,
  ISO_CONTAINERS,
  MOTHER_LAYOUT,
  TURTLE_LAYOUT,
  VESSEL_SPECS,
} from './specs';
import { GIGAYARD_LAYOUT } from './manufacturingCatalog';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..', '..');

const PARAMS_SCAD_PATH = path.join(REPO_ROOT, 'scad', 'params.scad');
const PARTS_MANIFEST_PATH = path.join(REPO_ROOT, 'hardware', 'parts_manifest.json');
const ERC_REPORT_PATH = path.join(REPO_ROOT, 'hardware', 'electrical', 'erc_report.json');
const PUBLIC_SCAD_DIR = path.join(REPO_ROOT, 'public', 'scad');
const PUBLIC_AUDIT_PATH = path.join(PUBLIC_SCAD_DIR, 'codesign_audit.json');
const SCAD_EXPORTS_DIR = path.join(REPO_ROOT, 'scad', 'exports');

/**
 * Parse scalar numeric (and simple ratio like `1 / 20`) assignments from scad/params.scad.
 */
function parseScadParams(scadText: string): Map<string, number> {
  const params = new Map<string, number>();
  // Strip /* ... */ block comments first, then line-by-line // comments
  const withoutBlocks = scadText.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const rawLine of withoutBlocks.split(/\r?\n/)) {
    const line = rawLine.replace(/\/\/.*$/, '').trim();
    if (!line) continue;
    const m = /^([A-Z][A-Z0-9_]*)\s*=\s*([^;]+);$/.exec(line);
    if (!m) continue;
    const [, name, rhsRaw] = m;
    const rhs = rhsRaw.trim();
    if (/^[+-]?\d+(?:\.\d+)?$/.test(rhs)) {
      params.set(name, Number(rhs));
      continue;
    }
    const divMatch = /^([+-]?\d+(?:\.\d+)?)\s*\/\s*([+-]?\d+(?:\.\d+)?)$/.exec(rhs);
    if (divMatch) {
      const num = Number(divMatch[1]);
      const den = Number(divMatch[2]);
      if (den !== 0) {
        params.set(name, num / den);
      }
    }
  }
  return params;
}

function assertMmParity(
  params: Map<string, number>,
  scadSymbol: string,
  expectedMm: number,
  toleranceMm = 1.0
): void {
  const actual = params.get(scadSymbol);
  assert.notEqual(
    actual,
    undefined,
    `Missing required OpenSCAD parameter '${scadSymbol}' in scad/params.scad`
  );
  const diff = Math.abs((actual as number) - expectedMm);
  assert.ok(
    diff <= toleranceMm,
    `Parity mismatch for ${scadSymbol}: params.scad=${actual} mm vs TS=${expectedMm} mm (|Δ|=${diff.toFixed(3)} mm > ±${toleranceMm} mm)`
  );
}

function walkFilesRecursive(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFilesRecursive(full));
    } else if (entry.isFile()) {
      results.push(full);
    }
  }
  return results;
}

const SCAD_PARAMS = parseScadParams(fs.readFileSync(PARAMS_SCAD_PATH, 'utf8'));

test('scad/params.scad matches VESSEL_SPECS & FACTORY_LAYOUT within ±1 mm across entire fleet', () => {
  const { turtle, mother, daughter_u, daughter_c, factory } = VESSEL_SPECS;

  // Turtle Grand Mothership
  assertMmParity(SCAD_PARAMS, 'TURTLE_L', turtle.hullLengthM * 1000);
  assertMmParity(SCAD_PARAMS, 'TURTLE_B', turtle.hullBeamM * 1000);
  assertMmParity(SCAD_PARAMS, 'TURTLE_H', turtle.hullHeightM * 1000);
  assertMmParity(SCAD_PARAMS, 'TURTLE_DRAFT', turtle.designDraftM * 1000);
  assertMmParity(SCAD_PARAMS, 'TURTLE_WALL_OUTER', turtle.wallThicknessOuterMm);
  assertMmParity(SCAD_PARAMS, 'TURTLE_WALL_INNER', turtle.wallThicknessInnerMm);

  // Mother SWATH Carrier
  assertMmParity(SCAD_PARAMS, 'MOTHER_L', mother.hullLengthM * 1000);
  assertMmParity(SCAD_PARAMS, 'MOTHER_B', mother.hullBeamM * 1000);
  assertMmParity(SCAD_PARAMS, 'MOTHER_H', mother.hullHeightM * 1000);
  assertMmParity(SCAD_PARAMS, 'MOTHER_DRAFT', mother.designDraftM * 1000);
  assertMmParity(SCAD_PARAMS, 'MOTHER_WALL_OUTER', mother.wallThicknessOuterMm);
  assertMmParity(SCAD_PARAMS, 'MOTHER_WALL_INNER', mother.wallThicknessInnerMm);
  assertMmParity(SCAD_PARAMS, 'MOTHER_PONTOON_Z', (mother.pontoonZ ?? 0) * 1000);

  // Daughter-U Drone
  assertMmParity(SCAD_PARAMS, 'DU_L', daughter_u.hullLengthM * 1000);
  assertMmParity(SCAD_PARAMS, 'DU_B', daughter_u.hullBeamM * 1000);
  assertMmParity(SCAD_PARAMS, 'DU_H', daughter_u.hullHeightM * 1000);
  assertMmParity(SCAD_PARAMS, 'DU_DRAFT', daughter_u.designDraftM * 1000);
  assertMmParity(SCAD_PARAMS, 'DU_WALL_OUTER', daughter_u.wallThicknessOuterMm);
  assertMmParity(SCAD_PARAMS, 'DU_WALL_INNER', daughter_u.wallThicknessInnerMm);
  assertMmParity(SCAD_PARAMS, 'DU_TOP_BAY_L', daughter_u.bays[0].lengthM * 1000);
  assertMmParity(SCAD_PARAMS, 'DU_TOP_BAY_W', daughter_u.bays[0].widthM * 1000);
  assertMmParity(SCAD_PARAMS, 'DU_TOP_BAY_H', daughter_u.bays[0].heightM * 1000);
  assertMmParity(SCAD_PARAMS, 'DU_BOT_BAY_L', daughter_u.bays[1].lengthM * 1000);
  assertMmParity(SCAD_PARAMS, 'DU_BOT_BAY_W', daughter_u.bays[1].widthM * 1000);
  assertMmParity(SCAD_PARAMS, 'DU_BOT_BAY_H', daughter_u.bays[1].heightM * 1000);

  // Daughter-C 4P SCUBA Wet-Sub
  assertMmParity(SCAD_PARAMS, 'DC_L', daughter_c.hullLengthM * 1000);
  assertMmParity(SCAD_PARAMS, 'DC_B', daughter_c.hullBeamM * 1000);
  assertMmParity(SCAD_PARAMS, 'DC_H', daughter_c.hullHeightM * 1000);
  assertMmParity(SCAD_PARAMS, 'DC_DRAFT', daughter_c.designDraftM * 1000);
  assertMmParity(SCAD_PARAMS, 'DC_WALL_OUTER', daughter_c.wallThicknessOuterMm);
  assertMmParity(SCAD_PARAMS, 'DC_WALL_INNER', daughter_c.wallThicknessInnerMm);

  // Stationary Subsea Factory v1 reference
  assertMmParity(SCAD_PARAMS, 'FACTORY_L', factory.hullLengthM * 1000);
  assertMmParity(SCAD_PARAMS, 'FACTORY_B', factory.hullBeamM * 1000);
  assertMmParity(SCAD_PARAMS, 'FACTORY_H', factory.hullHeightM * 1000);
  assertMmParity(SCAD_PARAMS, 'FACTORY_BASIN_L', FACTORY_LAYOUT.basinLengthM * 1000);
  assertMmParity(SCAD_PARAMS, 'FACTORY_BASIN_W', FACTORY_LAYOUT.basinWidthM * 1000);
  assertMmParity(SCAD_PARAMS, 'FACTORY_SKID_Z', FACTORY_LAYOUT.turtleSkidTopOffsetY * 1000);
  assertMmParity(SCAD_PARAMS, 'FACTORY_GANTRY_RAIL_Z', FACTORY_LAYOUT.gantryRailOffsetY * 1000);
});

test('scad/params.scad matches TURTLE_LAYOUT, MOTHER_LAYOUT, DAUGHTER_C_LAYOUT, ISO_CONTAINERS & GIGAYARD_LAYOUT within ±1 mm', () => {
  // TURTLE_LAYOUT
  assertMmParity(SCAD_PARAMS, 'TURTLE_WELL_L', TURTLE_LAYOUT.wellLengthM * 1000);
  assertMmParity(SCAD_PARAMS, 'TURTLE_WELL_W', TURTLE_LAYOUT.wellWidthEachM * 1000);
  assertMmParity(SCAD_PARAMS, 'TURTLE_WELL_START_X', TURTLE_LAYOUT.wellStartX * 1000);
  assertMmParity(SCAD_PARAMS, 'TURTLE_WELL_END_X', TURTLE_LAYOUT.wellEndX * 1000);
  assertMmParity(SCAD_PARAMS, 'TURTLE_MOTHER_Z', TURTLE_LAYOUT.motherCenterZ * 1000);
  assertMmParity(SCAD_PARAMS, 'TURTLE_CENTER_PIER_HALF_W', TURTLE_LAYOUT.centerPierHalfW * 1000);
  assertMmParity(SCAD_PARAMS, 'TURTLE_OUTER_SPONSON_IN', TURTLE_LAYOUT.outerSponsonInnerZ * 1000);
  assertMmParity(SCAD_PARAMS, 'TURTLE_OUTER_SPONSON_OUT', TURTLE_LAYOUT.outerSponsonOuterZ * 1000);
  assertMmParity(SCAD_PARAMS, 'TURTLE_OUTER_SPONSON_CTR', TURTLE_LAYOUT.outerSponsonCenterZ * 1000);
  assertMmParity(SCAD_PARAMS, 'TURTLE_MOTHER_SKID_Z', TURTLE_LAYOUT.motherSkidTopOffsetY * 1000);
  assertMmParity(SCAD_PARAMS, 'TURTLE_WELL_CEILING_Z', TURTLE_LAYOUT.wellCeilingOffsetY * 1000);
  assertMmParity(SCAD_PARAMS, 'TURTLE_BRIDGE_BEAM_BOT_Z', TURTLE_LAYOUT.bridgeBeamBottomOffsetY * 1000);
  assertMmParity(SCAD_PARAMS, 'TURTLE_GATE_H', TURTLE_LAYOUT.gateHeightM * 1000);
  assertMmParity(SCAD_PARAMS, 'TURTLE_HAB_START_X', TURTLE_LAYOUT.habStartX * 1000);
  assertMmParity(SCAD_PARAMS, 'TURTLE_HAB_END_X', TURTLE_LAYOUT.habEndX * 1000);
  assertMmParity(SCAD_PARAMS, 'TURTLE_HAB_FLOOR_Z', TURTLE_LAYOUT.habFloorOffsetY * 1000);
  assertMmParity(SCAD_PARAMS, 'TURTLE_HAB_CEIL_Z', TURTLE_LAYOUT.habCeilingOffsetY * 1000);
  assertMmParity(SCAD_PARAMS, 'TURTLE_HAB_HALF_W', TURTLE_LAYOUT.habHalfW * 1000);
  assertMmParity(SCAD_PARAMS, 'TURTLE_CARGO_DECK_Z', TURTLE_LAYOUT.cargoDeckOffsetY * 1000);
  assertMmParity(SCAD_PARAMS, 'TURTLE_CARGO_WELL_CTR_X', TURTLE_LAYOUT.cargoWellCenterX * 1000);
  assertMmParity(SCAD_PARAMS, 'TURTLE_CARGO_WELL_START_X', TURTLE_LAYOUT.cargoWellStartX * 1000);
  assertMmParity(SCAD_PARAMS, 'TURTLE_CARGO_WELL_END_X', TURTLE_LAYOUT.cargoWellEndX * 1000);
  assertMmParity(
    SCAD_PARAMS,
    'TURTLE_CARGO_WELL_L',
    (TURTLE_LAYOUT.cargoWellEndX - TURTLE_LAYOUT.cargoWellStartX) * 1000
  );
  assertMmParity(SCAD_PARAMS, 'TURTLE_CARGO_WELL_W', TURTLE_LAYOUT.cargoWellWidthM * 1000);
  assertMmParity(SCAD_PARAMS, 'TURTLE_FLIGHT_DECK_W', TURTLE_LAYOUT.flightDeckWidthM * 1000);
  assertMmParity(SCAD_PARAMS, 'TURTLE_HELO_PAD_CTR_X', TURTLE_LAYOUT.heloPadCenterX * 1000);
  assertMmParity(SCAD_PARAMS, 'TURTLE_BRIDGE_START_X', TURTLE_LAYOUT.bridgeStartX * 1000);
  assertMmParity(SCAD_PARAMS, 'TURTLE_BRIDGE_END_X', TURTLE_LAYOUT.bridgeEndX * 1000);
  assertMmParity(
    SCAD_PARAMS,
    'TURTLE_BRIDGE_L',
    (TURTLE_LAYOUT.bridgeEndX - TURTLE_LAYOUT.bridgeStartX) * 1000
  );
  assertMmParity(SCAD_PARAMS, 'TURTLE_BRIDGE_H', TURTLE_LAYOUT.bridgeHeightM * 1000);
  assertMmParity(SCAD_PARAMS, 'TURTLE_MAST_H', TURTLE_LAYOUT.bridgeMastTopOffsetM * 1000);

  // MOTHER_LAYOUT
  assertMmParity(SCAD_PARAMS, 'MOTHER_VENTRAL_START_X', MOTHER_LAYOUT.ventralStartX * 1000);
  assertMmParity(SCAD_PARAMS, 'MOTHER_VENTRAL_END_X', MOTHER_LAYOUT.ventralEndX * 1000);
  assertMmParity(SCAD_PARAMS, 'MOTHER_VENTRAL_L', MOTHER_LAYOUT.ventralLengthM * 1000);
  assertMmParity(SCAD_PARAMS, 'MOTHER_VENTRAL_W', MOTHER_LAYOUT.ventralWidthM * 1000);
  assertMmParity(SCAD_PARAMS, 'MOTHER_VENTRAL_CTR_X', MOTHER_LAYOUT.ventralCenterX * 1000);
  assertMmParity(SCAD_PARAMS, 'MOTHER_DU_KEEL_Z', MOTHER_LAYOUT.daughterUKeelOffsetY * 1000);
  assertMmParity(SCAD_PARAMS, 'MOTHER_BRIDGE_DECK_Z', MOTHER_LAYOUT.bridgeDeckTopOffsetY * 1000);
  assertMmParity(SCAD_PARAMS, 'MOTHER_HANGAR_START_X', MOTHER_LAYOUT.hangarStartX * 1000);
  assertMmParity(SCAD_PARAMS, 'MOTHER_HANGAR_END_X', MOTHER_LAYOUT.hangarEndX * 1000);
  assertMmParity(SCAD_PARAMS, 'MOTHER_HANGAR_L', MOTHER_LAYOUT.hangarLengthM * 1000);
  assertMmParity(SCAD_PARAMS, 'MOTHER_HANGAR_W', MOTHER_LAYOUT.hangarWidthM * 1000);
  assertMmParity(SCAD_PARAMS, 'MOTHER_HANGAR_H', MOTHER_LAYOUT.hangarHeightM * 1000);
  assertMmParity(SCAD_PARAMS, 'MOTHER_HANGAR_CTR_X', MOTHER_LAYOUT.hangarCenterX * 1000);
  assertMmParity(SCAD_PARAMS, 'MOTHER_DC_KEEL_Z', MOTHER_LAYOUT.daughterCKeelOffsetY * 1000);
  assertMmParity(SCAD_PARAMS, 'MOTHER_FRONT_TOP_CTR_X', MOTHER_LAYOUT.frontTopCenterX * 1000);
  assertMmParity(SCAD_PARAMS, 'MOTHER_FRONT_TOP_L', MOTHER_LAYOUT.frontTopLengthM * 1000);
  assertMmParity(SCAD_PARAMS, 'MOTHER_FRONT_TOP_W', MOTHER_LAYOUT.frontTopWidthM * 1000);
  assertMmParity(SCAD_PARAMS, 'MOTHER_FRONT_TOP_H', MOTHER_LAYOUT.frontTopHeightM * 1000);

  // DAUGHTER_C_LAYOUT
  assertMmParity(SCAD_PARAMS, 'DC_CABIN_START_X', DAUGHTER_C_LAYOUT.cabinStartX * 1000);
  assertMmParity(SCAD_PARAMS, 'DC_CABIN_END_X', DAUGHTER_C_LAYOUT.cabinEndX * 1000);
  assertMmParity(SCAD_PARAMS, 'DC_CABIN_L', DAUGHTER_C_LAYOUT.cabinLengthM * 1000);
  assertMmParity(SCAD_PARAMS, 'DC_CABIN_FLOOR_Z', DAUGHTER_C_LAYOUT.cabinFloorCenterOffsetY * 1000);
  assertMmParity(SCAD_PARAMS, 'DC_FRONT_SEAT_X', DAUGHTER_C_LAYOUT.frontSeatX * 1000);
  assertMmParity(SCAD_PARAMS, 'DC_FRONT_TANK_X', DAUGHTER_C_LAYOUT.frontTankX * 1000);
  assertMmParity(SCAD_PARAMS, 'DC_AFT_SEAT_X', DAUGHTER_C_LAYOUT.aftSeatX * 1000);
  assertMmParity(SCAD_PARAMS, 'DC_AFT_TANK_X', DAUGHTER_C_LAYOUT.aftTankX * 1000);
  assertMmParity(SCAD_PARAMS, 'DC_SEAT_Y', DAUGHTER_C_LAYOUT.seatZ * 1000);
  assertMmParity(SCAD_PARAMS, 'DC_SCUBA_D', DAUGHTER_C_LAYOUT.scubaCylinderRadiusM * 2 * 1000);
  assertMmParity(SCAD_PARAMS, 'DC_SCUBA_H', DAUGHTER_C_LAYOUT.scubaCylinderHeightM * 1000);
  assertMmParity(SCAD_PARAMS, 'DC_FLOOR_HATCH_START_X', DAUGHTER_C_LAYOUT.floorHatchStartX * 1000);
  assertMmParity(SCAD_PARAMS, 'DC_FLOOR_HATCH_END_X', DAUGHTER_C_LAYOUT.floorHatchEndX * 1000);
  assertMmParity(
    SCAD_PARAMS,
    'DC_FLOOR_HATCH_L',
    (DAUGHTER_C_LAYOUT.floorHatchEndX - DAUGHTER_C_LAYOUT.floorHatchStartX) * 1000
  );
  assertMmParity(SCAD_PARAMS, 'DC_FLOOR_HATCH_W', DAUGHTER_C_LAYOUT.floorHatchHalfW * 2 * 1000);
  assertMmParity(SCAD_PARAMS, 'DC_BOT_BAY_CTR_X', DAUGHTER_C_LAYOUT.bottomBayCenterX * 1000);
  assertMmParity(SCAD_PARAMS, 'DC_BOT_BAY_L', DAUGHTER_C_LAYOUT.bottomBayLengthM * 1000);
  assertMmParity(SCAD_PARAMS, 'DC_BOT_BAY_W', DAUGHTER_C_LAYOUT.bottomBayWidthM * 1000);
  assertMmParity(SCAD_PARAMS, 'DC_BOT_BAY_H', DAUGHTER_C_LAYOUT.bottomBayHeightM * 1000);
  assertMmParity(SCAD_PARAMS, 'DC_GEAR_BAY_CTR_X', DAUGHTER_C_LAYOUT.gearBayCenterX * 1000);
  assertMmParity(SCAD_PARAMS, 'DC_GEAR_BAY_L', DAUGHTER_C_LAYOUT.gearBayLengthM * 1000);
  assertMmParity(SCAD_PARAMS, 'DC_GEAR_BAY_W', DAUGHTER_C_LAYOUT.gearBayWidthM * 1000);

  // ISO_CONTAINERS
  const c20 = ISO_CONTAINERS.iso_20ft;
  const c40 = ISO_CONTAINERS.iso_40ft;
  assertMmParity(SCAD_PARAMS, 'ISO20_L', c20.lengthM * 1000);
  assertMmParity(SCAD_PARAMS, 'ISO20_W', c20.widthM * 1000);
  assertMmParity(SCAD_PARAMS, 'ISO20_H', c20.heightM * 1000);
  assertMmParity(SCAD_PARAMS, 'ISO20_INT_L', c20.internalLengthM * 1000);
  assertMmParity(SCAD_PARAMS, 'ISO20_INT_W', c20.internalWidthM * 1000);
  assertMmParity(SCAD_PARAMS, 'ISO20_INT_H', c20.internalHeightM * 1000);
  assertMmParity(SCAD_PARAMS, 'ISO20_DOOR_W', c20.doorWidthM * 1000);
  assertMmParity(SCAD_PARAMS, 'ISO20_DOOR_H', c20.doorHeightM * 1000);
  assertMmParity(SCAD_PARAMS, 'ISO40_L', c40.lengthM * 1000);
  assertMmParity(SCAD_PARAMS, 'ISO40_W', c40.widthM * 1000);
  assertMmParity(SCAD_PARAMS, 'ISO40_H', c40.heightM * 1000);
  assertMmParity(SCAD_PARAMS, 'ISO40_INT_L', c40.internalLengthM * 1000);
  assertMmParity(SCAD_PARAMS, 'ISO40_INT_W', c40.internalWidthM * 1000);
  assertMmParity(SCAD_PARAMS, 'ISO40_INT_H', c40.internalHeightM * 1000);

  // GIGAYARD_LAYOUT
  assertMmParity(SCAD_PARAMS, 'GIGAYARD_LOCK_L', GIGAYARD_LAYOUT.lockLengthM * 1000);
  assertMmParity(SCAD_PARAMS, 'GIGAYARD_LOCK_W', GIGAYARD_LAYOUT.lockWidthM * 1000);
  assertMmParity(SCAD_PARAMS, 'GIGAYARD_LOCK_D', GIGAYARD_LAYOUT.lockDepthM * 1000);
  assertMmParity(SCAD_PARAMS, 'GIGAYARD_TOTAL_L', GIGAYARD_LAYOUT.totalLengthX * 1000);
  assertMmParity(SCAD_PARAMS, 'GIGAYARD_TOTAL_W', GIGAYARD_LAYOUT.totalWidthZ * 1000);
  assertMmParity(SCAD_PARAMS, 'GIGAYARD_ST1_X', GIGAYARD_LAYOUT.station1CastX * 1000);
  assertMmParity(SCAD_PARAMS, 'GIGAYARD_ST2_X', GIGAYARD_LAYOUT.station2SteamX * 1000);
  assertMmParity(SCAD_PARAMS, 'GIGAYARD_ST3_X', GIGAYARD_LAYOUT.station3AssemblyX * 1000);
  assertMmParity(SCAD_PARAMS, 'GIGAYARD_ST4_X', GIGAYARD_LAYOUT.station4TestLockX * 1000);
});

test('hardware/parts_manifest.json satisfies Gate-0 COTS alternatives, PCA9685 3.3V contract, 12V lookalike guard & <15g modular repair map', () => {
  assert.ok(fs.existsSync(PARTS_MANIFEST_PATH), `Missing ${PARTS_MANIFEST_PATH}`);
  const manifest = JSON.parse(fs.readFileSync(PARTS_MANIFEST_PATH, 'utf8'));

  assert.equal(manifest.schema_version, '1.0');
  assert.equal(
    manifest.verification_status?.physically_verified,
    false,
    'Honest status (Rule 7): physically_verified must remain false until physical build'
  );

  // Full-scale COTS subsystems: >= 2 drop-in alternatives per subsystem
  const subsystems: Array<Record<string, any>> = manifest.full_scale_fleet_cots?.subsystems ?? [];
  assert.ok(subsystems.length >= 7, `Expected >=7 full-scale COTS subsystems, got ${subsystems.length}`);
  for (const sub of subsystems) {
    const alts = sub.drop_in_alternatives;
    assert.ok(
      Array.isArray(alts) && alts.length >= 2,
      `Full-scale subsystem '${sub.id}' must declare >=2 drop-in alternatives, got ${alts?.length ?? 0}`
    );
    assert.ok(sub.electrical_power_contract, `Subsystem '${sub.id}' missing electrical_power_contract`);
    assert.ok(sub.modular_swap_adapter, `Subsystem '${sub.id}' missing modular_swap_adapter`);
  }

  // Cross-check COTS propulsion & dewatering dims against scad/params.scad
  const pod75 = subsystems.find((s) => s.id === 'rdt_pod75');
  const pod50 = subsystems.find((s) => s.id === 'rdt_pod50');
  const flygt = subsystems.find((s) => s.id === 'flygt_pl7101');
  assert.ok(pod75 && pod50 && flygt, 'Manifest must define rdt_pod75, rdt_pod50, and flygt_pl7101');
  assertMmParity(SCAD_PARAMS, 'POD75_OD', pod75.primary_part.envelope_mm.od);
  assertMmParity(SCAD_PARAMS, 'POD75_L', pod75.primary_part.envelope_mm.length);
  assertMmParity(SCAD_PARAMS, 'POD75_FLANGE_PCD', pod75.primary_part.envelope_mm.flange_pcd);
  assertMmParity(SCAD_PARAMS, 'POD50_OD', pod50.primary_part.envelope_mm.od);
  assertMmParity(SCAD_PARAMS, 'POD50_L', pod50.primary_part.envelope_mm.length);
  assertMmParity(SCAD_PARAMS, 'POD50_FLANGE_PCD', pod50.primary_part.envelope_mm.flange_pcd);
  assertMmParity(SCAD_PARAMS, 'FLYGT_COL_D', flygt.primary_part.envelope_mm.column_id);

  // 1:12 Daughter-U Demonstrator electrical contracts
  const demo = manifest.scale_1to12_daughter_u_demonstrator;
  assert.ok(demo, 'Missing scale_1to12_daughter_u_demonstrator');

  // Strict PCA9685 -> 3.3V logic pull-up contract
  const pullup = demo.logic_pullup_contract;
  assert.ok(pullup, 'Missing logic_pullup_contract');
  assert.equal(pullup.vcc_pin_rail, 'LOGIC_3V3', 'PCA9685 VCC must be tied to LOGIC_3V3');
  assert.equal(pullup.vcc_pin_voltage_v, 3.3, 'PCA9685 VCC voltage must be 3.3V');
  assert.equal(pullup.vcc_forbidden_voltage_v, 5.0, 'PCA9685 5V VCC must be explicitly forbidden');
  assert.equal(pullup.vplus_servo_rail, 'SERVO_5V', 'PCA9685 V+ terminal must use SERVO_5V');
  assert.ok(
    pullup.i2c_bus_voltage_v <= pullup.mcu_gpio_abs_max_v,
    `I2C bus ${pullup.i2c_bus_voltage_v}V exceeds MCU GPIO abs max ${pullup.mcu_gpio_abs_max_v}V`
  );
  assert.equal(
    demo.components?.pwm_expander?.primary?.vcc_rail,
    'LOGIC_3V3',
    'pwm_expander primary vcc_rail must be LOGIC_3V3'
  );

  // 12V micro-servo lookalike explicitly flagged incompatible
  const lookalikes: Array<Record<string, any>> =
    demo.components?.bay_and_dive_plane_actuators?.incompatible_lookalikes ?? [];
  assert.ok(lookalikes.length >= 1, 'Must flag at least one incompatible actuator lookalike');
  const lookalike12v = lookalikes.find(
    (item) =>
      item.status === 'INCOMPATIBLE_DO_NOT_MIX' &&
      (item.voltage_v?.nominal === 12 || /12\s*V/i.test(String(item.model ?? '')))
  );
  assert.ok(
    lookalike12v,
    '12V micro-servo lookalike must be flagged with status INCOMPATIBLE_DO_NOT_MIX'
  );

  // All modular repair map parts < 15 g (MCU trays < 8 g, thruster swap pods < 11 g)
  const repairMap: Array<Record<string, any>> = demo.modular_repair_map ?? [];
  assert.ok(repairMap.length >= 10, `Expected >=10 modular repair parts, got ${repairMap.length}`);
  for (const part of repairMap) {
    assert.ok(
      typeof part.mass_g === 'number' && part.mass_g > 0 && part.mass_g < 15.0,
      `Modular repair part '${part.part_id}' mass ${part.mass_g}g must be strictly < 15 g`
    );
    if (String(part.part_id).startsWith('mcu_tray_')) {
      assert.ok(
        part.mass_g < 8.0,
        `MCU tray '${part.part_id}' mass ${part.mass_g}g must be < 8 g`
      );
    }
    if (String(part.part_id).startsWith('thruster_swap_pod_')) {
      assert.ok(
        part.mass_g < 11.0,
        `Thruster swap pod '${part.part_id}' mass ${part.mass_g}g must be < 11 g`
      );
    }
  }
});

test('hardware/electrical/erc_report.json passes with zero violations and honest status', () => {
  assert.ok(fs.existsSync(ERC_REPORT_PATH), `Missing ${ERC_REPORT_PATH}`);
  const erc = JSON.parse(fs.readFileSync(ERC_REPORT_PATH, 'utf8'));

  assert.equal(erc.schema_version, '1.0');
  assert.equal(erc.erc_passed, true, 'ERC report must have erc_passed === true');
  assert.equal(erc.violation_count, 0, `Expected 0 ERC violations, got ${erc.violation_count}`);
  assert.equal(erc.physically_verified, false, 'ERC report physically_verified must remain false');
  assert.ok(Array.isArray(erc.checks) && erc.checks.length >= 8, 'ERC report must record >=8 checks');
  for (const chk of erc.checks) {
    assert.equal(chk.passed, true, `ERC check ${chk.rule_id} (${chk.name}) failed: ${chk.details}`);
  }
});

test('public/scad/codesign_audit.json passes all Manifold/Trimesh hard stop-gates and <15 MB web asset budget', (t) => {
  const mustEnforce =
    process.env.REQUIRE_SCAD_AUDIT === '1' ||
    fs.existsSync(PUBLIC_AUDIT_PATH) ||
    fs.existsSync(SCAD_EXPORTS_DIR);

  if (!fs.existsSync(PUBLIC_AUDIT_PATH)) {
    if (!mustEnforce) {
      t.skip(
        'public/scad/codesign_audit.json not yet generated (Wave 3 build.sh + verify_scad_codesign.py pending; set REQUIRE_SCAD_AUDIT=1 to force fail)'
      );
      return;
    }
    assert.fail(
      `Missing ${PUBLIC_AUDIT_PATH} while scad/exports or REQUIRE_SCAD_AUDIT=1 is active. Run scad/build.sh and verify_scad_codesign.py --strict.`
    );
  }

  const audit = JSON.parse(fs.readFileSync(PUBLIC_AUDIT_PATH, 'utf8'));
  assert.equal(audit.schema_version, '1.0');
  assert.equal(audit.physically_verified, false, 'Honest status: physically_verified must be false');
  assert.equal(audit.all_gates_passed, true, 'All codesign audit stop-gates must pass');

  // Printable parts hard stop-gates
  const parts: Array<Record<string, any>> = audit.printable_parts ?? [];
  assert.ok(parts.length > 0, 'codesign_audit.json must list >= 1 printable part');
  for (const p of parts) {
    assert.equal(p.watertight, true, `Printable STL ${p.id} is not watertight`);
    assert.equal(p.is_volume, true, `Printable STL ${p.id} is not a positive-volume solid`);
    assert.equal(p.n_solids, 1, `Printable STL ${p.id} has ${p.n_solids} solids (must be 1)`);
    assert.ok(
      typeof p.overhang_pct === 'number' && p.overhang_pct <= 3.5,
      `Printable STL ${p.id} overhang ${p.overhang_pct}% exceeds 3.5%`
    );
    assert.ok(
      typeof p.bed_area_mm2 === 'number' && p.bed_area_mm2 >= 50.0,
      `Printable STL ${p.id} bed area ${p.bed_area_mm2} mm² < 50 mm²`
    );
    assert.equal(p.fits_220mm_bed, true, `Printable STL ${p.id} exceeds 220x220x220 mm bed`);
    assert.equal(p.passed, true, `Printable STL ${p.id} failed printability gate: ${p.notes}`);
  }

  // Hole-wall ligament checks (>= 2.0 mm)
  const ligaments: Array<Record<string, any>> = audit.ligament_checks ?? [];
  assert.ok(ligaments.length > 0, 'codesign_audit.json must include hole-wall ligament checks');
  for (const lig of ligaments) {
    assert.equal(
      lig.samples_inside,
      lig.samples_total,
      `Ligament check ${lig.id} on ${lig.part}: ${lig.samples_inside}/${lig.samples_total} inside`
    );
    assert.equal(lig.passed, true, `Ligament check ${lig.id} on ${lig.part} failed`);
  }

  // Screwdriver Ø8 x 55 mm access sweeps (0.0 mm³ collision)
  const drivers: Array<Record<string, any>> = audit.driver_access_sweeps ?? [];
  assert.ok(drivers.length > 0, 'codesign_audit.json must include screwdriver access sweeps');
  for (const drv of drivers) {
    assert.ok(
      typeof drv.overlap_mm3 === 'number' && drv.overlap_mm3 <= 1e-3,
      `Driver access sweep ${drv.id} on ${drv.part} collided by ${drv.overlap_mm3} mm³`
    );
    assert.equal(drv.passed, true, `Driver access sweep ${drv.id} on ${drv.part} failed`);
  }

  // ROM kinematic sweeps (<= 0.05 mm³)
  const roms: Array<Record<string, any>> = audit.rom_sweeps ?? [];
  assert.ok(roms.length > 0, 'codesign_audit.json must include ROM kinematic sweeps');
  for (const rom of roms) {
    assert.ok(
      typeof rom.max_overlap_mm3 === 'number' && rom.max_overlap_mm3 <= 0.05,
      `ROM sweep ${rom.id} on ${rom.part} had ${rom.max_overlap_mm3} mm³ overlap (> 0.05 mm³)`
    );
    assert.equal(rom.passed, true, `ROM sweep ${rom.id} on ${rom.part} failed`);
  }

  // Cross-check ERC & controller dry-run in summary
  assert.equal(audit.summary?.erc_passed, true, 'Summary must report erc_passed === true');
  assert.equal(
    audit.summary?.controller_dry_run_passed,
    true,
    'Summary must report controller_dry_run_passed === true'
  );

  // Verify canonical web STLs & verification renders exist on disk
  const requiredWebModels = [
    'models/turtle_cutaway.stl',
    'models/mother_cutaway.stl',
    'models/daughter_u_cutaway.stl',
    'models/daughter_c_cutaway.stl',
    'models/gigayard_cutaway.stl',
    'models/ec3_brick_cutaway.stl',
    'models/rim_drive_pod75.stl',
    'models/test_coupon.stl',
  ];
  for (const rel of requiredWebModels) {
    const abs = path.join(PUBLIC_SCAD_DIR, rel);
    assert.ok(fs.existsSync(abs) && fs.statSync(abs).size > 84, `Missing or empty web STL: public/scad/${rel}`);
  }

  const requiredWebRenders = [
    'renders/01_fleet_hero.png',
    'renders/02_turtle_cutaway.png',
    'renders/03_mother_swath_cutaway.png',
    'renders/04_daughter_u_cutaway.png',
    'renders/05_daughter_c_scuba_cutaway.png',
    'renders/06_ec3_battery_brick_cutaway.png',
    'renders/07_rim_drive_pod75_detail.png',
    'renders/08_gigayard_station4_lock.png',
    'renders/09_print_plates_overview.png',
    'renders/10_test_coupon_closeup.png',
  ];
  for (const rel of requiredWebRenders) {
    const abs = path.join(PUBLIC_SCAD_DIR, rel);
    assert.ok(fs.existsSync(abs) && fs.statSync(abs).size > 1000, `Missing or empty web render: public/scad/${rel}`);
  }

  // Enforce total public/scad/ size < 15 MB
  const allPublicScadFiles = walkFilesRecursive(PUBLIC_SCAD_DIR);
  const totalBytes = allPublicScadFiles.reduce((acc, f) => acc + fs.statSync(f).size, 0);
  const totalMb = totalBytes / (1024 * 1024);
  assert.ok(
    totalMb < 15.0,
    `Total public/scad/ web asset bundle is ${totalMb.toFixed(2)} MB (must be < 15.0 MB)`
  );
});
