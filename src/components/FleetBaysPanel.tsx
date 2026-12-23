import React from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { BATTERY_CHEMISTRIES, VESSEL_SPECS } from '../cad/specs';
import type {
  BatteryChemistryId,
  BatteryCircuitMode,
  BayActuatorState,
  CameraPreset,
  ContainerLoadout,
  DetailRenderMode,
  GigaYardStationId,
  HeloMode,
  ManufacturingMode,
  PumpThrottleLevel,
  ScadInspectAssetId,
  VesselId,
} from '../cad/types';

interface FleetBaysPanelProps {
  activeVessel: VesselId;
  detailRenderMode: DetailRenderMode;
  scadInspectAsset: ScadInspectAssetId | null;
  manufacturingMode: ManufacturingMode;
  gigaYardStation: GigaYardStationId;
  bays: BayActuatorState;
  batteryChemistry: BatteryChemistryId;
  batteryCircuitMode: BatteryCircuitMode;
  showIons: boolean;
  cameraPreset: CameraPreset;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onSelectVessel: (id: VesselId) => void;
  onChangeDetailRenderMode: (mode: DetailRenderMode) => void;
  onSelectScadInspectAsset: (asset: ScadInspectAssetId | null) => void;
  onChangeManufacturingMode: (mode: ManufacturingMode) => void;
  onSelectGigaYardStation: (station: GigaYardStationId) => void;
  onUpdateBays: (patch: Partial<BayActuatorState>, selectPartId?: string, focusCam?: CameraPreset) => void;
  onInspectCompartment: (partId: string) => void;
  onChangeBatteryChemistry: (chem: BatteryChemistryId) => void;
  onChangeBatteryCircuit: (mode: BatteryCircuitMode) => void;
  onToggleIons: () => void;
  onSelectCamera: (preset: CameraPreset) => void;
}

const VESSEL_ORDER: VesselId[] = ['factory', 'turtle', 'mother', 'daughter_u', 'daughter_c'];

const CAMERA_PRESETS: { id: CameraPreset; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'section', label: 'Cutaway' },
  { id: 'top', label: 'Top Plan' },
  { id: 'bow', label: 'Bow' },
  { id: 'stern', label: 'Stern/Bays' },
  { id: 'under', label: 'Underbelly' },
  { id: 'nozzle', label: 'Track Live' },
];

