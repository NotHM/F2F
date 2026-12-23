import React from 'react';
import { Box, ChevronDown, ChevronUp, Pause, Play, RotateCcw, Ruler } from 'lucide-react';
import type { IsoContainerMode, SimPhase, VesselCadSpec } from '../cad/types';

interface BottomControlDockProps {
  spec: VesselCadSpec;
  phase: SimPhase;
  collapsed: boolean;
  cutawayNorm: number;
  xrayMode: boolean;
  wireframeMode: boolean;
  showDimensions: boolean;
  showVectors: boolean;
  isoOverlayMode: 'off' | IsoContainerMode;
  isPlaying: boolean;
  printSpeed: number;
  printProgress: number;
  ballastTarget: [number, number, number];
  onToggleCollapse: () => void;
  onCutawayChange: (norm: number) => void;
  onToggleXray: () => void;
  onToggleWireframe: () => void;
  onToggleDimensions: () => void;
  onToggleVectors: () => void;
  onChangeIsoOverlay: (mode: 'off' | IsoContainerMode) => void;
  onTogglePlay: () => void;
  onResetPrint: () => void;
  onMidshipCutaway: () => void;
  onProgressChange: (norm: number) => void;
  onSpeedChange: (speed: number) => void;
  onBallastChange: (zoneIdx: 0 | 1 | 2, val: number) => void;
  onDivePreset: (mode: 'surface' | 'lowvis' | 'submerge' | 'hpablow' | 'unstable') => void;
}

const SPEEDS = [0.5, 1, 2, 4, 8];

