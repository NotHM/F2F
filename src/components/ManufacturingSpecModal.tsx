import React, { useMemo, useState } from 'react';
import { Download, ExternalLink, X } from 'lucide-react';
import { runGeometryCollisionAudit } from '../cad/antiCollision';
import { computeManufacturingBom, computeMassBalanceCheck, runFleetFitChecks } from '../cad/fitCheck';
import { COTS_HARDWARE_CATALOG, LITERATURE_CITATIONS } from '../cad/manufacturingCatalog';
import {
  computeHydroAeroPerformance,
  computeManufacturingEconomics,
  computeVaultStructuralLoads,
} from '../cad/manufacturingModel';
import { BATTERY_CHEMISTRIES, ISO_CONTAINERS, VESSEL_SPECS } from '../cad/specs';
import type { BatteryChemistryId, ManufacturingMode, VesselId } from '../cad/types';

interface ManufacturingSpecModalProps {
  open: boolean;
  activeVessel: VesselId;
  manufacturingMode: ManufacturingMode;
  batteryChemistry: BatteryChemistryId;
  onChangeManufacturingMode: (mode: ManufacturingMode) => void;
  onClose: () => void;
}

type ModalTab = 'overview' | 'economics' | 'hydro' | 'cots';

const fmtUsd = (n: number) =>
  n >= 1_000_000 ? `$${(n / 1_000_000).toFixed(2)}M` : `$${Math.round(n / 1000).toLocaleString()}k`;

