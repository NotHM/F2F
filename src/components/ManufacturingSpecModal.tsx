import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Box,
  CheckCircle2,
  Download,
  ExternalLink,
  Image as ImageIcon,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  X,
  ZoomIn,
} from 'lucide-react';
import { runGeometryCollisionAudit } from '../cad/antiCollision';
import { computeManufacturingBom, computeMassBalanceCheck, runFleetFitChecks } from '../cad/fitCheck';
import { COTS_HARDWARE_CATALOG, LITERATURE_CITATIONS } from '../cad/manufacturingCatalog';
import {
  computeHydroAeroPerformance,
  computeManufacturingEconomics,
  computeVaultStructuralLoads,
} from '../cad/manufacturingModel';
import {
  getActiveVesselScadDownload,
  SCAD_BUILD_PACK_DOWNLOADS,
  SCAD_DATA_URLS,
  SCAD_MANUAL_SHEETS,
  SCAD_RENDER_GALLERY,
  scadAssetUrl,
} from '../cad/scadCatalog';
import { BATTERY_CHEMISTRIES, ISO_CONTAINERS, VESSEL_SPECS } from '../cad/specs';
import type {
  BatteryChemistryId,
  CodesignAuditReport,
  ErcReportData,
  ManufacturingMode,
  PartsManifestData,
  ScadInspectAssetId,
  VesselId,
} from '../cad/types';

interface ManufacturingSpecModalProps {
  open: boolean;
  activeVessel: VesselId;
  manufacturingMode: ManufacturingMode;
  batteryChemistry: BatteryChemistryId;
  onChangeManufacturingMode: (mode: ManufacturingMode) => void;
  onInspectScadAsset?: (assetId: ScadInspectAssetId) => void;
  onClose: () => void;
}

type ModalTab = 'overview' | 'economics' | 'hydro' | 'cots' | 'scad_codesign';

const fmtUsd = (n: number) =>
  n >= 1_000_000 ? `$${(n / 1_000_000).toFixed(2)}M` : `$${Math.round(n / 1000).toLocaleString()}k`;

interface ScadLightboxItem {
  title: string;
  subtitle: string;
  url: string;
  assetId?: ScadInspectAssetId;
}