export const FleetBaysPanel: React.FC<FleetBaysPanelProps> = ({
  activeVessel,
  detailRenderMode,
  scadInspectAsset,
  manufacturingMode,
  gigaYardStation,
  bays,
  batteryChemistry,
  batteryCircuitMode,
  showIons,
  cameraPreset,
  collapsed,
  onToggleCollapse,
  onSelectVessel,
  onChangeDetailRenderMode,
  onSelectScadInspectAsset,
  onChangeManufacturingMode,
  onSelectGigaYardStation,
  onUpdateBays,
  onInspectCompartment,
  onChangeBatteryChemistry,
  onChangeBatteryCircuit,
  onToggleIons,
  onSelectCamera,
}) => {
  const specs = VESSEL_SPECS;
  const activeSpec = specs[activeVessel];
  const bothOutBow = bays.turtleMotherPortTravel > 0.5 && bays.turtleMotherStbdTravel > 0.5;
  const bothOutStern = bays.turtleMotherPortTravel < -0.5 && bays.turtleMotherStbdTravel < -0.5;
  const bothDocked = Math.abs(bays.turtleMotherPortTravel) < 0.1 && Math.abs(bays.turtleMotherStbdTravel) < 0.1;

  return (
    <aside
      aria-label="Fleet Switcher, Bay Actuators and Viewpoints"
      className="cad-panel pointer-events-auto rounded-xl px-2.5 py-2 w-[212px] sm:w-[230px] max-h-full flex flex-col"
    >
      <div className="flex items-center justify-between gap-2 shrink-0">
        <span className="text-[11px] font-semibold tracking-wide text-sky-300">
          Fleet, Bays &amp; Views
        </span>
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-expanded={!collapsed}
          aria-label={collapsed ? 'Expand fleet and bays panel' : 'Collapse fleet and bays panel'}
          className="p-1.5 rounded-md bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-slate-300 shrink-0 transition"
        >
          {collapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
        </button>
      </div>

      {!collapsed && (
        <div className="mt-2 flex flex-col gap-2 overflow-y-auto scrollbar-thin pr-0.5">
          {/* Vessel Fleet Selector */}
          <div className="flex flex-col gap-1">
            <span className="text-[10px] font-semibold text-slate-400 px-0.5">Vessel Class</span>
            {VESSEL_ORDER.map((vid) => {
              const s = specs[vid];
              const isAct = activeVessel === vid;
              return (
                <button
                  key={vid}
                  type="button"
                  onClick={() => onSelectVessel(vid)}
                  className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold transition text-left leading-tight ${
                    isAct
                      ? 'bg-sky-500 text-slate-950'
                      : 'bg-slate-900/60 text-slate-200 hover:bg-slate-800 border border-slate-700/50'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span>{s.shortName}</span>
                    <span className="mono text-[10px] opacity-85">{s.hullLengthM.toFixed(1)}m</span>
                  </div>
                  <span
                    className={`block text-[9.5px] font-normal truncate ${
                      isAct ? 'text-slate-900' : 'text-slate-400'
                    }`}
                  >
                    {s.capacityLabel}
                  </span>
                </button>
              );
            })}
          </div>

          {/* CAD Mesh Mode Toggle (Procedural Animated vs OpenSCAD Manifold STL) */}
          <div className="pt-1.5 border-t border-slate-700/70 flex flex-col gap-1">
            <span className="text-[10px] font-semibold text-cyan-300 px-0.5">CAD Mesh Mode</span>
            <div className="grid grid-cols-2 gap-1 bg-slate-900/90 p-1 rounded-lg border border-cyan-500/35">
              <button
                type="button"
                onClick={() => onChangeDetailRenderMode('procedural')}
                className={`px-1 py-1 rounded text-[9px] font-bold leading-tight transition ${
                  detailRenderMode === 'procedural'
                    ? 'bg-sky-400 text-slate-950'
                    : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                Procedural Animated
              </button>
              <button
                type="button"
                onClick={() => onChangeDetailRenderMode('scad_precision')}
                className={`px-1 py-1 rounded text-[9px] font-bold leading-tight transition ${
                  detailRenderMode === 'scad_precision'
                    ? 'bg-emerald-400 text-slate-950'
                    : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                OpenSCAD Manifold STL
              </button>
            </div>
            {detailRenderMode === 'scad_precision' && (
              <div className="grid grid-cols-2 gap-1 pt-0.5">
                {(
                  [
                    { id: null, label: 'Active Vessel' },
                    { id: 'ec3_brick', label: 'ec³ Brick' },
                    { id: 'rim_drive_pod', label: 'POD 75' },
                    { id: 'test_coupon', label: 'Test Coupon' },
                  ] as { id: ScadInspectAssetId | null; label: string }[]
                ).map((item) => {
                  const isActivePick =
                    item.id === null
                      ? scadInspectAsset === null || scadInspectAsset === activeVessel
                      : scadInspectAsset === item.id;
                  return (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => onSelectScadInspectAsset(item.id)}
                      className={`px-1.5 py-1 rounded-md text-[9.5px] font-semibold border transition ${
                        isActivePick
                          ? 'bg-emerald-500/25 text-emerald-200 border-emerald-400/60'
                          : 'bg-slate-900/80 hover:bg-slate-800 text-slate-300 border-slate-700'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Context-Aware Bay & Cargo Actuators */}
          <div className="pt-1.5 border-t border-slate-700/70 flex flex-col gap-1.5">
            <span className="text-[10px] font-semibold text-amber-300 px-0.5">
              {activeVessel === 'factory'
                ? manufacturingMode === 'gigayard_v2'
                  ? 'Giga-Yard Stations & Test Lock'
                  : 'Subsea Vault Drain & Lock Cycle'
                : 'Bay, Flight Deck & Docking'}
            </span>

            {activeVessel === 'factory' && (
              <div className="grid grid-cols-2 gap-1 bg-slate-900/90 p-1 rounded-lg border border-amber-500/35">
                <button
                  type="button"
                  onClick={() => onChangeManufacturingMode('gigayard_v2')}
                  className={`px-1.5 py-1 rounded text-[9.5px] font-bold transition ${
                    manufacturingMode === 'gigayard_v2'
                      ? 'bg-amber-400 text-slate-950'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  v2 Giga-Yard
                </button>
                <button
                  type="button"
                  onClick={() => onChangeManufacturingMode('subsea_v1')}
                  className={`px-1.5 py-1 rounded text-[9.5px] font-bold transition ${
                    manufacturingMode === 'subsea_v1'
                      ? 'bg-sky-400 text-slate-950'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  v1 Subsea 3DCP
                </button>
              </div>
            )}

            {activeVessel === 'factory' && manufacturingMode === 'gigayard_v2' && (
              <div className="flex flex-col gap-1">
                <div className="grid grid-cols-2 gap-1">
                  {(
                    [
                      { id: 'overview', label: 'Full Yard' },
                      { id: 'cast_print', label: '1. Cast / Print' },
                      { id: 'steam_cure', label: '2. Steam ≤65°C' },
                      { id: 'assembly_drop', label: '3. ISO Drop' },
                      { id: 'test_lock', label: '4. Test Lock' },
                      { id: 'rework', label: 'Rework Pad' },
                    ] as { id: GigaYardStationId; label: string }[]
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => onSelectGigaYardStation(st.id)}
                      className={`px-1.5 py-1 rounded-md text-[9.5px] font-semibold border transition text-left ${
                        gigaYardStation === st.id
                          ? 'bg-amber-500/25 text-amber-200 border-amber-400/60'
                          : 'bg-slate-900/80 hover:bg-slate-800 text-slate-200 border-slate-700'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
                <div className="pt-1 border-t border-slate-800 flex flex-col gap-1">
                  <span className="text-[9.5px] font-semibold text-emerald-300 px-0.5">
                    Station 4 Lock (6× Flygt PL 7101)
                  </span>
                  <div className="grid grid-cols-3 gap-1 bg-slate-900/90 p-1 rounded-lg border border-slate-700/70">
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateBays({ factoryVesselLaunch: 0, factorySeaGate: 0, factoryBasinFlood: 0, factoryLeakScan: 0 });
                        onSelectGigaYardStation('test_lock');
                      }}
                      className={`px-1 py-1 rounded text-[9px] font-bold transition ${
                        bays.factoryBasinFlood < 0.1 ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      Dry (~21m)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateBays({ factoryGantryStow: 1, factoryVesselLaunch: 0, factorySeaGate: 0, factoryBasinFlood: 0.72, factoryLeakScan: 1 });
                        onSelectGigaYardStation('test_lock');
                      }}
                      className={`px-1 py-1 rounded text-[9px] font-bold transition ${
                        bays.factoryLeakScan > 0 && bays.factoryVesselLaunch < 0.2
                          ? 'bg-emerald-400 text-slate-950'
                          : 'text-emerald-200 hover:bg-slate-800'
                      }`}
                    >
                      Leak Test
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateBays({ factoryGantryStow: 1, factoryBasinFlood: 1, factorySeaGate: 1, factoryVesselLaunch: 1, factoryLeakScan: 0 });
                        onSelectGigaYardStation('test_lock');
                      }}
                      className={`px-1 py-1 rounded text-[9px] font-bold transition ${
                        bays.factoryVesselLaunch > 0.5 ? 'bg-cyan-400 text-slate-950' : 'text-cyan-200 hover:bg-slate-800'
                      }`}
                    >
                      Launch →
                    </button>
                  </div>
                </div>
              </div>
            )}

            {activeVessel === 'factory' && manufacturingMode === 'subsea_v1' && (
              <div className="flex flex-col gap-1">
                {/* 5-Stage Stationary Underwater Seabed QA Cycle: 1-Atm Dry Print -> Flood/Leak -> -36m Dive -> Subsea Lock Launch / Drain & Reprint */}
                <button
                  type="button"
                  onClick={() =>
                    onUpdateBays(
                      {
                        factoryVesselLaunch: 0,
                        factoryVesselDiveTest: 0,
                        factorySeaGate: 0,
                        factoryBasinFlood: 0,
                        factoryGantryStow: 0,
                        factoryLeakScan: 0,
                        factoryReprintMode: 0,
                      },
                      'gantry_vault',
                      'overview'
                    )
                  }
                  className={`px-2 py-1 rounded-lg text-[10px] font-semibold border transition text-left ${
                    bays.factoryBasinFlood < 0.05 && !bays.factoryReprintMode
                      ? 'bg-amber-500/25 text-amber-200 border-amber-400/60'
                      : 'bg-slate-800/90 hover:bg-slate-700 text-slate-200 border-slate-700'
                  }`}
                >
                  1. Dry Print (1-Atm Vault · 0% Dry)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateBays(
                      {
                        factoryGantryStow: 1,
                        factorySeaGate: 0,
                        factoryVesselLaunch: 0,
                        factoryVesselDiveTest: 0,
                        factoryBasinFlood: 0.62,
                        factoryLeakScan: 1,
                        factoryReprintMode: 0,
                      },
                      'basin_water',
                      'section'
                    )
                  }
                  className={`px-2 py-1 rounded-lg text-[10px] font-semibold border transition text-left ${
                    bays.factoryLeakScan > 0 && bays.factoryBasinFlood >= 0.45 && bays.factoryBasinFlood < 0.85
                      ? 'bg-emerald-500/25 text-emerald-200 border-emerald-400/60'
                      : 'bg-slate-800/90 hover:bg-slate-700 text-emerald-200 border-emerald-500/40'
                  }`}
                >
                  2. Flood Vault &amp; Leak Test (62%)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateBays(
                      {
                        factoryGantryStow: 1,
                        factorySeaGate: 0,
                        factoryVesselLaunch: 0,
                        factoryBasinFlood: 1.0,
                        factoryVesselDiveTest: 1.0,
                        factoryLeakScan: 1,
                        factoryReprintMode: 0,
                      },
                      'basin_water',
                      'overview'
                    )
                  }
                  className={`px-2 py-1 rounded-lg text-[10px] font-semibold border transition text-left ${
                    bays.factoryBasinFlood >= 0.9 && bays.factoryVesselDiveTest > 0.5
                      ? 'bg-blue-500/30 text-blue-100 border-blue-400/70'
                      : 'bg-slate-800/90 hover:bg-slate-700 text-sky-200 border-sky-500/40'
                  }`}
                >
                  3. Full -36m Flood &amp; Dive Check (100%)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateBays(
                      {
                        factoryGantryStow: 1,
                        factoryBasinFlood: 1.0,
                        factorySeaGate: 1,
                        factoryVesselLaunch: 1,
                        factoryVesselDiveTest: 0,
                        factoryLeakScan: 0,
                        factoryReprintMode: 0,
                      },
                      'sea_lock_gate',
                      'stern'
                    )
                  }
                  className={`px-2 py-1 rounded-lg text-[10px] font-semibold border transition text-left ${
                    bays.factoryVesselLaunch > 0.5
                      ? 'bg-cyan-500/25 text-cyan-200 border-cyan-400/60'
                      : 'bg-slate-800/90 hover:bg-slate-700 text-cyan-200 border-cyan-500/40'
                  }`}
                >
                  4. Subsea Lock Launch (Swim Out)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateBays(
                      {
                        factoryVesselLaunch: 0,
                        factoryVesselDiveTest: 0,
                        factorySeaGate: 0,
                        factoryBasinFlood: 0,
                        factoryGantryStow: 0,
                        factoryLeakScan: 0,
                        factoryReprintMode: 1,
                      },
                      'gantry_vault',
                      'overview'
                    )
                  }
                  className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition text-left ${
                    bays.factoryReprintMode > 0.5
                      ? 'bg-orange-500 text-slate-950 border-orange-300'
                      : 'bg-orange-500/15 hover:bg-orange-500/25 text-orange-200 border-orange-500/45'
                  }`}
                >
                  5. Drain Bone-Dry &amp; Reprint / Patch
                </button>

                {/* Manual Sub-Actuator Controls */}
                <div className="grid grid-cols-2 gap-1 pt-1 border-t border-slate-800">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateBays(
                        bays.factoryBasinFlood > 0.1
                          ? { factoryBasinFlood: 0, factorySeaGate: 0, factoryVesselLaunch: 0, factoryVesselDiveTest: 0 }
                          : { factoryGantryStow: 1, factoryBasinFlood: 0.75 },
                        'basin_water'
                      )
                    }
                    className={`px-1.5 py-1 rounded-md text-[9.5px] font-semibold border transition ${
                      bays.factoryBasinFlood > 0.1
                        ? 'bg-cyan-500/25 text-cyan-200 border-cyan-400/50'
                        : 'bg-slate-900/80 hover:bg-slate-800 text-slate-300 border-slate-700'
                    }`}
                  >
                    Chamber: {bays.factoryBasinFlood > 0.1 ? `${Math.round(bays.factoryBasinFlood * 100)}%` : 'DRY'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateBays(
                        { factoryRoofCutaway: bays.factoryRoofCutaway ? 0 : 1 },
                        'pressure_roof'
                      )
                    }
                    className={`px-1.5 py-1 rounded-md text-[9.5px] font-semibold border transition ${
                      bays.factoryRoofCutaway
                        ? 'bg-indigo-500/30 text-indigo-100 border-indigo-400/60'
                        : 'bg-slate-900/80 hover:bg-slate-800 text-slate-300 border-slate-700'
                    }`}
                  >
                    Roof: {bays.factoryRoofCutaway ? 'CUTAWAY' : 'SKYLIGHT'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateBays(
                        bays.factorySeaGate
                          ? { factorySeaGate: 0, factoryVesselLaunch: 0 }
                          : { factoryGantryStow: 1, factoryBasinFlood: 1.0, factorySeaGate: 1 },
                        'sea_lock_gate',
                        'stern'
                      )
                    }
                    className={`px-1.5 py-1 rounded-md text-[9.5px] font-semibold border transition ${
                      bays.factorySeaGate
                        ? 'bg-amber-500/25 text-amber-200 border-amber-400/60'
                        : 'bg-slate-900/80 hover:bg-slate-800 text-slate-300 border-slate-700'
                    }`}
                  >
                    Lock: {bays.factorySeaGate ? 'OPEN' : 'SEALED'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateBays(
                        bays.factoryGantryStow
                          ? { factoryGantryStow: 0, factoryBasinFlood: 0, factorySeaGate: 0, factoryVesselLaunch: 0 }
                          : { factoryGantryStow: 1, factoryReprintMode: 0 },
                        'gantry_vault'
                      )
                    }
                    className={`px-1.5 py-1 rounded-md text-[9.5px] font-semibold border transition ${
                      bays.factoryGantryStow
                        ? 'bg-slate-700 text-slate-200 border-slate-500/60'
                        : 'bg-amber-500/20 text-amber-200 border-amber-400/50'
                    }`}
                  >
                    Gantry: {bays.factoryGantryStow ? 'VAULT' : 'PRINT'}
                  </button>
                </div>
              </div>
            )}

            {activeVessel === 'turtle' && (
              <div className="flex flex-col gap-1">
                {/* 40-ft ISO Container Loadout: 0 / 2 / 4 (Flush) / 8 (2-High Stack!) */}
                <div className="grid grid-cols-4 gap-0.5 bg-slate-900/90 p-1 rounded-lg border border-slate-700/70">
                  {([0, 2, 4, 8] as ContainerLoadout[]).map((count) => (
                    <button
                      key={count}
                      type="button"
                      onClick={() =>
                        onUpdateBays(
                          count === 8
                            ? {
                                turtleContainerLoad: 8,
                                turtleTopShroud: 1,
                                ...(bays.turtleHeloMode === 'landed' ? { turtleHeloMode: 'deliver' } : {}),
                              }
                            : { turtleContainerLoad: count },
                          'iso_containers'
                        )
                      }
                      className={`px-0.5 py-1 rounded text-[9.5px] font-semibold mono transition ${
                        bays.turtleContainerLoad === count
                          ? 'bg-amber-500 text-slate-950'
                          : 'text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      {count === 8 ? '8×Stk' : `${count}×40`}
                    </button>
                  ))}
                </div>

                {/* Heavy-Lift Cargo Helicopter & Flight Deck Operations */}
                <span className="text-[9.5px] font-semibold text-yellow-300 px-0.5 pt-0.5">
                  Flight Deck &amp; Cargo Helicopter
                </span>
                <div className="grid grid-cols-3 gap-1 bg-slate-900/90 p-1 rounded-lg border border-yellow-500/35">
                  {(
                    [
                      { id: 'off', label: 'Helo OFF' },
                      { id: 'landed', label: 'Land H' },
                      { id: 'deliver', label: 'Sling 40ft' },
                    ] as { id: HeloMode; label: string }[]
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        if (m.id === 'landed') {
                          onUpdateBays(
                            {
                              turtleHeloMode: 'landed',
                              turtleTopShroud: 0,
                              turtleContainerLoad: bays.turtleContainerLoad === 8 ? 4 : bays.turtleContainerLoad,
                            },
                            'flight_deck_helo',
                            'overview'
                          );
                        } else if (m.id === 'deliver') {
                          onUpdateBays(
                            {
                              turtleHeloMode: 'deliver',
                              turtleTopShroud: 1,
                              turtleContainerLoad: Math.max(4, bays.turtleContainerLoad) as ContainerLoadout,
                            },
                            'flight_deck_helo',
                            'overview'
                          );
                        } else {
                          onUpdateBays({ turtleHeloMode: 'off' }, 'flight_deck_helo');
                        }
                      }}
                      className={`px-1 py-1 rounded text-[9.5px] font-bold transition ${
                        bays.turtleHeloMode === m.id
                          ? 'bg-yellow-400 text-slate-950'
                          : 'text-yellow-100 hover:bg-slate-800'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    onUpdateBays(
                      bays.turtleTopShroud
                        ? {
                            turtleTopShroud: 0,
                            ...(bays.turtleContainerLoad === 8 ? { turtleContainerLoad: 4 } : {}),
                            ...(bays.turtleHeloMode === 'deliver' ? { turtleHeloMode: 'off' } : {}),
                          }
                        : {
                            turtleTopShroud: 1,
                            ...(bays.turtleHeloMode === 'landed' ? { turtleHeloMode: 'off' } : {}),
                          },
                      'top_cargo_deck'
                    )
                  }
                  className={`px-2 py-1 rounded-lg text-[10px] font-semibold border transition text-left ${
                    bays.turtleTopShroud
                      ? 'bg-sky-500/25 text-sky-200 border-sky-400/60'
                      : 'bg-slate-800/90 hover:bg-slate-700 text-sky-200 border-sky-500/40'
                  }`}
                >
                  Flight Deck Hatches: {bays.turtleTopShroud ? 'OPEN (108°)' : 'FLUSH (H PAD)'}
                </button>
                {/* Independent Bow & Stern Floodgates (Flow-Through Well-Decks) */}
                <div className="grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateBays(
                        {
                          turtleBowGatePort: bays.turtleBowGatePort ? 0 : 1,
                          ...(bays.turtleBowGatePort && bays.turtleMotherPortTravel > 0
                            ? { turtleMotherPortTravel: 0 }
                            : {}),
                        },
                        'well_deck_gate',
                        'bow'
                      )
                    }
                    className={`px-1.5 py-1 rounded-lg text-[9.5px] font-semibold border transition ${
                      bays.turtleBowGatePort
                        ? 'bg-cyan-500/25 text-cyan-200 border-cyan-400/60'
                        : 'bg-slate-800/90 hover:bg-slate-700 text-cyan-200 border-cyan-500/40'
                    }`}
                  >
                    Bow Port: {bays.turtleBowGatePort ? 'OPEN' : 'SHUT'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateBays(
                        {
                          turtleBowGateStbd: bays.turtleBowGateStbd ? 0 : 1,
                          ...(bays.turtleBowGateStbd && bays.turtleMotherStbdTravel > 0
                            ? { turtleMotherStbdTravel: 0 }
                            : {}),
                        },
                        'well_deck_gate',
                        'bow'
                      )
                    }
                    className={`px-1.5 py-1 rounded-lg text-[9.5px] font-semibold border transition ${
                      bays.turtleBowGateStbd
                        ? 'bg-cyan-500/25 text-cyan-200 border-cyan-400/60'
                        : 'bg-slate-800/90 hover:bg-slate-700 text-cyan-200 border-cyan-500/40'
                    }`}
                  >
                    Bow Stbd: {bays.turtleBowGateStbd ? 'OPEN' : 'SHUT'}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateBays(
                        {
                          turtleSternGatePort: bays.turtleSternGatePort ? 0 : 1,
                          ...(bays.turtleSternGatePort && bays.turtleMotherPortTravel < 0
                            ? { turtleMotherPortTravel: 0 }
                            : {}),
                        },
                        'well_deck_gate',
                        'stern'
                      )
                    }
                    className={`px-1.5 py-1 rounded-lg text-[9.5px] font-semibold border transition ${
                      bays.turtleSternGatePort
                        ? 'bg-amber-500/25 text-amber-200 border-amber-400/60'
                        : 'bg-slate-800/90 hover:bg-slate-700 text-amber-200 border-amber-500/40'
                    }`}
                  >
                    Stern Port: {bays.turtleSternGatePort ? 'OPEN' : 'SHUT'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateBays(
                        {
                          turtleSternGateStbd: bays.turtleSternGateStbd ? 0 : 1,
                          ...(bays.turtleSternGateStbd && bays.turtleMotherStbdTravel < 0
                            ? { turtleMotherStbdTravel: 0 }
                            : {}),
                        },
                        'well_deck_gate',
                        'stern'
                      )
                    }
                    className={`px-1.5 py-1 rounded-lg text-[9.5px] font-semibold border transition ${
                      bays.turtleSternGateStbd
                        ? 'bg-amber-500/25 text-amber-200 border-amber-400/60'
                        : 'bg-slate-800/90 hover:bg-slate-700 text-amber-200 border-amber-500/40'
                    }`}
                  >
                    Stern Stbd: {bays.turtleSternGateStbd ? 'OPEN' : 'SHUT'}
                  </button>
                </div>

                {/* Bidirectional Mother Launch (Forward Out Bow OR Backward Out Stern!) */}
                <span className="text-[9.5px] font-semibold text-emerald-300 px-0.5 pt-0.5">
                  2× Mothers Transit (Bow / Stern)
                </span>
                <div className="grid grid-cols-3 gap-1 bg-slate-900/90 p-1 rounded-lg border border-slate-700/70">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateBays(
                        {
                          turtleSternGatePort: 1,
                          turtleSternGateStbd: 1,
                          turtleMotherPortTravel: -1,
                          turtleMotherStbdTravel: -1,
                        },
                        'docked_mothers',
                        'stern'
                      )
                    }
                    className={`px-1 py-1 rounded text-[9.5px] font-bold transition ${
                      bothOutStern
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-amber-200 hover:bg-slate-800'
                    }`}
                  >
                    ← Stern
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateBays(
                        {
                          turtleMotherPortTravel: 0,
                          turtleMotherStbdTravel: 0,
                        },
                        'docked_mothers',
                        'overview'
                      )
                    }
                    className={`px-1 py-1 rounded text-[9.5px] font-bold transition ${
                      bothDocked
                        ? 'bg-emerald-500 text-slate-950'
                        : 'text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    Dock
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateBays(
                        {
                          turtleBowGatePort: 1,
                          turtleBowGateStbd: 1,
                          turtleMotherPortTravel: 1,
                          turtleMotherStbdTravel: 1,
                        },
                        'docked_mothers',
                        'bow'
                      )
                    }
                    className={`px-1 py-1 rounded text-[9.5px] font-bold transition ${
                      bothOutBow
                        ? 'bg-cyan-400 text-slate-950'
                        : 'text-cyan-200 hover:bg-slate-800'
                    }`}
                  >
                    Bow →
                  </button>
                </div>

                {/* Split-Direction Demo Button (Port Forward Out Bow + Stbd Backward Out Stern!) */}
                <button
                  type="button"
                  onClick={() =>
                    onUpdateBays(
                      {
                        turtleBowGatePort: 1,
                        turtleSternGateStbd: 1,
                        turtleMotherPortTravel: 1,
                        turtleMotherStbdTravel: -1,
                      },
                      'docked_mothers',
                      'overview'
                    )
                  }
                  className="px-2 py-1 rounded-lg text-[9.5px] font-semibold bg-emerald-600/25 hover:bg-emerald-600/40 text-emerald-200 border border-emerald-500/40 transition"
                >
                  Split Launch: Port → Bow &amp; Stbd ← Stern
                </button>

                {/* Quick Compartments & Superstructure Focus */}
                <div className="pt-1 border-t border-slate-800 flex flex-col gap-1">
                  <span className="text-[9.5px] font-semibold text-blue-300 px-0.5">
                    Inspect Turtle Decks &amp; Rooms
                  </span>
                  <div className="grid grid-cols-2 gap-1">
                    <button
                      type="button"
                      onClick={() => onInspectCompartment('captains_deck')}
                      className="px-1.5 py-1 rounded-md bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/45 text-[9.5px] font-semibold text-sky-200 transition"
                    >
                      Captain&apos;s Deck
                    </button>
                    <button
                      type="button"
                      onClick={() => onInspectCompartment('flight_deck_helo')}
                      className="px-1.5 py-1 rounded-md bg-yellow-500/15 hover:bg-yellow-500/25 border border-yellow-400/45 text-[9.5px] font-semibold text-yellow-200 transition"
                    >
                      Flight Deck (H)
                    </button>
                    <button
                      type="button"
                      onClick={() => onInspectCompartment('crew_berthing')}
                      className="px-1.5 py-1 rounded-md bg-slate-900/80 hover:bg-slate-800 border border-blue-500/35 text-[9.5px] font-medium text-blue-200 transition"
                    >
                      8 Crew Racks
                    </button>
                    <button
                      type="button"
                      onClick={() => onInspectCompartment('galley_mess')}
                      className="px-1.5 py-1 rounded-md bg-slate-900/80 hover:bg-slate-800 border border-amber-500/35 text-[9.5px] font-medium text-amber-200 transition"
                    >
                      Galley / Food
                    </button>
                    <button
                      type="button"
                      onClick={() => onInspectCompartment('shower_head')}
                      className="px-1.5 py-1 rounded-md bg-slate-900/80 hover:bg-slate-800 border border-cyan-500/35 text-[9.5px] font-medium text-cyan-200 transition"
                    >
                      Showers / Head
                    </button>
                    <button
                      type="button"
                      onClick={() => onInspectCompartment('engine_rooms')}
                      className="px-1.5 py-1 rounded-md bg-slate-900/80 hover:bg-slate-800 border border-rose-500/35 text-[9.5px] font-medium text-rose-200 transition"
                    >
                      Engine Rooms
                    </button>
                  </div>
                </div>
              </div>
            )}

            {activeVessel === 'mother' && (
              <div className="flex flex-col gap-1">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateBays({ motherFrontTop: bays.motherFrontTop ? 0 : 1 }, 'front_top_bays')
                  }
                  className={`px-2 py-1 rounded-lg text-[10px] font-semibold border transition text-left ${
                    bays.motherFrontTop
                      ? 'bg-sky-500/25 text-sky-200 border-sky-400/60'
                      : 'bg-slate-800/90 hover:bg-slate-700 text-sky-200 border-sky-500/40'
                  }`}
                >
                  Front-Top UAV Bay: {bays.motherFrontTop ? 'OPEN' : 'CLOSED'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateBays(
                      {
                        motherBottomPocketDoor: bays.motherBottomPocketDoor ? 0 : 1,
                        ...(bays.motherBottomPocketDoor ? { motherReleaseDaughterU: 0 } : {}),
                      },
                      'bottom_back_bays'
                    )
                  }
                  className={`px-2 py-1 rounded-lg text-[10px] font-semibold border transition text-left ${
                    bays.motherBottomPocketDoor
                      ? 'bg-amber-500/25 text-amber-200 border-amber-400/60'
                      : 'bg-slate-800/90 hover:bg-slate-700 text-amber-200 border-amber-500/40'
                  }`}
                >
                  Ventral Pocket Doors: {bays.motherBottomPocketDoor ? 'SLID OPEN' : 'CLOSED'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateBays(
                      {
                        motherReleaseDaughterU: bays.motherReleaseDaughterU ? 0 : 1,
                        ...(!bays.motherReleaseDaughterU ? { motherBottomPocketDoor: 1 } : {}),
                      },
                      'docked_daughter_u',
                      bays.motherReleaseDaughterU ? undefined : 'under'
                    )
                  }
                  className={`px-2 py-1.5 rounded-lg text-[10px] font-bold transition text-left ${
                    bays.motherReleaseDaughterU
                      ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                      : 'bg-emerald-600/85 hover:bg-emerald-500 text-white'
                  }`}
                >
                  {bays.motherReleaseDaughterU ? 'Hoist Daughter-U (Below)' : 'Release Daughter-U (Below)'}
                </button>

                <div className="grid grid-cols-2 gap-1 pt-0.5">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateBays(
                        { motherHangarHatch: bays.motherHangarHatch ? 0 : 1 },
                        'upper_hangar_bay'
                      )
                    }
                    className={`px-1.5 py-1 rounded-lg text-[9.5px] font-semibold border transition ${
                      bays.motherHangarHatch
                        ? 'bg-orange-500/25 text-orange-200 border-orange-400/60'
                        : 'bg-slate-800/90 hover:bg-slate-700 text-orange-200 border-orange-500/40'
                    }`}
                  >
                    Roof Hatch: {bays.motherHangarHatch ? 'OPEN' : 'SHUT'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateBays(
                        {
                          motherSternRamp: bays.motherSternRamp ? 0 : 1,
                          ...(bays.motherSternRamp ? { motherReleaseDaughterC: 0 } : {}),
                        },
                        'upper_hangar_bay',
                        'stern'
                      )
                    }
                    className={`px-1.5 py-1 rounded-lg text-[9.5px] font-semibold border transition ${
                      bays.motherSternRamp
                        ? 'bg-orange-500/25 text-orange-200 border-orange-400/60'
                        : 'bg-slate-800/90 hover:bg-slate-700 text-orange-200 border-orange-500/40'
                    }`}
                  >
                    Stern Ramp: {bays.motherSternRamp ? 'OPEN' : 'SHUT'}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateBays(
                      {
                        motherReleaseDaughterC: bays.motherReleaseDaughterC ? 0 : 1,
                        ...(!bays.motherReleaseDaughterC
                          ? { motherSternRamp: 1, motherHangarHatch: 1 }
                          : {}),
                      },
                      'docked_daughter_c',
                      bays.motherReleaseDaughterC ? undefined : 'stern'
                    )
                  }
                  className={`px-2 py-1.5 rounded-lg text-[10px] font-bold transition text-left ${
                    bays.motherReleaseDaughterC
                      ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                      : 'bg-teal-600/90 hover:bg-teal-500 text-white'
                  }`}
                >
                  {bays.motherReleaseDaughterC ? 'Dock Daughter-C (Inside)' : 'Launch Daughter-C (Inside)'}
                </button>
              </div>
            )}

            {activeVessel === 'daughter_u' && (
              <div className="flex flex-col gap-1">
                <button
                  type="button"
                  onClick={() => onUpdateBays({ duTop: bays.duTop ? 0 : 1 }, 'top_bay')}
                  className={`px-2 py-1.5 rounded-lg text-[10.5px] font-semibold border transition text-left ${
                    bays.duTop
                      ? 'bg-sky-500/25 text-sky-200 border-sky-400/60'
                      : 'bg-slate-800/90 hover:bg-slate-700 text-sky-200 border-sky-500/40'
                  }`}
                >
                  Top Payload Bay: {bays.duTop ? 'OPEN' : 'CLOSED'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateBays(
                      { duBottom: bays.duBottom ? 0 : 1 },
                      'bottom_bay',
                      bays.duBottom ? undefined : 'under'
                    )
                  }
                  className={`px-2 py-1.5 rounded-lg text-[10.5px] font-semibold border transition text-left ${
                    bays.duBottom
                      ? 'bg-amber-500/25 text-amber-200 border-amber-400/60'
                      : 'bg-slate-800/90 hover:bg-slate-700 text-amber-200 border-amber-500/40'
                  }`}
                >
                  Bottom Drop Bay: {bays.duBottom ? 'OPEN' : 'CLOSED'}
                </button>
              </div>
            )}

            {activeVessel === 'daughter_c' && (
              <div className="flex flex-col gap-1">
                <button
                  type="button"
                  onClick={() => onUpdateBays({ dcCanopy: bays.dcCanopy ? 0 : 1 }, 'crew_cabin')}
                  className={`px-2 py-1.5 rounded-lg text-[10.5px] font-semibold border transition text-left ${
                    bays.dcCanopy
                      ? 'bg-emerald-500/25 text-emerald-200 border-emerald-400/60'
                      : 'bg-slate-800/90 hover:bg-slate-700 text-emerald-200 border-emerald-500/40'
                  }`}
                >
                  4P SCUBA Canopies: {bays.dcCanopy ? 'OPEN (72°)' : 'CLOSED'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateBays(
                      {
                        dcFloorHatch: bays.dcFloorHatch ? 0 : 1,
                        ...(!bays.dcFloorHatch ? { dcCanopy: 1 } : {}),
                      },
                      'crew_cabin',
                      bays.dcFloorHatch ? undefined : 'top'
                    )
                  }
                  className={`px-2 py-1.5 rounded-lg text-[10.5px] font-semibold border transition text-left ${
                    bays.dcFloorHatch
                      ? 'bg-cyan-500/25 text-cyan-200 border-cyan-400/60'
                      : 'bg-slate-800/90 hover:bg-slate-700 text-cyan-200 border-cyan-500/40'
                  }`}
                >
                  Floor Hatch → Loading Bay: {bays.dcFloorHatch ? 'OPEN (81°)' : 'SHUT'}
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateBays({ dcTop: bays.dcTop ? 0 : 1 }, 'top_bay')}
                  className={`px-2 py-1.5 rounded-lg text-[10.5px] font-semibold border transition text-left ${
                    bays.dcTop
                      ? 'bg-sky-500/25 text-sky-200 border-sky-400/60'
                      : 'bg-slate-800/90 hover:bg-slate-700 text-sky-200 border-sky-500/40'
                  }`}
                >
                  Top Gear Bay: {bays.dcTop ? 'OPEN (70°)' : 'CLOSED'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateBays(
                      { dcBottom: bays.dcBottom ? 0 : 1 },
                      'bottom_bay',
                      bays.dcBottom ? undefined : 'under'
                    )
                  }
                  className={`px-2 py-1.5 rounded-lg text-[10.5px] font-semibold border transition text-left ${
                    bays.dcBottom
                      ? 'bg-amber-500/25 text-amber-200 border-amber-400/60'
                      : 'bg-slate-800/90 hover:bg-slate-700 text-amber-200 border-amber-500/40'
                  }`}
                >
                  Bottom Loading Bay: {bays.dcBottom ? 'OPEN' : 'CLOSED'}
                </button>
              </div>
            )}

            {/* Scaled Water-Cooled Turbopump Drive Control */}
            <div className="pt-1.5 mt-0.5 border-t border-slate-700/60 flex flex-col gap-1">
              <div className="flex items-center justify-between gap-1 px-0.5">
                <span className="text-[10px] font-semibold text-cyan-300">Turbopump Drive</span>
                {activeSpec.turbopump && (
                  <span className="mono text-[9.5px] text-slate-400">
                    {activeSpec.turbopump.count}× Ø{activeSpec.turbopump.diameterMm}mm
                  </span>
                )}
              </div>
              <div className="grid grid-cols-3 gap-1 bg-slate-900/90 p-1 rounded-lg border border-slate-700/70">
                {(
                  [
                    { val: 0, label: 'IDLE' },
                    { val: 0.5, label: 'CRUISE' },
                    { val: 1, label: 'BOOST' },
                  ] as { val: PumpThrottleLevel; label: string }[]
                ).map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() =>
                      onUpdateBays(
                        { pumpThrottle: opt.val },
                        activeVessel === 'turtle' ? 'propulsion_sensors' : 'turbopump_system'
                      )
                    }
                    className={`px-1 py-1 rounded text-[9.5px] font-semibold mono transition ${
                      bays.pumpThrottle === opt.val
                        ? opt.val === 1
                          ? 'bg-cyan-400 text-slate-950'
                          : 'bg-sky-500 text-slate-950'
                        : 'text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Structural Concrete Battery Wall Electrochemistry Controls */}
            <div className="pt-1.5 mt-0.5 border-t border-slate-700/60 flex flex-col gap-1">
              <div className="flex items-center justify-between gap-1 px-0.5">
                <span className="text-[10px] font-semibold text-emerald-300">Concrete Battery Walls</span>
                <button
                  type="button"
                  onClick={onToggleIons}
                  className={`px-1.5 py-0.5 rounded text-[9px] mono border transition ${
                    showIons
                      ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50'
                      : 'bg-slate-900 text-slate-400 border-slate-700'
                  }`}
                >
                  Ions: {showIons ? 'ON' : 'OFF'}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1 bg-slate-900/90 p-1 rounded-lg border border-slate-700/70">
                {(['supercap', 'ec3_organic', 'nife', 'cf_lfp'] as BatteryChemistryId[]).map((cid) => (
                  <button
                    key={cid}
                    type="button"
                    onClick={() => onChangeBatteryChemistry(cid)}
                    className={`px-1 py-1 rounded text-[9px] font-semibold transition truncate ${
                      batteryChemistry === cid
                        ? cid === 'supercap'
                          ? 'bg-cyan-400 text-slate-950'
                          : cid === 'ec3_organic'
                          ? 'bg-indigo-400 text-slate-950'
                          : cid === 'nife'
                          ? 'bg-emerald-400 text-slate-950'
                          : 'bg-amber-400 text-slate-950'
                        : 'text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {BATTERY_CHEMISTRIES[cid].shortName}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-1 bg-slate-900/90 p-1 rounded-lg border border-slate-700/70">
                {(
                  [
                    { id: 'charge', label: 'CHG' },
                    { id: 'standby', label: 'HOLD' },
                    { id: 'discharge', label: 'LOAD' },
                  ] as { id: BatteryCircuitMode; label: string }[]
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onChangeBatteryCircuit(m.id)}
                    className={`px-1 py-0.5 rounded text-[9px] font-semibold mono transition ${
                      batteryCircuitMode === m.id
                        ? m.id === 'charge'
                          ? 'bg-amber-400 text-slate-950'
                          : m.id === 'discharge'
                          ? 'bg-emerald-400 text-slate-950'
                          : 'bg-sky-400 text-slate-950'
                        : 'text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Camera Viewpoint Presets */}
          <div className="pt-1.5 border-t border-slate-700/70 flex flex-col gap-1">
            <span className="text-[10px] font-semibold text-slate-400 px-0.5">CAD Viewpoints</span>
            <div className="grid grid-cols-2 gap-1">
              {CAMERA_PRESETS.map((cam) => (
                <button
                  key={cam.id}
                  type="button"
                  onClick={() => onSelectCamera(cam.id)}
                  className={`px-2 py-1 rounded-md text-[10.5px] font-semibold whitespace-nowrap transition ${
                    cameraPreset === cam.id
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-slate-900/60 text-slate-200 hover:bg-slate-800'
                  }`}
                >
                  {cam.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </aside>
  );
};
