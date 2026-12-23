import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { stepSafeBayActuators } from '../cad/antiCollision';
import {
  applyBatteryChemistryMaterials,
  stepVesselIonFlow,
} from '../cad/batteryWall';
import { buildFactoryVessel } from '../cad/factoryBuilder';
import { computeHydrostatics } from '../cad/fitCheck';
import { buildGigaYard } from '../cad/gigaYardBuilder';
import { getGigaYardStationPose } from '../cad/manufacturingModel';
import { SCAD_ASSETS } from '../cad/scadCatalog';
import {
  applyScadGroupViewModes,
  createScadPrecisionMeshGroup,
  loadScadAssetGeometry,
  type ScadMeshGroupResult,
} from '../cad/scadLoader';
import {
  BATTERY_CHEMISTRIES,
  computeFleetConcreteEnergyKwh,
  FACTORY_LAYOUT,
  VESSEL_SPECS,
  WORLD_CONSTANTS,
} from '../cad/specs';
import {
  createCarbonConcrete3DCPTexture,
  createConcrete3DCPTexture,
  createDepthRulerTexture,
  createHazardStripeTexture,
  createWarehouseFloorTexture,
} from '../cad/textures';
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
} from '../cad/types';
import {
  buildDaughterCVessel,
  buildDaughterUVessel,
  buildMotherVessel,
  buildTurtleVessel,
  type SharedCadMaterials,
  type VesselBuildResult,
} from '../cad/vesselBuilders';

export interface CadViewportProps {
  activeVessel: VesselId;
  detailRenderMode: DetailRenderMode;
  scadInspectAsset: ScadInspectAssetId | null;
  manufacturingMode: ManufacturingMode;
  gigaYardStation?: GigaYardStationId;
  gigaYardStationSeq?: number;
  isoOverlayMode: 'off' | IsoContainerMode;
  phase: SimPhase;
  isPlaying: boolean;
  printSpeed: number;
  printProgress: number;
  cutawayNorm: number;
  xrayMode: boolean;
  wireframeMode: boolean;
  showDimensions: boolean;
  showVectors: boolean;
  showIons: boolean;
  batteryChemistry: BatteryChemistryId;
  batteryCircuitMode: BatteryCircuitMode;
  cameraPreset: CameraPreset;
  cameraPresetSeq: number;
  selectedPartId: string | null;
  isolationMode: IsolationMode;
  partVisibility: Record<string, boolean>;
  focusSeq: number;
  bays: BayActuatorState;
  ballastTarget: [number, number, number];
  divePresetSeq: number;
  divePresetMode: 'surface' | 'lowvis' | 'submerge' | 'hpablow' | 'unstable' | null;
  onPartsLoaded: (parts: PartRuntimeState[]) => void;
  onSelectPart: (partId: string | null) => void;
  onProgressSync: (progress: number, isPlaying: boolean) => void;
  onFabTelemetry: (telemetry: FabTelemetry) => void;
  onDiveTelemetry: (telemetry: DiveTelemetry) => void;
  onBatteryTelemetry?: (telemetry: BatteryTelemetry) => void;
  onSafetyStatus?: (status: ActuatorSafetyStatus) => void;
}

const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();

function disposeObject3D(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
  });
}