export const BottomControlDock: React.FC<BottomControlDockProps> = ({
  spec,
  phase,
  collapsed,
  cutawayNorm,
  xrayMode,
  wireframeMode,
  showDimensions,
  showVectors,
  isoOverlayMode,
  isPlaying,
  printSpeed,
  printProgress,
  ballastTarget,
  onToggleCollapse,
  onCutawayChange,
  onToggleXray,
  onToggleWireframe,
  onToggleDimensions,
  onToggleVectors,
  onChangeIsoOverlay,
  onTogglePlay,
  onResetPrint,
  onMidshipCutaway,
  onProgressChange,
  onSpeedChange,
  onBallastChange,
  onDivePreset,
}) => {
  const halfL = spec.hullLengthM * 0.54;
  const sliceMeters = -halfL + 0.6 + (halfL - (-halfL + 0.6)) * cutawayNorm;
  const cutawayText =
    cutawayNorm >= 0.995 ? 'FULL' : `${sliceMeters >= 0 ? '+' : ''}${sliceMeters.toFixed(1)}m`;

  return (
    <footer className="pointer-events-none flex justify-center shrink-0">
      <div className="cad-panel rounded-2xl px-3.5 py-2 pointer-events-auto w-full max-w-4xl flex flex-col gap-2">
        {/* Always-Visible CAD Cutaway & Display Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-1 min-w-[180px]">
            <label htmlFor="cad-cutaway-slider" className="text-[11px] font-semibold text-sky-300 whitespace-nowrap">
              CAD Cutaway X
            </label>
            <input
              id="cad-cutaway-slider"
              type="range"
              min={0}
              max={1000}
              value={Math.round(cutawayNorm * 1000)}
              onChange={(e) => onCutawayChange(Number(e.target.value) / 1000)}
              className="cad-slider cad-slider-cyan w-full"
            />
            <span className="mono text-[11px] font-semibold text-sky-300 w-14 text-right shrink-0">
              {cutawayText}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div
              role="group"
              aria-label="ISO Shipping Container Fit Overlay"
              title="3D ISO 668 container ghost overlay (switches to Daughter class if needed)"
              className="flex items-center gap-0.5 bg-slate-900/90 p-0.5 rounded-lg border border-slate-700/80"
            >
              <span className="px-1.5 text-[10px] font-semibold text-amber-300 flex items-center gap-1">
                <Box className="w-3 h-3" />
                <span>ISO</span>
              </span>
              {(['off', 'iso_20ft', 'iso_40ft'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onChangeIsoOverlay(mode)}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-semibold transition ${
                    isoOverlayMode === mode
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  {mode === 'off' ? 'OFF' : mode === 'iso_20ft' ? '20ft' : '40ft'}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onToggleDimensions}
              className={`px-2 py-1 rounded-lg border text-[11px] font-medium flex items-center gap-1 whitespace-nowrap transition ${
                showDimensions
                  ? 'bg-sky-500/20 text-sky-200 border-sky-400/50'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
              }`}
            >
              <Ruler className="w-3 h-3" />
              <span>Dims: {showDimensions ? 'ON' : 'OFF'}</span>
            </button>
            <button
              type="button"
              onClick={onToggleXray}
              className={`px-2 py-1 rounded-lg border text-[11px] font-medium whitespace-nowrap transition ${
                xrayMode
                  ? 'bg-cyan-500/25 text-cyan-200 border-cyan-400/50'
                  : 'bg-slate-800 hover:bg-slate-700 text-cyan-300 border-cyan-500/35'
              }`}
            >
              X-Ray: {xrayMode ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={onToggleWireframe}
              className={`px-2 py-1 rounded-lg border text-[11px] font-medium whitespace-nowrap transition ${
                wireframeMode
                  ? 'bg-amber-500/25 text-amber-200 border-amber-400/50'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
              }`}
            >
              Mesh: {wireframeMode ? 'WIRE' : 'SOLID'}
            </button>
            {phase === 'dive' && (
              <button
                type="button"
                onClick={onToggleVectors}
                className={`px-2 py-1 rounded-lg border text-[11px] font-medium whitespace-nowrap transition ${
                  showVectors
                    ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
                }`}
              >
                Vectors: {showVectors ? 'ON' : 'OFF'}
              </button>
            )}
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-expanded={!collapsed}
              aria-label={collapsed ? 'Expand bottom dock' : 'Collapse bottom dock'}
              className="p-1.5 rounded-md bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-slate-300 shrink-0 transition"
            >
              {collapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {/* Collapsible Timeline / Ballast Controls */}
        {!collapsed && (
          <div className="pt-1.5 border-t border-slate-700/70">
            {phase === 'fab' ? (
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-3">
                  <label htmlFor="print-timeline-slider" className="text-[11px] font-semibold text-slate-300 whitespace-nowrap">
                    Print Timeline
                  </label>
                  <input
                    id="print-timeline-slider"
                    type="range"
                    min={0}
                    max={1000}
                    value={Math.round(printProgress * 1000)}
                    onChange={(e) => onProgressChange(Number(e.target.value) / 1000)}
                    className="cad-slider w-full"
                  />
                  <span className="mono text-xs font-semibold text-amber-400 w-10 text-right shrink-0">
                    {Math.round(printProgress * 100)}%
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={onTogglePlay}
                      className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs flex items-center gap-1.5 whitespace-nowrap transition"
                    >
                      {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      <span>{printProgress >= 1 ? 'Print Replay' : isPlaying ? 'Pause' : 'Resume'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={onResetPrint}
                      className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600/60 font-medium text-xs flex items-center gap-1 whitespace-nowrap transition"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Restart</span>
                    </button>
                    <button
                      type="button"
                      onClick={onMidshipCutaway}
                      className="px-2.5 py-1.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 text-sky-200 border border-sky-400/40 font-medium text-xs whitespace-nowrap transition"
                    >
                      Midship Cutaway
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    <span className="text-[11px] text-slate-400 mr-1">Speed</span>
                    {SPEEDS.map((spd) => (
                      <button
                        key={spd}
                        type="button"
                        onClick={() => onSpeedChange(spd)}
                        className={`px-2 py-1 rounded-lg text-[11px] mono transition ${
                          printSpeed === spd
                            ? 'bg-amber-500 text-slate-950 font-semibold'
                            : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        {spd}x
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {[
                    { idx: 0 as const, label: 'Z1: Keel / Pontoons', cls: 'text-sky-300', slider: 'cad-slider-cyan' },
                    { idx: 1 as const, label: 'Z2: Faceted Side MBTs', cls: 'text-cyan-300', slider: 'cad-slider-cyan' },
                    { idx: 2 as const, label: 'Z3: Top Crown (Blow 1st)', cls: 'text-emerald-300', slider: 'cad-slider-emerald' },
                  ].map((z) => (
                    <div
                      key={z.idx}
                      className="flex flex-col gap-1 bg-slate-900/75 px-2.5 py-1.5 rounded-lg border border-slate-700/60"
                    >
                      <div className="flex justify-between text-[10.5px]">
                        <label htmlFor={`ballast-z${z.idx}`} className={`font-semibold ${z.cls}`}>
                          {z.label}
                        </label>
                        <span className="mono text-slate-200">{Math.round(ballastTarget[z.idx] * 100)}%</span>
                      </div>
                      <input
                        id={`ballast-z${z.idx}`}
                        type="range"
                        min={0}
                        max={100}
                        value={Math.round(ballastTarget[z.idx] * 100)}
                        onChange={(e) => onBallastChange(z.idx, Number(e.target.value) / 100)}
                        className={`cad-slider ${z.slider} w-full`}
                      />
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onDivePreset('surface')}
                      className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-600/60 text-xs font-semibold whitespace-nowrap transition"
                    >
                      Surface Trim
                    </button>
                    <button
                      type="button"
                      onClick={() => onDivePreset('lowvis')}
                      className="px-2.5 py-1.5 rounded-xl bg-sky-600/85 hover:bg-sky-500 text-white text-xs font-semibold whitespace-nowrap transition"
                    >
                      Low-Vis Semi-Sub
                    </button>
                    <button
                      type="button"
                      onClick={() => onDivePreset('submerge')}
                      className="px-2.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold whitespace-nowrap transition"
                    >
                      Submerge (Hover)
                    </button>
                    <button
                      type="button"
                      onClick={() => onDivePreset('hpablow')}
                      className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold whitespace-nowrap transition"
                    >
                      Emergency HPA Blow (4500 PSI)
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDivePreset('unstable')}
                    className="px-2.5 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/40 text-xs font-semibold whitespace-nowrap transition"
                  >
                    Test Top-Heavy Roll (GM &lt; 0)
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </footer>
  );
};
