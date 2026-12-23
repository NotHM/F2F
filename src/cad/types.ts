export type VesselId = 'factory' | 'turtle' | 'mother' | 'daughter_u' | 'daughter_c';
export type DetailRenderMode = 'procedural' | 'scad_precision';
export type ScadInspectAssetId = VesselId | 'ec3_brick' | 'rim_drive_pod' | 'test_coupon';
export type SimPhase = 'fab' | 'dive';
export type IsolationMode = 'all' | 'ghost' | 'solo';
export type BuildMode = 'full' | 'docked';
export type BatteryChemistryId = 'supercap' | 'ec3_organic' | 'nife' | 'cf_lfp';
export type BatteryCircuitMode = 'charge' | 'standby' | 'discharge';
export type ManufacturingMode = 'subsea_v1' | 'gigayard_v2';
export type GigaYardStationId = 'overview' | 'cast_print' | 'steam_cure' | 'assembly_drop' | 'test_lock' | 'rework';
export type DataConfidence = 'COTS_VERIFIED' | 'LITERATURE' | 'ORDER_OF_MAGNITUDE';

export type CameraPreset =
  | 'overview'
  | 'section'
  | 'top'
  | 'bow'
  | 'stern'
  | 'under'
  | 'nozzle';

export type ContainerLoadout = 0 | 2 | 4 | 8;
export type HeloMode = 'off' | 'landed' | 'deliver';

export interface CameraPose {
  theta: number;
  phi: number;
  radius: number;
  target: [number, number, number];
}

export interface IsoContainerSpec {
  id: 'iso_20ft' | 'iso_40ft';
  label: string;
  lengthM: number;
  widthM: number;
  heightM: number;
  internalLengthM: number;
  internalWidthM: number;
  internalHeightM: number;
  doorWidthM: number;
  doorHeightM: number;
  tareKg: number;
  maxGrossKg: number;
}

export interface TurbopumpSpec {
  modelName: string;
  configuration: string;
  count: number;
  diameterMm: number;
  lengthMm: number;
  ratedFlowLpm: number;
  maxHeadKpa: number;
  maxRpm: number;
  massKg: number;
  coolingJacketSpec: string;
  manifoldLocation: string;
}

export interface BatteryChemistrySpec {
  id: BatteryChemistryId;
  shortName: string;
  title: string;
  subtitle: string;
  energyWhM3: number;
  nominalV: number;
  minV: number;
  maxV: number;
  chargeAmps: number;
  dischargeAmps: number;
  strengthMpa: number;
  cycles: string;
  esrMohm: number;
  cathodeColor: number;
  anodeColor: number;
  electrolyteGlowHex: number;
  cathodeSpec: string;
  cathodeDesc: string;
  anodeSpec: string;
  anodeDesc: string;
  doi: string;
  referenceLabel: string;
  isCapacitive: boolean;
  costPremiumPerM3Usd: number;
}

export interface BatteryTelemetry {
  chemistry: BatteryChemistryId;
  circuitMode: BatteryCircuitMode;
  socPct: number;
  stackVoltageV: number;
  currentAmps: number;
  vesselEnergyKwh: number;
  fleetEnergyKwh: number;
  energyDensityWhM3: number;
  compressiveMpa: number;
  esrMohm: number;
  cycles: string;
}

export interface MassBudgetBreakdown {
  concreteKg: number;
  reinforcementKg: number;
  lfpBatteryKg: number;
  enginesKg: number;
  thrustersKg: number;
  isoModulesKg: number;
  outfittingKg: number;
}

export interface LiteratureCitation {
  id: string;
  shortLabel: string;
  title: string;
  authors: string;
  venue: string;
  year: number;
  doi?: string;
  url?: string;
  keyMetric: string;
  manufacturingRole: string;
}

export interface CotsComponentRef {
  id: string;
  subsystem: string;
  model: string;
  vendor: string;
  replacesV1: string;
  keySpecs: string;
  unitMassKg?: number;
  unitPowerKw?: number;
  approxUnitCostUsd: number;
  appliesTo: string;
  confidence: DataConfidence;
  sourceNote: string;
}

export interface HydroAeroPerformance {
  vesselId: VesselId;
  speedKt: number;
  headwindKt: number;
  finish: 'precast_hempaguard' | 'raw_3dcp';
  reynoldsNumber: number;
  cfIttc57: number;
  deltaCfRoughness: number;
  rHydroKn: number;
  rAeroKn: number;
  pEffectiveKw: number;
  pShaftKw: number;
  fuelBurnLhr: number;
  hybridFuelRangeNm: number;
  electricCombinedRangeNm: number;
  structuralOnlyRangeNm: number;
  headwindPowerPenaltyKw: number;
}

