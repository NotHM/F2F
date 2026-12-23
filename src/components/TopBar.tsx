import React from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Layers,
  Zap,
} from 'lucide-react';
import { BATTERY_CHEMISTRIES } from '../cad/specs';
import type {
  ActuatorSafetyStatus,
  BatteryTelemetry,
  DiveTelemetry,
  FabTelemetry,
  ManufacturingMode,
  SimPhase,
  VesselCadSpec,
} from '../cad/types';

interface TopBarProps {
  spec: VesselCadSpec;
  phase: SimPhase;
  manufacturingMode: ManufacturingMode;
  safetyStatus: ActuatorSafetyStatus;
  fabTelemetry: FabTelemetry;
  diveTelemetry: DiveTelemetry;
  batteryTelemetry: BatteryTelemetry;
  headerCollapsed: boolean;
  telemetryCollapsed: boolean;
  onToggleHeaderCollapse: () => void;
  onToggleTelemetryCollapse: () => void;
  onPhaseChange: (phase: SimPhase) => void;
  onOpenSpecsModal: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  spec,
  phase,
  manufacturingMode,
  safetyStatus,
  fabTelemetry,
  diveTelemetry,
  batteryTelemetry,
  headerCollapsed,
  telemetryCollapsed,
  onToggleHeaderCollapse,
  onToggleTelemetryCollapse,
  onPhaseChange,
  onOpenSpecsModal,
}) => {
  const isDive = phase === 'dive';
  const chemSpec = BATTERY_CHEMISTRIES[batteryTelemetry.chemistry];
  const isGigaYard = spec.id === 'factory' && manufacturingMode === 'gigayard_v2' && !isDive;

  return (
    <header className="pointer-events-none flex flex-wrap items-start justify-between gap-2 shrink-0">
      {/* Top-Left: Collapsible Vessel Header & Phase Switcher */}
      <div className="cad-panel rounded-xl px-3 py-2 pointer-events-auto flex flex-col gap-2 max-w-lg">
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-amber-500/15 border border-amber-400/40 flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4 text-amber-400" />
            </div>
            <div className="min-w-0">
              <h1 className="text-xs sm:text-sm font-bold tracking-tight text-slate-100 truncate">
                {isGigaYard ? 'Coastal 4-Station Giga-Yard (v2 · 290m)' : spec.title}
              </h1>
              <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-400 mono">
                {isGigaYard ? (
                  <>
                    <span>290.0m L</span>
                    <span aria-hidden="true">·</span>
                    <span>110.0m W</span>
                    <span aria-hidden="true">·</span>
                    <span>4 Stations</span>
                  </>
                ) : (
                  <>
                    <span>{spec.hullLengthM.toFixed(1)}m L</span>
                    <span aria-hidden="true">·</span>
                    <span>{spec.hullBeamM.toFixed(2)}m B</span>
                    <span aria-hidden="true">·</span>
                    <span>{spec.hullHeightM.toFixed(2)}m H</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span className="text-sky-300 font-semibold">
                  {isDive ? diveTelemetry.stabilityTag : fabTelemetry.status}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleHeaderCollapse}
            aria-expanded={!headerCollapsed}
            aria-label={headerCollapsed ? 'Expand vessel header' : 'Collapse vessel header'}
            className="p-1.5 rounded-md bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-slate-300 shrink-0 transition"
          >
            {headerCollapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          </button>
        </div>

        {!headerCollapsed && (
          <div className="flex flex-col gap-1.5">
            <p className="text-[11px] text-slate-300 leading-snug">
              {isGigaYard
                ? 'Match-Cast 2.8m Precast Rings · Tested ec³ Battery Bricks · ≤65 °C Steam Cure (14 hr) · ISO Module Drop · Stepped Test Lock (6× Flygt PL 7101, ~21 min drain)'
                : spec.subtitle}
            </p>
            <div className="grid grid-cols-2 gap-1 bg-slate-900/90 p-1 rounded-lg border border-slate-700/70">
              <button
                type="button"
                onClick={() => onPhaseChange('fab')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap transition ${
                  !isDive ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                1. Fabrication (3DCP)
              </button>
              <button
                type="button"
                onClick={() => onPhaseChange('dive')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap transition ${
                  isDive ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                2. Dive Tank Physics
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={onOpenSpecsModal}
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 border border-sky-500/40 text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 transition"
              >
                <ClipboardList className="w-3.5 h-3.5" />
                <span>CAD &amp; Mfg Specs</span>
              </button>
              <span
                className={`px-2 py-1 rounded-lg border text-[10px] font-semibold mono ${
                  manufacturingMode === 'gigayard_v2'
                    ? 'bg-amber-500/15 border-amber-400/45 text-amber-200'
                    : 'bg-sky-500/15 border-sky-400/40 text-sky-200'
                }`}
              >
                {manufacturingMode === 'gigayard_v2' ? 'v2 GIGA-YARD' : 'v1 SUBSEA 3DCP'}
              </span>
              <span className="px-2 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/35 text-[10px] mono text-emerald-300 flex items-center gap-1">
                <Zap className="w-3 h-3" />
                <span>
                  {chemSpec.shortName}: {batteryTelemetry.vesselEnergyKwh.toFixed(1)} kWh
                  {spec.lfpBufferKwh ? ` + ${spec.lfpBufferKwh} LFP` : ` (Fleet ${batteryTelemetry.fleetEnergyKwh.toFixed(1)} kWh)`}
                </span>
              </span>
            </div>

            {safetyStatus.interlockActive && safetyStatus.warnings.length > 0 && (
              <div
                role="status"
                className="rounded-lg bg-amber-500/15 border border-amber-400/50 px-2.5 py-1.5 text-[10.5px] text-amber-200 flex items-center gap-1.5"
              >
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="truncate">{safetyStatus.warnings[0]}</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Top-Right: Collapsible Engineering & Concrete Battery Telemetry Card */}
      <div className="cad-panel rounded-xl px-3 py-2 pointer-events-auto w-full sm:w-auto sm:min-w-[368px] max-w-md">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[11px] font-semibold tracking-wide text-sky-300">
            {isDive
              ? 'Hydrostatics, Stability (GM_T) & Battery Walls'
              : 'Additive Manufacturing & Concrete Battery Walls'}
          </span>
          <button
            type="button"
            onClick={onToggleTelemetryCollapse}
            aria-expanded={!telemetryCollapsed}
            aria-label={telemetryCollapsed ? 'Expand engineering telemetry' : 'Collapse engineering telemetry'}
            className="p-1.5 rounded-md bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-slate-300 shrink-0 transition"
          >
            {telemetryCollapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          </button>
        </div>

        {!telemetryCollapsed && (
          <div className="mt-2 flex flex-col gap-2">
            {!isDive ? (
              <div className="grid grid-cols-3 gap-x-3 gap-y-1.5 text-[11px]">
                <div>
                  <div className="text-[10px] text-slate-400">Layer / Z-Height</div>
                  <div className="mono font-semibold text-amber-400">
                    {String(fabTelemetry.layer).padStart(2, '0')} / {fabTelemetry.totalLayers} (
                    {fabTelemetry.zHeightM.toFixed(1)}m)
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">Wall Stack</div>
                  <div className="mono font-semibold text-sky-300 truncate">{spec.airGapLabel}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">UHPC / Electrode</div>
                  <div className="mono font-semibold text-slate-100">{fabTelemetry.concreteVolM3.toFixed(1)} m³</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">Steel / Collectors</div>
                  <div className="mono font-semibold text-cyan-300">{spec.steelKg.toLocaleString()} kg</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">Hull Storage</div>
                  <div className="mono font-semibold text-emerald-300">
                    {batteryTelemetry.vesselEnergyKwh.toFixed(2)} kWh
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">SoC / Stack V</div>
                  <div className="mono font-semibold text-amber-300">
                    {batteryTelemetry.socPct.toFixed(0)}% · {batteryTelemetry.stackVoltageV.toFixed(1)}V
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-x-3 gap-y-1.5 text-[11px]">
                <div>
                  <div className="text-[10px] text-slate-400">Keel Depth</div>
                  <div className="mono font-semibold text-sky-300">
                    {diveTelemetry.keelDepthM.toFixed(1)} m ({(diveTelemetry.keelDepthM * 3.281).toFixed(0)} ft)
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">Hydro Pressure</div>
                  <div className="mono font-semibold text-amber-300">{diveTelemetry.pressureKpa.toFixed(1)} kPa</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">Net Buoyancy</div>
                  <div className="mono font-semibold text-emerald-400">
                    {diveTelemetry.netBuoyancyKn >= 0 ? '+' : ''}
                    {diveTelemetry.netBuoyancyKn.toFixed(1)} kN
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">Metacentric GM_T</div>
                  <div
                    className={`mono font-semibold ${
                      diveTelemetry.gmT >= 0 ? 'text-cyan-300' : 'text-rose-400'
                    }`}
                  >
                    {diveTelemetry.gmT >= 0 ? '+' : ''}
                    {diveTelemetry.gmT.toFixed(2)} m
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">Plate Stress / SF</div>
                  <div
                    className={`mono font-semibold ${
                      diveTelemetry.safetyFactor >= 2 ? 'text-emerald-300' : 'text-rose-400'
                    }`}
                  >
                    {diveTelemetry.sigmaMaxMpa.toFixed(2)} MPa ({diveTelemetry.safetyFactor.toFixed(1)})
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">Wall Battery</div>
                  <div className="mono font-semibold text-emerald-300">
                    {batteryTelemetry.socPct.toFixed(0)}% · {batteryTelemetry.currentAmps > 0 ? '+' : ''}
                    {batteryTelemetry.currentAmps.toFixed(0)}A
                  </div>
                </div>
              </div>
            )}

            {/* Compact State-of-Charge Bar */}
            <div className="pt-1 border-t border-slate-700/60 flex items-center gap-2 text-[10px]">
              <span className="text-slate-400 shrink-0">
                {chemSpec.shortName} ({batteryTelemetry.energyDensityWhM3} Wh/m³)
              </span>
              <div className="flex-1 h-1.5 rounded-full bg-slate-900 border border-slate-700/70 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-amber-500 via-emerald-400 to-cyan-400 transition-all duration-150"
                  style={{ width: `${batteryTelemetry.socPct}%` }}
                />
              </div>
              <span className="mono text-emerald-300 shrink-0">{batteryTelemetry.compressiveMpa} MPa</span>
            </div>
          </div>
        )}
      </div>
    </header>
  );
};
