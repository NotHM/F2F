import { useCallback, useEffect, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { BATTERY_CHEMISTRIES, computeFleetConcreteEnergyKwh, VESSEL_SPECS } from './cad/specs';
import type {
  ActuatorSafetyStatus,
  BatteryChemistryId,
  BatteryCircuitMode,
  BatteryTelemetry,
  BayActuatorState,
  CameraPreset,
  DetailRenderMode,
  DiveTelemetry,
  FabTelemetry,
  GigaYardStationId,
  IsoContainerMode,
  IsolationMode,
  ManufacturingMode,
  PartRuntimeState,
  ScadInspectAssetId,
  SimPhase,
  VesselId,
} from './cad/types';
import { BottomControlDock } from './components/BottomControlDock';
import { CadViewport } from './components/CadViewport';
import { FleetBaysPanel } from './components/FleetBaysPanel';
import { ManufacturingSpecModal } from './components/ManufacturingSpecModal';
import { PartInspectorPanel } from './components/PartInspectorPanel';
import { TopBar } from './components/TopBar';

export default function App() {
  const [activeVessel, setActiveVessel] = useState<VesselId>('factory');
  const [detailRenderMode, setDetailRenderMode] = useState<DetailRenderMode>('procedural');
  const [scadInspectAsset, setScadInspectAsset] = useState<ScadInspectAssetId | null>(null);
  const [manufacturingMode, setManufacturingMode] = useState<ManufacturingMode>('gigayard_v2');
  const [gigaYardStation, setGigaYardStation] = useState<GigaYardStationId>('overview');
  const [gigaYardStationSeq, setGigaYardStationSeq] = useState(0);
  const [isoOverlayMode, setIsoOverlayMode] = useState<'off' | IsoContainerMode>('off');
  const [phase, setPhase] = useState<SimPhase>('fab');
  const [isPlaying, setIsPlaying] = useState(false);
  const [printSpeed, setPrintSpeed] = useState(2);
  const [printProgress, setPrintProgress] = useState(1.0);
  const [cutawayNorm, setCutawayNorm] = useState(1.0);
  const [xrayMode, setXrayMode] = useState(false);
  const [wireframeMode, setWireframeMode] = useState(false);
  const [showDimensions, setShowDimensions] = useState(true);
  const [showVectors, setShowVectors] = useState(true);
  const [showIons, setShowIons] = useState(true);
  const [batteryChemistry, setBatteryChemistry] = useState<BatteryChemistryId>('supercap');
  const [batteryCircuitMode, setBatteryCircuitMode] = useState<BatteryCircuitMode>('discharge');
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('overview');
  const [cameraPresetSeq, setCameraPresetSeq] = useState(0);

  // Collapsible Panel & Modal States
  const [hudHidden, setHudHidden] = useState(false);
  const [headerCollapsed, setHeaderCollapsed] = useState(false);
  const [telemetryCollapsed, setTelemetryCollapsed] = useState(false);
  const [inspectorCollapsed, setInspectorCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [specsModalOpen, setSpecsModalOpen] = useState(false);

  // Part Inspector & Isolation State
  const [parts, setParts] = useState<PartRuntimeState[]>([]);
  const [selectedPartId, setSelectedPartId] = useState<string | null>(null);
  const [isolationMode, setIsolationMode] = useState<IsolationMode>('all');
  const [partVisibility, setPartVisibility] = useState<Record<string, boolean>>({});
  const [focusSeq, setFocusSeq] = useState(0);

  // Bay & Cargo Actuators + Kinematic Safety Status
  const [bays, setBays] = useState<BayActuatorState>({
    factoryRoofCutaway: 0,
    factoryGantryStow: 0,
    factoryBasinFlood: 0,
    factorySeaGate: 0,
    factoryVesselLaunch: 0,
    factoryVesselDiveTest: 0,
    factoryLeakScan: 0,
    factoryReprintMode: 0,
    turtleContainerLoad: 4,
    turtleTopShroud: 0,
    turtleHeloMode: 'off',
    turtleBowGatePort: 0,
    turtleBowGateStbd: 0,
    turtleSternGatePort: 0,
    turtleSternGateStbd: 0,
    turtleMotherPortTravel: 0,
    turtleMotherStbdTravel: 0,
    motherFrontTop: 0,
    motherBottomPocketDoor: 0,
    motherReleaseDaughterU: 0,
    motherHangarHatch: 0,
    motherSternRamp: 0,
    motherReleaseDaughterC: 0,
    duTop: 0,
    duBottom: 0,
    dcCanopy: 0,
    dcFloorHatch: 0,
    dcTop: 0,
    dcBottom: 0,
    pumpThrottle: 0,
  });
  const [safetyStatus, setSafetyStatus] = useState<ActuatorSafetyStatus>({
    interlockActive: false,
    warnings: [],
  });

  // Hydrostatic Dive Tank Controls
  const [ballastTarget, setBallastTarget] = useState<[number, number, number]>([0, 0, 0]);
  const [divePresetSeq, setDivePresetSeq] = useState(0);
  const [divePresetMode, setDivePresetMode] = useState<
    'surface' | 'lowvis' | 'submerge' | 'hpablow' | 'unstable' | null
  >(null);

  const spec = VESSEL_SPECS[activeVessel];
  const initChem = BATTERY_CHEMISTRIES[batteryChemistry];
  const initEnergies = computeFleetConcreteEnergyKwh(batteryChemistry);

  const [fabTelemetry, setFabTelemetry] = useState<FabTelemetry>({
    layer: spec.totalLayers,
    totalLayers: spec.totalLayers,
    zHeightM: spec.hullHeightM,
    concreteVolM3: spec.concreteMaxVolM3,
    steelKg: spec.steelKg,
    progressPct: 100,
    status: 'Ready / Armed',
  });

  const [diveTelemetry, setDiveTelemetry] = useState<DiveTelemetry>({
    keelDepthM: 2.2,
    pressureKpa: 22.1,
    pressurePsi: 3.2,
    netBuoyancyKn: 0,
    gmT: 1.45,
    sigmaMaxMpa: 0.9,
    safetyFactor: 14.4,
    hpaPsi: 4500,
    stabilityTag: 'SELF-RIGHTING',
  });

  const [batteryTelemetry, setBatteryTelemetry] = useState<BatteryTelemetry>({
    chemistry: batteryChemistry,
    circuitMode: batteryCircuitMode,
    socPct: 78.0,
    stackVoltageV: 13.8,
    currentAmps: -18.5,
    vesselEnergyKwh: initEnergies[activeVessel],
    fleetEnergyKwh: initEnergies.fleetTotal,
    energyDensityWhM3: initChem.energyWhM3,
    compressiveMpa: initChem.strengthMpa,
    esrMohm: initChem.esrMohm,
    cycles: initChem.cycles,
  });

  useEffect(() => {
    document.body.dataset.vessel = activeVessel;
    document.body.dataset.phase = phase;
    document.body.dataset.isolation = isolationMode;
    document.body.dataset.renderMode = detailRenderMode;
  }, [activeVessel, phase, isolationMode, detailRenderMode]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (e.key === 'h' || e.key === 'H') {
        setHudHidden((prev) => !prev);
      } else if (e.key === 'Escape') {
        setSpecsModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handlePartsLoaded = useCallback((loadedParts: PartRuntimeState[]) => {
    setParts(loadedParts);
    const vis: Record<string, boolean> = {};
    loadedParts.forEach((p) => {
      vis[p.id] = true;
    });
    setPartVisibility(vis);
    setSelectedPartId((prev) => (prev && loadedParts.some((p) => p.id === prev) ? prev : null));
    setIsolationMode('all');
  }, []);

  const handleSelectPartFromScene = useCallback((partId: string | null) => {
    setSelectedPartId(partId);
    if (partId) {
      setInspectorCollapsed(false);
    }
  }, []);

  const handleSelectVessel = useCallback((id: VesselId) => {
    setActiveVessel(id);
    setScadInspectAsset(null);
    setCameraPreset('overview');
    setCameraPresetSeq((n) => n + 1);
  }, []);

  const handleInspectScadAsset = useCallback((assetId: ScadInspectAssetId) => {
    setSpecsModalOpen(false);
    setDetailRenderMode('scad_precision');
    if (
      assetId === 'factory' ||
      assetId === 'turtle' ||
      assetId === 'mother' ||
      assetId === 'daughter_u' ||
      assetId === 'daughter_c'
    ) {
      setActiveVessel(assetId);
      setScadInspectAsset(null);
    } else {
      setScadInspectAsset(assetId);
    }
    setCameraPreset('overview');
    setCameraPresetSeq((n) => n + 1);
  }, []);

  const handleChangeIsoOverlay = useCallback(
    (mode: 'off' | IsoContainerMode) => {
      setIsoOverlayMode(mode);
      if (mode !== 'off' && activeVessel !== 'daughter_u' && activeVessel !== 'daughter_c') {
        setActiveVessel('daughter_c');
        setCameraPreset('overview');
        setCameraPresetSeq((n) => n + 1);
      }
    },
    [activeVessel]
  );

  const handleUpdateBays = useCallback(
    (patch: Partial<BayActuatorState>, selectPartId?: string, focusCam?: CameraPreset) => {
      setPrintProgress((prev) => {
        if (prev < 0.98) {
          setIsPlaying(false);
          return 1.0;
        }
        return prev;
      });
      setBays((prev) => ({ ...prev, ...patch }));
      if (selectPartId) {
        setSelectedPartId(selectPartId);
      }
      if (focusCam) {
        setCameraPreset(focusCam);
        setCameraPresetSeq((n) => n + 1);
      }
    },
    []
  );

  const handleInspectCompartment = useCallback((partId: string) => {
    setPrintProgress(1.0);
    setIsPlaying(false);
    setSelectedPartId(partId);
    setIsolationMode('all');
    const isTopDeckSuperstructure = partId === 'captains_deck' || partId === 'flight_deck_helo';
    if (isTopDeckSuperstructure) {
      // Keep entire Turtle hull & Flight Deck visible while focusing directly on Captain's Deck or Flight Deck!
      setPartVisibility((prev) => {
        const next: Record<string, boolean> = {};
        Object.keys(prev).forEach((k) => {
          next[k] = true;
        });
        next[partId] = true;
        return next;
      });
    } else {
      // Peel back outer carapace layers so internal below-deck furniture & engine rooms render crystal-clear!
      setPartVisibility((prev) => ({
        ...prev,
        marine_dielectric: false,
        outer_shell: false,
        cathode_concrete: false,
        shear_webs: false,
        electrolyte_core: false,
        anode_concrete: false,
        collector_busbars: false,
        inner_shell: false,
        top_cargo_deck: false,
        iso_containers: false,
        flight_deck_helo: false,
        captains_deck: false,
        bulkheads: false,
        [partId]: true,
      }));
    }
    setCutawayNorm(1.0);
    setFocusSeq((n) => n + 1);
  }, []);

  const handleChangeIsolation = useCallback(
    (mode: IsolationMode) => {
      setIsolationMode(mode);
      if (mode !== 'all' && !selectedPartId && parts.length > 0) {
        setSelectedPartId(parts[0].id);
      }
    },
    [selectedPartId, parts]
  );

  const handleTogglePartVisibility = useCallback((partId: string) => {
    setPartVisibility((prev) => ({
      ...prev,
      [partId]: prev[partId] === undefined ? false : !prev[partId],
    }));
  }, []);

  const handleShowAllParts = useCallback(() => {
    setPartVisibility((prev) => {
      const next: Record<string, boolean> = {};
      Object.keys(prev).forEach((k) => {
        next[k] = true;
      });
      return next;
    });
    setSelectedPartId(null);
    setIsolationMode('all');
  }, []);

  const handleProgressSync = useCallback((prog: number, playing: boolean) => {
    setPrintProgress(prog);
    setIsPlaying(playing);
  }, []);

  const handleTogglePlay = useCallback(() => {
    if (printProgress >= 1.0) {
      setPrintProgress(0);
      setIsPlaying(true);
    } else {
      setIsPlaying((prev) => !prev);
    }
  }, [printProgress]);

  const handleResetPrint = useCallback(() => {
    setPrintProgress(0);
    setIsPlaying(true);
  }, []);

  const handleMidshipCutaway = useCallback(() => {
    setCutawayNorm((prev) => {
      const next = prev > 0.9 ? 0.56 : 1.0;
      if (next < 0.9) {
        setCameraPreset('section');
        setCameraPresetSeq((n) => n + 1);
      }
      return next;
    });
  }, []);

  const handleBallastChange = useCallback((zoneIdx: 0 | 1 | 2, val: number) => {
    setBallastTarget((prev) => {
      const next: [number, number, number] = [...prev] as [number, number, number];
      next[zoneIdx] = val;
      return next;
    });
  }, []);

  const handleDivePreset = useCallback(
    (mode: 'surface' | 'lowvis' | 'submerge' | 'hpablow' | 'unstable') => {
      if (mode === 'surface' || mode === 'hpablow') setBallastTarget([0, 0, 0]);
      else if (mode === 'lowvis') setBallastTarget([1.0, 0.72, 0]);
      else if (mode === 'submerge') setBallastTarget([1.0, 1.0, 0.3]);
      else if (mode === 'unstable') setBallastTarget([0, 0.9, 1.0]);

      setDivePresetMode(mode);
      setDivePresetSeq((n) => n + 1);
    },
    []
  );

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#060c17]">
      <CadViewport
        activeVessel={activeVessel}
        detailRenderMode={detailRenderMode}
        scadInspectAsset={scadInspectAsset}
        manufacturingMode={manufacturingMode}
        gigaYardStation={gigaYardStation}
        gigaYardStationSeq={gigaYardStationSeq}
        isoOverlayMode={isoOverlayMode}
        phase={phase}
        isPlaying={isPlaying}
        printSpeed={printSpeed}
        printProgress={printProgress}
        cutawayNorm={cutawayNorm}
        xrayMode={xrayMode}
        wireframeMode={wireframeMode}
        showDimensions={showDimensions}
        showVectors={showVectors}
        showIons={showIons}
        batteryChemistry={batteryChemistry}
        batteryCircuitMode={batteryCircuitMode}
        cameraPreset={cameraPreset}
        cameraPresetSeq={cameraPresetSeq}
        selectedPartId={selectedPartId}
        isolationMode={isolationMode}
        partVisibility={partVisibility}
        focusSeq={focusSeq}
        bays={bays}
        ballastTarget={ballastTarget}
        divePresetSeq={divePresetSeq}
        divePresetMode={divePresetMode}
        onPartsLoaded={handlePartsLoaded}
        onSelectPart={handleSelectPartFromScene}
        onProgressSync={handleProgressSync}
        onFabTelemetry={setFabTelemetry}
        onDiveTelemetry={setDiveTelemetry}
        onBatteryTelemetry={setBatteryTelemetry}
        onSafetyStatus={setSafetyStatus}
      />

      <button
        type="button"
        onClick={() => setHudHidden((prev) => !prev)}
        className="cad-panel fixed top-2.5 left-1/2 -translate-x-1/2 z-30 rounded-full px-3 py-1 text-[11px] font-semibold text-slate-200 hover:text-white hover:border-sky-400/60 flex items-center gap-1.5 transition"
      >
        {hudHidden ? <Eye className="w-3.5 h-3.5 text-amber-400" /> : <EyeOff className="w-3.5 h-3.5 text-sky-400" />}
        <span>{hudHidden ? 'Show CAD Menus (H)' : 'Hide Menus (H)'}</span>
      </button>

      {!hudHidden && (
        <div className="fixed inset-2.5 z-20 pointer-events-none flex flex-col justify-between gap-2 pt-8 md:pt-0">
          <TopBar
            spec={spec}
            phase={phase}
            manufacturingMode={manufacturingMode}
            safetyStatus={safetyStatus}
            fabTelemetry={fabTelemetry}
            diveTelemetry={diveTelemetry}
            batteryTelemetry={batteryTelemetry}
            headerCollapsed={headerCollapsed}
            telemetryCollapsed={telemetryCollapsed}
            onToggleHeaderCollapse={() => setHeaderCollapsed((p) => !p)}
            onToggleTelemetryCollapse={() => setTelemetryCollapsed((p) => !p)}
            onPhaseChange={setPhase}
            onOpenSpecsModal={() => setSpecsModalOpen(true)}
          />

          <div className="flex-1 min-h-0 flex items-start justify-between gap-2">
            <PartInspectorPanel
              spec={spec}
              parts={parts}
              selectedPartId={selectedPartId}
              isolationMode={isolationMode}
              partVisibility={partVisibility}
              collapsed={inspectorCollapsed}
              onToggleCollapse={() => setInspectorCollapsed((p) => !p)}
              onSelectPart={setSelectedPartId}
              onChangeIsolation={handleChangeIsolation}
              onTogglePartVisibility={handleTogglePartVisibility}
              onFocusPart={() => setFocusSeq((n) => n + 1)}
              onShowAllParts={handleShowAllParts}
            />

            <FleetBaysPanel
              activeVessel={activeVessel}
              detailRenderMode={detailRenderMode}
              scadInspectAsset={scadInspectAsset}
              manufacturingMode={manufacturingMode}
              gigaYardStation={gigaYardStation}
              bays={bays}
              batteryChemistry={batteryChemistry}
              batteryCircuitMode={batteryCircuitMode}
              showIons={showIons}
              cameraPreset={cameraPreset}
              collapsed={rightCollapsed}
              onToggleCollapse={() => setRightCollapsed((p) => !p)}
              onSelectVessel={handleSelectVessel}
              onChangeDetailRenderMode={(mode) => {
                setDetailRenderMode(mode);
                if (mode === 'procedural') {
                  setScadInspectAsset(null);
                }
              }}
              onSelectScadInspectAsset={setScadInspectAsset}
              onChangeManufacturingMode={setManufacturingMode}
              onSelectGigaYardStation={(st) => {
                setGigaYardStation(st);
                setGigaYardStationSeq((n) => n + 1);
              }}
              onUpdateBays={handleUpdateBays}
              onInspectCompartment={handleInspectCompartment}
              onChangeBatteryChemistry={setBatteryChemistry}
              onChangeBatteryCircuit={setBatteryCircuitMode}
              onToggleIons={() => setShowIons((p) => !p)}
              onSelectCamera={(preset) => {
                setCameraPreset(preset);
                setCameraPresetSeq((n) => n + 1);
              }}
            />
          </div>

          <BottomControlDock
            spec={spec}
            phase={phase}
            collapsed={dockCollapsed}
            cutawayNorm={cutawayNorm}
            xrayMode={xrayMode}
            wireframeMode={wireframeMode}
            showDimensions={showDimensions}
            showVectors={showVectors}
            isoOverlayMode={isoOverlayMode}
            isPlaying={isPlaying}
            printSpeed={printSpeed}
            printProgress={printProgress}
            ballastTarget={ballastTarget}
            onToggleCollapse={() => setDockCollapsed((p) => !p)}
            onCutawayChange={setCutawayNorm}
            onToggleXray={() => setXrayMode((p) => !p)}
            onToggleWireframe={() => setWireframeMode((p) => !p)}
            onToggleDimensions={() => setShowDimensions((p) => !p)}
            onToggleVectors={() => setShowVectors((p) => !p)}
            onChangeIsoOverlay={handleChangeIsoOverlay}
            onTogglePlay={handleTogglePlay}
            onResetPrint={handleResetPrint}
            onMidshipCutaway={handleMidshipCutaway}
            onProgressChange={(norm) => {
              setIsPlaying(false);
              setPrintProgress(norm);
            }}
            onSpeedChange={setPrintSpeed}
            onBallastChange={handleBallastChange}
            onDivePreset={handleDivePreset}
          />
        </div>
      )}

      <ManufacturingSpecModal
        open={specsModalOpen}
        activeVessel={activeVessel}
        manufacturingMode={manufacturingMode}
        batteryChemistry={batteryChemistry}
        onChangeManufacturingMode={setManufacturingMode}
        onInspectScadAsset={handleInspectScadAsset}
        onClose={() => setSpecsModalOpen(false)}
      />
    </main>
  );
}