export interface VaultStructuralLoadAudit {
  v1EmptyVolumeM3: number;
  v1NetVolumeWithTurtleM3: number;
  v1RoofDepthM: number;
  v1RoofPressureBar: number;
  v1RoofDownwardLoadTonnes: number;
  v1GateHorizontalLoadTonnes: number;
  v1GrossUpliftTonnes: number;
  v1NetDryUpliftTonnes: number;
  v1TensionPerPierTonnes: number;
  v1DrainTimeEmptyMin: number;
  v1DrainTimeWithTurtleMin: number;
  v2LockNetVolumeM3: number;
  v2MaxPumpHeadM: number;
  v2PumpCount: number;
  v2PumpModel: string;
  v2DrainTimeMin: number;
}

export interface ManufacturingEconomicsSummary {
  vesselId: VesselId;
  mode: ManufacturingMode;
  chemistry: BatteryChemistryId;
  methodLabel: string;
  concreteMixCostUsd: number;
  reinforcementCostUsd: number;
  structuralBatteryPremiumUsd: number;
  lfpPackCostUsd: number;
  propulsionAndEnginesCostUsd: number;
  modulesAndOutfittingCostUsd: number;
  coatingCostUsd: number;
  rawCommodityCostUsd: number;
  estimatedUnitCostUsd: number;
  idiotIndex: number;
  fabricationHours: number;
  cureHours: number;
  outfittingHours: number;
  testHours: number;
  endToEndLeadDays: number;
  taktDaysPerUnit: number;
  annualUnitsPerLine: number;
  factoryCapexMinUsdM: number;
  factoryCapexMaxUsdM: number;
  brickCount: number;
  commonHullSavingsPct: number;
}

export interface OffshoreFactorySpec {
  coastalDepthRangeM: string;
  mooringSystem: string;
  seaStateRating: string;
  dewateringPumpSpec: string;
  totalDrainFlowLpm: number;
  fullDrainTimeMin: number;
  controlledFloodTimeMin: number;
  maxSubmergeDepthM: number;
  wingBallastCapacityTonnes: number;
  leakTestProtocol: string;
  reprintRecoveryProtocol: string;
  cycleStages: {
    step: number;
    name: string;
    basinState: string;
    caissonState: string;
    summary: string;
  }[];
}

export interface VesselCadSpec {
  id: VesselId;
  shortName: string;
  title: string;
  subtitle: string;
  role: string;
  hullLengthM: number;
  hullBeamM: number;
  hullHeightM: number;
  designDraftM: number;
  airGapLabel: string;
  wallThicknessOuterMm: number;
  wallThicknessInnerMm: number;
  beadWidthMm: number;
  layerHeightMm: number;
  totalLayers: number;
  beadRadiusM: number;
  mixLabel: string;
  concreteDensityKgM3: number;
  concreteMaxVolM3: number;
  concreteBatteryActiveVolM3: number;
  steelKg: number;
  printSpeedMmS: number;
  capacityLabel: string;
  crewCapacity: number;
  dryMassKg: number;
  maxDispKg: number;
  kgDryFrac: number;
  bmSurfaceM: number;
  zoneCapKg: [number, number, number];
  panelSpanM: number;
  panelThickM: number;
  depthScale: number;
  hpaMaxPsi: number;
  parkX: number;
  pontoonZ?: number;
  vPontoonTop?: number;
  vStrutTop?: number;
  wallOffset?: number;
  vBilge?: number;
  vSheer?: number;
  gapBottom?: number;
  gapSide?: number;
  gapTop?: number;
  bulkheadX: number[];
  turbopump?: TurbopumpSpec;
  offshoreFactory?: OffshoreFactorySpec;
  massBudget?: MassBudgetBreakdown;
  lfpBufferKwh?: number;
  fuelCapacityKg?: number;
  cotsPropulsionSummary?: string;
  wettedSurfaceM2?: number;
  frontalAeroAreaM2?: number;
  formFactorK?: number;
  cdAero?: number;
  bays: {
    name: string;
    location: string;
    lengthM: number;
    widthM: number;
    heightM: number;
    doorAngleDeg: number;
    payloadDesc: string;
  }[];
  camOverview: CameraPose;
  camSection: CameraPose;
  camTop: CameraPose;
  camBow: CameraPose;
  camStern: CameraPose;
  camUnder: CameraPose;
}

