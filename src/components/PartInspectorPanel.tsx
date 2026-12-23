import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Crosshair, Eye, EyeOff, Search } from 'lucide-react';
import type { IsolationMode, PartRuntimeState, VesselCadSpec } from '../cad/types';

interface PartInspectorPanelProps {
  spec: VesselCadSpec;
  parts: PartRuntimeState[];
  selectedPartId: string | null;
  isolationMode: IsolationMode;
  partVisibility: Record<string, boolean>;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onSelectPart: (partId: string | null) => void;
  onChangeIsolation: (mode: IsolationMode) => void;
  onTogglePartVisibility: (partId: string) => void;
  onFocusPart: () => void;
  onShowAllParts: () => void;
}

export const PartInspectorPanel: React.FC<PartInspectorPanelProps> = ({
  spec,
  parts,
  selectedPartId,
  isolationMode,
  partVisibility,
  collapsed,
  onToggleCollapse,
  onSelectPart,
  onChangeIsolation,
  onTogglePartVisibility,
  onFocusPart,
  onShowAllParts,
}) => {
  const [query, setQuery] = useState('');
  const [catFilter, setCatFilter] = useState<string>('All');

  const categories = useMemo(() => {
    const set = new Set<string>(['All']);
    parts.forEach((p) => set.add(p.category));
    return Array.from(set);
  }, [parts]);

  const filteredParts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return parts.filter((p) => {
      const catOk = catFilter === 'All' || p.category === catFilter;
      const qOk =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [parts, query, catFilter]);

  const selectedPart = useMemo(
    () => parts.find((p) => p.id === selectedPartId) ?? null,
    [parts, selectedPartId]
  );

  return (
    <aside
      aria-label="Part Inspector and Isolation"
      className="cad-panel pointer-events-auto rounded-xl px-3 py-2 w-[268px] sm:w-[306px] max-h-full flex flex-col"
    >
      <div className="flex items-center justify-between gap-2 shrink-0">
        <span className="text-[11px] font-semibold tracking-wide text-amber-300">
          Part Inspector &amp; Isolation ({parts.length})
        </span>
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-expanded={!collapsed}
          aria-label={collapsed ? 'Expand part inspector' : 'Collapse part inspector'}
          className="p-1.5 rounded-md bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-slate-300 shrink-0 transition"
        >
          {collapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
        </button>
      </div>

      {!collapsed && (
        <div className="mt-2 flex flex-col gap-2 min-h-0 overflow-hidden">
          {/* Isolation Mode Segmented Control */}
          <div className="grid grid-cols-3 gap-1 bg-slate-900/90 p-1 rounded-lg border border-slate-700/70 shrink-0">
            {(['all', 'ghost', 'solo'] as IsolationMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => onChangeIsolation(mode)}
                className={`px-2 py-1 rounded text-[11px] font-semibold capitalize transition ${
                  isolationMode === mode
                    ? 'bg-sky-500 text-slate-950'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>

          {/* Search & Category Filter */}
          <div className="flex items-center gap-1.5 shrink-0">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter parts..."
                aria-label="Filter vessel parts"
                className="w-full pl-7 pr-2 py-1 rounded-md bg-slate-900/90 border border-slate-700/70 text-[11px] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
              />
            </div>
            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              aria-label="Filter by part category"
              className="px-1.5 py-1 rounded-md bg-slate-900/90 border border-slate-700/70 text-[10.5px] text-slate-200 focus:outline-none focus:border-sky-400"
            >
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {/* Quick Actions */}
          <div className="flex items-center justify-between gap-1.5 shrink-0">
            <span className="text-[10px] text-slate-400">Click 3D mesh or list item:</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onFocusPart}
                disabled={!selectedPartId}
                className="px-2 py-0.5 rounded bg-sky-500/20 hover:bg-sky-500/35 disabled:opacity-40 text-sky-300 border border-sky-400/40 text-[10px] font-semibold flex items-center gap-1 transition"
              >
                <Crosshair className="w-3 h-3" />
                <span>Focus</span>
              </button>
              <button
                type="button"
                onClick={onShowAllParts}
                className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600/60 text-[10px] font-medium transition"
              >
                Show All
              </button>
            </div>
          </div>

          {/* Part List */}
          <div className="flex flex-col gap-1 overflow-y-auto scrollbar-thin pr-1 flex-1 min-h-[110px]">
            {filteredParts.map((part) => {
              const isSelected = selectedPartId === part.id;
              const isVis = partVisibility[part.id] !== undefined ? partVisibility[part.id] : true;
              return (
                <div
                  key={part.id}
                  className={`flex items-center justify-between gap-1.5 rounded-lg border transition ${
                    isSelected
                      ? 'bg-sky-500/20 border-sky-400/60'
                      : 'bg-slate-900/65 border-slate-700/50 hover:bg-slate-800/80'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectPart(part.id)}
                    className="flex items-center gap-2 px-2 py-1.5 flex-1 min-w-0 text-left"
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: part.color }}
                    />
                    <span
                      className={`text-[11px] font-medium truncate ${
                        isVis ? 'text-slate-100' : 'text-slate-500 line-through'
                      }`}
                    >
                      {part.name}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onTogglePartVisibility(part.id)}
                    aria-label={`${isVis ? 'Hide' : 'Show'} ${part.name}`}
                    className={`mr-1.5 px-1.5 py-0.5 rounded text-[10px] mono border flex items-center gap-1 shrink-0 transition ${
                      isVis
                        ? 'bg-slate-800 text-sky-300 border-slate-600 hover:bg-slate-700'
                        : 'bg-slate-950 text-slate-500 border-slate-800 hover:text-slate-300'
                    }`}
                  >
                    {isVis ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                    <span>{isVis ? 'ON' : 'OFF'}</span>
                  </button>
                </div>
              );
            })}
          </div>

          {/* Engineering Part Description Card */}
          <div className="rounded-lg bg-slate-900/95 border border-slate-700/80 p-2.5 flex flex-col gap-1.5 shrink-0 overflow-y-auto scrollbar-thin max-h-44">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-xs font-bold text-white leading-tight">
                {selectedPart ? selectedPart.name : spec.title}
              </h2>
              <span className="text-[10px] text-sky-300 font-semibold shrink-0">
                {selectedPart ? selectedPart.category : 'Full Vessel'}
              </span>
            </div>

            {selectedPart ? (
              <>
                <div className="text-[10.5px] mono text-amber-300 leading-snug">
                  {selectedPart.dimensionsMm}
                </div>
                <div className="text-[10px] mono text-slate-400 leading-snug">
                  {selectedPart.materialSpec} · {selectedPart.toleranceSpec}
                </div>
                <p className="text-[11px] text-slate-200 leading-relaxed pt-0.5 border-t border-slate-800">
                  {selectedPart.description}
                </p>
              </>
            ) : (
              <>
                <div className="text-[10.5px] mono text-amber-300 leading-snug">
                  LOA {(spec.hullLengthM * 1000).toLocaleString()} mm · Beam {(spec.hullBeamM * 1000).toLocaleString()} mm · H {(spec.hullHeightM * 1000).toLocaleString()} mm
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed pt-0.5 border-t border-slate-800">
                  Select any component in the 3D scene or part list to inspect its exact CAD measurements, manufacturing tolerances, and functional role. Switch to Ghost or Solo to isolate it cleanly.
                </p>
              </>
            )}
          </div>
        </div>
      )}
    </aside>
  );
};