export const CadViewport: React.FC<CadViewportProps> = (props) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  const [scadStatus, setScadStatus] = useState<{
    state: 'idle' | 'loading' | 'ready' | 'error';
    assetId?: ScadInspectAssetId;
    assetLabel?: string;
    scaleLabel?: string;
    triangles?: number;
    rawBboxMm?: [number, number, number];
    message?: string;
  }>({ state: 'idle' });

  const engineRef = useRef<{
    switchVessel?: (id: VesselId, immediate?: boolean) => void;
    setPhase?: (phase: SimPhase) => void;
    applyCameraPreset?: (preset: CameraPreset) => void;
    updatePrintState?: (norm: number) => void;
    updateCutaway?: (norm: number) => void;
    updateXray?: (xray: boolean) => void;
    updateWireframe?: (wf: boolean) => void;
    updatePartStates?: () => void;
    updateBatteryStyle?: () => void;
    syncManufacturingMode?: () => void;
    syncScadPrecisionView?: () => void;
    focusGigaYardStation?: (station: GigaYardStationId) => void;
    focusPart?: (partId: string | null) => void;
    applyDivePreset?: (mode: NonNullable<CadViewportProps['divePresetMode']>) => void;
  }>({});

  useEffect(() => {
    engineRef.current.switchVessel?.(props.activeVessel, false);
  }, [props.activeVessel]);

  useEffect(() => {
    engineRef.current.syncScadPrecisionView?.();
  }, [props.detailRenderMode, props.activeVessel, props.scadInspectAsset]);

  useEffect(() => {
    engineRef.current.syncManufacturingMode?.();
  }, [props.manufacturingMode]);

  useEffect(() => {
    if (props.gigaYardStationSeq && props.gigaYardStation) {
      engineRef.current.focusGigaYardStation?.(props.gigaYardStation);
    }
  }, [props.gigaYardStation, props.gigaYardStationSeq]);

  useEffect(() => {
    engineRef.current.setPhase?.(props.phase);
  }, [props.phase]);

  useEffect(() => {
    engineRef.current.applyCameraPreset?.(props.cameraPreset);
  }, [props.cameraPreset, props.cameraPresetSeq]);

  useEffect(() => {
    engineRef.current.updatePrintState?.(props.printProgress);
  }, [props.printProgress]);

  useEffect(() => {
    engineRef.current.updateCutaway?.(props.cutawayNorm);
  }, [props.cutawayNorm]);

  useEffect(() => {
    engineRef.current.updateXray?.(props.xrayMode);
  }, [props.xrayMode]);

  useEffect(() => {
    engineRef.current.updateWireframe?.(props.wireframeMode);
  }, [props.wireframeMode]);

  useEffect(() => {
    engineRef.current.updateBatteryStyle?.();
  }, [props.batteryChemistry, props.batteryCircuitMode, props.showIons]);

  useEffect(() => {
    engineRef.current.updatePartStates?.();
  }, [
    props.selectedPartId,
    props.isolationMode,
    props.partVisibility,
    props.showDimensions,
    props.bays.turtleContainerLoad,
    props.isoOverlayMode,
  ]);

  useEffect(() => {
    if (props.focusSeq > 0) {
      engineRef.current.focusPart?.(props.selectedPartId);
    }
  }, [props.focusSeq, props.selectedPartId]);

  useEffect(() => {
    if (props.divePresetSeq > 0 && props.divePresetMode) {
      engineRef.current.applyDivePreset?.(props.divePresetMode);
    }
  }, [props.divePresetSeq, props.divePresetMode]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const c = document.createElement('canvas');
        const gl = c.getContext('webgl2') || c.getContext('webgl');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x060c17);
    scene.fog = new THREE.FogExp2(0x060c17, 0.0042);

    const camera = new THREE.PerspectiveCamera(
      45,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      960
    );

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.localClippingEnabled = true;

    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const maxAnisotropy = isSoftwareGl ? 1 : renderer.capabilities.getMaxAnisotropy();
    const concreteTex = createConcrete3DCPTexture(maxAnisotropy);
    const carbonTex = createCarbonConcrete3DCPTexture(maxAnisotropy);
    const hullClipPlane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 140);
    const clipArr = [hullClipPlane];

    const mats: SharedCadMaterials = {
      dielectricCoatMat: new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.32,
        metalness: 0.38,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
        clippingPlanes: clipArr,
        side: THREE.DoubleSide,
      }),
      concreteOuterMat: new THREE.MeshStandardMaterial({
        color: 0xcbd5e1,
        map: concreteTex,
        roughness: 0.82,
        metalness: 0.06,
        clippingPlanes: clipArr,
        clipShadows: true,
        side: THREE.DoubleSide,
      }),
      lightConcreteTopMat: new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        map: concreteTex,
        roughness: 0.86,
        metalness: 0.05,
        clippingPlanes: clipArr,
        clipShadows: true,
        side: THREE.DoubleSide,
      }),
      concreteInnerMat: new THREE.MeshStandardMaterial({
        color: 0x94a3b8,
        map: concreteTex,
        roughness: 0.88,
        metalness: 0.05,
        clippingPlanes: clipArr,
        side: THREE.DoubleSide,
      }),
      freshConcreteMat: new THREE.MeshStandardMaterial({
        color: 0x64748b,
        roughness: 0.45,
        metalness: 0.1,
        clippingPlanes: clipArr,
        side: THREE.DoubleSide,
      }),
      cathodeMat: new THREE.MeshStandardMaterial({
        color: 0x1c2028,
        map: carbonTex,
        roughness: 0.76,
        metalness: 0.2,
        emissive: 0x9a3412,
        emissiveIntensity: 0.18,
        clippingPlanes: clipArr,
        side: THREE.DoubleSide,
      }),
      anodeMat: new THREE.MeshStandardMaterial({
        color: 0x222732,
        map: carbonTex,
        roughness: 0.76,
        metalness: 0.2,
        emissive: 0x0c4a6e,
        emissiveIntensity: 0.18,
        clippingPlanes: clipArr,
        side: THREE.DoubleSide,
      }),
      collectorPosMat: new THREE.MeshStandardMaterial({
        color: 0xf97316,
        emissive: 0x7c2d12,
        emissiveIntensity: 0.22,
        roughness: 0.26,
        metalness: 0.88,
        clippingPlanes: clipArr,
      }),
      collectorNegMat: new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0369a1,
        emissiveIntensity: 0.22,
        roughness: 0.26,
        metalness: 0.88,
        clippingPlanes: clipArr,
      }),
      shearWebMat: new THREE.MeshStandardMaterial({
        color: 0xd4a359,
        roughness: 0.82,
        metalness: 0.06,
        clippingPlanes: clipArr,
        side: THREE.DoubleSide,
      }),
      electrolyteFluidMat: new THREE.MeshStandardMaterial({
        color: 0x06b6d4,
        emissive: 0x0891b2,
        emissiveIntensity: 0.45,
        roughness: 0.15,
        metalness: 0.1,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        clippingPlanes: clipArr,
        side: THREE.DoubleSide,
      }),
      ghostMat: new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0c4a6e,
        emissiveIntensity: 0.16,
        roughness: 0.45,
        metalness: 0.1,
        transparent: true,
        opacity: 0.045,
        depthWrite: false,
        clippingPlanes: clipArr,
        side: THREE.FrontSide,
      }),
      ballastMatZ1: new THREE.MeshStandardMaterial({
        color: 0x0284c7,
        emissive: 0x0369a1,
        emissiveIntensity: 0.45,
        roughness: 0.15,
        transparent: true,
        opacity: 0.68,
        clippingPlanes: clipArr,
        depthWrite: false,
      }),
      ballastMatZ2: new THREE.MeshStandardMaterial({
        color: 0x06b6d4,
        emissive: 0x0891b2,
        emissiveIntensity: 0.45,
        roughness: 0.15,
        transparent: true,
        opacity: 0.65,
        clippingPlanes: clipArr,
        depthWrite: false,
      }),
      ballastMatZ3: new THREE.MeshStandardMaterial({
        color: 0x10b981,
        emissive: 0x059669,
        emissiveIntensity: 0.42,
        roughness: 0.15,
        transparent: true,
        opacity: 0.62,
        clippingPlanes: clipArr,
        depthWrite: false,
      }),
      hullClipPlane,
    };

    // Studio naval lighting
    scene.add(new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.82));
    const keyLight = new THREE.DirectionalLight(0xfff7ed, 1.3);
    keyLight.position.set(28, 42, 24);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 120;
      const d = 34;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0005;
    }
    scene.add(keyLight);

    const coolFill = new THREE.DirectionalLight(0x38bdf8, 0.62);
    coolFill.position.set(-28, 18, -22);
    scene.add(coolFill);

    const underRim = new THREE.DirectionalLight(0x0ea5e9, 0.36);
    underRim.position.set(0, -14, 14);
    scene.add(underRim);

    // -----------------------------------------------------------------------
    // 1. Fabrication Hall & FIXED 4-Corner Dual-Rail Portal Gantry + Connected Feed Hose
    // -----------------------------------------------------------------------
    const fabEnvGroup = new THREE.Group();
    scene.add(fabEnvGroup);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(184, 112),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: createWarehouseFloorTexture(maxAnisotropy),
        roughness: 0.85,
        metalness: 0.08,
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = !isSoftwareGl;
    fabEnvGroup.add(floor);

    const hazardMat = new THREE.MeshBasicMaterial({ map: createHazardStripeTexture(maxAnisotropy) });
    const bayW = 58.0;
    const bayD = 27.6;
    const sw = 0.36;
    const addStripe = (w: number, d: number, x: number, z: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), hazardMat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.02, z);
      fabEnvGroup.add(m);
    };
    addStripe(bayW, sw, 0, bayD * 0.5);
    addStripe(bayW, sw, 0, -bayD * 0.5);
    addStripe(sw, bayD, bayW * 0.5, 0);
    addStripe(sw, bayD, -bayW * 0.5, 0);

    const steelDarkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6, metalness: 0.72 });
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x0b1222, roughness: 0.9, metalness: 0.2 });
    const wallBack = new THREE.Mesh(new THREE.BoxGeometry(176, 36, 0.45), wallMat);
    wallBack.position.set(-6, 18.0, -40);
    fabEnvGroup.add(wallBack);
    const wallLeft = new THREE.Mesh(new THREE.BoxGeometry(0.45, 36, 88), wallMat);
    wallLeft.position.set(-84, 18.0, 0);
    fabEnvGroup.add(wallLeft);

    for (let x = -64; x <= 56; x += 20.0) {
      for (const z of [-36.0, 36.0]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.65, 36.0, 0.65), steelDarkMat);
        col.position.set(x, 18.0, z);
        fabEnvGroup.add(col);
      }
      const truss = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.85, 72.5), steelDarkMat);
      truss.position.set(x, 36.0, 0);
      fabEnvGroup.add(truss);
    }

    // Dual-Hopper 2K UHPC + Carbon-Cement & Electrolyte Silo Station (Physically Piped to Gantry!)
    const station = new THREE.Group();
    station.position.set(-37.0, 0, -18.5);
    fabEnvGroup.add(station);
    const siloMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5, metalness: 0.55 });
    const carbonSiloMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.4 });
    const accentMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4, metalness: 0.35 });
    const cyanMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.35, metalness: 0.45 });
    const pipeMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.38, metalness: 0.8 });

    // Silo 1: Basalt-UHPC Structural Mortar
    const silo1 = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.75, 7.4, 20), siloMat);
    silo1.position.set(0, 5.7, 0);
    station.add(silo1);
    const cone1 = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 0.45, 2.0, 20), siloMat);
    cone1.position.set(0, 1.25, 0);
    station.add(cone1);

    // Silo 2: Conductive Carbon-Cement Electrode Mortar
    const silo2 = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.35, 6.2, 18), carbonSiloMat);
    silo2.position.set(-3.4, 5.1, -0.4);
    station.add(silo2);
    const cone2 = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 0.4, 1.8, 18), carbonSiloMat);
    cone2.position.set(-3.4, 1.15, -0.4);
    station.add(cone2);

    // Tank 3: Aqueous KCl / KOH Electrolyte Tank + 2K High-Pressure Pump Box
    const elecTank = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.82, 4.0, 16), cyanMat);
    elecTank.position.set(2.9, 2.0, -0.5);
    station.add(elecTank);
    const pumpBox = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.6, 1.5), accentMat);
    pumpBox.position.set(1.8, 0.8, 1.1);
    station.add(pumpBox);

    // Full 4-Corner Dual-Rail Portal Gantry (Rails + Columns + End-Trucks on BOTH -Z and +Z!)
    const gantryGroup = new THREE.Group();
    scene.add(gantryGroup);
    const railMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.78 });
    const yellowMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.38, metalness: 0.35 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.55, metalness: 0.75 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.9 });

    const halfSpanZ = WORLD_CONSTANTS.gantryRailSpanZ * 0.5; // 15.0m
    const railLen = WORLD_CONSTANTS.gantryRailLengthX; // 54.0m
    const railY = WORLD_CONSTANTS.gantryBridgeY - 0.3;

    // BOTH -Z and +Z Portal Runway Beams + 4 Heavy Columns per Side (Zero Mid-Air Cantilever!)
    const colXs = [-railLen * 0.48, -railLen * 0.16, railLen * 0.16, railLen * 0.48];
    for (const side of [-1, 1]) {
      const z = side * halfSpanZ;
      const rail = new THREE.Mesh(new THREE.BoxGeometry(railLen, 0.44, 0.42), railMat);
      rail.position.set(0, railY, z);
      gantryGroup.add(rail);

      const topTrack = new THREE.Mesh(new THREE.BoxGeometry(railLen, 0.08, 0.16), chromeMat);
      topTrack.position.set(0, railY + 0.25, z);
      gantryGroup.add(topTrack);

      for (const x of colXs) {
        const postH = railY - 0.2;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.46, postH, 0.46), darkMat);
        post.position.set(x, postH * 0.5, z);
        gantryGroup.add(post);

        const footing = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.28, 0.95), railMat);
        footing.position.set(x, 0.14, z);
        gantryGroup.add(footing);
      }
    }

    // Rigid Feed Manifold Pipe connecting Pump Box -> Rear Column -> Runway Header Pipe (ZERO Floating Hose!)
    const rearColX = colXs[0]; // -30.72m
    const riserCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-35.2, 1.35, -17.4), // Pump box outlet
      new THREE.Vector3(rearColX, 1.35, -halfSpanZ - 0.35), // Base of rear-left column
      new THREE.Vector3(rearColX, railY + 0.55, -halfSpanZ - 0.35), // Top of rear-left column
      new THREE.Vector3(rearColX + 0.6, railY + 0.55, -halfSpanZ), // Runway header manifold
    ]);
    const rigidRiserPipe = new THREE.Mesh(new THREE.TubeGeometry(riserCurve, 24, 0.1, 8, false), pipeMat);
    gantryGroup.add(rigidRiserPipe);

    const runwayHeaderPipe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.085, railLen - 0.8, 10),
      pipeMat
    );
    runwayHeaderPipe.rotation.z = Math.PI / 2;
    runwayHeaderPipe.position.set(0, railY + 0.55, -halfSpanZ - 0.22);
    gantryGroup.add(runwayHeaderPipe);

    // Double-Girder Yellow Overhead Bridge supported by End-Trucks on BOTH Rails!
    const gantryBridge = new THREE.Group();
    gantryBridge.position.set(0, WORLD_CONSTANTS.gantryBridgeY, 0);
    gantryGroup.add(gantryBridge);

    for (const dx of [-0.46, 0.46]) {
      const beam = new THREE.Mesh(
        new THREE.BoxGeometry(0.3, 0.72, WORLD_CONSTANTS.gantryRailSpanZ + 0.9),
        yellowMat
      );
      beam.position.set(dx, 0.34, 0);
      gantryBridge.add(beam);
    }
    for (const side of [-1, 1]) {
      const truck = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.56, 0.72), darkMat);
      truck.position.set(0, 0.04, side * halfSpanZ);
      gantryBridge.add(truck);
    }
    // Sliding hose festoon junction mounted on rear (-Z) end-truck connecting runway pipe to bridge hose
    const festoonHub = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.45, 0.55), accentMat);
    festoonHub.position.set(0, 0.42, -halfSpanZ - 0.22);
    gantryBridge.add(festoonHub);

    const gantryCarriage = new THREE.Group();
    gantryBridge.add(gantryCarriage);
    const trolley = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.5, 1.15), darkMat);
    trolley.position.set(0, 0.3, 0);
    gantryCarriage.add(trolley);

    const zMast = new THREE.Group();
    gantryCarriage.add(zMast);
    const mastCol = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.0, 0.28), chromeMat);
    zMast.add(mastCol);
    const headHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.2, 0.68, 14), yellowMat);
    headHousing.position.set(0, 0.38, 0);
    zMast.add(headHousing);
    const nozzleTip = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.052, 0.24, 12), darkMat);
    nozzleTip.position.set(0, 0.04, 0);
    zMast.add(nozzleTip);

    const laserScanLine = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, 0.75, 6),
      new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.8 })
    );
    laserScanLine.position.set(0.22, 0.24, 0);
    laserScanLine.rotation.z = 0.42;
    zMast.add(laserScanLine);

    // Dynamic Overhead Festoon Concrete Hose: ALWAYS connects Rear End-Truck Hub -> Carriage -> Nozzle Head!
    const hoseMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.72, metalness: 0.18 });
    const concreteHoseMesh = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([new THREE.Vector3(0, 15, -halfSpanZ), new THREE.Vector3(0, 8, 0)]),
        24,
        0.082,
        8,
        false
      ),
      hoseMat
    );
    gantryGroup.add(concreteHoseMesh);

    const updateConcreteHose = (nozzlePos: THREE.Vector3) => {
      const hubPt = new THREE.Vector3(nozzlePos.x, WORLD_CONSTANTS.gantryBridgeY + 0.42, -halfSpanZ - 0.22);
      const bridgeTopZ = THREE.MathUtils.lerp(-halfSpanZ, nozzlePos.z, 0.5);
      const sagMid = new THREE.Vector3(nozzlePos.x - 0.32, WORLD_CONSTANTS.gantryBridgeY - 0.55, bridgeTopZ);
      const trolleyEntry = new THREE.Vector3(nozzlePos.x - 0.24, WORLD_CONSTANTS.gantryBridgeY + 0.25, nozzlePos.z);
      const midDrop = new THREE.Vector3(
        nozzlePos.x - 0.28,
        THREE.MathUtils.lerp(WORLD_CONSTANTS.gantryBridgeY, nozzlePos.y + 0.72, 0.55),
        nozzlePos.z - 0.18
      );
      const headTop = new THREE.Vector3(nozzlePos.x, nozzlePos.y + 0.72, nozzlePos.z);

      const newGeo = new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([hubPt, sagMid, trolleyEntry, midDrop, headTop]),
        28,
        0.082,
        8,
        false
      );
      concreteHoseMesh.geometry.dispose();
      concreteHoseMesh.geometry = newGeo;
    };

    // -----------------------------------------------------------------------
    // 2. Hydrostatic Dive Tank Environment (Sized for 48.0m × 23.8m × 13.8m Turtle)
    // -----------------------------------------------------------------------
    const diveEnvGroup = new THREE.Group();
    diveEnvGroup.visible = false;
    scene.add(diveEnvGroup);

    const basinW = 82;
    const basinD = 46;
    const basinH = 22.0;
    const tankFloorY = WORLD_CONSTANTS.tankFloorY - 0.6;
    const gridHelper = new THREE.GridHelper(basinW, 42, 0x0ea5e9, 0x164e63);
    gridHelper.position.set(0, tankFloorY + 0.02, 0);
    diveEnvGroup.add(gridHelper);

    const tankFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(basinW, basinD),
      new THREE.MeshStandardMaterial({ color: 0x081b2e, roughness: 0.75, metalness: 0.15 })
    );
    tankFloor.rotation.x = -Math.PI / 2;
    tankFloor.position.y = tankFloorY;
    diveEnvGroup.add(tankFloor);

    const tankWallMat = new THREE.MeshStandardMaterial({ color: 0x0a1c30, roughness: 0.85, metalness: 0.12 });
    const backTankWall = new THREE.Mesh(new THREE.BoxGeometry(basinW, basinH, 0.5), tankWallMat);
    backTankWall.position.set(0, tankFloorY + basinH * 0.5, -basinD * 0.5);
    diveEnvGroup.add(backTankWall);

    const rulerMat = new THREE.MeshBasicMaterial({ map: createDepthRulerTexture() });
    for (const rx of [-28.5, 28.5]) {
      const ruler = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 15.0), rulerMat);
      ruler.position.set(rx, WORLD_CONSTANTS.waterSurfaceY - 6.8, -basinD * 0.5 + 0.3);
      diveEnvGroup.add(ruler);
    }

    const waterGeo = new THREE.PlaneGeometry(basinW - 0.5, basinD - 0.5, 36, 22);
    waterGeo.rotateX(-Math.PI / 2);
    const waterBasePositions = (waterGeo.attributes.position.array as Float32Array).slice();
    const waterSurfaceMesh = new THREE.Mesh(
      waterGeo,
      new THREE.MeshStandardMaterial({
        color: 0x0284c7,
        emissive: 0x075985,
        emissiveIntensity: 0.25,
        roughness: 0.12,
        metalness: 0.28,
        transparent: true,
        opacity: 0.44,
        side: THREE.DoubleSide,
      })
    );
    waterSurfaceMesh.position.y = WORLD_CONSTANTS.waterSurfaceY;
    diveEnvGroup.add(waterSurfaceMesh);

    const uwLight = new THREE.PointLight(0x38bdf8, 1.4, 56, 1.3);
    uwLight.position.set(0, 3.5, 12.0);
    diveEnvGroup.add(uwLight);

    // -----------------------------------------------------------------------
    // 2b. Stationary Underwater Coastal Seabed Environment (For 78m Seabed Concrete Vault!)
    // Permanently fixed on coastal bedrock (-36m depth) 100% UNDERWATER beneath overhead ocean surface (+8m above roof!)
    // -----------------------------------------------------------------------
    const offshoreEnvGroup = new THREE.Group();
    offshoreEnvGroup.visible = false;
    scene.add(offshoreEnvGroup);

    const offshoreSeabedY = -0.35; // Flush directly beneath Factory's 8 rock-socketed bedrock foundation piers!
    const offshoreSeaY = WORLD_CONSTANTS.bedY + FACTORY_LAYOUT.coastalOceanSurfaceOffsetY; // 36.48m (+8.0m ABOVE entire 28m factory roof!)

    // Coastal Bedrock Seabed Floor & Reference Survey Grid
    const seabedMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(360, 360),
      new THREE.MeshStandardMaterial({ color: 0x0b1f33, roughness: 0.92, metalness: 0.08 })
    );
    seabedMesh.rotation.x = -Math.PI / 2;
    seabedMesh.position.y = offshoreSeabedY;
    seabedMesh.receiveShadow = !isSoftwareGl;
    offshoreEnvGroup.add(seabedMesh);

    const seabedGrid = new THREE.GridHelper(300, 30, 0x0ea5e9, 0x164e63);
    seabedGrid.position.set(0, offshoreSeabedY + 0.04, 0);
    offshoreEnvGroup.add(seabedGrid);

    // Coastal Bedrock Outcrop Ridges framing the stationary underwater shelf site
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x13263a, roughness: 0.95, metalness: 0.05 });
    for (const [rx, rz, sx, sy, sz] of [
      [88, 48, 34, 9.5, 22],
      [96, -42, 40, 12.0, 26],
      [-56, 54, 28, 7.5, 18],
      [-48, -58, 30, 8.2, 20],
      [24, 66, 36, 6.8, 16],
      [18, -68, 34, 7.2, 18],
    ]) {
      const ridge = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), rockMat);
      ridge.scale.set(sx * 0.5, sy * 0.5, sz * 0.5);
      ridge.position.set(rx, offshoreSeabedY + sy * 0.25, rz);
      offshoreEnvGroup.add(ridge);
    }

    // Continuous Overhead Coastal Ocean Surface sitting +8.0m ABOVE the entire stationary 28m seabed factory!
    const offshoreSeaMat = new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      emissive: 0x0369a1,
      emissiveIntensity: 0.26,
      roughness: 0.14,
      metalness: 0.25,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const offshoreOuterSeaMesh = new THREE.Mesh(new THREE.PlaneGeometry(360, 360), offshoreSeaMat);
    offshoreOuterSeaMesh.rotation.x = -Math.PI / 2;
    offshoreOuterSeaMesh.position.y = offshoreSeaY;
    offshoreEnvGroup.add(offshoreOuterSeaMesh);

    // 4 Rigid Armored Subsea Shore Pipelines connecting the East Manifold (+46m) across seabed toward Coast (+150m)!
    const shorePipeMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.48, metalness: 0.65 });
    const shoreCarbonMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.4 });
    const shoreHvMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.38, metalness: 0.55 });
    const shoreAirMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.35, metalness: 0.45 });
    const shoreLines: [number, number, THREE.Material][] = [
      [-6.0, 0.55, shorePipeMat],
      [-2.0, 0.50, shoreCarbonMat],
      [2.0, 0.40, shoreHvMat],
      [6.0, 0.44, shoreAirMat],
    ];
    for (const [pz, pRad, pMat] of shoreLines) {
      const pCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(46.0, WORLD_CONSTANTS.bedY + 4.8, pz),
        new THREE.Vector3(58.0, WORLD_CONSTANTS.bedY + 2.2, pz),
        new THREE.Vector3(74.0, offshoreSeabedY + 0.85, pz),
        new THREE.Vector3(155.0, offshoreSeabedY + 0.85, pz * 1.15),
      ]);
      offshoreEnvGroup.add(new THREE.Mesh(new THREE.TubeGeometry(pCurve, 26, pRad, 10, false), pMat));
    }
    // Concrete seabed pipe sleepers holding shore pipelines firmly on bedrock
    const anchorMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.78, metalness: 0.32 });
    for (const sx of [68, 92, 116, 140]) {
      const sleeper = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.3, 18.0), anchorMat);
      sleeper.position.set(sx, offshoreSeabedY + 0.5, 0);
      offshoreEnvGroup.add(sleeper);
    }

    // Coastal Offshore Wind Power Monopile grounded on seabed (feeding HV subsea cable to Factory!)
    const windGroup = new THREE.Group();
    windGroup.position.set(76, offshoreSeabedY, -62);
    const windTower = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 2.4, 84, 14), anchorMat);
    windTower.position.y = 42;
    windGroup.add(windTower);
    const nacelle = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.4, 2.4), chromeMat);
    nacelle.position.set(0, 84, 0);
    windGroup.add(nacelle);
    const windRotor = new THREE.Group();
    windRotor.position.set(-2.6, 84, 0);
    for (let b = 0; b < 3; b++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.35, 17.5, 0.9), chromeMat);
      blade.position.y = 8.6;
      const pivot = new THREE.Group();
      pivot.rotation.x = (b * Math.PI * 2) / 3;
      pivot.add(blade);
      windRotor.add(pivot);
    }
    windGroup.add(windRotor);
    offshoreEnvGroup.add(windGroup);

    // Tethered Surface Navigation Warning Spar Buoy directly above East Vault (proving 100% subsea depth!)
    const tetherLine = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, offshoreSeaY - 28.0, 8),
      chromeMat
    );
    tetherLine.position.set(33.5, 28.0 + (offshoreSeaY - 28.0) * 0.5, -18.5);
    offshoreEnvGroup.add(tetherLine);
    const surfSpar = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.1, 4.8, 12), accentMat);
    surfSpar.position.set(33.5, offshoreSeaY + 0.6, -18.5);
    offshoreEnvGroup.add(surfSpar);

    // Subsea Illuminated Launch Channel Beacons extending along coastal seabed astern (-X) from Subsea Lock Gate!
    const buoyMatPort = new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.65 });
    const buoyMatStbd = new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xe11d48, emissiveIntensity: 0.65 });
    for (const bx of [-54, -84, -114]) {
      for (const side of [1, -1]) {
        const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 1.15, 2.8, 10), anchorMat);
        ped.position.set(bx, offshoreSeabedY + 1.4, side * 19.5);
        offshoreEnvGroup.add(ped);
        const lamp = new THREE.Mesh(
          new THREE.SphereGeometry(0.55, 10, 10),
          side > 0 ? buoyMatPort : buoyMatStbd
        );
        lamp.position.set(bx, offshoreSeabedY + 3.1, side * 19.5);
        offshoreEnvGroup.add(lamp);
      }
    }

    // Scalable CAD Cutaway Laser Frame + Selection Bounding Box
    const cutawayFrameMesh = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(0.03, 1.0, 1.0)),
      new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.8 })
    );
    cutawayFrameMesh.visible = false;
    scene.add(cutawayFrameMesh);

    const selectionBoxHelper = new THREE.Box3Helper(new THREE.Box3(), 0x38bdf8);
    selectionBoxHelper.visible = false;
    scene.add(selectionBoxHelper);

    // Hydrostatic Vector Visualizers (CG, CB, M)
    const vectorGroup = new THREE.Group();
    vectorGroup.visible = false;
    scene.add(vectorGroup);
    const cgMarker = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 14), new THREE.MeshBasicMaterial({ color: 0xf43f5e }));
    const cgArrow = new THREE.ArrowHelper(new THREE.Vector3(0, -1, 0), new THREE.Vector3(), 2.2, 0xf43f5e, 0.4, 0.22);
    const cbMarker = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 14), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
    const cbArrow = new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(), 2.2, 0x38bdf8, 0.4, 0.22);
    const metaRing = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.045, 10, 22), new THREE.MeshBasicMaterial({ color: 0x10b981 }));
    metaRing.rotation.y = Math.PI / 2;
    vectorGroup.add(cgMarker, cgArrow, cbMarker, cbArrow, metaRing);

    // -----------------------------------------------------------------------
    // 3. Build Tier 0 Offshore Factory + All 4 Fleet Vessels (True Hierarchical Reuse!)
    // -----------------------------------------------------------------------
    const vessels: Record<VesselId, VesselBuildResult> = {
      factory: buildFactoryVessel(scene, mats, maxAnisotropy),
      turtle: buildTurtleVessel(scene, mats, maxAnisotropy),
      mother: buildMotherVessel(scene, mats),
      daughter_u: buildDaughterUVessel(scene, mats),
      daughter_c: buildDaughterCVessel(scene, mats),
    };
    const gigaYard = buildGigaYard(scene, mats, maxAnisotropy);

    // OpenSCAD Precision Manifold STL inspection container
    const scadRootGroup = new THREE.Group();
    scadRootGroup.visible = false;
    scene.add(scadRootGroup);
    let activeScadInstance: ScadMeshGroupResult | null = null;
    let activeScadAssetId: ScadInspectAssetId | null = null;
    let scadLoadSeq = 0;

    const clearActiveScadInstance = () => {
      if (activeScadInstance) {
        scadRootGroup.remove(activeScadInstance.group);
        activeScadInstance.disposeInstance();
        activeScadInstance = null;
      }
      activeScadAssetId = null;
    };

    // Dive Bubbles
    const BUBBLE_COUNT = 160;
    const bubbleGeo = new THREE.BufferGeometry();
    const bubblePositions = new Float32Array(BUBBLE_COUNT * 3);
    const bubbleVelocities: THREE.Vector3[] = [];
    const bubbleLifetimes = new Float32Array(BUBBLE_COUNT);
    for (let i = 0; i < BUBBLE_COUNT; i++) {
      bubblePositions[i * 3 + 1] = -80;
      bubbleVelocities.push(new THREE.Vector3());
      bubbleLifetimes[i] = Math.random();
    }
    bubbleGeo.setAttribute('position', new THREE.BufferAttribute(bubblePositions, 3));
    const bubbleSystem = new THREE.Points(
      bubbleGeo,
      new THREE.PointsMaterial({ color: 0xe0f2fe, size: 0.16, transparent: true, opacity: 0.78, depthWrite: false })
    );
    scene.add(bubbleSystem);

    // Internal simulation state
    const sim = {
      activeVessel: propsRef.current.activeVessel,
      phase: propsRef.current.phase,
      progress: propsRef.current.printProgress,
      savedFabProgress: propsRef.current.printProgress,
      time: 0,
      soc: 0.78,
      ballastFill: [0, 0, 0] as [number, number, number],
      vesselY: 0,
      vesselVelY: 0,
      vesselRoll: 0,
      vesselPitch: 0,
      hpaPsi: 4500,
      isBlowingHpa: false,
      isFlooding: false,
      depthHoldActive: false,
      targetDiveY: 0.6,
      lastNozzlePos: new THREE.Vector3(0, WORLD_CONSTANTS.bedY + 4, 0),
      lastHudEmit: 0,
      lastBatteryEmit: 0,
      pumpLevel: 0,
      baysCurrent: {
        factoryRoofCutaway: propsRef.current.bays.factoryRoofCutaway,
        factoryGantryStow: propsRef.current.bays.factoryGantryStow,
        factoryBasinFlood: propsRef.current.bays.factoryBasinFlood,
        factorySeaGate: propsRef.current.bays.factorySeaGate,
        factoryVesselLaunch: propsRef.current.bays.factoryVesselLaunch,
        factoryVesselDiveTest: propsRef.current.bays.factoryVesselDiveTest,
        factoryLeakScan: propsRef.current.bays.factoryLeakScan,
        factoryReprintMode: propsRef.current.bays.factoryReprintMode,
        turtleContainerLoad: propsRef.current.bays.turtleContainerLoad,
        turtleTopShroud: 0,
        turtleHeloMode: propsRef.current.bays.turtleHeloMode,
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
        pumpThrottle: propsRef.current.bays.pumpThrottle,
      } as BayActuatorState,
    };

    const orbit = {
      theta: 0.72,
      phi: 1.04,
      radius: 64.0,
      target: new THREE.Vector3(0, 7.0, 0),
      desiredTheta: 0.72,
      desiredPhi: 1.04,
      desiredRadius: 64.0,
      desiredTarget: new THREE.Vector3(0, 7.0, 0),
      cameraMode: 'overview' as CameraPreset | 'custom',
      isDragging: false,
    };

    let lastSafetyKey = '';

    const applyPartStates = () => {
      const active = vessels[sim.activeVessel];
      if (!active) return;

      const {
        selectedPartId,
        isolationMode,
        partVisibility,
        showDimensions,
        bays,
        isoOverlayMode,
      } = propsRef.current;
      active.dimensionGroup.visible = showDimensions;
      gigaYard.dimensionGroup.visible = gigaYard.root.visible && showDimensions;
      const allowIso = sim.activeVessel === 'daughter_u' || sim.activeVessel === 'daughter_c';
      const showingIso = allowIso && isoOverlayMode !== 'off';
      active.iso20Group.visible = allowIso && isoOverlayMode === 'iso_20ft';
      active.iso40Group.visible = allowIso && isoOverlayMode === 'iso_40ft';
      active.cradleGroup.visible = sim.phase === 'fab' && !showingIso;

      if (sim.activeVessel === 'turtle' && active.bayRig.containerMeshes) {
        const load = bays.turtleContainerLoad;
        (active.bayRig.containerMeshes as THREE.Group[]).forEach((cWrap, idx) => {
          cWrap.userData.loadAllowed = idx < load;
        });
      }

      const hasSelection = !!selectedPartId;
      const selBox = new THREE.Box3();

      for (const part of active.parts) {
        const userVisible = partVisibility[part.id] !== undefined ? partVisibility[part.id] : true;
        const isSelected = hasSelection && part.id === selectedPartId;
        const allowedByIso = isolationMode === 'solo' && hasSelection ? isSelected : userVisible;
        const isGhosted = isolationMode === 'ghost' && hasSelection && !isSelected;

        for (const mesh of part.meshes) {
          const printVis = mesh.userData.printVisible !== undefined ? mesh.userData.printVisible : true;
          let loadAllowed = true;
          let p: THREE.Object3D | null = mesh;
          while (p) {
            if (p.userData.loadAllowed === false) {
              loadAllowed = false;
              break;
            }
            p = p.parent;
          }

          const finalVis = printVis && allowedByIso && loadAllowed;
          mesh.visible = finalVis;

          if (finalVis) {
            mesh.material = isGhosted ? mats.ghostMat : mesh.userData.printMaterial || mesh.userData.origMaterial;
            if (isSelected) selBox.expandByObject(mesh);
          }
        }
      }

      if (hasSelection && !selBox.isEmpty() && isolationMode !== 'solo' && propsRef.current.detailRenderMode !== 'scad_precision') {
        selectionBoxHelper.box.copy(selBox);
        selectionBoxHelper.visible = true;
      } else {
        selectionBoxHelper.visible = false;
      }
    };

    const setGroupPrintVisible = (group: THREE.Object3D | undefined, isVis: boolean) => {
      if (!group) return;
      group.traverse((n) => {
        if ((n as THREE.Mesh).isMesh) n.userData.printVisible = isVis;
      });
    };

    const updatePrintState = (progressNorm: number) => {
      sim.progress = progressNorm;
      const active = vessels[sim.activeVessel];
      if (!active) return;

      const spec = active.spec;
      const total = active.layers.length;
      const exactLayer = progressNorm * total;
      const activeLayerIdx = Math.min(Math.floor(exactLayer), total - 1);
      const layerFrac = progressNorm >= 1.0 ? 1.0 : exactLayer - activeLayerIdx;
      const indicesPerTubeSeg = WORLD_CONSTANTS.radialSegments * 6;
      const indicesPerRibbonSeg = 6;

      for (let i = 0; i < total; i++) {
        const layer = active.layers[i];
        const curveCount = layer.curves.length;

        if (i < activeLayerIdx || progressNorm >= 1.0) {
          for (let c = 0; c < curveCount; c++) {
            layer.outerMeshes[c].userData.printVisible = true;
            layer.innerMeshes[c].userData.printVisible = true;
            layer.outerMeshes[c].userData.printMaterial =
              i >= activeLayerIdx - 1 && progressNorm < 1.0 ? mats.freshConcreteMat : layer.baseOuterMat;
            layer.outerMeshes[c].geometry.setDrawRange(0, Infinity);
            layer.innerMeshes[c].geometry.setDrawRange(0, Infinity);
            if (layer.outerRibbonMeshes[c]) {
              layer.outerRibbonMeshes[c].userData.printVisible = true;
              layer.outerRibbonMeshes[c].userData.printMaterial = layer.baseOuterMat;
              layer.outerRibbonMeshes[c].geometry.setDrawRange(0, Infinity);
            }
          }
          for (const ex of layer.extras) setGroupPrintVisible(ex, true);
        } else if (i === activeLayerIdx) {
          for (let c = 0; c < curveCount; c++) {
            const segStart = c / curveCount;
            const segEnd = (c + 1) / curveCount;
            const localFrac = THREE.MathUtils.clamp((layerFrac - segStart) / (segEnd - segStart), 0, 1);
            const show = localFrac > 0;
            layer.outerMeshes[c].userData.printVisible = show;
            layer.innerMeshes[c].userData.printVisible = show;
            layer.outerMeshes[c].userData.printMaterial = mats.freshConcreteMat;
            const drawTube = Math.floor(localFrac * WORLD_CONSTANTS.tubularSegments) * indicesPerTubeSeg;
            layer.outerMeshes[c].geometry.setDrawRange(0, drawTube);
            layer.innerMeshes[c].geometry.setDrawRange(0, drawTube);
            if (layer.outerRibbonMeshes[c]) {
              layer.outerRibbonMeshes[c].userData.printVisible = show;
              layer.outerRibbonMeshes[c].userData.printMaterial = mats.freshConcreteMat;
              const drawRib = Math.floor(localFrac * WORLD_CONSTANTS.tubularSegments) * indicesPerRibbonSeg;
              layer.outerRibbonMeshes[c].geometry.setDrawRange(0, drawRib);
            }
          }
          for (const ex of layer.extras) setGroupPrintVisible(ex, layerFrac > 0.45);
        } else {
          for (let c = 0; c < curveCount; c++) {
            layer.outerMeshes[c].userData.printVisible = false;
            layer.innerMeshes[c].userData.printVisible = false;
            if (layer.outerRibbonMeshes[c]) {
              layer.outerRibbonMeshes[c].userData.printVisible = false;
            }
          }
          for (const ex of layer.extras) setGroupPrintVisible(ex, false);
        }
      }

      const curLayer = active.layers[activeLayerIdx];
      const curveCount = curLayer.curves.length;
      const activeCurveIdx = Math.min(curveCount - 1, Math.floor(layerFrac * curveCount));
      const localT = THREE.MathUtils.clamp(layerFrac * curveCount - activeCurveIdx, 0, 0.9999);
      const nozzlePt = curLayer.curves[activeCurveIdx].getPointAt(localT);

      let tx = nozzlePt.x;
      let ty = nozzlePt.y + spec.beadRadiusM * 0.9;
      let tz = nozzlePt.z;
      if (progressNorm >= 1.0) {
        tx = spec.parkX;
        ty = Math.min(WORLD_CONSTANTS.gantryBridgeY - 1.6, WORLD_CONSTANTS.bedY + spec.hullHeightM + 2.4);
        tz = -halfSpanZ + 3.2;
      }

      setGroupPrintVisible(active.deckGroup, progressNorm >= 0.92);
      setGroupPrintVisible(active.outfittingGroup, progressNorm >= 0.93);

      const rig = active.bayRig;
      if (rig) {
        if (rig.gantryVaultGroup) setGroupPrintVisible(rig.gantryVaultGroup, progressNorm >= 0.84);
        if (rig.factoryVaultRoof) setGroupPrintVisible(rig.factoryVaultRoof, progressNorm >= 0.94);
        if (rig.seaGateGroup) setGroupPrintVisible(rig.seaGateGroup, progressNorm >= 0.65);
        if (rig.basinWaterGroup) setGroupPrintVisible(rig.basinWaterGroup, progressNorm >= 0.96);
        if (rig.dockedTurtleGroup) setGroupPrintVisible(rig.dockedTurtleGroup, progressNorm >= 0.96);
        if (rig.flightDeckGroup) setGroupPrintVisible(rig.flightDeckGroup, progressNorm >= 0.94);
        if (rig.captainsDeckGroup) setGroupPrintVisible(rig.captainsDeckGroup, progressNorm >= 0.93);
        if (rig.containersGroup) setGroupPrintVisible(rig.containersGroup, progressNorm >= 0.95);
        if (rig.sternGatePort) setGroupPrintVisible(rig.sternGatePort.parent, progressNorm >= 0.6);
        if (rig.motherPortWrap) setGroupPrintVisible(rig.motherPortWrap.parent, progressNorm >= 0.95);
        if (Array.isArray(rig.interiorGroups)) {
          (rig.interiorGroups as THREE.Group[]).forEach((ig) => setGroupPrintVisible(ig, progressNorm >= 0.52));
        }
        if (rig.frontTopDoorL) setGroupPrintVisible(rig.frontTopDoorL.parent, progressNorm >= 0.92);
        if (rig.ventralBayGroup) setGroupPrintVisible(rig.ventralBayGroup, progressNorm >= 0.5);
        if (rig.dockedDuGroup) setGroupPrintVisible(rig.dockedDuGroup, progressNorm >= 0.94);
        if (rig.upperHangarGroup) setGroupPrintVisible(rig.upperHangarGroup, progressNorm >= 0.88);
        if (rig.dockedDcGroup) setGroupPrintVisible(rig.dockedDcGroup, progressNorm >= 0.95);
        if (rig.duTopDoorL) setGroupPrintVisible(rig.duTopDoorL.parent, progressNorm >= 0.92);
        if (rig.duBotDoorL) setGroupPrintVisible(rig.duBotDoorL.parent, progressNorm >= 0.15);
        if (rig.crewGroup) setGroupPrintVisible(rig.crewGroup, progressNorm >= 0.78);
        if (rig.dcTopDoor) setGroupPrintVisible(rig.dcTopDoor.parent, progressNorm >= 0.92);
        if (rig.dcBotDoorL) setGroupPrintVisible(rig.dcBotDoorL.parent, progressNorm >= 0.15);
        if (rig.turbopumpGroup) setGroupPrintVisible(rig.turbopumpGroup, progressNorm >= 0.93);
      }

      if (sim.phase === 'fab') {
        active.ballastMeshes.forEach((bm) => setGroupPrintVisible(bm, false));
      }

      // Position overhead bridge, carriage, telescoping Z-mast column & connected festoon hose!
      gantryBridge.position.x = THREE.MathUtils.clamp(tx, -railLen * 0.45, railLen * 0.45);
      gantryCarriage.position.z = THREE.MathUtils.clamp(tz, -halfSpanZ + 1.0, halfSpanZ - 1.0);
      const mastDrop = Math.max(0.8, WORLD_CONSTANTS.gantryBridgeY - ty);
      zMast.position.y = -mastDrop;
      mastCol.scale.set(1, mastDrop, 1);
      mastCol.position.y = mastDrop * 0.5 + 0.5;
      laserScanLine.visible = sim.phase === 'fab' && propsRef.current.isPlaying && progressNorm < 1.0;

      sim.lastNozzlePos.set(gantryBridge.position.x, ty, gantryCarriage.position.z);
      updateConcreteHose(sim.lastNozzlePos);
      applyPartStates();

      if (sim.phase === 'fab') {
        const displayLayer = progressNorm >= 1.0 ? total : activeLayerIdx + 1;
        propsRef.current.onFabTelemetry({
          layer: displayLayer,
          totalLayers: total,
          zHeightM: +(progressNorm * spec.hullHeightM).toFixed(2),
          concreteVolM3: +(progressNorm * spec.concreteMaxVolM3).toFixed(2),
          steelKg: spec.steelKg,
          progressPct: Math.round(progressNorm * 100),
          status:
            progressNorm >= 1.0 ? 'Ready / Armed' : propsRef.current.isPlaying ? 'Extruding 2K' : 'Paused',
        });
      }
    };

    const updateCutaway = (norm: number) => {
      if (propsRef.current.detailRenderMode === 'scad_precision' && activeScadInstance) {
        if (norm >= 0.995) {
          hullClipPlane.constant = 140;
          cutawayFrameMesh.visible = false;
        } else {
          const b = activeScadInstance.box;
          b.getSize(_vec3B);
          b.getCenter(_vec3A);
          const sliceX = THREE.MathUtils.lerp(b.min.x + 0.04, b.max.x + 0.04, norm);
          hullClipPlane.constant = sliceX;
          cutawayFrameMesh.visible = true;
          cutawayFrameMesh.scale.set(1, Math.max(0.8, _vec3B.y + 0.5), Math.max(0.8, _vec3B.z + 0.5));
          cutawayFrameMesh.position.set(sliceX, _vec3A.y, _vec3A.z);
        }
        return;
      }

      const active = vessels[sim.activeVessel];
      if (!active) return;
      const halfL = active.spec.hullLengthM * 0.54;
      if (norm >= 0.995) {
        hullClipPlane.constant = 140;
        cutawayFrameMesh.visible = false;
      } else {
        const sliceX = THREE.MathUtils.lerp(-halfL + 0.6, halfL, norm);
        hullClipPlane.constant = sliceX;
        cutawayFrameMesh.visible = true;
        cutawayFrameMesh.scale.set(1, active.spec.hullHeightM + 1.4, active.spec.hullBeamM + 1.4);
        const yCenter =
          sim.phase === 'dive'
            ? active.hullGroup.position.y + WORLD_CONSTANTS.bedY + active.spec.hullHeightM * 0.5
            : WORLD_CONSTANTS.bedY + active.spec.hullHeightM * 0.5;
        cutawayFrameMesh.position.set(sliceX, yCenter, 0);
      }
    };

    const snapOrbitAndRender = () => {
      orbit.theta = orbit.desiredTheta;
      orbit.phi = orbit.desiredPhi;
      orbit.radius = orbit.desiredRadius;
      orbit.target.copy(orbit.desiredTarget);
      const sinPhi = Math.sin(orbit.phi);
      const minCamY =
        sim.phase === 'dive'
          ? WORLD_CONSTANTS.tankFloorY + 0.5
          : sim.activeVessel === 'factory'
          ? 0.6
          : 0.35;
      camera.position.set(
        orbit.target.x + orbit.radius * sinPhi * Math.sin(orbit.theta),
        Math.max(minCamY, orbit.target.y + orbit.radius * Math.cos(orbit.phi)),
        orbit.target.z + orbit.radius * sinPhi * Math.cos(orbit.theta)
      );
      camera.lookAt(orbit.target);
      renderer.render(scene, camera);
    };

    const applyCameraPreset = (preset: CameraPreset) => {
      orbit.cameraMode = preset;

      if (propsRef.current.detailRenderMode === 'scad_precision' && activeScadInstance) {
        const sph = activeScadInstance.sphere;
        const baseRadius = THREE.MathUtils.clamp(sph.radius * 2.45, 3.0, 165.0);
        orbit.desiredTarget.copy(sph.center);
        if (preset === 'overview') {
          orbit.desiredTheta = 0.72;
          orbit.desiredPhi = 1.06;
          orbit.desiredRadius = baseRadius;
        } else if (preset === 'section') {
          orbit.desiredTheta = 1.24;
          orbit.desiredPhi = 1.08;
          orbit.desiredRadius = baseRadius * 0.85;
        } else if (preset === 'top') {
          orbit.desiredTheta = 0.04;
          orbit.desiredPhi = 0.14;
          orbit.desiredRadius = baseRadius * 1.05;
        } else if (preset === 'bow') {
          orbit.desiredTheta = 0.58;
          orbit.desiredPhi = 1.0;
          orbit.desiredRadius = baseRadius * 0.92;
        } else if (preset === 'stern') {
          orbit.desiredTheta = -1.12;
          orbit.desiredPhi = 1.02;
          orbit.desiredRadius = baseRadius * 0.92;
        } else if (preset === 'under') {
          orbit.desiredTheta = -1.0;
          orbit.desiredPhi = 1.38;
          orbit.desiredRadius = baseRadius * 0.95;
        } else if (preset === 'nozzle') {
          orbit.desiredPhi = 1.12;
          orbit.desiredRadius = baseRadius * 0.72;
        }
        if (isSoftwareGl) snapOrbitAndRender();
        return;
      }

      const spec = VESSEL_SPECS[sim.activeVessel];
      const yBias = sim.phase === 'dive' ? sim.vesselY : 0;

      const setCam = (p: { theta: number; phi: number; radius: number; target: [number, number, number] }) => {
        orbit.desiredTheta = p.theta;
        orbit.desiredPhi = p.phi;
        orbit.desiredRadius = p.radius;
        orbit.desiredTarget.set(p.target[0], p.target[1] + yBias, p.target[2]);
      };

      const isGigaYard =
        sim.phase !== 'dive' && sim.activeVessel === 'factory' && propsRef.current.manufacturingMode === 'gigayard_v2';
      if (isGigaYard && preset === 'overview') {
        setCam(getGigaYardStationPose('overview'));
        if (isSoftwareGl) snapOrbitAndRender();
        return;
      }

      if (preset === 'overview') setCam(spec.camOverview);
      else if (preset === 'section') setCam(spec.camSection);
      else if (preset === 'top') setCam(spec.camTop);
      else if (preset === 'bow') setCam(spec.camBow);
      else if (preset === 'stern') setCam(spec.camStern);
      else if (preset === 'under') setCam(spec.camUnder);
      else if (preset === 'nozzle') {
        orbit.desiredRadius = sim.phase === 'dive' ? 16.0 : 6.4;
        orbit.desiredPhi = 1.15;
      }

      if (isSoftwareGl) {
        snapOrbitAndRender();
      }
    };

    const syncEnvVisibility = () => {
      const isScad = propsRef.current.detailRenderMode === 'scad_precision';
      if (isScad) {
        (Object.keys(vessels) as VesselId[]).forEach((vid) => {
          vessels[vid].root.visible = false;
        });
        gigaYard.root.visible = false;
        gigaYard.dimensionGroup.visible = false;
        fabEnvGroup.visible = true;
        gantryGroup.visible = false;
        offshoreEnvGroup.visible = false;
        diveEnvGroup.visible = false;
        vectorGroup.visible = false;
        selectionBoxHelper.visible = false;
        bubbleSystem.visible = false;
        scadRootGroup.visible = true;
        if (scene.fog instanceof THREE.FogExp2) {
          scene.fog.density = 0.002;
        }
        return;
      }

      scadRootGroup.visible = false;
      bubbleSystem.visible = true;
      const isDive = sim.phase === 'dive';
      const isFactory = sim.activeVessel === 'factory';
      const isGigaYard = !isDive && isFactory && propsRef.current.manufacturingMode === 'gigayard_v2';
      const heloActiveOnTurtle = sim.activeVessel === 'turtle' && sim.baysCurrent.turtleHeloMode !== 'off';
      (Object.keys(vessels) as VesselId[]).forEach((vid) => {
        vessels[vid].root.visible = vid === sim.activeVessel && !(vid === 'factory' && isGigaYard);
      });
      gigaYard.root.visible = isGigaYard;
      gigaYard.dimensionGroup.visible = isGigaYard && propsRef.current.showDimensions;
      fabEnvGroup.visible = !isDive && !isFactory;
      gantryGroup.visible = !isDive && !isFactory && !heloActiveOnTurtle;
      offshoreEnvGroup.visible = !isDive && isFactory && !isGigaYard;
      diveEnvGroup.visible = isDive;
      vectorGroup.visible = isDive && propsRef.current.showVectors;
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.density = isGigaYard ? 0.0017 : 0.0042;
      }
    };

    const syncScadPrecisionView = () => {
      const mode = propsRef.current.detailRenderMode;
      syncEnvVisibility();

      if (mode !== 'scad_precision') {
        scadLoadSeq += 1;
        setScadStatus({ state: 'idle' });
        updateCutaway(propsRef.current.cutawayNorm);
        applyPartStates();
        applyCameraPreset(propsRef.current.cameraPreset);
        if (isSoftwareGl) snapOrbitAndRender();
        return;
      }

      const targetAssetId: ScadInspectAssetId =
        propsRef.current.scadInspectAsset ?? propsRef.current.activeVessel;
      const meta = SCAD_ASSETS[targetAssetId];

      if (activeScadInstance && activeScadAssetId === targetAssetId) {
        applyScadGroupViewModes(activeScadInstance.group, {
          xrayMode: propsRef.current.xrayMode,
          wireframeMode: propsRef.current.wireframeMode,
        });
        updateCutaway(propsRef.current.cutawayNorm);
        applyCameraPreset('overview');
        return;
      }

      clearActiveScadInstance();
      const seq = ++scadLoadSeq;
      setScadStatus({
        state: 'loading',
        assetId: targetAssetId,
        assetLabel: meta.label,
        scaleLabel: meta.scaleLabel,
      });

      void loadScadAssetGeometry(targetAssetId)
        .then((loaded) => {
          if (disposed || seq !== scadLoadSeq || propsRef.current.detailRenderMode !== 'scad_precision') {
            return;
          }
          const instance = createScadPrecisionMeshGroup(loaded, {
            clip: hullClipPlane,
            xrayMode: propsRef.current.xrayMode,
            wireframeMode: propsRef.current.wireframeMode,
          });
          scadRootGroup.add(instance.group);
          activeScadInstance = instance;
          activeScadAssetId = targetAssetId;

          updateCutaway(propsRef.current.cutawayNorm);
          applyCameraPreset('overview');
          setScadStatus({
            state: 'ready',
            assetId: targetAssetId,
            assetLabel: meta.label,
            scaleLabel: meta.scaleLabel,
            triangles: loaded.triangleCount,
            rawBboxMm: loaded.rawBboxMm,
          });
          if (isSoftwareGl) snapOrbitAndRender();
        })
        .catch((err: unknown) => {
          if (disposed || seq !== scadLoadSeq || propsRef.current.detailRenderMode !== 'scad_precision') {
            return;
          }
          const message = err instanceof Error ? err.message : 'Unable to fetch OpenSCAD STL';
          setScadStatus({
            state: 'error',
            assetId: targetAssetId,
            assetLabel: meta.label,
            scaleLabel: meta.scaleLabel,
            message,
          });
        });
    };

    const switchVessel = (id: VesselId, immediate = false) => {
      sim.activeVessel = id;
      (Object.keys(vessels) as VesselId[]).forEach((vid) => {
        vessels[vid].root.visible = vid === id;
      });
      syncEnvVisibility();
      const active = vessels[id];
      sim.hpaPsi = active.spec.hpaMaxPsi;

      if (sim.phase === 'dive') {
        active.cradleGroup.visible = false;
        updatePrintState(1.0);
        sim.vesselY = WORLD_CONSTANTS.waterSurfaceY - WORLD_CONSTANTS.bedY - active.spec.hullHeightM * 0.52;
        sim.vesselVelY = 0;
      } else {
        active.cradleGroup.visible = true;
        active.hullGroup.position.set(0, 0, 0);
        active.hullGroup.rotation.set(0, 0, 0);
        updatePrintState(sim.progress);
      }

      propsRef.current.onPartsLoaded(
        active.parts.map((p) => ({
          id: p.id,
          name: p.name,
          category: p.category,
          color: p.color,
          dimensionsMm: p.dimensionsMm,
          materialSpec: p.materialSpec,
          toleranceSpec: p.toleranceSpec,
          description: p.description,
          visible: true,
        }))
      );

      updateCutaway(propsRef.current.cutawayNorm);
      applyPartStates();
      if (propsRef.current.detailRenderMode !== 'scad_precision') {
        applyCameraPreset('overview');
      }
      if (immediate || isSoftwareGl) {
        snapOrbitAndRender();
      }
    };

    const setPhase = (newPhase: SimPhase) => {
      sim.phase = newPhase;
      const isDive = newPhase === 'dive';
      syncEnvVisibility();

      const active = vessels[sim.activeVessel];
      if (isDive) {
        sim.savedFabProgress = sim.progress;
        active.cradleGroup.visible = false;
        updatePrintState(1.0);
        sim.vesselY = WORLD_CONSTANTS.waterSurfaceY - WORLD_CONSTANTS.bedY - active.spec.hullHeightM * 0.52;
        sim.vesselVelY = 0;
        sim.vesselRoll = 0;
        sim.vesselPitch = 0;
        sim.hpaPsi = active.spec.hpaMaxPsi;
        active.hullGroup.position.y = sim.vesselY;
        applyCameraPreset('overview');
        orbit.desiredTarget.set(0, WORLD_CONSTANTS.waterSurfaceY - 0.5, 0);
        orbit.desiredRadius = Math.max(orbit.desiredRadius, active.spec.hullLengthM * 1.4);
        orbit.target.copy(orbit.desiredTarget);
        orbit.radius = orbit.desiredRadius;
      } else {
        active.cradleGroup.visible = true;
        active.hullGroup.position.set(0, 0, 0);
        active.hullGroup.rotation.set(0, 0, 0);
        active.ballastMeshes.forEach((g) => setGroupPrintVisible(g, false));
        updatePrintState(sim.savedFabProgress);
        applyCameraPreset(propsRef.current.cameraPreset);
      }
      updateCutaway(propsRef.current.cutawayNorm);
      applyPartStates();
      if (isSoftwareGl) {
        snapOrbitAndRender();
      }
    };

    engineRef.current = {
      switchVessel,
      setPhase,
      applyCameraPreset,
      updatePrintState,
      updateCutaway,
      updateBatteryStyle: () => {
        applyBatteryChemistryMaterials(mats, propsRef.current.batteryChemistry, sim.soc);
      },
      syncManufacturingMode: () => {
        syncEnvVisibility();
        if (sim.activeVessel === 'factory' && propsRef.current.detailRenderMode !== 'scad_precision') {
          applyCameraPreset('overview');
        }
        if (isSoftwareGl) snapOrbitAndRender();
      },
      syncScadPrecisionView,
      focusGigaYardStation: (station) => {
        if (sim.activeVessel !== 'factory' || propsRef.current.manufacturingMode !== 'gigayard_v2') return;
        const p = getGigaYardStationPose(station);
        orbit.desiredTheta = p.theta;
        orbit.desiredPhi = p.phi;
        orbit.desiredRadius = p.radius;
        orbit.desiredTarget.set(p.target[0], p.target[1], p.target[2]);
        orbit.cameraMode = 'custom';
        if (isSoftwareGl) snapOrbitAndRender();
      },
      updateXray: (xray) => {
        const op = xray ? 0.2 : 1.0;
        [
          mats.concreteOuterMat,
          mats.lightConcreteTopMat,
          mats.concreteInnerMat,
          mats.freshConcreteMat,
          mats.cathodeMat,
          mats.anodeMat,
        ].forEach((m) => {
          m.transparent = xray;
          m.opacity = op;
          m.depthWrite = !xray;
          m.needsUpdate = true;
        });
        mats.dielectricCoatMat.opacity = xray ? 0.08 : 0.24;
        mats.shearWebMat.transparent = xray;
        mats.shearWebMat.opacity = xray ? 0.65 : 1.0;
        mats.shearWebMat.needsUpdate = true;
        applyScadGroupViewModes(activeScadInstance?.group ?? null, {
          xrayMode: xray,
          wireframeMode: propsRef.current.wireframeMode,
        });
      },
      updateWireframe: (wf) => {
        [
          mats.concreteOuterMat,
          mats.lightConcreteTopMat,
          mats.concreteInnerMat,
          mats.cathodeMat,
          mats.anodeMat,
          mats.shearWebMat,
        ].forEach((m) => {
          m.wireframe = wf;
          m.needsUpdate = true;
        });
        applyScadGroupViewModes(activeScadInstance?.group ?? null, {
          xrayMode: propsRef.current.xrayMode,
          wireframeMode: wf,
        });
      },
      updatePartStates: () => {
        applyPartStates();
        if (isSoftwareGl) {
          renderer.render(scene, camera);
        }
      },
      focusPart: (partId) => {
        if (!partId) return;
        const active = vessels[sim.activeVessel];
        const part = active.parts.find((p) => p.id === partId);
        if (!part) return;
        const box = new THREE.Box3();
        part.meshes.forEach((m) => {
          if (m.visible) box.expandByObject(m);
        });
        if (!box.isEmpty()) {
          box.getCenter(_vec3A);
          box.getSize(_vec3B);
          const diag = Math.max(2.4, _vec3B.length());
          orbit.desiredTarget.copy(_vec3A);
          orbit.desiredRadius = THREE.MathUtils.clamp(diag * 1.45, 3.0, 48.0);
          orbit.cameraMode = 'custom';
          if (isSoftwareGl) {
            snapOrbitAndRender();
          }
        }
      },
      applyDivePreset: (mode) => {
        if (mode === 'surface' || mode === 'lowvis' || mode === 'unstable') {
          sim.isBlowingHpa = false;
          sim.depthHoldActive = false;
        } else if (mode === 'submerge') {
          sim.isBlowingHpa = false;
          sim.depthHoldActive = true;
          sim.targetDiveY = -1.8;
        } else if (mode === 'hpablow') {
          sim.isBlowingHpa = true;
          sim.depthHoldActive = false;
        }
      },
    };

    applyBatteryChemistryMaterials(mats, propsRef.current.batteryChemistry, sim.soc);
    switchVessel(propsRef.current.activeVessel, true);
    setPhase(propsRef.current.phase);

    // -----------------------------------------------------------------------
    // 4. Pointer Orbit & Raycast Picking
    // -----------------------------------------------------------------------
    const raycaster = new THREE.Raycaster();
    const pointerNDC = new THREE.Vector2();
    let downX = 0;
    let downY = 0;
    let prevX = 0;
    let prevY = 0;

    const pickAt = (clientX: number, clientY: number) => {
      if (propsRef.current.detailRenderMode === 'scad_precision') return;
      const active = vessels[sim.activeVessel];
      if (!active) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNDC, camera);
      const hits = raycaster.intersectObjects(active.hullGroup.children, true);
      for (const hit of hits) {
        if (!hit.object.visible) continue;
        if (hullClipPlane.distanceToPoint(hit.point) < -0.02) continue;
        const pid = hit.object.userData.partId as string | undefined;
        if (pid) {
          propsRef.current.onSelectPart(pid);
          return;
        }
      }
    };

    const onMouseDown = (e: MouseEvent) => {
      orbit.isDragging = true;
      downX = prevX = e.clientX;
      downY = prevY = e.clientY;
    };
    const onMouseMove = (e: MouseEvent) => {
      if (!orbit.isDragging) return;
      const dx = e.clientX - prevX;
      const dy = e.clientY - prevY;
      prevX = e.clientX;
      prevY = e.clientY;
      orbit.desiredTheta -= dx * 0.0065;
      orbit.desiredPhi = THREE.MathUtils.clamp(orbit.desiredPhi - dy * 0.0055, 0.08, 1.54);
    };
    const onMouseUp = (e: MouseEvent) => {
      if (orbit.isDragging && Math.hypot(e.clientX - downX, e.clientY - downY) < 5) {
        pickAt(e.clientX, e.clientY);
      }
      orbit.isDragging = false;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      orbit.desiredRadius = THREE.MathUtils.clamp(orbit.desiredRadius + e.deltaY * 0.04, 2.4, 360.0);
    };
    const onResize = () => {
      if (!container) return;
      camera.aspect = Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight);
      camera.updateProjectionMatrix();
      renderer.setSize(container.clientWidth, container.clientHeight);
    };

    renderer.domElement.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('resize', onResize);

    // -----------------------------------------------------------------------
    // 5. Animation Loop (Kinematics, Turbopumps, Concrete Battery Ion Flow & Hydrostatics)
    // -----------------------------------------------------------------------
    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || !gl.fenceSync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const updateBays = (dt: number) => {
      const target = propsRef.current.bays;
      const { next, safety } = stepSafeBayActuators(sim.baysCurrent, target, dt);
      sim.baysCurrent = next;
      const cur = next;

      const sKey = `${safety.interlockActive}|${safety.warnings.join(';')}`;
      if (sKey !== lastSafetyKey) {
        lastSafetyKey = sKey;
        propsRef.current.onSafetyStatus?.(safety);
      }

      const activeSpecs = VESSEL_SPECS;

      // Animate v2 4-Station Coastal Giga-Yard (Station 4 Stepped Test Lock, Goliath Crane & ec³ Brick Conveyor!)
      if (gigaYard.root.visible) {
        const flood = cur.factoryBasinFlood;
        gigaYard.lockWater.visible = flood > 0.008;
        gigaYard.lockWater.scale.y = Math.max(0.001, flood);
        gigaYard.lockGate.rotation.z = -cur.factorySeaGate * 1.59;

        const gtBase = gigaYard.testTurtleBasePos;
        const surfY = gigaYard.lockFloorY + flood * gigaYard.lockWaterMaxH;
        const floatY = Math.max(gtBase.y, Math.min(gtBase.y + 4.4, surfY - 5.2));
        const bob = flood > 0.3 ? Math.sin(sim.time * 1.4) * 0.1 * Math.min(1, (flood - 0.3) * 2) : 0;
        const launchX = gtBase.x + cur.factoryVesselLaunch * 68.0;
        gigaYard.testTurtleWrap.position.set(launchX, floatY + bob, gtBase.z);

        const showLeak = cur.factoryLeakScan > 0.15 && flood > 0.25;
        gigaYard.leakRing.visible = showLeak;
        if (showLeak) {
          gigaYard.leakRing.position.set(launchX, floatY + 1.2 + (0.5 + 0.5 * Math.sin(sim.time * 1.8)) * 9.5, 0);
        }
        // Subtle Goliath crane ISO cartridge lowering hover + continuous ec³ Battery Brick conveyor
        gigaYard.craneModule.position.y = -8.5 + Math.sin(sim.time * 0.9) * 1.1;
        for (let b = 0; b < gigaYard.brickConveyorItems.length; b++) {
          const item = gigaYard.brickConveyorItems[b];
          const offset = ((sim.time * 1.8 + b * 4.2) % 25.2);
          item.position.x = -108 + offset;
        }
      }

      // Apply Stationary Entirely-Underwater Seabed Factory Kinematics (1-Atm Dry Print / Flood / -36m Dive Check / Lock Launch / Drain & Reprint!)
      const fRig = vessels.factory.bayRig;
      if (fRig) {
        // 1. Permanently Stationary on Coastal Bedrock (ZERO floating bobbing or hull vertical shift!)
        if (sim.activeVessel === 'factory' && sim.phase === 'fab') {
          vessels.factory.hullGroup.position.y = 0;
        }

        // 2. Retractable 3DCP Gantry Bridge & Watertight Forward Vault Door
        const stow = cur.factoryGantryStow;
        const printSweepX =
          cur.factoryReprintMode > 0.1
            ? Math.sin(sim.time * 1.15) * 14.5
            : Math.sin(sim.time * 0.45) * 7.5;
        const deployX = FACTORY_LAYOUT.basinCenterX + printSweepX;
        const vaultParkX = 30.2;
        fRig.factoryGantryBridge.position.x = THREE.MathUtils.lerp(deployX, vaultParkX, stow);
        fRig.factoryGantryTrolley.position.z =
          stow < 0.15 ? Math.cos(sim.time * (cur.factoryReprintMode > 0.1 ? 1.8 : 0.7)) * 8.2 : 0;
        const doorCloseFrac = THREE.MathUtils.clamp((stow - 0.55) / 0.45, 0, 1);
        fRig.factoryVaultDoor.position.y = THREE.MathUtils.lerp(
          fRig.vaultDoorOpenY as number,
          fRig.vaultDoorClosedY as number,
          doorCloseFrac
        );
        fRig.factoryReprintBeam.visible = cur.factoryReprintMode > 0.25 && stow < 0.15;

        // 3. Stationary Armored Pressure Vault Roof with Acrylic Skylights (Cutaway Toggle for Clear Interior View!)
        const roofAllowed = propsRef.current.partVisibility['pressure_roof'] !== false;
        fRig.factoryVaultRoof.visible = roofAllowed && cur.factoryRoofCutaway < 0.75;
        fRig.factoryVaultRoof.position.y = cur.factoryRoofCutaway * 6.0;

        // 4. Full-Width West Subsea Pressure-Lock Launch Gate (Closed 0° / Open 91° Flat Below Sill)
        fRig.factorySeaGate.rotation.z = cur.factorySeaGate * 1.59;

        // 5. Independent Internal Chamber Water (0% Bone-Dry 1-Atm <-> 60% Leak Test <-> 100% -36m Equalized Flood!)
        const flood = cur.factoryBasinFlood;
        const basinVisAllowed = propsRef.current.partVisibility['basin_water'] !== false;
        fRig.factoryBasinWater.visible = basinVisAllowed && flood > 0.008;
        fRig.factoryBasinWater.scale.y = Math.max(0.001, flood);

        // 6. Real 48m Turtle Floating, -36m Dive-Testing, Leak-Testing, or Swimming Out Subsea Pressure-Lock!
        const tBase = fRig.turtleBasePos as THREE.Vector3;
        const basinSurfY = (fRig.basinFloorY as number) + flood * (fRig.basinWaterMaxH as number);
        const floatKeelY = Math.max(tBase.y, Math.min(tBase.y + 4.4, basinSurfY - 6.1));
        const diveDropY = cur.factoryVesselDiveTest * 3.8;
        const activeKeelY = Math.max(tBase.y, floatKeelY - diveDropY);
        const bob = flood > 0.32 ? Math.sin(sim.time * 1.35) * 0.12 * Math.min(1, (flood - 0.32) * 2) : 0;
        const launchX = tBase.x - cur.factoryVesselLaunch * 58.0;
        fRig.dockedTurtleWrap.position.set(launchX, activeKeelY + bob, tBase.z);

        // 7. Acoustic & Dielectric Leak-Test Scan Perimeter Ring
        const showLeak = cur.factoryLeakScan > 0.15 && flood > 0.3;
        fRig.factoryLeakRing.visible = showLeak;
        if (showLeak) {
          const scanWave = 0.5 + 0.5 * Math.sin(sim.time * 1.85);
          fRig.factoryLeakRing.position.set(launchX, activeKeelY + 1.0 + scanWave * 12.6, 0);
        }
      }

      // Apply Turtle Kinematics (108° Flight Deck Hatches, Heavy-Lift Helo Landing/Container Stacking, & Bidirectional Mother Launch!)
      const tRig = vessels.turtle.bayRig;
      if (tRig) {
        // Swing 108° outward (1.885 rad) so hatches lean completely clear of 2-high 8× 40-ft stacked & slung containers!
        tRig.turtleShroudL.rotation.x = cur.turtleTopShroud * 1.885;
        tRig.turtleShroudR.rotation.x = -cur.turtleTopShroud * 1.885;

        // Show crisp CAP-437 Flight Deck "H" overlay cleanly when hatches are sealed flush!
        const flightDeckAllowed = propsRef.current.partVisibility['flight_deck_helo'] !== false;
        if (tRig.flightDeckPadOverlay) {
          tRig.flightDeckPadOverlay.visible =
            flightDeckAllowed && sim.progress >= 0.94 && cur.turtleTopShroud < 0.06;
        }

        // Heavy-Lift Twin-Rotor Cargo Helicopter: Land on closed H Flight Deck OR Hover/Deliver/Stack 40-ft Containers!
        if (
          sim.activeVessel === 'turtle' &&
          sim.phase === 'fab' &&
          propsRef.current.detailRenderMode !== 'scad_precision'
        ) {
          gantryGroup.visible = cur.turtleHeloMode === 'off';
        }
        if (tRig.turtleHeloWrap) {
          const heloMode = cur.turtleHeloMode;
          const showHelo = flightDeckAllowed && sim.progress >= 0.96 && heloMode !== 'off';
          tRig.turtleHeloWrap.visible = showHelo;
          if (showHelo) {
            const landedPos = tRig.heloLandedPos as THREE.Vector3;
            const hoverPos = tRig.heloHoverPos as THREE.Vector3;
            const deliverMode = heloMode === 'deliver';
            tRig.heloSlingGroup.visible = deliverMode;

            // If hatches are still closing before landing, hold hover 6.5m above the H pad until flush!
            const targetX = deliverMode ? hoverPos.x : landedPos.x;
            const targetY = deliverMode
              ? hoverPos.y + Math.sin(sim.time * 1.35) * 0.65
              : cur.turtleTopShroud < 0.08
              ? landedPos.y
              : landedPos.y + 6.5;
            const targetZ = deliverMode ? hoverPos.z : landedPos.z;

            const heloLerp = Math.min(1, dt * 3.8);
            tRig.turtleHeloWrap.position.x = THREE.MathUtils.lerp(tRig.turtleHeloWrap.position.x, targetX, heloLerp);
            tRig.turtleHeloWrap.position.y = THREE.MathUtils.lerp(tRig.turtleHeloWrap.position.y, targetY, heloLerp);
            tRig.turtleHeloWrap.position.z = THREE.MathUtils.lerp(tRig.turtleHeloWrap.position.z, targetZ, heloLerp);
            // Subtle hover bank/pitch when slinging 40-ft ISO container
            tRig.turtleHeloWrap.rotation.z = deliverMode ? Math.sin(sim.time * 1.1) * 0.025 : 0;
            tRig.turtleHeloWrap.rotation.x = deliverMode ? Math.cos(sim.time * 0.9) * 0.02 : 0;

            const rotorOmega = deliverMode ? 15.5 : 8.5;
            tRig.heloRotorF.rotation.y += dt * rotorOmega;
            tRig.heloRotorR.rotation.y -= dt * rotorOmega;
          }
        }

        // Bow gates swing outward forward (-Z rotation -> +X), Stern gates swing outward aft (+Z rotation -> -X)
        tRig.bowGatePort.rotation.z = -cur.turtleBowGatePort * 1.59;
        tRig.bowGateStbd.rotation.z = -cur.turtleBowGateStbd * 1.59;
        tRig.sternGatePort.rotation.z = cur.turtleSternGatePort * 1.59;
        tRig.sternGateStbd.rotation.z = cur.turtleSternGateStbd * 1.59;

        const mpTravel = cur.turtleMotherPortTravel; // -1 = out stern (-33m), 0 = docked midship, +1 = out bow (+33m)
        const mpBase = tRig.motherPortBasePos as THREE.Vector3;
        tRig.motherPortWrap.position.set(
          mpBase.x + mpTravel * 33.0,
          mpBase.y + (Math.abs(mpTravel) > 0.2 ? Math.sin(sim.time * 1.8) * 0.08 * Math.abs(mpTravel) : 0),
          mpBase.z
        );

        const msTravel = cur.turtleMotherStbdTravel;
        const msBase = tRig.motherStbdBasePos as THREE.Vector3;
        tRig.motherStbdWrap.position.set(
          msBase.x + msTravel * 33.0,
          msBase.y + (Math.abs(msTravel) > 0.2 ? Math.sin(sim.time * 1.8 + 1.2) * 0.08 * Math.abs(msTravel) : 0),
          msBase.z
        );
      }

      // Apply Mother Kinematics (Front-Top UAV, Ventral Sliding Pocket Doors + Daughter-U, Upper Hangar + Daughter-C!)
      const mRig = vessels.mother.bayRig;
      if (mRig) {
        mRig.frontTopDoorL.rotation.x = cur.motherFrontTop * 1.66;
        mRig.frontTopDoorR.rotation.x = -cur.motherFrontTop * 1.66;
        mRig.canisterRack.position.y = (mRig.canisterRackBaseY as number) + cur.motherFrontTop * 0.44;

        // Floor-safe horizontal sliding pocket doors (retract outward along ±Z into lower struts!)
        mRig.pocketDoorL.position.z = cur.motherBottomPocketDoor * 1.44;
        mRig.pocketDoorR.position.z = -cur.motherBottomPocketDoor * 1.44;

        // Daughter-U (Below Mother) telescoping drop & swim-out
        const duRel = cur.motherReleaseDaughterU;
        const dropFrac = Math.min(1, duRel * 2.0);
        const slideFrac = Math.max(0, (duRel - 0.32) / 0.68);
        const duBase = mRig.duBasePos as THREE.Vector3;
        const duBob = duRel > 0.4 ? Math.sin(sim.time * 2.2) * 0.05 * slideFrac : 0;
        mRig.dockedDuWrap.position.set(
          duBase.x - slideFrac * 7.4,
          duBase.y - dropFrac * 0.72 + duBob,
          duBase.z
        );

        // Internal Hangar Hatches + Stern Ramp (angled down cleanly) + Daughter-C (Inside Mother) Launch!
        mRig.hangarHatchL.rotation.x = cur.motherHangarHatch * 1.36;
        mRig.hangarHatchR.rotation.x = -cur.motherHangarHatch * 1.36;
        mRig.sternRamp.rotation.z = cur.motherSternRamp * 1.72;

        const dcRel = cur.motherReleaseDaughterC;
        const dcBase = mRig.dcBasePos as THREE.Vector3;
        const dcBob = dcRel > 0.5 ? Math.sin(sim.time * 1.9 + 0.7) * 0.04 * dcRel : 0;
        mRig.dockedDcWrap.position.set(
          dcBase.x - dcRel * 8.8,
          dcBase.y - Math.max(0, dcRel - 0.4) * 1.6 + dcBob,
          dcBase.z
        );
      }

      // Apply Daughter-U Kinematics
      const duRig = vessels.daughter_u.bayRig;
      if (duRig) {
        duRig.duTopDoorL.rotation.x = cur.duTop * 1.43;
        duRig.duTopDoorR.rotation.x = -cur.duTop * 1.43;
        duRig.topPayload.position.y =
          WORLD_CONSTANTS.bedY + activeSpecs.daughter_u.hullHeightM - 0.14 + cur.duTop * 0.26;

        duRig.duBotDoorL.rotation.x = -cur.duBottom * 1.36;
        duRig.duBotDoorR.rotation.x = cur.duBottom * 1.36;
        duRig.dropPod.position.y = WORLD_CONSTANTS.bedY + 0.17 - cur.duBottom * 0.46;
      }

      // Apply Daughter-C Kinematics (72° canopies, 81° internal cabin floor access hatch & 70° bow hatch!)
      const dcRig = vessels.daughter_c.bayRig;
      if (dcRig) {
        dcRig.dcCanopyL.rotation.x = cur.dcCanopy * 1.26;
        dcRig.dcCanopyR.rotation.x = -cur.dcCanopy * 1.26;
        dcRig.dcFloorHatch.rotation.z = -cur.dcFloorHatch * 1.42;
        dcRig.dcTopDoor.rotation.z = -cur.dcTop * 1.22;
        dcRig.gearCrate.position.y =
          WORLD_CONSTANTS.bedY + activeSpecs.daughter_c.hullHeightM - 0.18 + cur.dcTop * 0.22;
        dcRig.dcBotDoorL.rotation.x = -cur.dcBottom * 1.36;
        dcRig.dcBotDoorR.rotation.x = cur.dcBottom * 1.36;
        dcRig.diverPod.position.y = WORLD_CONSTANTS.bedY + 0.23 - cur.dcBottom * 0.44;
      }
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const rawDt = Math.min(0.4, (now - lastTime) * 0.001 || 0.016);
      const dt = Math.min(0.05, rawDt);
      lastTime = now;
      sim.time += dt;

      updateBays(dt);

      // Live Structural Concrete Battery Electrochemistry & Ion Migration
      const chem = BATTERY_CHEMISTRIES[propsRef.current.batteryChemistry];
      const cMode = propsRef.current.batteryCircuitMode;
      const effectiveMode: BatteryCircuitMode =
        sim.pumpLevel > 0.1 && cMode === 'standby' ? 'discharge' : cMode;
      let activeAmps = 0;
      if (effectiveMode === 'charge') {
        sim.soc = Math.min(1.0, sim.soc + dt * 0.03 * (chem.isCapacitive ? 1.5 : 0.75));
        activeAmps = sim.soc < 0.999 ? chem.chargeAmps : 0;
      } else if (effectiveMode === 'discharge') {
        const loadMul = 1 + sim.pumpLevel * 0.8;
        sim.soc = Math.max(0.08, sim.soc - dt * 0.025 * loadMul * (chem.isCapacitive ? 1.0 : 0.55));
        activeAmps = sim.soc > 0.081 ? -(chem.dischargeAmps * loadMul) : 0;
      }
      applyBatteryChemistryMaterials(mats, chem.id, sim.soc);

      const activeVesselRes = vessels[sim.activeVessel];
      stepVesselIonFlow(
        activeVesselRes?.ionSystem,
        effectiveMode,
        propsRef.current.showIons && sim.progress >= 0.95,
        sim.time,
        dt
      );

      if (now - sim.lastBatteryEmit > 220) {
        sim.lastBatteryEmit = now;
        const energies = computeFleetConcreteEnergyKwh(chem.id);
        const stackVoltageV = chem.isCapacitive
          ? THREE.MathUtils.lerp(chem.minV, chem.maxV, sim.soc)
          : THREE.MathUtils.lerp(chem.minV, chem.maxV, Math.pow(sim.soc, 0.3));
        propsRef.current.onBatteryTelemetry?.({
          chemistry: chem.id,
          circuitMode: effectiveMode,
          socPct: +(sim.soc * 100).toFixed(1),
          stackVoltageV: +stackVoltageV.toFixed(1),
          currentAmps: +activeAmps.toFixed(1),
          vesselEnergyKwh: energies[sim.activeVessel],
          fleetEnergyKwh: energies.fleetTotal,
          energyDensityWhM3: chem.energyWhM3,
          compressiveMpa: chem.strengthMpa,
          esrMohm: chem.esrMohm,
          cycles: chem.cycles,
        });
      }

      // Rotate offshore wind turbine blades continuously when coastal environment is visible
      if (offshoreEnvGroup.visible) {
        windRotor.rotation.x += dt * 0.9;
      }

      // Smooth turbopump spooling, impeller rotation, and aft flow wake rings
      const activeRig = activeVesselRes?.bayRig;
      const factoryPumping =
        sim.activeVessel === 'factory' &&
        Math.abs(propsRef.current.bays.factoryBasinFlood - sim.baysCurrent.factoryBasinFlood) > 0.015;
      const targetPump = factoryPumping ? 1 : sim.baysCurrent.pumpThrottle;
      sim.pumpLevel += (targetPump - sim.pumpLevel) * Math.min(1, dt * 4.5);
      if (activeRig) {
        const isDaughter = sim.activeVessel === 'daughter_u' || sim.activeVessel === 'daughter_c';
        const maxOmega = isDaughter ? 18.0 : 10.5;
        if (sim.pumpLevel > 0.01 && Array.isArray(activeRig.pumpImpellers)) {
          const dSpin = dt * sim.pumpLevel * maxOmega;
          for (let i = 0; i < activeRig.pumpImpellers.length; i++) {
            (activeRig.pumpImpellers[i] as THREE.Object3D).rotation.x += dSpin;
          }
        }
        if (Array.isArray(activeRig.pumpPlumes)) {
          const showPlume = sim.pumpLevel > 0.05;
          for (let i = 0; i < activeRig.pumpPlumes.length; i++) {
            const plume = activeRig.pumpPlumes[i] as THREE.Group;
            plume.visible = showPlume;
            if (showPlume) {
              for (let r = 0; r < plume.children.length; r++) {
                const ring = plume.children[r] as THREE.Mesh;
                const baseX = (ring.userData.baseX as number) ?? ring.position.x;
                const phaseIdx = (ring.userData.phaseIdx as number) ?? r;
                const travel = ((sim.time * (1.2 + sim.pumpLevel * 2.2) + phaseIdx * 0.33) % 1) * 0.48;
                ring.position.x = baseX - travel;
              }
            }
          }
        }
      }

      if (sim.phase === 'fab') {
        const { isPlaying, printSpeed } = propsRef.current;
        if (isPlaying && sim.progress < 1.0) {
          sim.progress = Math.min(1.0, sim.progress + dt * 0.014 * printSpeed);
          updatePrintState(sim.progress);
          if (now - sim.lastHudEmit > 110 || sim.progress >= 1.0) {
            sim.lastHudEmit = now;
            propsRef.current.onProgressSync(sim.progress, sim.progress < 1.0);
          }
        }
      } else {
        const active = vessels[sim.activeVessel];
        const spec = active.spec;
        const H = spec.hullHeightM;
        const bTarget = propsRef.current.ballastTarget;

        let floodingNow = false;
        let blowingNow = false;
        const pumpBoost = 1 + sim.pumpLevel * 1.4;
        for (let z = 0; z < 3; z++) {
          const diff = bTarget[z] - sim.ballastFill[z];
          const rate = (sim.isBlowingHpa ? 0.95 : 0.35) * pumpBoost;
          if (Math.abs(diff) > 0.002) {
            sim.ballastFill[z] += Math.sign(diff) * Math.min(Math.abs(diff), rate * dt);
            if (diff > 0) floodingNow = true;
            else blowingNow = true;
          } else {
            sim.ballastFill[z] = bTarget[z];
          }
        }
        sim.isFlooding = floodingNow;
        if (sim.isBlowingHpa && !blowingNow) sim.isBlowingHpa = false;

        const keelYWorld = sim.vesselY + WORLD_CONSTANTS.bedY;
        const rawSubDepth = Math.max(0, WORLD_CONSTANTS.waterSurfaceY - keelYWorld);
        const keelDepthM = rawSubDepth * (rawSubDepth > H ? spec.depthScale * 0.45 : 1.0);
        const atmPressure = 1 + (1025 * 9.81 * keelDepthM) / 101325;

        if (blowingNow && sim.hpaPsi > 120) {
          sim.hpaPsi = Math.max(120, sim.hpaPsi - dt * (sim.isBlowingHpa ? 520 : 120) * atmPressure);
        } else if (keelDepthM < H * 1.05 && sim.hpaPsi < spec.hpaMaxPsi) {
          sim.hpaPsi = Math.min(spec.hpaMaxPsi, sim.hpaPsi + dt * 95);
        }

        const totalMass =
          spec.dryMassKg +
          sim.ballastFill[0] * spec.zoneCapKg[0] +
          sim.ballastFill[1] * spec.zoneCapKg[1] +
          sim.ballastFill[2] * spec.zoneCapKg[2];
        const subFrac = THREE.MathUtils.clamp((WORLD_CONSTANTS.waterSurfaceY - keelYWorld) / H, 0, 1);
        const displacedMass = spec.maxDispKg * Math.pow(subFrac, 0.92);
        let netBuoyancyN = (displacedMass - totalMass) * 9.81;

        if (sim.depthHoldActive && subFrac >= 0.99) {
          const depthErr = sim.targetDiveY - sim.vesselY;
          netBuoyancyN += depthErr * totalMass * 1.4 - sim.vesselVelY * totalMass * 1.8;
        }

        const dragN =
          -sim.vesselVelY * Math.abs(sim.vesselVelY) * totalMass * 0.45 - sim.vesselVelY * totalMass * 1.35;
        sim.vesselVelY += ((netBuoyancyN + dragN) / totalMass) * dt;
        sim.vesselY += sim.vesselVelY * dt;

        const minY = WORLD_CONSTANTS.tankFloorY - WORLD_CONSTANTS.bedY + 0.35;
        if (sim.vesselY < minY) {
          sim.vesselY = minY;
          sim.vesselVelY = Math.max(0, sim.vesselVelY);
        }

        const telemetry = computeHydrostatics(
          sim.activeVessel,
          sim.ballastFill,
          keelDepthM,
          sim.hpaPsi,
          sim.isBlowingHpa
        );
        const surfaceFactor = Math.max(0, 1 - Math.pow(subFrac, 4));
        const swellRoll = Math.sin(sim.time * 1.35) * 0.025 * (0.25 + surfaceFactor);
        const instabilityList = telemetry.gmT < 0 ? THREE.MathUtils.clamp(-telemetry.gmT * 1.55, 0.18, 0.52) : 0;
        const targetRoll = swellRoll + instabilityList;
        const targetPitch =
          THREE.MathUtils.clamp(sim.vesselVelY * 0.075, -0.18, 0.18) +
          Math.cos(sim.time * 1.1) * 0.015 * surfaceFactor;

        sim.vesselRoll += (targetRoll - sim.vesselRoll) * Math.min(1, dt * 3.5);
        sim.vesselPitch += (targetPitch - sim.vesselPitch) * Math.min(1, dt * 4.0);

        active.hullGroup.position.y = sim.vesselY;
        active.hullGroup.rotation.x = sim.vesselRoll;
        active.hullGroup.rotation.z = sim.vesselPitch;

        const { selectedPartId, isolationMode, partVisibility, showVectors } = propsRef.current;
        const ballastAllowed =
          (isolationMode === 'solo' && selectedPartId ? selectedPartId === 'ballast_zones' : true) &&
          (partVisibility['ballast_zones'] !== undefined ? partVisibility['ballast_zones'] : true);

        for (let z = 0; z < 3; z++) {
          const fill = sim.ballastFill[z];
          const grp = active.ballastMeshes[z];
          if (!grp) continue;
          grp.visible = fill > 0.02 && ballastAllowed;
          grp.scale.y = Math.max(0.05, fill);
          grp.traverse((n) => {
            if ((n as THREE.Mesh).isMesh) {
              n.userData.printVisible = fill > 0.02;
              n.visible = fill > 0.02 && ballastAllowed;
            }
          });
        }

        vectorGroup.visible = showVectors;
        if (showVectors) {
          const baseY = sim.vesselY + WORLD_CONSTANTS.bedY;
          const m1 = sim.ballastFill[0] * spec.zoneCapKg[0];
          const m2 = sim.ballastFill[1] * spec.zoneCapKg[1];
          const m3 = sim.ballastFill[2] * spec.zoneCapKg[2];
          const KG = (spec.dryMassKg * spec.kgDryFrac * H + m1 * 0.14 * H + m2 * 0.5 * H + m3 * 0.87 * H) / totalMass;
          const KB = subFrac < 0.98 ? 0.34 * H * Math.max(0.25, subFrac) + 0.1 * H : 0.44 * H;
          const BM_T = spec.bmSurfaceM * surfaceFactor;

          cgMarker.position.set(0, baseY + KG, 0);
          cgArrow.position.copy(cgMarker.position);
          cbMarker.position.set(0, baseY + KB, 0);
          cbArrow.position.copy(cbMarker.position);
          metaRing.position.set(0, baseY + KB + BM_T, 0);
          (metaRing.material as THREE.MeshBasicMaterial).color.setHex(telemetry.gmT >= 0 ? 0x10b981 : 0xf43f5e);
        }

        const posAttr = waterSurfaceMesh.geometry.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < posAttr.count; i++) {
          const bx = waterBasePositions[i * 3];
          const bz = waterBasePositions[i * 3 + 2];
          posAttr.setY(i, Math.sin(bx * 0.35 + sim.time * 1.8) * 0.09 + Math.cos(bz * 0.45 + sim.time * 1.4) * 0.07);
        }
        posAttr.needsUpdate = true;

        if (now - sim.lastHudEmit > 120) {
          sim.lastHudEmit = now;
          propsRef.current.onDiveTelemetry(telemetry);
        }
      }

      // Dive Bubbles
      const spawnBlow = sim.phase === 'dive' && sim.isBlowingHpa;
      const spawnVent = sim.phase === 'dive' && sim.isFlooding;
      const activeSpec = VESSEL_SPECS[sim.activeVessel];
      for (let i = 0; i < BUBBLE_COUNT; i++) {
        bubbleLifetimes[i] -= dt * (spawnBlow ? 1.1 : 0.75);
        if (bubbleLifetimes[i] <= 0) {
          if (spawnBlow || spawnVent) {
            bubbleLifetimes[i] = 0.6 + Math.random() * 1.0;
            const rx = (Math.random() - 0.5) * activeSpec.hullLengthM * 0.62;
            const side = Math.random() < 0.5 ? -1 : 1;
            bubblePositions[i * 3] = rx;
            bubblePositions[i * 3 + 1] =
              vessels[sim.activeVessel].hullGroup.position.y +
              WORLD_CONSTANTS.bedY +
              (spawnBlow ? 0.2 : activeSpec.hullHeightM - 0.1);
            bubblePositions[i * 3 + 2] = side * activeSpec.hullBeamM * 0.34;
            bubbleVelocities[i].set((Math.random() - 0.5) * 0.6, 2.0 + Math.random() * 2.0, side * 0.5);
          } else {
            bubblePositions[i * 3 + 1] = -80;
          }
        } else if (bubblePositions[i * 3 + 1] > -20) {
          bubblePositions[i * 3] += bubbleVelocities[i].x * dt;
          bubblePositions[i * 3 + 1] += bubbleVelocities[i].y * dt;
          bubblePositions[i * 3 + 2] += bubbleVelocities[i].z * dt;
          if (bubblePositions[i * 3 + 1] >= WORLD_CONSTANTS.waterSurfaceY) {
            bubblePositions[i * 3 + 1] = -80;
            bubbleLifetimes[i] = 0;
          }
        }
      }
      bubbleSystem.geometry.attributes.position.needsUpdate = true;

      if (orbit.cameraMode === 'nozzle') {
        if (sim.phase === 'dive') {
          orbit.desiredTarget.set(0, sim.vesselY + WORLD_CONSTANTS.bedY + activeSpec.hullHeightM * 0.5, 0);
        } else {
          orbit.desiredTarget.copy(sim.lastNozzlePos);
          if (!orbit.isDragging) orbit.desiredTheta += 0.0022;
        }
      }
      const damp = 1 - Math.exp(-7.5 * rawDt);
      orbit.theta += (orbit.desiredTheta - orbit.theta) * damp;
      orbit.phi += (orbit.desiredPhi - orbit.phi) * damp;
      orbit.radius += (orbit.desiredRadius - orbit.radius) * damp;
      orbit.target.lerp(orbit.desiredTarget, damp);

      const sinPhi = Math.sin(orbit.phi);
      const minCamY =
        sim.phase === 'dive'
          ? WORLD_CONSTANTS.tankFloorY + 0.5
          : sim.activeVessel === 'factory'
          ? 0.6
          : 0.35;
      camera.position.set(
        orbit.target.x + orbit.radius * sinPhi * Math.sin(orbit.theta),
        Math.max(minCamY, orbit.target.y + orbit.radius * Math.cos(orbit.phi)),
        orbit.target.z + orbit.radius * sinPhi * Math.cos(orbit.theta)
      );
      camera.lookAt(orbit.target);

      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      renderer.domElement.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      renderer.domElement.removeEventListener('wheel', onWheel);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      clearActiveScadInstance();
      (Object.values(vessels) as VesselBuildResult[]).forEach((v) => disposeObject3D(v.root));
      disposeObject3D(gigaYard.root);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <>
      <div
        ref={mountRef}
        data-testid="cad-viewport"
        className="fixed inset-0 w-full h-full cursor-grab active:cursor-grabbing"
      />
      {props.detailRenderMode === 'scad_precision' && scadStatus.state !== 'idle' && (
        <div
          data-testid="scad-stl-status-badge"
          className="fixed top-11 left-1/2 -translate-x-1/2 z-30 pointer-events-none px-3 py-1.5 rounded-full cad-panel flex items-center gap-2 text-[11px] max-w-[92vw]"
        >
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              scadStatus.state === 'ready'
                ? 'bg-emerald-400'
                : scadStatus.state === 'loading'
                ? 'bg-sky-400 animate-pulse'
                : 'bg-amber-400'
            }`}
          />
          {scadStatus.state === 'loading' && (
            <span className="text-sky-200 font-medium truncate">
              Loading OpenSCAD Manifold STL · {scadStatus.assetLabel}…
            </span>
          )}
          {scadStatus.state === 'ready' && (
            <span className="text-slate-100 font-medium truncate">
              <strong className="text-emerald-300">OpenSCAD Manifold STL</strong> · {scadStatus.assetLabel}
              {scadStatus.triangles ? (
                <span className="mono text-sky-300 ml-1.5">
                  ({scadStatus.triangles.toLocaleString()} tris
                  {scadStatus.rawBboxMm
                    ? ` · ${scadStatus.rawBboxMm[0]}×${scadStatus.rawBboxMm[1]}×${scadStatus.rawBboxMm[2]} mm`
                    : ''}
                  )
                </span>
              ) : null}
            </span>
          )}
          {scadStatus.state === 'error' && (
            <span className="text-amber-200 font-medium truncate">
              <strong className="text-amber-300">OpenSCAD STL Pending Build</strong> · {scadStatus.assetLabel} (run{' '}
              <code className="mono text-sky-300">scad/build.sh</code>)
            </span>
          )}
        </div>
      )}
    </>
  );
};