export interface PartDescriptor {
  id: string;
  name: string;
  category: string;
  color: string;
  dimensionsMm: string;
  materialSpec: string;
  toleranceSpec: string;
  description: string;
}

export interface PartRuntimeState extends PartDescriptor {
  visible: boolean;
}

export type PumpThrottleLevel = 0 | 0.5 | 1;

export interface BayActuatorState {
  // Stationary Underwater Seabed 3DCP Factory actuators
  factoryRoofCutaway: number; // 0 = sealed armored pressure vault roof, 1 = cutaway roof open for clear interior view
  factoryGantryStow: number; // 0 = deployed over basin printing, 1 = retracted into sealed forward vault
  factoryBasinFlood: number; // 0 = bone-dry 1-atm chamber, 0.60 = float/leak test, 1.0 = full -34m pressure wet-test
  factorySeaGate: number; // 0 = sealed pressure-lock door, 1 = equalized subsea launch lock open
  factoryVesselLaunch: number; // 0 = Turtle inside seabed chamber, 1 = Turtle swam out underwater into coast
  factoryVesselDiveTest: number; // 0 = Turtle surfaced/on blocks, 1 = Turtle diving inside flooded seabed chamber
  factoryLeakScan: number; // 0 = off, 1 = acoustic/dielectric leak-test sweep active
  factoryReprintMode: number; // 0 = off, 1 = drained scarifier/reprint patch pass active
  // Turtle, Mother & Daughter actuators
  turtleContainerLoad: ContainerLoadout;
  turtleHeloMode: HeloMode;
  turtleTopShroud: number;
  turtleBowGatePort: number;
  turtleBowGateStbd: number;
  turtleSternGatePort: number;
  turtleSternGateStbd: number;
  /** -1 = launched backward (stern), 0 = docked midship, +1 = launched forward (bow) */
  turtleMotherPortTravel: number;
  /** -1 = launched backward (stern), 0 = docked midship, +1 = launched forward (bow) */
  turtleMotherStbdTravel: number;
  motherFrontTop: number;
  motherBottomPocketDoor: number;
  motherReleaseDaughterU: number;
  motherHangarHatch: number;
  motherSternRamp: number;
  motherReleaseDaughterC: number;
  duTop: number;
  duBottom: number;
  dcCanopy: number;
  dcTop: number;
  dcFloorHatch: number;
  dcBottom: number;
  pumpThrottle: PumpThrottleLevel;
}

export interface FabTelemetry {
  layer: number;
  totalLayers: number;
  zHeightM: number;
  concreteVolM3: number;
  steelKg: number;
  progressPct: number;
  status: 'Extruding 2K' | 'Paused' | 'Ready / Armed';
}

export interface DiveTelemetry {
  keelDepthM: number;
  pressureKpa: number;
  pressurePsi: number;
  netBuoyancyKn: number;
  gmT: number;
  sigmaMaxMpa: number;
  safetyFactor: number;
  hpaPsi: number;
  stabilityTag: 'SELF-RIGHTING' | 'SUBMERGED STEALTH' | 'EMERGENCY HPA BLOW' | 'UNSTABLE ROLL (GM < 0)';
}

export interface FitCheckResult {
  name: string;
  hostVessel: string;
  payloadItem: string;
  hostEnvelopeM: [number, number, number];
  payloadEnvelopeM: [number, number, number];
  clearanceM: [number, number, number];
  fits: boolean;
  utilizationPct: number;
  notes: string;
}

export type IsoContainerMode = 'iso_20ft' | 'iso_40ft';

export interface CollisionCheckResult {
  id: string;
  pairName: string;
  vesselScope: VesselId | 'fleet';
  minClearanceMm: number;
  axisClearanceMm: [number, number, number];
  collisionFree: boolean;
  details: string;
}

export interface ActuatorSafetyStatus {
  interlockActive: boolean;
  warnings: string[];
}