export const ManufacturingSpecModal: React.FC<ManufacturingSpecModalProps> = ({
  open,
  activeVessel,
  manufacturingMode,
  batteryChemistry,
  onChangeManufacturingMode,
  onClose,
}) => {
  const [tab, setTab] = useState<ModalTab>('overview');
  const [speedKt, setSpeedKt] = useState(12);
  const [headwindKt, setHeadwindKt] = useState(0);

  const spec = VESSEL_SPECS[activeVessel];
  const chem = BATTERY_CHEMISTRIES[batteryChemistry];
  const bom = useMemo(() => computeManufacturingBom(activeVessel), [activeVessel]);
  const massCheck = useMemo(() => computeMassBalanceCheck(activeVessel), [activeVessel]);
  const fitChecks = useMemo(() => runFleetFitChecks(), []);
  const collisionChecks = useMemo(() => runGeometryCollisionAudit(), []);
  const vaultLoads = useMemo(() => computeVaultStructuralLoads(), []);

  const econTarget: VesselId = activeVessel === 'factory' ? 'turtle' : activeVessel;
  const econV1 = useMemo(
    () => computeManufacturingEconomics(econTarget, 'subsea_v1', batteryChemistry),
    [econTarget, batteryChemistry]
  );
  const econV2 = useMemo(
    () => computeManufacturingEconomics(econTarget, 'gigayard_v2', batteryChemistry),
    [econTarget, batteryChemistry]
  );

  const hydroTarget: VesselId = activeVessel === 'factory' ? 'turtle' : activeVessel;
  const hydroSmooth = useMemo(
    () => computeHydroAeroPerformance(hydroTarget, speedKt, headwindKt, 'precast_hempaguard', batteryChemistry),
    [hydroTarget, speedKt, headwindKt, batteryChemistry]
  );
  const hydroRough = useMemo(
    () => computeHydroAeroPerformance(hydroTarget, speedKt, headwindKt, 'raw_3dcp', batteryChemistry),
    [hydroTarget, speedKt, headwindKt, batteryChemistry]
  );

  if (!open) return null;

  const handleDownloadSpec = () => {
    const payload = {
      generatedAt: new Date().toISOString(),
      manufacturingMode,
      batteryChemistry,
      vessel: spec,
      manufacturingBom: bom,
      massBalanceCheck: massCheck,
      manufacturingEconomics: { v1: econV1, v2: econV2 },
      vaultStructuralLoads: vaultLoads,
      hydroAero: { smoothPrecast: hydroSmooth, raw3dcp: hydroRough },
      isoContainers: ISO_CONTAINERS,
      cotsCatalog: COTS_HARDWARE_CATALOG,
      citations: LITERATURE_CITATIONS,
      fleetFitAudit: fitChecks,
      collisionAudit: collisionChecks,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${spec.id}_${manufacturingMode}_cad_spec.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const TABS: { id: ModalTab; label: string }[] = [
    { id: 'overview', label: 'Overview & Audits' },
    { id: 'economics', label: 'Giga-Yard & Cost (v1 vs v2)' },
    { id: 'hydro', label: 'Aero/Hydro & Hybrid' },
    { id: 'cots', label: 'COTS & Research' },
  ];

  const roughPenaltyPct =
    hydroSmooth.pShaftKw > 0 ? Math.round(((hydroRough.pShaftKw - hydroSmooth.pShaftKw) / hydroSmooth.pShaftKw) * 100) : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="CAD Manufacturing Specifications and Giga-Yard Audit"
      className="fixed inset-0 z-40 bg-slate-950/75 flex items-center justify-center p-4"
    >
      <div className="cad-panel rounded-2xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-700/80 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white">
              CAD &amp; Manufacturing Specs — {spec.title}
            </h2>
            <p className="text-xs text-slate-400">
              {spec.mixLabel} · Chemistry: {chem.shortName} ({chem.energyWhM3.toLocaleString()} Wh/m³) ·{' '}
              {massCheck.valid ? (
                <span className="text-emerald-300 font-semibold">
                  Mass Closed (Δ{massCheck.errorKg} kg · {massCheck.reserveBuoyancyPct}% reserve)
                </span>
              ) : (
                <span className="text-rose-300 font-semibold">Mass Check Flag (Δ{massCheck.errorKg} kg)</span>
              )}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadSpec}
              className="px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold flex items-center gap-1.5 transition"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export JSON</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close specifications modal"
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tab Bar */}
        <div className="px-5 pt-2.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-950/40">
          <div className="flex flex-wrap gap-1">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3 py-1.5 rounded-t-lg text-xs font-semibold border-b-2 transition ${
                  tab === t.id
                    ? 'border-amber-400 text-amber-300 bg-slate-900/90'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1 pb-2">
            <button
              type="button"
              onClick={() => onChangeManufacturingMode('gigayard_v2')}
              className={`px-2 py-0.5 rounded text-[10px] font-bold transition ${
                manufacturingMode === 'gigayard_v2' ? 'bg-amber-400 text-slate-950' : 'bg-slate-800 text-slate-300'
              }`}
            >
              v2 Giga-Yard
            </button>
            <button
              type="button"
              onClick={() => onChangeManufacturingMode('subsea_v1')}
              className={`px-2 py-0.5 rounded text-[10px] font-bold transition ${
                manufacturingMode === 'subsea_v1' ? 'bg-sky-400 text-slate-950' : 'bg-slate-800 text-slate-300'
              }`}
            >
              v1 Subsea 3DCP
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto scrollbar-thin flex flex-col gap-5 text-xs">
          {tab === 'overview' && (
            <>
              {/* Hierarchy Table */}
              <div>
                <h3 className="text-xs font-bold text-indigo-300 mb-2">
                  System Architecture Hierarchy (Tier-0 Yard → Turtle → Mother → Daughters)
                </h3>
                <div className="overflow-x-auto rounded-xl border border-slate-800">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-slate-900 text-slate-300 text-[11px]">
                      <tr>
                        <th className="py-1.5 px-3">Tier / Asset</th>
                        <th className="py-1.5 px-3">Envelope (L × B × H)</th>
                        <th className="py-1.5 px-3">Dry / Max Disp</th>
                        <th className="py-1.5 px-3">ec³ NaCl / Organic / Ni-Fe (+ LFP)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80 bg-slate-950/50 text-[11px]">
                      {(['factory', 'turtle', 'mother', 'daughter_u', 'daughter_c'] as VesselId[]).map((vid, idx) => {
                        const s = VESSEL_SPECS[vid];
                        const b = computeManufacturingBom(vid);
                        return (
                          <tr key={vid} className={vid === activeVessel ? 'bg-sky-500/10' : ''}>
                            <td className="py-1.5 px-3 font-semibold text-white">
                              T{Math.min(3, idx)} · {s.shortName}
                            </td>
                            <td className="py-1.5 px-3 mono text-sky-300">
                              {s.hullLengthM.toFixed(1)} × {s.hullBeamM.toFixed(2)} × {s.hullHeightM.toFixed(2)} m
                            </td>
                            <td className="py-1.5 px-3 mono text-amber-200">
                              {(s.dryMassKg / 1000).toFixed(1)}t / {(s.maxDispKg / 1000).toFixed(1)}t
                            </td>
                            <td className="py-1.5 px-3 mono text-emerald-300">
                              {b.batterySupercapKwh} / {b.batteryEc3OrganicKwh} / {b.batteryNiFeKwh} kWh
                              {b.lfpBufferKwh > 0 ? ` (+${b.lfpBufferKwh} LFP)` : ''}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Balanced Mass Budget */}
              {spec.massBudget && (
                <div>
                  <h3 className="text-xs font-bold text-emerald-300 mb-2">
                    Self-Consistent Mass &amp; Buoyancy Budget ({spec.shortName})
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 mono">
                    {[
                      ['LC³+ec³ Concrete', spec.massBudget.concreteKg],
                      ['BFRP / PT Steel', spec.massBudget.reinforcementKg],
                      ['COTS LFP', spec.massBudget.lfpBatteryKg],
                      ['Gensets', spec.massBudget.enginesKg],
                      ['Rim Pods', spec.massBudget.thrustersKg],
                      ['ISO Modules', spec.massBudget.isoModulesKg],
                      ['Outfitting', spec.massBudget.outfittingKg],
                      ['Total Dry', spec.dryMassKg],
                    ].map(([label, kg]) => (
                      <div key={String(label)} className="p-2 rounded-lg bg-slate-900/85 border border-slate-800">
                        <div className="text-[9.5px] text-slate-400">{label}</div>
                        <div className="font-bold text-slate-100 mt-0.5">
                          {(Number(kg) / 1000).toFixed(2)} t
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* BOM */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mono">
                <div className="p-2.5 rounded-lg bg-slate-900/80 border border-slate-800">
                  <div className="text-slate-400 text-[10px]">Concrete Volume / Mass</div>
                  <div className="font-semibold text-white mt-0.5">
                    {spec.concreteMaxVolM3} m³ ({(bom.uhpcMixMassKg / 1000).toFixed(1)} t)
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-900/80 border border-slate-800">
                  <div className="text-slate-400 text-[10px]">3DCP Single-Head (3 m³/hr)</div>
                  <div className="font-semibold text-amber-300 mt-0.5">{bom.realisticPrintHoursSingleHead} hrs (excl. cure)</div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-900/80 border border-slate-800">
                  <div className="text-slate-400 text-[10px]">Reinforcement (BFRP/PT)</div>
                  <div className="font-semibold text-cyan-300 mt-0.5">{bom.tendonSteelKg.toLocaleString()} kg</div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-900/80 border border-slate-800">
                  <div className="text-slate-400 text-[10px]">Plate Stress @ 20m Depth</div>
                  <div className="font-semibold text-emerald-300 mt-0.5">
                    {bom.maxPanelStressAt20mMpa} MPa (SF {bom.safetyFactorAt20m})
                  </div>
                </div>
              </div>

              {/* Collision & Fit Audits */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div>
                  <h3 className="text-xs font-bold text-cyan-300 mb-2">
                    Anti-Collision Audit ({collisionChecks.filter((c) => c.collisionFree).length}/{collisionChecks.length} PASS)
                  </h3>
                  <div className="rounded-xl border border-slate-800 divide-y divide-slate-800/80 max-h-60 overflow-y-auto scrollbar-thin">
                    {collisionChecks.map((c) => (
                      <div key={c.id} className="px-3 py-1.5 bg-slate-950/50 flex items-center justify-between gap-2 text-[10.5px]">
                        <span className="text-slate-200 truncate">{c.pairName}</span>
                        <span className={`mono font-bold shrink-0 ${c.collisionFree ? 'text-emerald-400' : 'text-rose-400'}`}>
                          +{c.minClearanceMm} mm
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <h3 className="text-xs font-bold text-emerald-300 mb-2">
                    Inter-Vessel &amp; ISO Fit ({fitChecks.filter((f) => f.fits).length}/{fitChecks.length} PASS)
                  </h3>
                  <div className="rounded-xl border border-slate-800 divide-y divide-slate-800/80 max-h-60 overflow-y-auto scrollbar-thin">
                    {fitChecks.map((f) => (
                      <div key={f.name} className="px-3 py-1.5 bg-slate-950/50 flex items-center justify-between gap-2 text-[10.5px]">
                        <span className="text-slate-200 truncate">{f.name}</span>
                        <span className={`mono font-bold shrink-0 ${f.fits ? 'text-emerald-400' : 'text-rose-400'}`}>
                          {f.utilizationPct}%
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}

          {tab === 'economics' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-bold text-amber-300">
                  v1 (Monolithic 3DCP + Subsea Vault) vs. v2 (Coastal Giga-Yard Precast + COTS) — {VESSEL_SPECS[econTarget].shortName}
                </h3>
                <span className="text-[10px] text-slate-400">
                  Chemistry: {chem.shortName} · Standardized 0.10 m³ ec³ Bricks: {econV2.brickCount.toLocaleString()} / hull
                  {econV2.commonHullSavingsPct > 0 ? ` · Common-Hull Savings: -${econV2.commonHullSavingsPct}%` : ''}
                </span>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-800">
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead className="bg-slate-900 text-slate-300">
                    <tr>
                      <th className="py-2 px-3">Manufacturing KPI</th>
                      <th className="py-2 px-3">v1 Subsea 3DCP (Baseline)</th>
                      <th className="py-2 px-3 text-amber-300">v2 Coastal Giga-Yard</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80 bg-slate-950/50 mono">
                    <tr>
                      <td className="py-1.5 px-3 font-sans text-slate-300">Primary Process</td>
                      <td className="py-1.5 px-3 font-sans text-slate-400">{econV1.methodLabel}</td>
                      <td className="py-1.5 px-3 font-sans text-emerald-300">{econV2.methodLabel}</td>
                    </tr>
                    <tr>
                      <td className="py-1.5 px-3 font-sans text-slate-300">Factory CapEx (est.)</td>
                      <td className="py-1.5 px-3 text-rose-300">${econV1.factoryCapexMinUsdM}M–${econV1.factoryCapexMaxUsdM}M</td>
                      <td className="py-1.5 px-3 text-emerald-300 font-bold">${econV2.factoryCapexMinUsdM}M–${econV2.factoryCapexMaxUsdM}M</td>
                    </tr>
                    <tr>
                      <td className="py-1.5 px-3 font-sans text-slate-300">Estimated Unit Cost</td>
                      <td className="py-1.5 px-3 text-rose-300">{fmtUsd(econV1.estimatedUnitCostUsd)}</td>
                      <td className="py-1.5 px-3 text-emerald-300 font-bold">{fmtUsd(econV2.estimatedUnitCostUsd)}</td>
                    </tr>
                    <tr>
                      <td className="py-1.5 px-3 font-sans text-slate-300">Raw Commodity Baseline</td>
                      <td className="py-1.5 px-3 text-slate-300">{fmtUsd(econV1.rawCommodityCostUsd)}</td>
                      <td className="py-1.5 px-3 text-slate-300">{fmtUsd(econV2.rawCommodityCostUsd)}</td>
                    </tr>
                    <tr>
                      <td className="py-1.5 px-3 font-sans text-slate-300">Idiot Index (Unit ÷ Raw)</td>
                      <td className="py-1.5 px-3 text-rose-300">{econV1.idiotIndex}×</td>
                      <td className="py-1.5 px-3 text-emerald-300 font-bold">{econV2.idiotIndex}×</td>
                    </tr>
                    <tr>
                      <td className="py-1.5 px-3 font-sans text-slate-300">Concrete + Reinforcement</td>
                      <td className="py-1.5 px-3">{fmtUsd(econV1.concreteMixCostUsd + econV1.reinforcementCostUsd)}</td>
                      <td className="py-1.5 px-3 text-emerald-300">{fmtUsd(econV2.concreteMixCostUsd + econV2.reinforcementCostUsd)}</td>
                    </tr>
                    <tr>
                      <td className="py-1.5 px-3 font-sans text-slate-300">Structural Battery + LFP</td>
                      <td className="py-1.5 px-3">{fmtUsd(econV1.structuralBatteryPremiumUsd)}</td>
                      <td className="py-1.5 px-3 text-cyan-300">
                        {fmtUsd(econV2.structuralBatteryPremiumUsd)} + {fmtUsd(econV2.lfpPackCostUsd)} LFP
                      </td>
                    </tr>
                    <tr>
                      <td className="py-1.5 px-3 font-sans text-slate-300">Propulsion + Engines</td>
                      <td className="py-1.5 px-3">{fmtUsd(econV1.propulsionAndEnginesCostUsd)}</td>
                      <td className="py-1.5 px-3 text-emerald-300">{fmtUsd(econV2.propulsionAndEnginesCostUsd)}</td>
                    </tr>
                    <tr>
                      <td className="py-1.5 px-3 font-sans text-slate-300">Cure Time</td>
                      <td className="py-1.5 px-3">{econV1.cureHours} hr (14 d ambient)</td>
                      <td className="py-1.5 px-3 text-amber-300 font-bold">{econV2.cureHours} hr (≤65 °C DEF-safe steam)</td>
                    </tr>
                    <tr>
                      <td className="py-1.5 px-3 font-sans text-slate-300">Takt / Annual Output (per line)</td>
                      <td className="py-1.5 px-3">{econV1.taktDaysPerUnit} d · {econV1.annualUnitsPerLine}/yr</td>
                      <td className="py-1.5 px-3 text-emerald-300 font-bold">{econV2.taktDaysPerUnit} d · {econV2.annualUnitsPerLine}/yr</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Hydrostatic Vault Load Audit */}
              <div className="p-3.5 rounded-xl bg-sky-950/30 border border-sky-500/35">
                <h4 className="text-xs font-bold text-sky-300 mb-2">
                  Hydrostatic Structural Load &amp; Dewatering Audit (v1 Subsea Vault vs. v2 Stepped Lock)
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mono text-[10.5px]">
                  <div className="p-2 rounded-lg bg-slate-900/90 border border-slate-800">
                    <div className="text-slate-400 text-[9.5px]">v1 Flat Roof Load (-{vaultLoads.v1RoofDepthM}m)</div>
                    <div className="text-rose-300 font-bold">{vaultLoads.v1RoofDownwardLoadTonnes.toLocaleString()} t</div>
                    <div className="text-emerald-400 text-[9.5px]">v2 Open-Top: 0 t</div>
                  </div>
                  <div className="p-2 rounded-lg bg-slate-900/90 border border-slate-800">
                    <div className="text-slate-400 text-[9.5px]">v1 Gate Horizontal Load</div>
                    <div className="text-rose-300 font-bold">{vaultLoads.v1GateHorizontalLoadTonnes.toLocaleString()} t</div>
                    <div className="text-slate-400 text-[9.5px]">28 × 22.8 m @ 2.2 bar avg</div>
                  </div>
                  <div className="p-2 rounded-lg bg-slate-900/90 border border-slate-800">
                    <div className="text-slate-400 text-[9.5px]">v1 Net Dry Uplift</div>
                    <div className="text-rose-300 font-bold">{vaultLoads.v1NetDryUpliftTonnes.toLocaleString()} t</div>
                    <div className="text-slate-400 text-[9.5px]">{vaultLoads.v1TensionPerPierTonnes.toLocaleString()} t/pier tension</div>
                  </div>
                  <div className="p-2 rounded-lg bg-slate-900/90 border border-slate-800">
                    <div className="text-slate-400 text-[9.5px]">Drain Time (w/ Turtle)</div>
                    <div className="text-rose-300 font-bold">v1: {vaultLoads.v1DrainTimeWithTurtleMin} min</div>
                    <div className="text-emerald-300 font-bold">v2: ~{vaultLoads.v2DrainTimeMin} min ({vaultLoads.v2PumpCount}× PL 7101)</div>
                  </div>
                </div>
              </div>
              <p className="text-[10px] text-slate-400">
                * Planning estimates anchored to published 2025–2026 benchmarks (e.g., BNEF 2026 LFP pack avg $88/kWh; LC³ concrete ~$145/m³), not binding vendor quotes.
              </p>
            </>
          )}

          {tab === 'hydro' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-slate-900/80 border border-slate-800">
                <div>
                  <h3 className="text-xs font-bold text-cyan-300">
                    ITTC-1957 Hydrodynamic, Aero &amp; Hybrid Range — {VESSEL_SPECS[hydroTarget].shortName}
                  </h3>
                  <p className="text-[10.5px] text-slate-400 mt-0.5">
                    {VESSEL_SPECS[hydroTarget].cotsPropulsionSummary}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-4 text-[11px]">
                  <label className="flex items-center gap-2">
                    <span className="text-slate-300">Speed:</span>
                    <input
                      type="range"
                      min={4}
                      max={14}
                      step={1}
                      value={speedKt}
                      onChange={(e) => setSpeedKt(Number(e.target.value))}
                      className="w-24 accent-cyan-400"
                    />
                    <span className="mono text-cyan-300 font-bold w-10">{speedKt} kt</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <span className="text-slate-300">Headwind:</span>
                    <input
                      type="range"
                      min={0}
                      max={30}
                      step={5}
                      value={headwindKt}
                      onChange={(e) => setHeadwindKt(Number(e.target.value))}
                      className="w-24 accent-amber-400"
                    />
                    <span className="mono text-amber-300 font-bold w-10">{headwindKt} kt</span>
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[
                  {
                    title: 'v2 Smooth Precast + Hempel Hempaguard (AHR < 100 µm)',
                    accent: 'border-emerald-500/45 bg-emerald-950/15',
                    data: hydroSmooth,
                  },
                  {
                    title: `v1 Raw Unground 3DCP Ridges (+${roughPenaltyPct}% shaft power!)`,
                    accent: 'border-rose-500/40 bg-rose-950/15',
                    data: hydroRough,
                  },
                ].map((card) => (
                  <div key={card.title} className={`p-3.5 rounded-xl border ${card.accent} flex flex-col gap-2`}>
                    <div className="text-xs font-bold text-white">{card.title}</div>
                    <div className="grid grid-cols-2 gap-2 mono text-[11px]">
                      <div className="p-2 rounded bg-slate-900/80">
                        <div className="text-[9.5px] text-slate-400">Hydro / Aero Drag</div>
                        <div className="text-sky-300 font-bold">
                          {card.data.rHydroKn} kN / {card.data.rAeroKn} kN
                        </div>
                      </div>
                      <div className="p-2 rounded bg-slate-900/80">
                        <div className="text-[9.5px] text-slate-400">Shaft Power (Headwind +{card.data.headwindPowerPenaltyKw} kW)</div>
                        <div className="text-amber-300 font-bold">{card.data.pShaftKw} kW</div>
                      </div>
                      <div className="p-2 rounded bg-slate-900/80">
                        <div className="text-[9.5px] text-slate-400">Fuel Burn (215 g/kWh)</div>
                        <div className="text-slate-100 font-bold">
                          {card.data.fuelBurnLhr > 0 ? `${card.data.fuelBurnLhr} L/hr` : 'All-Electric'}
                        </div>
                      </div>
                      <div className="p-2 rounded bg-slate-900/80">
                        <div className="text-[9.5px] text-slate-400">Hybrid / Electric Range</div>
                        <div className="text-emerald-300 font-bold">
                          {card.data.hybridFuelRangeNm > 0
                            ? `${card.data.hybridFuelRangeNm.toLocaleString()} nm / ${card.data.electricCombinedRangeNm} nm`
                            : `${card.data.electricCombinedRangeNm} nm (${card.data.structuralOnlyRangeNm} struct)`}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <p className="text-[10.5px] text-slate-300 bg-slate-900/70 border border-slate-800 rounded-lg px-3 py-2">
                <strong>Docking &amp; Fuel Synergy:</strong> Casting segmental rings in smooth steel molds eliminates unground 3DCP filament drag ({roughPenaltyPct}% penalty at {speedKt} kt). Structural {chem.shortName} absorbs rapid thruster &amp; wave transients so COTS Cummins gensets stay locked at 75–85% optimal BSFC (210–220 g/kWh) with zero idle wet-stacking. SWATH twin-sponson damping + Turtle’s flow-through tunnel lets Mothers dock bow-first or stern-first in calm sheltered water.
              </p>
            </>
          )}

          {tab === 'cots' && (
            <>
              <div>
                <h3 className="text-xs font-bold text-amber-300 mb-2">
                  Verified COTS Hardware Catalog (v2 Giga-Yard &amp; Fleet)
                </h3>
                <div className="overflow-x-auto rounded-xl border border-slate-800">
                  <table className="w-full text-left border-collapse text-[10.5px]">
                    <thead className="bg-slate-900 text-slate-300">
                      <tr>
                        <th className="py-1.5 px-2.5">Subsystem / COTS Model</th>
                        <th className="py-1.5 px-2.5">Key Specs &amp; Allocation</th>
                        <th className="py-1.5 px-2.5">Replaces (v1)</th>
                        <th className="py-1.5 px-2.5">Est. Unit</th>
                        <th className="py-1.5 px-2.5">Tag</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80 bg-slate-950/50">
                      {COTS_HARDWARE_CATALOG.map((item) => (
                        <tr key={item.id}>
                          <td className="py-1.5 px-2.5">
                            <div className="font-bold text-white">{item.model}</div>
                            <div className="text-[9.5px] text-slate-400">{item.subsystem} · {item.vendor}</div>
                          </td>
                          <td className="py-1.5 px-2.5 text-slate-300">
                            <div>{item.keySpecs}</div>
                            <div className="text-[9.5px] text-cyan-300">{item.appliesTo}</div>
                          </td>
                          <td className="py-1.5 px-2.5 text-slate-400">{item.replacesV1}</td>
                          <td className="py-1.5 px-2.5 mono text-amber-300 font-semibold">
                            {item.id === 'lfp_pack_2026'
                              ? `$${item.approxUnitCostUsd}/kWh`
                              : item.id === 'hempel_hempaguard'
                              ? `$${item.approxUnitCostUsd}/m²`
                              : `$${item.approxUnitCostUsd.toLocaleString()}`}
                          </td>
                          <td className="py-1.5 px-2.5">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[9px] font-bold mono ${
                                item.confidence === 'COTS_VERIFIED'
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : 'bg-amber-500/20 text-amber-300'
                              }`}
                            >
                              {item.confidence === 'COTS_VERIFIED' ? 'COTS' : 'EST'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-bold text-indigo-300 mb-2">
                  Peer-Reviewed Research &amp; Engineering Citations
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {LITERATURE_CITATIONS.map((cit) => (
                    <div key={cit.id} className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 flex flex-col gap-1">
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-bold text-white text-[11px]">{cit.shortLabel}</span>
                        {cit.url && (
                          <a
                            href={cit.url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-sky-400 hover:text-sky-300 flex items-center gap-0.5 text-[9.5px] mono shrink-0"
                          >
                            <span>{cit.doi ?? 'Link'}</span>
                            <ExternalLink className="w-2.5 h-2.5" />
                          </a>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-300 italic">{cit.title}</div>
                      <div className="text-[9.5px] text-emerald-300">{cit.keyMetric}</div>
                      <div className="text-[9.5px] text-slate-400">{cit.manufacturingRole}</div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