const RenderThumbCard: React.FC<{
  title: string;
  subtitle: string;
  url: string;
  aspectClass?: string;
  assetId?: ScadInspectAssetId;
  onOpenLightbox: (item: ScadLightboxItem) => void;
  onInspectAsset?: (assetId: ScadInspectAssetId) => void;
}> = ({ title, subtitle, url, aspectClass = 'aspect-[4/3]', assetId, onOpenLightbox, onInspectAsset }) => {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [url]);

  return (
    <div className="rounded-xl bg-slate-900/85 border border-slate-800 overflow-hidden flex flex-col">
      <button
        type="button"
        onClick={() => !imgError && onOpenLightbox({ title, subtitle, url, assetId })}
        className={`relative w-full ${aspectClass} bg-slate-950 flex items-center justify-center overflow-hidden group text-left`}
      >
        {!imgError ? (
          <>
            <img
              src={url}
              alt={title}
              loading="lazy"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover group-hover:scale-[1.02] transition duration-200"
            />
            <span className="absolute top-2 right-2 p-1 rounded-md bg-slate-950/75 text-sky-300 opacity-80 group-hover:opacity-100 transition">
              <ZoomIn className="w-3.5 h-3.5" />
            </span>
          </>
        ) : (
          <div className="flex flex-col items-center justify-center gap-1.5 p-3 text-center text-slate-500">
            <ImageIcon className="w-5 h-5 text-slate-600" />
            <span className="text-[10px]">Render pending OpenSCAD build</span>
          </div>
        )}
      </button>
      <div className="p-2.5 flex flex-col gap-1 flex-1 justify-between">
        <div>
          <div className="font-bold text-slate-100 text-[10.5px] leading-snug">{title}</div>
          <div className="text-[9.5px] text-slate-400 leading-snug mt-0.5">{subtitle}</div>
        </div>
        <div className="flex items-center justify-between gap-1.5 pt-1.5 border-t border-slate-800/80 mt-1">
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className="text-[9.5px] text-sky-400 hover:text-sky-300 flex items-center gap-1 font-medium"
          >
            <span>Open PNG</span>
            <ExternalLink className="w-2.5 h-2.5" />
          </a>
          {assetId && onInspectAsset && (
            <button
              type="button"
              onClick={() => onInspectAsset(assetId)}
              className="px-1.5 py-0.5 rounded bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-300 border border-emerald-500/40 text-[9px] font-semibold flex items-center gap-1 transition"
            >
              <Box className="w-2.5 h-2.5" />
              <span>3D STL</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export const ManufacturingSpecModal: React.FC<ManufacturingSpecModalProps> = ({
  open,
  activeVessel,
  manufacturingMode,
  batteryChemistry,
  onChangeManufacturingMode,
  onInspectScadAsset,
  onClose,
}) => {
  const [tab, setTab] = useState<ModalTab>('overview');
  const [speedKt, setSpeedKt] = useState(12);
  const [headwindKt, setHeadwindKt] = useState(0);

  // Lazy-fetched OpenSCAD Co-Design & Hardware Verification JSON states
  const [scadFetched, setScadFetched] = useState(false);
  const [scadLoading, setScadLoading] = useState(false);
  const [codesignAudit, setCodesignAudit] = useState<CodesignAuditReport | null>(null);
  const [partsManifest, setPartsManifest] = useState<PartsManifestData | null>(null);
  const [ercReport, setErcReport] = useState<ErcReportData | null>(null);
  const [lightboxItem, setLightboxItem] = useState<ScadLightboxItem | null>(null);

  const loadScadCodesignData = useCallback(async () => {
    setScadLoading(true);
    const fetchJson = async <T,>(url: string): Promise<T | null> => {
      try {
        const res = await fetch(url);
        if (!res.ok) return null;
        return (await res.json()) as T;
      } catch {
        return null;
      }
    };

    const [auditRes, manifestRes, ercRes] = await Promise.all([
      fetchJson<CodesignAuditReport>(SCAD_DATA_URLS.codesignAudit),
      fetchJson<PartsManifestData>(SCAD_DATA_URLS.partsManifest),
      fetchJson<ErcReportData>(SCAD_DATA_URLS.ercReport),
    ]);
    setCodesignAudit(auditRes);
    setPartsManifest(manifestRes);
    setErcReport(ercRes);
    setScadFetched(true);
    setScadLoading(false);
  }, []);

  useEffect(() => {
    if (open && tab === 'scad_codesign' && !scadFetched && !scadLoading) {
      void loadScadCodesignData();
    }
  }, [open, tab, scadFetched, scadLoading, loadScadCodesignData]);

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
    { id: 'scad_codesign', label: 'SCAD & Co-Design' },
  ];

  const activeVesselDownload = getActiveVesselScadDownload(activeVessel);
  const allDownloads = [activeVesselDownload, ...SCAD_BUILD_PACK_DOWNLOADS];
  const physicallyVerified =
    codesignAudit?.physically_verified ??
    ercReport?.physically_verified ??
    partsManifest?.verification_status.physically_verified ??
    false;
  const digitalGatesPassed =
    (codesignAudit ? codesignAudit.all_gates_passed : true) && (ercReport ? ercReport.erc_passed : true);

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

          {tab === 'scad_codesign' && (
            <>
              {/* (a) Honest Verification Banner — CSG + ERC Digital vs Physical Pending Print */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <div
                  className={`p-3 rounded-xl border flex flex-col gap-1.5 ${
                    codesignAudit && digitalGatesPassed
                      ? 'bg-emerald-950/25 border-emerald-500/45'
                      : 'bg-sky-950/25 border-sky-500/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 font-bold text-emerald-300 text-xs">
                      <ShieldCheck className="w-4 h-4 shrink-0" />
                      <span>Digital CSG + Electrical ERC Verification</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void loadScadCodesignData()}
                      disabled={scadLoading}
                      className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-[9.5px] font-semibold flex items-center gap-1 transition"
                    >
                      <RefreshCw className={`w-2.5 h-2.5 ${scadLoading ? 'animate-spin' : ''}`} />
                      <span>{scadLoading ? 'Loading…' : 'Reload'}</span>
                    </button>
                  </div>
                  <div className="text-[10.5px] text-slate-200 leading-relaxed">
                    {codesignAudit ? (
                      <>
                        Tier:{' '}
                        <code className="mono text-emerald-300 font-semibold">
                          {codesignAudit.verification_tier}
                        </code>{' '}
                        · All Hard Stop-Gates:{' '}
                        <strong className={codesignAudit.all_gates_passed ? 'text-emerald-300' : 'text-rose-300'}>
                          {codesignAudit.all_gates_passed ? 'PASS' : 'FAIL'}
                        </strong>
                        .
                      </>
                    ) : (
                      <>
                        Manifold3D/Trimesh audit JSON (
                        <code className="mono text-sky-300">scad/codesign_audit.json</code>) not loaded yet — run{' '}
                        <code className="mono text-sky-300">scad/build.sh</code> +{' '}
                        <code className="mono text-sky-300">verify_scad_codesign.py</code>.
                      </>
                    )}
                    {ercReport && (
                      <div className="mt-1 text-[10px] text-cyan-200">
                        ERC: <code className="mono">{ercReport.verification_tier}</code> ({ercReport.checks_run} rules ·{' '}
                        <strong>{ercReport.violation_count} violations</strong> ·{' '}
                        {ercReport.erc_passed ? 'PASS' : 'FAIL'}).
                      </div>
                    )}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-amber-950/25 border border-amber-500/45 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 font-bold text-amber-300 text-xs">
                      <ShieldAlert className="w-4 h-4 shrink-0" />
                      <span>Physical Hardware Status (Rule 7 Honesty Gate)</span>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[9.5px] font-bold mono ${
                        physicallyVerified
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-amber-500/25 text-amber-200 border border-amber-400/50'
                      }`}
                    >
                      {physicallyVerified ? 'PHYSICALLY VERIFIED' : 'PENDING PRINT'}
                    </span>
                  </div>
                  <p className="text-[10.5px] text-amber-100/90 leading-relaxed">
                    <strong>Physically Verified: {physicallyVerified ? 'TRUE' : 'FALSE (Pending Print)'}</strong> —
                    Manifold3D CSG, Trimesh printability, and Ngspice ERC prove digital geometry &amp; electrical
                    margins only. Physical sign-off requires printing <code className="mono">test_coupon.stl</code> and
                    passing Gates 0a–0f in <code className="mono">PRINT_AND_BUILD_README.txt</code>.
                  </p>
                </div>
              </div>

              {/* (b) Hard Stop-Gate Scorecard Table */}
              <div className="flex flex-col gap-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-emerald-300">
                    Hard Stop-Gate Scorecard (Manifold3D / Trimesh CSG + Ngspice ERC + Controller Dry-Run)
                  </h3>
                  {codesignAudit && (
                    <span className="mono text-[10px] text-slate-400">
                      Web Pack: {codesignAudit.summary.total_web_assets_mb.toFixed(2)} MB (&lt; 15 MB)
                    </span>
                  )}
                </div>

                {/* Summary KPI Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 mono text-[10.5px]">
                  <div className="p-2 rounded-lg bg-slate-900/90 border border-slate-800">
                    <div className="text-[9.5px] text-slate-400">Printable STLs</div>
                    <div className="font-bold text-emerald-300 mt-0.5">
                      {codesignAudit
                        ? `${codesignAudit.summary.printable_parts_passed}/${codesignAudit.summary.printable_parts_total} PASS`
                        : 'Pending'}
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-slate-900/90 border border-slate-800">
                    <div className="text-[9.5px] text-slate-400">Ligaments ≥2.0mm</div>
                    <div className="font-bold text-emerald-300 mt-0.5">
                      {codesignAudit
                        ? `${codesignAudit.summary.ligament_checks_passed}/${codesignAudit.summary.ligament_checks_total} PASS`
                        : 'Pending'}
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-slate-900/90 border border-slate-800">
                    <div className="text-[9.5px] text-slate-400">Ø8×55mm Driver</div>
                    <div className="font-bold text-emerald-300 mt-0.5">
                      {codesignAudit
                        ? `${codesignAudit.summary.driver_sweeps_passed}/${codesignAudit.summary.driver_sweeps_total} (0.0mm³)`
                        : 'Pending'}
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-slate-900/90 border border-slate-800">
                    <div className="text-[9.5px] text-slate-400">ROM Sweeps</div>
                    <div className="font-bold text-emerald-300 mt-0.5">
                      {codesignAudit
                        ? `${codesignAudit.summary.rom_sweeps_passed}/${codesignAudit.summary.rom_sweeps_total} (0.0mm³)`
                        : 'Pending'}
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-slate-900/90 border border-slate-800">
                    <div className="text-[9.5px] text-slate-400">Ngspice ERC</div>
                    <div
                      className={`font-bold mt-0.5 ${
                        (ercReport?.erc_passed ?? codesignAudit?.summary.erc_passed)
                          ? 'text-emerald-300'
                          : 'text-amber-300'
                      }`}
                    >
                      {ercReport
                        ? `${ercReport.violation_count} viol (${ercReport.checks_run}/${ercReport.checks_run})`
                        : codesignAudit?.summary.erc_passed
                        ? '0 viol (PASS)'
                        : 'Pending'}
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-slate-900/90 border border-slate-800">
                    <div className="text-[9.5px] text-slate-400">Controller --dry-run</div>
                    <div
                      className={`font-bold mt-0.5 ${
                        codesignAudit?.summary.controller_dry_run_passed ? 'text-emerald-300' : 'text-amber-300'
                      }`}
                    >
                      {codesignAudit
                        ? codesignAudit.summary.controller_dry_run_passed
                          ? 'PASS (Exit 0)'
                          : 'FAIL'
                        : 'Pending'}
                    </div>
                  </div>
                </div>

                {/* Printable STL Scorecard Table */}
                {codesignAudit && codesignAudit.printable_parts.length > 0 ? (
                  <div className="overflow-x-auto rounded-xl border border-slate-800">
                    <table className="w-full text-left border-collapse text-[10.5px]">
                      <thead className="bg-slate-900 text-slate-300">
                        <tr>
                          <th className="py-1.5 px-2.5">Printable Part</th>
                          <th className="py-1.5 px-2">Tris</th>
                          <th className="py-1.5 px-2">Watertight / Solids</th>
                          <th className="py-1.5 px-2">BBox (≤220mm)</th>
                          <th className="py-1.5 px-2">Bed ≥50mm²</th>
                          <th className="py-1.5 px-2">Overhang ≤3.5%</th>
                          <th className="py-1.5 px-2">Est. PLA</th>
                          <th className="py-1.5 px-2">Gate</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/80 bg-slate-950/50 mono">
                        {codesignAudit.printable_parts.map((part) => (
                          <tr key={part.id}>
                            <td className="py-1.5 px-2.5 font-sans">
                              <div className="font-semibold text-white">{part.id}</div>
                              <div className="text-[9px] text-slate-400 mono">{part.file}</div>
                            </td>
                            <td className="py-1.5 px-2 text-slate-300">{part.triangles.toLocaleString()}</td>
                            <td className="py-1.5 px-2">
                              <span
                                className={
                                  part.watertight && part.n_solids === 1 ? 'text-emerald-300' : 'text-rose-400'
                                }
                              >
                                {part.watertight ? 'WT' : 'OPEN'} · {part.n_solids} solid
                              </span>
                            </td>
                            <td className="py-1.5 px-2">
                              <span className={part.fits_220mm_bed ? 'text-sky-300' : 'text-rose-400'}>
                                {part.bbox_mm.map((v) => Math.round(v)).join('×')} mm
                              </span>
                            </td>
                            <td className="py-1.5 px-2">
                              <span className={part.bed_area_mm2 >= 50 ? 'text-emerald-300' : 'text-rose-400'}>
                                {part.bed_area_mm2.toFixed(0)} mm²
                              </span>
                            </td>
                            <td className="py-1.5 px-2">
                              <span className={part.overhang_pct <= 3.5 ? 'text-emerald-300' : 'text-rose-400'}>
                                {part.overhang_pct.toFixed(2)}%
                              </span>
                            </td>
                            <td className="py-1.5 px-2 text-amber-200">{part.est_mass_g_pla_20pct.toFixed(1)} g</td>
                            <td className="py-1.5 px-2">
                              <span
                                className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                                  part.passed ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'
                                }`}
                              >
                                {part.passed ? 'PASS' : 'FAIL'}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 text-slate-400 text-[10.5px]">
                    Printable STL metrics will populate automatically once <code className="mono text-sky-300">public/scad/codesign_audit.json</code> is generated by <code className="mono text-sky-300">scripts/verify_scad_codesign.py</code>.
                  </div>
                )}

                {/* Ligament, Driver Sweep, ROM Kinematic Sweep & Ngspice ERC Details */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800 flex flex-col gap-2">
                    <div className="text-[11px] font-bold text-cyan-300">
                      Kinematic ROM Sweeps, Ligaments &amp; Ø8×55mm Driver Access
                    </div>
                    {codesignAudit ? (
                      <div className="flex flex-col gap-1.5 text-[10px] mono">
                        {codesignAudit.rom_sweeps.map((rom) => (
                          <div
                            key={rom.id}
                            className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-slate-950/60 border border-slate-800/80"
                          >
                            <span className="text-slate-200 font-sans truncate">
                              ROM: {rom.part} [{rom.angles_deg.join('°, ')}°]
                            </span>
                            <span className={rom.passed ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                              {rom.max_overlap_mm3.toFixed(2)} mm³ {rom.passed ? 'PASS' : 'FAIL'}
                            </span>
                          </div>
                        ))}
                        {codesignAudit.driver_access_sweeps.map((drv) => (
                          <div
                            key={drv.id}
                            className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-slate-950/60 border border-slate-800/80"
                          >
                            <span className="text-slate-200 font-sans truncate">
                              Driver Ø{drv.cylinder_mm}mm: {drv.part}
                            </span>
                            <span className={drv.passed ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                              {drv.overlap_mm3.toFixed(2)} mm³ {drv.passed ? 'PASS' : 'FAIL'}
                            </span>
                          </div>
                        ))}
                        {codesignAudit.ligament_checks.map((lig) => (
                          <div
                            key={lig.id}
                            className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-slate-950/60 border border-slate-800/80"
                          >
                            <span className="text-slate-200 font-sans truncate">
                              Ligament ≥2.0mm: {lig.part} (Ø{lig.hole_d_mm}mm)
                            </span>
                            <span className={lig.passed ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                              {lig.samples_inside}/{lig.samples_total} {lig.passed ? 'PASS' : 'FAIL'}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-[10px] text-slate-400">
                        Awaiting <code className="mono">codesign_audit.json</code> sweep telemetry.
                      </div>
                    )}
                  </div>

                  <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800 flex flex-col gap-2">
                    <div className="text-[11px] font-bold text-amber-300">
                      Ngspice 15ms Stall Droop &amp; Electrical Rules ({ercReport?.verification_tier ?? 'ERC'})
                    </div>
                    {ercReport?.analytical_transient_droop ? (
                      <div className="flex flex-col gap-1.5 text-[10px]">
                        {ercReport.analytical_transient_droop.servo_rail_cases.map((c) => (
                          <div
                            key={c.case_id}
                            className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-slate-950/60 border border-slate-800/80"
                          >
                            <span className="text-slate-200 truncate">{c.cable_label}</span>
                            <span
                              className={`mono font-bold shrink-0 ${
                                c.servo_brownout ? 'text-rose-400' : 'text-emerald-400'
                              }`}
                            >
                              V5={c.v5_min_v.toFixed(2)}V · 3V3={c.v3v3_min_v.toFixed(2)}V
                            </span>
                          </div>
                        ))}
                        <p className="text-[9.5px] text-slate-400 leading-snug pt-0.5">
                          {ercReport.analytical_transient_droop.engineering_conclusion}
                        </p>
                      </div>
                    ) : (
                      <div className="text-[10px] text-slate-400">
                        Awaiting <code className="mono">erc_report.json</code> transient droop telemetry.
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* (c) OpenSCAD Verification Render Gallery & 2-Sheet IKEA Manual */}
              <div className="flex flex-col gap-3">
                <div>
                  <h3 className="text-xs font-bold text-sky-300 mb-2">
                    2-Sheet IKEA-Style Visual Assembly Manual (Click to Enlarge)
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {SCAD_MANUAL_SHEETS.map((sheet) => (
                      <RenderThumbCard
                        key={sheet.id}
                        title={sheet.title}
                        subtitle={sheet.subtitle}
                        url={scadAssetUrl(sheet.relPath)}
                        aspectClass="aspect-[3/2]"
                        onOpenLightbox={setLightboxItem}
                      />
                    ))}
                  </div>
                </div>

                <div>
                  <h3 className="text-xs font-bold text-indigo-300 mb-2">
                    OpenSCAD ClearSky Verification Render Gallery (10 Angles · Click to Enlarge or Inspect 3D STL)
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {SCAD_RENDER_GALLERY.map((item) => (
                      <RenderThumbCard
                        key={item.id}
                        title={item.title}
                        subtitle={item.subtitle}
                        url={scadAssetUrl(item.relPath)}
                        assetId={item.assetId}
                        onOpenLightbox={setLightboxItem}
                        onInspectAsset={onInspectScadAsset}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {/* (d) Gate-0 COTS Swap Matrix & <15g Modular Repair Map */}
              {partsManifest ? (
                <div className="flex flex-col gap-3">
                  <div>
                    <h3 className="text-xs font-bold text-amber-300 mb-2">
                      Gate-0 Full-Scale COTS Swap Matrix ({partsManifest.full_scale_fleet_cots.subsystems.length}{' '}
                      Subsystems · ≥2 Drop-In Alternatives Each)
                    </h3>
                    <div className="overflow-x-auto rounded-xl border border-slate-800">
                      <table className="w-full text-left border-collapse text-[10px]">
                        <thead className="bg-slate-900 text-slate-300">
                          <tr>
                            <th className="py-1.5 px-2.5">Subsystem &amp; Primary COTS</th>
                            <th className="py-1.5 px-2.5">Drop-In Alternatives</th>
                            <th className="py-1.5 px-2.5">Modular Swap Adapter</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/80 bg-slate-950/50">
                          {partsManifest.full_scale_fleet_cots.subsystems.map((sub) => (
                            <tr key={sub.id}>
                              <td className="py-1.5 px-2.5 align-top">
                                <div className="font-bold text-white">{sub.primary_part.model}</div>
                                <div className="text-[9px] text-cyan-300">{sub.subsystem}</div>
                                <div className="text-[9px] text-slate-400 mt-0.5">
                                  {sub.electrical_power_contract.power_kw.nominal > 0
                                    ? `${sub.electrical_power_contract.voltage_v.nominal}V · ${sub.electrical_power_contract.power_kw.nominal} kW nom`
                                    : 'Passive Hydrodynamic Coating'}
                                </div>
                              </td>
                              <td className="py-1.5 px-2.5 align-top">
                                <ul className="space-y-1">
                                  {sub.drop_in_alternatives.map((alt) => (
                                    <li key={alt.model} className="text-slate-300">
                                      <strong className="text-emerald-300">{alt.model}</strong> ({alt.vendor})
                                      {alt.torque_or_thrust_tradeoff ? (
                                        <span className="text-slate-400"> — {alt.torque_or_thrust_tradeoff}</span>
                                      ) : null}
                                    </li>
                                  ))}
                                </ul>
                              </td>
                              <td className="py-1.5 px-2.5 align-top text-slate-300">
                                <div>{sub.modular_swap_adapter.mechanical_interface}</div>
                                {sub.modular_swap_adapter.swap_time_estimate_min ? (
                                  <div className="mono text-[9px] text-amber-300 mt-0.5">
                                    Est. Swap: ~{sub.modular_swap_adapter.swap_time_estimate_min} min
                                  </div>
                                ) : null}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* 1:12 Daughter-U Demonstrator Swap Matrix & Safety Rules */}
                  <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800 flex flex-col gap-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-xs font-bold text-cyan-300">
                        1:12 Daughter-U Benchtop Demonstrator Swap Matrix &amp; Guardrails
                      </h4>
                      <span className="mono text-[9.5px] text-amber-300">
                        Budget ${partsManifest.scale_1to12_daughter_u_demonstrator.have_vs_buy.estimated_total_budget_build_usd.join('–$')} · T200 $
                        {partsManifest.scale_1to12_daughter_u_demonstrator.have_vs_buy.estimated_total_t200_build_usd.join('–$')}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[10px]">
                      <div className="p-2 rounded-lg bg-slate-950/70 border border-slate-800">
                        <div className="font-bold text-white">
                          MCU: {partsManifest.scale_1to12_daughter_u_demonstrator.components.mcu.primary.model}
                        </div>
                        <div className="text-slate-400 mt-0.5">
                          Drop-ins:{' '}
                          {partsManifest.scale_1to12_daughter_u_demonstrator.components.mcu.drop_in_alternatives
                            .map((a) => a.model)
                            .join(' · ')}
                        </div>
                      </div>
                      <div className="p-2 rounded-lg bg-slate-950/70 border border-slate-800">
                        <div className="font-bold text-white flex items-center justify-between gap-1">
                          <span>PWM: {partsManifest.scale_1to12_daughter_u_demonstrator.components.pwm_expander.primary.model}</span>
                          <span className="px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 mono text-[8.5px]">
                            VCC → 3.3V ONLY
                          </span>
                        </div>
                        <div className="text-slate-400 mt-0.5">
                          Drop-ins:{' '}
                          {partsManifest.scale_1to12_daughter_u_demonstrator.components.pwm_expander.drop_in_alternatives
                            .map((a) => a.model)
                            .join(' · ')}
                        </div>
                      </div>
                      <div className="p-2 rounded-lg bg-slate-950/70 border border-slate-800">
                        <div className="font-bold text-white">
                          4× Servos: {partsManifest.scale_1to12_daughter_u_demonstrator.components.bay_and_dive_plane_actuators.primary.model}
                        </div>
                        <div className="text-slate-400 mt-0.5">
                          Drop-ins:{' '}
                          {partsManifest.scale_1to12_daughter_u_demonstrator.components.bay_and_dive_plane_actuators.drop_in_alternatives
                            .map((a) => a.model)
                            .join(' · ')}
                        </div>
                        {partsManifest.scale_1to12_daughter_u_demonstrator.components.bay_and_dive_plane_actuators.incompatible_lookalikes.map(
                          (bad) => (
                            <div
                              key={bad.model}
                              className="mt-1 px-1.5 py-1 rounded bg-rose-500/15 border border-rose-500/40 text-rose-200 flex items-start gap-1 text-[9px]"
                            >
                              <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5 text-rose-400" />
                              <span>
                                <strong>{bad.status}:</strong> {bad.model}
                              </span>
                            </div>
                          )
                        )}
                      </div>
                      <div className="p-2 rounded-lg bg-slate-950/70 border border-slate-800">
                        <div className="font-bold text-white">
                          Thruster: {partsManifest.scale_1to12_daughter_u_demonstrator.components.main_thruster.primary.model}
                        </div>
                        <div className="text-slate-400 mt-0.5">
                          Drop-ins:{' '}
                          {partsManifest.scale_1to12_daughter_u_demonstrator.components.main_thruster.drop_in_alternatives
                            .map((a) => a.model)
                            .join(' · ')}
                        </div>
                        <div className="text-[9px] text-emerald-300 mt-1">
                          {partsManifest.scale_1to12_daughter_u_demonstrator.have_vs_buy.fastener_simplicity_rule}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* <15g Modular Repair Map */}
                  <div>
                    <h3 className="text-xs font-bold text-emerald-300 mb-2">
                      &lt;15g Modular Repair &amp; Swap Map (
                      {partsManifest.scale_1to12_daughter_u_demonstrator.modular_repair_map.length} Parts · MCU Trays
                      &lt;8g · Thruster Swap Pods &lt;11g)
                    </h3>
                    <div className="overflow-x-auto rounded-xl border border-slate-800">
                      <table className="w-full text-left border-collapse text-[10px]">
                        <thead className="bg-slate-900 text-slate-300">
                          <tr>
                            <th className="py-1.5 px-2.5">Part ID / Engraved</th>
                            <th className="py-1.5 px-2">Mass</th>
                            <th className="py-1.5 px-2">Print Time</th>
                            <th className="py-1.5 px-2">Color</th>
                            <th className="py-1.5 px-2.5">Swap Target</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/80 bg-slate-950/50">
                          {partsManifest.scale_1to12_daughter_u_demonstrator.modular_repair_map.map((p) => (
                            <tr key={p.part_id}>
                              <td className="py-1.5 px-2.5">
                                <span className="font-semibold text-white">{p.part_id}</span>{' '}
                                <span className="mono text-[9px] px-1 py-0.5 rounded bg-slate-800 text-sky-300">
                                  {p.engraved_id}
                                </span>
                              </td>
                              <td className="py-1.5 px-2 mono font-bold text-emerald-300">{p.mass_g.toFixed(1)} g</td>
                              <td className="py-1.5 px-2 mono text-slate-300">{p.print_time_min} min</td>
                              <td className="py-1.5 px-2">
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[9px] font-semibold ${
                                    p.color === 'orange'
                                      ? 'bg-orange-500/20 text-orange-300'
                                      : 'bg-slate-700 text-slate-200'
                                  }`}
                                >
                                  {p.color}
                                </span>
                              </td>
                              <td className="py-1.5 px-2.5 text-slate-300">{p.swap_target}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 text-slate-400 text-[10.5px]">
                  COTS Swap Matrix &amp; &lt;15g Modular Repair Map load from{' '}
                  <code className="mono text-sky-300">public/scad/parts_manifest.json</code> once synced by{' '}
                  <code className="mono text-sky-300">scad/build.sh</code>.
                </div>
              )}

              {/* (e) One-Click Build Pack Downloads */}
              <div>
                <h3 className="text-xs font-bold text-sky-300 mb-2">
                  One-Click OpenSCAD &amp; Gate-0 Build Pack Downloads
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {allDownloads.map((dl) => (
                    <a
                      key={dl.id}
                      href={scadAssetUrl(dl.relPath)}
                      download={dl.filename}
                      className="p-2.5 rounded-xl bg-slate-900/85 hover:bg-slate-800/90 border border-slate-800 hover:border-sky-500/50 flex items-start justify-between gap-2 transition group"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-white text-[10.5px] group-hover:text-sky-200">
                            {dl.label}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 mono text-[8.5px] font-bold">
                            {dl.badge}
                          </span>
                        </div>
                        <div className="text-[9.5px] text-slate-400 mt-0.5 leading-snug">{dl.description}</div>
                      </div>
                      <Download className="w-3.5 h-3.5 text-sky-400 shrink-0 mt-0.5" />
                    </a>
                  ))}
                </div>
                {codesignAudit && (
                  <div className="mt-2 flex items-center gap-1.5 text-[9.5px] text-emerald-300">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      All files served relative to{' '}
                      <code className="mono">{scadAssetUrl('')}</code> for both local dev and GitHub Pages.
                    </span>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Click-to-Enlarge Render & IKEA Manual Lightbox */}
      {lightboxItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightboxItem.title}
          onClick={() => setLightboxItem(null)}
          className="fixed inset-0 z-50 bg-slate-950/90 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="cad-panel rounded-2xl max-w-6xl w-full max-h-[92vh] flex flex-col overflow-hidden"
          >
            <div className="px-4 py-2.5 border-b border-slate-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-bold text-white truncate">{lightboxItem.title}</div>
                <div className="text-[10px] text-slate-400 truncate">{lightboxItem.subtitle}</div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {lightboxItem.assetId && onInspectScadAsset && (
                  <button
                    type="button"
                    onClick={() => {
                      const id = lightboxItem.assetId!;
                      setLightboxItem(null);
                      onInspectScadAsset(id);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[10.5px] font-bold flex items-center gap-1 transition"
                  >
                    <Box className="w-3 h-3" />
                    <span>Inspect 3D STL</span>
                  </button>
                )}
                <a
                  href={lightboxItem.url}
                  target="_blank"
                  rel="noreferrer"
                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 text-[10.5px] font-semibold flex items-center gap-1 transition"
                >
                  <span>Full Tab</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
                <button
                  type="button"
                  onClick={() => setLightboxItem(null)}
                  aria-label="Close enlarged render"
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-3 bg-slate-950 overflow-auto flex items-center justify-center">
              <img
                src={lightboxItem.url}
                alt={lightboxItem.title}
                className="max-h-[78vh] w-auto object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