export interface ManufacturingBomSummary {
  vesselId: VesselId;
  totalLayers: number;
  layerHeightMm: number;
  beadWidthMm: number;
  estimatedPathLengthM: number;
  estimatedPrintHours: number;
  uhpcMixMassKg: number;
  fibersBasaltKg: number;
  xypexAdmixtureKg: number;
  carbonConductiveKg: number;
  tendonSteelKg: number;
  turbopumpMassKg: number;
  turbopumpFlowLpm: number;
  turbopumpHeadKpa: number;
  batterySupercapKwh: number;
  batteryEc3OrganicKwh: number;
  batteryNiFeKwh: number;
  batteryCfLfpKwh: number;
  lfpBufferKwh: number;
  realisticPrintHoursSingleHead: number;
  totalDryMassKg: number;
  submergedDisplacementKg: number;
  massBudgetSumKg: number;
  massBalanceErrorKg: number;
  maxPanelStressAt20mMpa: number;
  safetyFactorAt20m: number;
}

export interface ScadAssetMeta {
  id: ScadInspectAssetId;
  label: string;
  shortLabel: string;
  category: 'fleet' | 'detail_part';
  stlPath: string;
  renderPath: string;
  scaleMode: 'vessel_mm_to_m' | 'turntable_fit';
  turntableTargetSpanM?: number;
  scaleLabel: string;
  dimensionsMm: string;
  description: string;
}

export interface CodesignPrintablePartAudit {
  id: string;
  file: string;
  triangles: number;
  watertight: boolean;
  is_volume: boolean;
  n_solids: number;
  bbox_mm: [number, number, number];
  fits_220mm_bed: boolean;
  bed_area_mm2: number;
  overhang_pct: number;
  volume_mm3: number;
  est_mass_g_pla_20pct: number;
  passed: boolean;
  notes: string;
}

export interface CodesignLigamentCheck {
  id: string;
  part: string;
  hole_d_mm: number;
  probe_r_mm: number;
  samples_inside: number;
  samples_total: number;
  passed: boolean;
}

export interface CodesignDriverAccessSweep {
  id: string;
  part: string;
  cylinder_mm: string;
  overlap_mm3: number;
  passed: boolean;
}

export interface CodesignRomSweep {
  id: string;
  part: string;
  angles_deg: number[];
  max_overlap_mm3: number;
  passed: boolean;
}

export interface CodesignAuditSummary {
  total_stls: number;
  printable_parts_passed: number;
  printable_parts_total: number;
  rom_sweeps_passed: number;
  rom_sweeps_total: number;
  ligament_checks_passed: number;
  ligament_checks_total: number;
  driver_sweeps_passed: number;
  driver_sweeps_total: number;
  erc_passed: boolean;
  erc_tier: string;
  controller_dry_run_passed: boolean;
  total_web_assets_mb: number;
}

export interface CodesignAuditReport {
  schema_version: string;
  generated_at?: string;
  verification_tier: string;
  physically_verified: boolean;
  all_gates_passed: boolean;
  summary: CodesignAuditSummary;
  printable_parts: CodesignPrintablePartAudit[];
  ligament_checks: CodesignLigamentCheck[];
  driver_access_sweeps: CodesignDriverAccessSweep[];
  rom_sweeps: CodesignRomSweep[];
}

export interface ErcRuleCheck {
  rule_id: string;
  name: string;
  passed: boolean;
  severity: string;
  details: string;
  metrics?: Record<string, unknown>;
}

export interface ErcServoRailCase {
  case_id: string;
  cable_label: string;
  cable_r_ohm: number;
  bulk_cap_uf: number;
  v5_min_v: number;
  v3v3_min_v: number;
  servo_brownout: boolean;
  mcu_brownout: boolean;
  expected_outcome: string;
  matches_expectation: boolean;
}

export interface ErcReportData {
  schema_version: string;
  generated_utc?: string;
  verification_tier: string;
  ngspice_status: string;
  physically_verified: boolean;
  erc_passed: boolean;
  violation_count: number;
  checks_run: number;
  checks: ErcRuleCheck[];
  analytical_transient_droop?: {
    stall_pulse_ms: number;
    simultaneous_servo_stall_a: number;
    battery_esc_step?: {
      v_batt_min_v: number;
      lvc_abort_v: number;
      passed: boolean;
    };
    servo_rail_cases: ErcServoRailCase[];
    engineering_conclusion: string;
  };
  ngspice_execution?: {
    ngspice_installed: boolean;
    ngspice_status: string;
    verification_tier: string;
    return_code: number;
    measurements?: Record<string, number>;
  };
}

