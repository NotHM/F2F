export type VesselId = 'factory' | 'turtle' | 'mother' | 'daughter_u' | 'daughter_c';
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