export interface PartsManifestAlternative {
  model: string;
  vendor: string;
  envelope_mm?: Record<string, number>;
  unit_mass_kg?: number;
  torque_or_thrust_tradeoff?: string;
  voltage_tradeoff?: string;
  tradeoff?: string;
  cost_range_usd?: [number, number];
  price_range_usd?: [number, number];
  price_range_usd_each?: [number, number];
  cost_tradeoff?: string;
  notes?: string;
}

export interface PartsManifestSubsystem {
  id: string;
  subsystem_group: string;
  subsystem: string;
  primary_part: {
    model: string;
    vendor: string;
    replaces_v1: string;
    applies_to: string;
    approx_unit_cost_usd?: number;
    approx_unit_cost_usd_per_kwh?: number;
    approx_unit_cost_usd_per_m2?: number;
    price_range_usd?: [number, number];
    price_range_usd_per_kwh?: [number, number];
    price_range_usd_per_m2?: [number, number];
    confidence: string;
  };
  electrical_power_contract: {
    voltage_v: {
      min: number;
      nominal: number;
      max: number;
      bus_type: string;
    };
    nominal_current_a: number;
    peak_current_a: number;
    power_kw: {
      nominal: number;
      peak: number;
    };
  };
  drop_in_alternatives: PartsManifestAlternative[];
  modular_swap_adapter: {
    mechanical_interface: string;
    electrical_interface: string;
    swap_time_estimate_min?: number;
    rework_notes?: string;
  };
}

export interface ModularRepairPart {
  part_id: string;
  stl_file: string;
  mass_g: number;
  print_time_min: number;
  color: string;
  engraved_id: string;
  swap_target: string;
}

export interface PartsManifestData {
  schema_version: string;
  project: string;
  manifest_id: string;
  generated_for: string[];
  verification_status: {
    sim_and_analytical_verified: boolean;
    erc_tier: string;
    fallback_tier_when_ngspice_absent?: string;
    ngspice_verified_locally?: boolean;
    ngspice_version?: string;
    physically_verified: boolean;
    honest_status_note: string;
  };
  price_disclaimer: string;
  full_scale_fleet_cots: {
    track_description: string;
    subsystem_groups: string[];
    subsystems: PartsManifestSubsystem[];
  };
  scale_1to12_daughter_u_demonstrator: {
    track_description: string;
    scale_ratio: string;
    envelope_mm: {
      length: number;
      beam: number;
      height: number;
      max_single_printed_part_mm: number;
      printer_bed_min_mm: [number, number];
    };
    logic_pullup_contract: {
      controller_board: string;
      vcc_pin_rail: string;
      vcc_pin_voltage_v: number;
      vcc_forbidden_voltage_v: number;
      vplus_servo_rail: string;
      vplus_servo_voltage_v: number;
      rule: string;
    };
    power_and_isolation: {
      battery: { model: string; controller_lvc_abort_v: number };
      ubec: { model: string; output_continuous_a: number; simultaneous_4x_stall_a: number; stall_margin_ratio: number };
      anti_backfeed: { diode: string; placement: string; usb_c_disconnect_rule: string };
      system_safety_thresholds: {
        tmax_abort_c: number;
        vin_min_abort_v: number;
        isum_max_abort_a: number;
      };
    };
    components: {
      mcu: {
        id: string;
        primary: { model: string; vendor: string; logic_voltage_v: number; price_range_usd: [number, number] };
        drop_in_alternatives: PartsManifestAlternative[];
      };
      pwm_expander: {
        id: string;
        primary: { model: string; vendor: string; vcc_rail: string; vplus_rail: string; price_range_usd: [number, number] };
        drop_in_alternatives: PartsManifestAlternative[];
      };
      bay_and_dive_plane_actuators: {
        id: string;
        quantity: number;
        primary: {
          model: string;
          vendor: string;
          power_rail: string;
          simultaneous_4x_stall_a: number;
          price_range_usd_each: [number, number];
        };
        drop_in_alternatives: PartsManifestAlternative[];
        incompatible_lookalikes: {
          model: string;
          status: string;
          hazard: string;
        }[];
      };
      main_thruster: {
        id: string;
        quantity: number;
        primary: {
          model: string;
          vendor: string;
          power_rail: string;
          price_range_usd: [number, number];
        };
        drop_in_alternatives: PartsManifestAlternative[];
      };
    };
    have_vs_buy: {
      fastener_simplicity_rule: string;
      estimated_total_budget_build_usd: [number, number];
      estimated_total_t200_build_usd: [number, number];
    };
    modular_repair_map: ModularRepairPart[];
  };
}
