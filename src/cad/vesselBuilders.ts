import * as THREE from 'three';
import {
  buildConformalCollectorMeshGeometry,
  buildOffsetContourCurve,
  createLoftedRibbonGeometry,
  createMarineBmsUnit,
  createVesselIonAndNanoSystem,
  deriveBatterySubCurves,
  mergeIndexedGeometries,
  type BatteryWallMaterials,
  type VesselIonSystem,
} from './batteryWall';
import {
  buildDaughterCLayerCurve,
  buildDaughterCPlanShape,
  buildDaughterULayerCurve,
  buildDaughterUPlanShape,
  buildMotherLayerContours,
  buildMotherPlanShape,
  buildShearWebCurve,
  buildTurtleCarapacePlanShape,
  buildTurtleLayerContours,
  getDaughterCSection,
  getDaughterUSection,
  getLocalHullHalfWidthAtX,
  getMotherSection,
  getTurtleSection,
  type LayerContour,
} from './geometry';
import { buildIsoContainerOverlay } from './overlays';
import {
  DAUGHTER_C_LAYOUT,
  FACTORY_LAYOUT,
  ISO_CONTAINERS,
  MOTHER_LAYOUT,
  TURTLE_LAYOUT,
  VESSEL_SPECS,
  WORLD_CONSTANTS,
} from './specs';
import {
  createContainerCorrugatedTexture,
  createDimensionLabelSprite,
  createFlightDeckTexture,
} from './textures';
import { buildTurtleInteriorComplex } from './turtleInterior';
import {
  createBallastManifoldAssembly,
  createRimDrivePodAssembly,
  createScaledTurbopumpAssembly,
} from './turbopump';
import type { BuildMode, PartDescriptor, VesselCadSpec, VesselId } from './types';

export type SharedCadMaterials = BatteryWallMaterials;

export interface RuntimeLayer {
  curves: THREE.CatmullRomCurve3[];
  outerMeshes: THREE.Mesh[];
  outerRibbonMeshes: THREE.Mesh[];
  innerMeshes: THREE.Mesh[];
  baseOuterMat: THREE.MeshStandardMaterial;
  extras: THREE.Object3D[];
}

export interface RuntimePart extends PartDescriptor {
  visible: boolean;
  meshes: THREE.Mesh[];
}

export interface VesselBuildResult {
  spec: VesselCadSpec;
  root: THREE.Group;
  cradleGroup: THREE.Group;
  hullGroup: THREE.Group;
  dimensionGroup: THREE.Group;
  iso20Group: THREE.Group;
  iso40Group: THREE.Group;
  layers: RuntimeLayer[];
  deckGroup: THREE.Group;
  outfittingGroup: THREE.Group;
  ballastMeshes: THREE.Group[];
  ionSystem?: VesselIonSystem;
  parts: RuntimePart[];
  bayRig: Record<string, any>;
}

export interface BatteryWallParts {
  pDielectric: RuntimePart;
  pOuter: RuntimePart;
  pCathode: RuntimePart;
  pWebs: RuntimePart;
  pElectrolyte: RuntimePart;
  pAnode: RuntimePart;
  pCollectors: RuntimePart;
  pInner: RuntimePart;
}

export function createPartDef(partsArray: RuntimePart[], def: PartDescriptor): RuntimePart {
  const part: RuntimePart = { ...def, visible: true, meshes: [] };
  partsArray.push(part);
  return part;
}

export function registerToPart(vesselId: VesselId, part: RuntimePart | null, obj3d: THREE.Object3D) {
  if (!part) return;
  obj3d.traverse((node) => {
    if ((node as THREE.Mesh).isMesh) {
      const m = node as THREE.Mesh;
      m.userData.partId = part.id;
      m.userData.vesselId = vesselId;
      m.userData.origMaterial = m.material;
      if (!part.meshes.includes(m)) {
        part.meshes.push(m);
      }
    }
  });
}

export function createBatteryWallPartDefs(
  parts: RuntimePart[],
  spec: VesselCadSpec,
  outerName: string,
  outerDesc: string
): BatteryWallParts {
  const pDielectric = createPartDef(parts, {
    id: 'marine_dielectric',
    name: 'Outer Marine Dielectric Seal',
    category: 'Battery Wall',
    color: '#475569',
    dimensionsMm: '4 mm Polyurea + Fiberglass-Epoxy Barrier (>20 kV/mm)',
    materialSpec: 'Hydrophobic Marine Dielectric Isolation Skin',
    toleranceSpec: 'Zero seawater short-circuit isolation',
    description:
      'Electrically isolates the 3D-printed concrete battery hull from conductive seawater while preventing chloride ingress and waterlogging.',
  });
  const pOuter = createPartDef(parts, {
    id: 'outer_shell',
    name: outerName,
    category: 'Battery Wall',
    color: '#cbd5e1',
    dimensionsMm: `${Math.round(spec.hullLengthM * 1000).toLocaleString()} × ${Math.round(spec.hullBeamM * 1000).toLocaleString()} × ${Math.round(spec.hullHeightM * 1000).toLocaleString()} mm (${spec.wallThicknessOuterMm}mm skin)`,
    materialSpec: `${spec.mixLabel} · Watertight Lofted + Overlapping 3DCP Ribs`,
    toleranceSpec: `${spec.totalLayers} lifts @ ${spec.layerHeightMm} mm · Zero air slits`,
    description: outerDesc,
  });
  const pCathode = createPartDef(parts, {
    id: 'cathode_concrete',
    name: 'Conductive Carbon-Cement Cathode (+)',
    category: 'Battery Wall',
    color: '#fb923c',
    dimensionsMm: `45 mm Carbon-Black / Ni-CF Mortar Electrode`,
    materialSpec: 'Percolating Carbon-Cement Composite (54 / 46 MPa)',
    toleranceSpec: 'Embedded behind outer UHPC armor skin',
    description:
      'Active positive structural concrete electrode printed directly inside the outer hull wall. Stores charge across its fractal carbon-cement pore network.',
  });
  const pWebs = createPartDef(parts, {
    id: 'shear_webs',
    name: 'Sinusoidal 3DCP Electrolyte Shear-Web',
    category: 'Battery Wall',
    color: '#d4a359',
    dimensionsMm: `${spec.airGapLabel} · Corrugated Porous Separator Truss`,
    materialSpec: 'Non-Conductive Glass-Fiber Mortar Warren Truss',
    toleranceSpec: 'Carries hull shear + separates (+) & (−) electrodes',
    description:
      'Continuous extruded zigzag concrete truss linking outer and inner skins while holding aqueous electrolyte and preventing internal short circuits.',
  });
  const pElectrolyte = createPartDef(parts, {
    id: 'electrolyte_core',
    name: 'Aqueous KCl / KOH Electrolyte & Ions',
    category: 'Battery Wall',
    color: '#06b6d4',
    dimensionsMm: 'Saturated Inter-Web Ion Transport Channel (K⁺ / OH⁻)',
    materialSpec: 'Alkaline Aqueous Pore Electrolyte + Fractal Carbon Webs',
    toleranceSpec: '1.2 V/cell aqueous window · 12-cell BMS balanced',
    description:
      'Saturates the sinusoidal separator channels between carbon-cement electrodes so amber K⁺ cations and cyan OH⁻ anions shuttle cleanly during charge/discharge.',
  });
  const pAnode = createPartDef(parts, {
    id: 'anode_concrete',
    name: 'Conductive Carbon-Cement Anode (−)',
    category: 'Battery Wall',
    color: '#38bdf8',
    dimensionsMm: '45 mm Symmetrical Carbon / Fe-Cement Electrode',
    materialSpec: 'Conductive Carbon-Cement Negative Plate',
    toleranceSpec: 'Backed by inner UHPC structural containment liner',
    description:
      'Negative structural concrete electrode facing the inner containment wall, delivering structural compressive strength and continuous volumetric energy storage.',
  });
  const pCollectors = createPartDef(parts, {
    id: 'collector_busbars',
    name: 'Embedded Collector Meshes & Marine BMS',
    category: 'Battery Wall',
    color: '#f97316',
    dimensionsMm: 'Woven Ni/Fe-Carbon Grids · Copper (+) & Cyan (−) Busbars',
    materialSpec: 'Low-ESR Embedded Mesh + 12-Cell Active Balancer BMS',
    toleranceSpec: '28 mΩ (ec³) / 85 mΩ (Ni-Fe) stack ESR',
    description:
      'Embedded woven current collector grids and top hull-crest busbars tie the entire structural concrete hull into the vessel Marine BMS and propulsion/hotel DC bus.',
  });
  const pInner = createPartDef(parts, {
    id: 'inner_shell',
    name: 'Inner 3DCP UHPC Containment Shell',
    category: 'Battery Wall',
    color: '#94a3b8',
    dimensionsMm: `${spec.wallThicknessInnerMm} mm Watertight Inner Concrete Liner`,
    materialSpec: 'Basalt-UHPC + Inner Dielectric Liner',
    toleranceSpec: 'Seals battery core from cabins, hangars & ballast',
    description:
      'Watertight inner 3D-printed concrete shell isolating the active battery wall from crew quarters, internal vessel bays, and floodable ballast chambers.',
  });

  return {
    pDielectric,
    pOuter,
    pCathode,
    pWebs,
    pElectrolyte,
    pAnode,
    pCollectors,
    pInner,
  };
}

export function addDimensionCallout(
  group: THREE.Group,
  start: THREE.Vector3,
  end: THREE.Vector3,
  labelText: string,
  colorHex = 0x38bdf8,
  cssColor = '#38bdf8',
  labelOffset = new THREE.Vector3(0, 0.35, 0),
  spriteScale = 1.0
) {
  const mat = new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: 0.9 });
  const dir = new THREE.Vector3().subVectors(end, start).normalize();
  const up = Math.abs(dir.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const tick = new THREE.Vector3()
    .crossVectors(dir, up)
    .normalize()
    .multiplyScalar(0.22 * Math.max(0.35, spriteScale));

  const pts = [
    start,
    end,
    start.clone().add(tick),
    start.clone().sub(tick),
    end.clone().add(tick),
    end.clone().sub(tick),
  ];
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  group.add(new THREE.LineSegments(geo, mat));

  const mid = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5).add(labelOffset);
  const sprite = createDimensionLabelSprite(labelText, cssColor, spriteScale);
  sprite.position.copy(mid);
  group.add(sprite);
}

export function createClippedSteelMat(clip: THREE.Plane) {
  return new THREE.MeshStandardMaterial({
    color: 0x93c5fd,
    roughness: 0.32,
    metalness: 0.85,
    emissive: 0x0c4a6e,
    emissiveIntensity: 0.18,
    clippingPlanes: [clip],
  });
}

export function createTendonMat(clip: THREE.Plane) {
  return new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    roughness: 0.28,
    metalness: 0.88,
    emissive: 0x78350f,
    emissiveIntensity: 0.2,
    clippingPlanes: [clip],
  });
}

/**
 * Extrudes a flat horizontal deck slab from a 2D planform shape (in X-Z coordinates)
 * with optional rectangular cutouts, guaranteeing ZERO overhang outside tapered hulls.
 */
export function createPlanDeckSlab(
  outerShape: THREE.Shape,
  thicknessM: number,
  topY: number,
  mat: THREE.Material,
  holes: { xMin: number; xMax: number; zMin: number; zMax: number }[] = []
): THREE.Mesh {
  for (const h of holes) {
    const hole = new THREE.Path();
    hole.moveTo(h.xMin, h.zMin);
    hole.lineTo(h.xMax, h.zMin);
    hole.lineTo(h.xMax, h.zMax);
    hole.lineTo(h.xMin, h.zMax);
    hole.closePath();
    outerShape.holes.push(hole);
  }
  const geo = new THREE.ExtrudeGeometry(outerShape, {
    depth: thicknessM,
    bevelEnabled: false,
  });
  // ExtrudeGeometry extrudes along +Z from 0..depth; rotateX(+PI/2) maps shape (x, y) -> (x, 0, y) and extrude +Z -> -Y!
  geo.rotateX(Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = topY;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Shared watertight 8-layer structural concrete battery wall builder.
 * - Full mode: builds per-layer lofted ribbons + overlapping 3DCP filament beads + cathode/anode/electrolyte/collector layers
 *   supporting smooth drawRange print replay and individual Part Inspector isolation.
 * - Docked mode: builds the EXACT same 8-layer watertight hull geometry merged cleanly by material (~8 draw calls total)
 *   so nested Mothers & Daughters inside Turtle look 100% authentic and slice cleanly in CAD Cutaway X at 60 FPS!
 */
export function buildLayeredBatteryHull(opts: {
  vesselId: VesselId;
  spec: VesselCadSpec;
  mats: SharedCadMaterials;
  hullGroup: THREE.Group;
  mode: BuildMode;
  wallParts: BatteryWallParts | null;
  getLayerContours: (v: number) => { outer: LayerContour[]; inner: LayerContour[] };
  shearZigzags: number;
  lightTopThresholdV: number;
  onLayerBuilt?: (i: number, v: number, extras: THREE.Object3D[]) => void;
}): {
  layers: RuntimeLayer[];
  ionSystem?: VesselIonSystem;
} {
  const {
    vesselId,
    spec,
    mats,
    hullGroup,
    mode,
    wallParts,
    getLayerContours,
    shearZigzags,
    lightTopThresholdV,
    onLayerBuilt,
  } = opts;

  const isDocked = mode === 'docked';
  const totalLayers = isDocked ? Math.max(14, Math.round(spec.totalLayers * 0.42)) : spec.totalLayers;
  const segs = isDocked ? 44 : WORLD_CONSTANTS.tubularSegments;
  const subSamples = isDocked ? 36 : 56;
  const radialSegs = isDocked ? 5 : WORLD_CONSTANTS.radialSegments;

  const layers: RuntimeLayer[] = [];
  const allSampleOuter: THREE.CatmullRomCurve3[] = [];
  const allSampleInner: THREE.CatmullRomCurve3[] = [];
  // Group collector curves by contiguous topological regime (prevents cross-hull flying wires!)
  const posCollectorGroups: { curve: THREE.CatmullRomCurve3; closed: boolean }[][] = [];
  const negCollectorGroups: { curve: THREE.CatmullRomCurve3; closed: boolean }[][] = [];
  let activeRegimeKey = '';
  let curPosGroup: { curve: THREE.CatmullRomCurve3; closed: boolean }[] = [];
  let curNegGroup: { curve: THREE.CatmullRomCurve3; closed: boolean }[] = [];

  // Merged buffers for docked mode (ultra-fast rendering of real nested vessels)
  const dockedOuterMainGeos: THREE.BufferGeometry[] = [];
  const dockedOuterTopGeos: THREE.BufferGeometry[] = [];
  const dockedDielectricGeos: THREE.BufferGeometry[] = [];
  const dockedCathodeGeos: THREE.BufferGeometry[] = [];
  const dockedWebGeos: THREE.BufferGeometry[] = [];
  const dockedElecGeos: THREE.BufferGeometry[] = [];
  const dockedAnodeGeos: THREE.BufferGeometry[] = [];
  const dockedInnerGeos: THREE.BufferGeometry[] = [];

  let prevOuter: LayerContour[] | null = null;
  let prevInner: LayerContour[] | null = null;
  let prevDielectric: LayerContour[] | null = null;
  let prevCathode: LayerContour[] | null = null;
  let prevElec: LayerContour[] | null = null;
  let prevAnode: LayerContour[] | null = null;

  const dielectricOutM = Math.max(0.012, spec.beadRadiusM * 0.62);

  for (let i = 0; i < totalLayers; i++) {
    const v = i / (totalLayers - 1);
    const { outer, inner } = getLayerContours(v);
    const baseOuterMat = v >= lightTopThresholdV ? mats.lightConcreteTopMat : mats.concreteOuterMat;

    const currDielectric: LayerContour[] = [];
    const currCathode: LayerContour[] = [];
    const currElec: LayerContour[] = [];
    const currAnode: LayerContour[] = [];

    const outerMeshes: THREE.Mesh[] = [];
    const outerRibbonMeshes: THREE.Mesh[] = [];
    const innerMeshes: THREE.Mesh[] = [];
    const extras: THREE.Object3D[] = [];

    const canLoft =
      prevOuter !== null &&
      prevOuter.length === outer.length &&
      outer.every((c, idx) => c.closed === prevOuter![idx].closed);

    for (let cIdx = 0; cIdx < outer.length; cIdx++) {
      const oCont = outer[cIdx];
      const iCont = inner[cIdx];
      const closed = oCont.closed;

      const sub = deriveBatterySubCurves(oCont.curve, iCont.curve, subSamples, closed);
      const dCurve = buildOffsetContourCurve(oCont.curve, iCont.curve, dielectricOutM, subSamples, closed);

      currDielectric.push({ curve: dCurve, closed });
      currCathode.push({ curve: sub.cathode, closed });
      currElec.push({ curve: sub.electrolyte, closed });
      currAnode.push({ curve: sub.anode, closed });

      if (cIdx === 0 && i % 3 === 0) {
        allSampleOuter.push(oCont.curve);
        allSampleInner.push(iCont.curve);
      }
      if (cIdx === 0) {
        const regimeKey = `${outer.length}_${closed ? 'C' : 'O'}`;
        if (regimeKey !== activeRegimeKey) {
          if (curPosGroup.length >= 2) {
            posCollectorGroups.push(curPosGroup);
            negCollectorGroups.push(curNegGroup);
          }
          curPosGroup = [];
          curNegGroup = [];
          activeRegimeKey = regimeKey;
        }
        if (i % 3 === 0 || i === totalLayers - 1) {
          curPosGroup.push({ curve: sub.cathode, closed });
          curNegGroup.push({ curve: sub.anode, closed });
        }
      }

      if (isDocked) {
        // Watertight lofted bands + subtle ridge tubes merged into unified docked hull
        if (canLoft && prevOuter && prevInner && prevDielectric && prevCathode && prevElec && prevAnode) {
          const oRib = createLoftedRibbonGeometry(prevOuter[cIdx].curve, oCont.curve, segs, closed, 10, 0, 0.35);
          if (v >= lightTopThresholdV) dockedOuterTopGeos.push(oRib);
          else dockedOuterMainGeos.push(oRib);

          dockedDielectricGeos.push(
            createLoftedRibbonGeometry(prevDielectric[cIdx].curve, dCurve, segs, closed, 4, 0, 0.25)
          );
          dockedCathodeGeos.push(
            createLoftedRibbonGeometry(prevCathode[cIdx].curve, sub.cathode, segs, closed, 8, 0, 0.35)
          );
          dockedElecGeos.push(
            createLoftedRibbonGeometry(prevElec[cIdx].curve, sub.electrolyte, segs, closed, 6, 0, 0.25)
          );
          dockedAnodeGeos.push(
            createLoftedRibbonGeometry(prevAnode[cIdx].curve, sub.anode, segs, closed, 8, 0, 0.35)
          );
          dockedInnerGeos.push(
            createLoftedRibbonGeometry(prevInner[cIdx].curve, iCont.curve, segs, closed, 8, 0, 0.35)
          );
        }
        // Subtle extruded 3DCP horizontal ridges every 2nd layer on docked hulls
        if (i % 2 === 0 || i === totalLayers - 1) {
          const beadGeo = new THREE.TubeGeometry(oCont.curve, segs, spec.beadRadiusM * 0.92, radialSegs, closed);
          if (v >= lightTopThresholdV) dockedOuterTopGeos.push(beadGeo);
          else dockedOuterMainGeos.push(beadGeo);
        }
        if (i % 3 === 0) {
          const wCurve = buildShearWebCurve(oCont.curve, iCont.curve, Math.round(shearZigzags * 0.6), closed);
          dockedWebGeos.push(new THREE.TubeGeometry(wCurve, 44, spec.beadRadiusM * 0.52, 4, closed));
        }
      } else {
        // Full interactive fabrication mode: overlapping mortar beads + watertight lofted ribbons per layer
        const oBeadMesh = new THREE.Mesh(
          new THREE.TubeGeometry(oCont.curve, segs, spec.beadRadiusM, radialSegs, closed),
          baseOuterMat
        );
        oBeadMesh.castShadow = i % 2 === 0;
        oBeadMesh.receiveShadow = true;
        hullGroup.add(oBeadMesh);
        outerMeshes.push(oBeadMesh);
        registerToPart(vesselId, wallParts?.pOuter ?? null, oBeadMesh);

        const iBeadMesh = new THREE.Mesh(
          new THREE.TubeGeometry(iCont.curve, segs, spec.beadRadiusM * 0.88, radialSegs, closed),
          mats.concreteInnerMat
        );
        hullGroup.add(iBeadMesh);
        innerMeshes.push(iBeadMesh);
        registerToPart(vesselId, wallParts?.pInner ?? null, iBeadMesh);

        if (canLoft && prevOuter && prevInner && prevDielectric && prevCathode && prevElec && prevAnode) {
          // Watertight continuous outer UHPC skin (zero see-through slits on steep slopes!)
          const oRibbon = new THREE.Mesh(
            createLoftedRibbonGeometry(prevOuter[cIdx].curve, oCont.curve, segs, closed, 10, 0, 0.25),
            baseOuterMat
          );
          oRibbon.receiveShadow = true;
          hullGroup.add(oRibbon);
          outerRibbonMeshes.push(oRibbon);
          registerToPart(vesselId, wallParts?.pOuter ?? null, oRibbon);

          // Watertight inner UHPC containment skin
          const iRibbon = new THREE.Mesh(
            createLoftedRibbonGeometry(prevInner[cIdx].curve, iCont.curve, segs, closed, 8, 0, 0.25),
            mats.concreteInnerMat
          );
          hullGroup.add(iRibbon);
          extras.push(iRibbon);
          registerToPart(vesselId, wallParts?.pInner ?? null, iRibbon);

          // Layer 1: Conformal Outer Marine Dielectric Seal
          const dRibbon = new THREE.Mesh(
            createLoftedRibbonGeometry(prevDielectric[cIdx].curve, dCurve, segs, closed, 6, 0, 0.25),
            mats.dielectricCoatMat
          );
          hullGroup.add(dRibbon);
          extras.push(dRibbon);
          registerToPart(vesselId, wallParts?.pDielectric ?? null, dRibbon);

          // Layer 4: Conductive Carbon-Cement Cathode (+)
          const cRibbon = new THREE.Mesh(
            createLoftedRibbonGeometry(prevCathode[cIdx].curve, sub.cathode, segs, closed, 8, 0, 0.25),
            mats.cathodeMat
          );
          hullGroup.add(cRibbon);
          extras.push(cRibbon);
          registerToPart(vesselId, wallParts?.pCathode ?? null, cRibbon);

          // Layer 5b: Glowing Aqueous KCl/KOH Electrolyte Channel
          const eRibbon = new THREE.Mesh(
            createLoftedRibbonGeometry(prevElec[cIdx].curve, sub.electrolyte, segs, closed, 6, 0, 0.25),
            mats.electrolyteFluidMat
          );
          hullGroup.add(eRibbon);
          extras.push(eRibbon);
          registerToPart(vesselId, wallParts?.pElectrolyte ?? null, eRibbon);

          // Layer 6: Conductive Carbon-Cement Anode (-)
          const aRibbon = new THREE.Mesh(
            createLoftedRibbonGeometry(prevAnode[cIdx].curve, sub.anode, segs, closed, 8, 0, 0.25),
            mats.anodeMat
          );
          hullGroup.add(aRibbon);
          extras.push(aRibbon);
          registerToPart(vesselId, wallParts?.pAnode ?? null, aRibbon);
        }

        // Layer 5a: Sinusoidal 3DCP Electrolyte Shear-Web Truss
        if (i % 2 === 0 || i === totalLayers - 1) {
          const wCurve = buildShearWebCurve(oCont.curve, iCont.curve, shearZigzags, closed);
          const wMesh = new THREE.Mesh(
            new THREE.TubeGeometry(wCurve, Math.max(56, shearZigzags * 2), spec.beadRadiusM * 0.56, 5, closed),
            mats.shearWebMat
          );
          hullGroup.add(wMesh);
          extras.push(wMesh);
          registerToPart(vesselId, wallParts?.pWebs ?? null, wMesh);
        }
      }
    }

    if (onLayerBuilt) {
      onLayerBuilt(i, v, extras);
    }

    if (!isDocked) {
      layers.push({
        curves: outer.map((c) => c.curve),
        outerMeshes,
        outerRibbonMeshes,
        innerMeshes,
        baseOuterMat,
        extras,
      });
    }

    prevOuter = outer;
    prevInner = inner;
    prevDielectric = currDielectric;
    prevCathode = currCathode;
    prevElec = currElec;
    prevAnode = currAnode;
  }

  // Finalize merged meshes in docked mode
  if (isDocked) {
    const addMerged = (geos: THREE.BufferGeometry[], mat: THREE.Material, cast = false) => {
      if (geos.length === 0) return;
      const m = new THREE.Mesh(mergeIndexedGeometries(geos), mat);
      m.castShadow = cast;
      m.receiveShadow = true;
      hullGroup.add(m);
      geos.forEach((g) => g.dispose());
    };
    addMerged(dockedOuterMainGeos, mats.concreteOuterMat, true);
    addMerged(dockedOuterTopGeos, mats.lightConcreteTopMat, true);
    addMerged(dockedDielectricGeos, mats.dielectricCoatMat, false);
    addMerged(dockedCathodeGeos, mats.cathodeMat, false);
    addMerged(dockedWebGeos, mats.shearWebMat, false);
    addMerged(dockedElecGeos, mats.electrolyteFluidMat, false);
    addMerged(dockedAnodeGeos, mats.anodeMat, false);
    addMerged(dockedInnerGeos, mats.concreteInnerMat, false);
  }

  // Layer 3 & 7: Embedded Positive (+) Copper & Negative (-) Tin-Copper Collector Grids (per regime, ZERO stray wires!)
  if (curPosGroup.length >= 2) {
    posCollectorGroups.push(curPosGroup);
    negCollectorGroups.push(curNegGroup);
  }
  const wireR = Math.max(0.006, spec.beadRadiusM * 0.2);
  const busR = Math.max(0.012, spec.beadRadiusM * 0.36);
  const wireCount = isDocked ? 8 : 14;
  for (let gIdx = 0; gIdx < posCollectorGroups.length; gIdx++) {
    const posGeo = buildConformalCollectorMeshGeometry(posCollectorGroups[gIdx], wireCount, wireR, busR);
    const negGeo = buildConformalCollectorMeshGeometry(negCollectorGroups[gIdx], wireCount, wireR, busR);
    if (posGeo.attributes.position && posGeo.attributes.position.count > 0) {
      const posMesh = new THREE.Mesh(posGeo, mats.collectorPosMat);
      hullGroup.add(posMesh);
      registerToPart(vesselId, wallParts?.pCollectors ?? null, posMesh);
      if (!isDocked && layers.length > 0) layers[layers.length - 1].extras.push(posMesh);
    }
    if (negGeo.attributes.position && negGeo.attributes.position.count > 0) {
      const negMesh = new THREE.Mesh(negGeo, mats.collectorNegMat);
      hullGroup.add(negMesh);
      registerToPart(vesselId, wallParts?.pCollectors ?? null, negMesh);
      if (!isDocked && layers.length > 0) layers[layers.length - 1].extras.push(negMesh);
    }
  }

  // Live K+/OH- Ion Migration & Fractal Carbon Nanonetwork (active full vessel only)
  let ionSystem: VesselIonSystem | undefined;
  if (!isDocked && allSampleOuter.length > 0) {
    const pSize = vesselId === 'turtle' ? 0.24 : vesselId === 'mother' ? 0.14 : 0.065;
    ionSystem = createVesselIonAndNanoSystem(
      allSampleOuter,
      allSampleInner,
      mats.hullClipPlane,
      vesselId === 'turtle' ? 300 : 200,
      pSize
    );
    hullGroup.add(ionSystem.group);
    if (layers.length > 0) {
      layers[layers.length - 1].extras.push(ionSystem.group);
    }
  }

  return { layers, ionSystem };
}

/**
 * Builds a bolted marine perimeter hatch coaming frame with recessed dark EPDM double-lip
 * weather/watertight rubber seal strip and perimeter SHCS flange bolts.
 */
function createBoltedHatchCoaming(opts: {
  centerX: number;
  y: number;
  centerZ?: number;
  lengthM: number;
  widthM: number;
  frameWidthM: number;
  frameHeightM: number;
  boltCountX: number;
  boltCountZ: number;
  clip: THREE.Plane;
  upsideDown?: boolean;
  includeBolts?: boolean;
}): THREE.Group {
  const {
    centerX,
    y,
    centerZ = 0,
    lengthM,
    widthM,
    frameWidthM,
    frameHeightM,
    boltCountX,
    boltCountZ,
    clip,
    upsideDown = false,
    includeBolts = true,
  } = opts;

  const grp = new THREE.Group();
  grp.position.set(centerX, y, centerZ);
  const dirY = upsideDown ? -1 : 1;

  const coamingMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.36,
    metalness: 0.78,
    clippingPlanes: [clip],
  });
  const epdmMat = new THREE.MeshStandardMaterial({
    color: 0x0b0f17,
    roughness: 0.92,
    metalness: 0.05,
    clippingPlanes: [clip],
  });
  const boltMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.24,
    metalness: 0.88,
    clippingPlanes: [clip],
  });

  const halfL = lengthM * 0.5;
  const halfW = widthM * 0.5;
  const outerL = lengthM + frameWidthM * 2;
  const sealW = Math.max(0.008, frameWidthM * 0.32);
  const sealH = frameHeightM * 0.38;

  // Longitudinal coaming rails (+Z/-Z) + recessed inner EPDM seal strips
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(outerL, frameHeightM, frameWidthM), coamingMat);
    rail.position.set(0, 0, side * (halfW + frameWidthM * 0.5));
    grp.add(rail);

    const seal = new THREE.Mesh(new THREE.BoxGeometry(lengthM + sealW * 2, sealH, sealW), epdmMat);
    seal.position.set(0, dirY * (frameHeightM * 0.5 + sealH * 0.35), side * (halfW + sealW * 0.65));
    grp.add(seal);
  }

  // Transverse coaming rails (+X/-X) + recessed inner EPDM seal strips
  for (const endSign of [-1, 1]) {
    const endBar = new THREE.Mesh(new THREE.BoxGeometry(frameWidthM, frameHeightM, widthM), coamingMat);
    endBar.position.set(endSign * (halfL + frameWidthM * 0.5), 0, 0);
    grp.add(endBar);

    const endSeal = new THREE.Mesh(new THREE.BoxGeometry(sealW, sealH, widthM), epdmMat);
    endSeal.position.set(endSign * (halfL + sealW * 0.65), dirY * (frameHeightM * 0.5 + sealH * 0.35), 0);
    grp.add(endSeal);
  }

  // Perimeter stainless SHCS flange bolts
  if (includeBolts) {
    const boltR = Math.max(0.006, Math.min(0.022, frameWidthM * 0.19));
    const boltH = Math.max(0.006, frameHeightM * 0.45);
    const boltGeo = new THREE.CylinderGeometry(boltR, boltR, boltH, 6);
    const boltY = dirY * (frameHeightM * 0.5 + boltH * 0.42);
    const railZ = halfW + frameWidthM * 0.64;
    const endX = halfL + frameWidthM * 0.64;

    for (const side of [-1, 1]) {
      for (let i = 0; i < boltCountX; i++) {
        const bx = boltCountX <= 1 ? 0 : -halfL + (i / (boltCountX - 1)) * lengthM;
        const b = new THREE.Mesh(boltGeo, boltMat);
        b.position.set(bx, boltY, side * railZ);
        grp.add(b);
      }
    }
    for (const endSign of [-1, 1]) {
      for (let j = 1; j < boltCountZ - 1; j++) {
        const bz = -halfW + (j / (boltCountZ - 1)) * widthM;
        const b = new THREE.Mesh(boltGeo, boltMat);
        b.position.set(endSign * endX, boltY, bz);
        grp.add(b);
      }
    }
  }

  return grp;
}

/**
 * Builds a high-detail ISO 1161 deck corner twist-lock socket assembly with welded foundation plate,
 * chamfered corner casting pocket, forged rotating amber locking cone, and side release lever.
 */
function createIso1161TwistLockSocket(clip: THREE.Plane): THREE.Group {
  const grp = new THREE.Group();
  const baseSteelMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.45,
    metalness: 0.78,
    clippingPlanes: [clip],
  });
  const pocketSteelMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.34,
    metalness: 0.84,
    clippingPlanes: [clip],
  });
  const lockConeMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.28,
    metalness: 0.72,
    clippingPlanes: [clip],
  });
  const handleTipMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    roughness: 0.4,
    metalness: 0.25,
    clippingPlanes: [clip],
  });

  // Deck foundation weldment plate
  const basePlate = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.045, 0.28), baseSteelMat);
  basePlate.position.set(0, -0.055, 0);
  grp.add(basePlate);

  // ISO 1161 forged socket housing (178 × 118 × 162 mm proportions)
  const housing = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.11, 0.19), pocketSteelMat);
  housing.position.set(0, 0.015, 0);
  grp.add(housing);

  // Dark stadium-slot recess collar on top face
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.022, 12), baseSteelMat);
  collar.position.set(0, 0.075, 0);
  grp.add(collar);

  // Rotating forged amber twist-lock cone (rotated 45° in locked position)
  const cone = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.068, 0.058), lockConeMat);
  cone.position.set(0, 0.108, 0);
  cone.rotation.y = Math.PI / 4;
  grp.add(cone);

  // Side manual twist-lock actuation lever + red safety knob
  const lever = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.14, 8), pocketSteelMat);
  lever.rotation.x = Math.PI / 2;
  lever.position.set(0, 0.015, 0.13);
  grp.add(lever);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), handleTipMat);
  knob.position.set(0, 0.015, 0.2);
  grp.add(knob);

  return grp;
}

/**
 * Builds subtle Giga-Yard v2 2.8m segmental precast ring-joint seam ribs conforming
 * flush to Turtle's outer hull contour on both Port and Starboard flanks.
 */
function createTurtlePrecastRingSeams(clip: THREE.Plane): THREE.Group {
  const seamsGroup = new THREE.Group();
  const seamMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.72,
    metalness: 0.24,
    clippingPlanes: [clip],
  });

  const ringStationsX = [-19.6, -16.8, -14.0, -11.2, -8.4, -5.6, -2.8, 0.0, 2.8, 5.6, 8.4, 11.2, 14.0, 16.8];
  const vSamplesLower = [0.06, 0.14, 0.24, 0.36, 0.48];
  const vSamplesUpper = [0.51, 0.62, 0.74, 0.85, 0.96];

  for (const x of ringStationsX) {
    for (const side of [-1, 1]) {
      // Lower outer sponson precast ring seam
      const lowPts: THREE.Vector3[] = [];
      for (const v of vSamplesLower) {
        const s = getTurtleSection(v, 0);
        if (s.mode === 'through_tunnel' && x >= s.midAft + 0.15 && x <= s.midFore - 0.15) {
          lowPts.push(new THREE.Vector3(x, s.y, side * (s.outerZ + 0.02)));
        }
      }
      if (lowPts.length >= 2) {
        const lowGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(lowPts), 12, 0.024, 5, false);
        seamsGroup.add(new THREE.Mesh(lowGeo, seamMat));
      }

      // Upper carapace precast ring seam
      const upPts: THREE.Vector3[] = [];
      for (const v of vSamplesUpper) {
        const s = getTurtleSection(v, 0);
        if (s.mode === 'single' && x >= s.sternShoulderX + 0.2 && x <= s.bowShoulderX - 0.2) {
          upPts.push(new THREE.Vector3(x, s.y, side * (s.halfW + 0.022)));
        }
      }
      if (upPts.length >= 2) {
        const upGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(upPts), 12, 0.024, 5, false);
        seamsGroup.add(new THREE.Mesh(upGeo, seamMat));
      }
    }
  }

  return seamsGroup;
}

/**
 * Telescoping overhead hoist yoke & V-chock docking cradle connecting Mother's ventral moonpool rails
 * cleanly to the REAL docked Daughter-U hull (4.80m × 1.75m × 1.18m).
 */
function createHoistYokeCradle(clip: THREE.Plane): THREE.Group {
  const yoke = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.4,
    metalness: 0.78,
    clippingPlanes: [clip],
  });
  const clampMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.35,
    metalness: 0.6,
    clippingPlanes: [clip],
  });

  // Relative to Daughter-U keel at Y=0 -> top of Daughter-U is Y=1.18, Mother hoist rail is at Y=1.48
  const trolleyBar = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.08, 0.92), steelMat);
  trolleyBar.position.set(0, 1.44, 0);
  yoke.add(trolleyBar);

  for (const sx of [-1.05, 1.05]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 0.16), steelMat);
    post.position.set(sx, 1.26, 0);
    yoke.add(post);

    const saddleBridge = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.07, 0.96), steelMat);
    saddleBridge.position.set(sx, 1.12, 0);
    yoke.add(saddleBridge);

    for (const side of [-1, 1]) {
      const jawArm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.2, 0.09), clampMat);
      jawArm.position.set(sx, 1.04, side * 0.44);
      jawArm.rotation.x = side * 0.45;
      yoke.add(jawArm);
    }
  }

  const centerRam = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.048, 0.32, 10), clampMat);
  centerRam.position.set(0, 1.3, 0);
  yoke.add(centerRam);

  return yoke;
}

export function buildZonedBallastVolumes(
  parentGroup: THREE.Group,
  spec: VesselCadSpec,
  mats: SharedCadMaterials
): THREE.Group[] {
  const z1Group = new THREE.Group();
  const z2Group = new THREE.Group();
  const z3Group = new THREE.Group();
  parentGroup.add(z1Group, z2Group, z3Group);

  const len = spec.hullLengthM * 0.62;
  if (spec.id === 'factory') {
    // Z1: Massive 2.4m cellular keel raft ballast beneath dock floor (7,400 t)
    const raftBallast = new THREE.Mesh(new THREE.BoxGeometry(64.0, 1.8, 32.0), mats.ballastMatZ1);
    raftBallast.position.set(-1.0, WORLD_CONSTANTS.bedY + 1.15, 0);
    z1Group.add(raftBallast);

    for (const side of [-1, 1]) {
      const wz = side * FACTORY_LAYOUT.wingWallCenterZ;
      // Z2: Lower wing-wall submergence tanks (8,200 t)
      const wLow = new THREE.Mesh(new THREE.BoxGeometry(62.0, 9.5, 1.85), mats.ballastMatZ2);
      wLow.position.set(-2.0, WORLD_CONSTANTS.bedY + 7.5, wz);
      z2Group.add(wLow);

      // Z3: Upper wing-wall trim & submergence crown tanks (2,800 t)
      const wHigh = new THREE.Mesh(new THREE.BoxGeometry(58.0, 6.2, 1.85), mats.ballastMatZ3);
      wHigh.position.set(-2.0, WORLD_CONSTANTS.bedY + 17.5, wz);
      z3Group.add(wHigh);
    }
  } else if (spec.id === 'turtle') {
    for (const side of [-1, 1]) {
      const m1 = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 36.0, 14), mats.ballastMatZ1);
      m1.rotation.z = Math.PI / 2;
      m1.position.set(0, WORLD_CONSTANTS.bedY + 1.05, side * TURTLE_LAYOUT.outerSponsonCenterZ);
      z1Group.add(m1);

      const m2 = new THREE.Mesh(new THREE.BoxGeometry(32.0, 3.2, 0.85), mats.ballastMatZ2);
      m2.position.set(0, WORLD_CONSTANTS.bedY + 4.4, side * TURTLE_LAYOUT.outerSponsonCenterZ);
      z2Group.add(m2);

      const m3 = new THREE.Mesh(new THREE.BoxGeometry(28.0, 1.3, 0.85), mats.ballastMatZ3);
      m3.position.set(0, WORLD_CONSTANTS.bedY + 10.2, side * 8.4);
      m3.rotation.x = side * 0.42;
      z3Group.add(m3);
    }
  } else if (spec.id === 'mother') {
    for (const side of [-1, 1]) {
      const m1 = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 12.2, 14), mats.ballastMatZ1);
      m1.rotation.z = Math.PI / 2;
      m1.position.set(0, WORLD_CONSTANTS.bedY + 0.56, side * (spec.pontoonZ ?? 2.88));
      z1Group.add(m1);

      const m2 = new THREE.Mesh(new THREE.BoxGeometry(10.8, 1.25, 0.46), mats.ballastMatZ2);
      m2.position.set(0, WORLD_CONSTANTS.bedY + 1.85, side * 2.95);
      z2Group.add(m2);

      const m3 = new THREE.Mesh(new THREE.BoxGeometry(9.0, 0.72, 0.36), mats.ballastMatZ3);
      m3.position.set(0, WORLD_CONSTANTS.bedY + 4.2, side * 2.45);
      m3.rotation.x = side * 0.38;
      z3Group.add(m3);
    }
  } else {
    const bHalf = spec.hullBeamM * 0.5;
    const h = spec.hullHeightM;
    for (const side of [-1, 1]) {
      const m1 = new THREE.Mesh(new THREE.BoxGeometry(len, h * 0.14, bHalf * 0.42), mats.ballastMatZ1);
      m1.position.set(-0.1, WORLD_CONSTANTS.bedY + h * 0.18, side * (bHalf * 0.48));
      m1.rotation.x = -side * 0.38;
      z1Group.add(m1);

      const m2 = new THREE.Mesh(new THREE.BoxGeometry(len * 0.88, h * 0.38, bHalf * 0.16), mats.ballastMatZ2);
      m2.position.set(-0.1, WORLD_CONSTANTS.bedY + h * 0.52, side * (bHalf * 0.78));
      m2.rotation.x = side * 0.22;
      z2Group.add(m2);

      const m3 = new THREE.Mesh(new THREE.BoxGeometry(len * 0.7, h * 0.12, bHalf * 0.3), mats.ballastMatZ3);
      m3.position.set(-0.1, WORLD_CONSTANTS.bedY + h * 0.84, side * (bHalf * 0.44));
      m3.rotation.x = side * 0.4;
      z3Group.add(m3);
    }
  }

  z1Group.visible = false;
  z2Group.visible = false;
  z3Group.visible = false;
  return [z1Group, z2Group, z3Group];
}

// =========================================================================
// REUSABLE BUILDER 3: DAUGHTER-U (4.8m DRONE — STANDALONE OR DOCKED BELOW MOTHER)
// =========================================================================
export function buildDaughterUAssembly(
  mats: SharedCadMaterials,
  mode: BuildMode = 'full'
): VesselBuildResult {
  const spec = VESSEL_SPECS.daughter_u;
  const isFull = mode === 'full';
  const root = new THREE.Group();
  const parts: RuntimePart[] = [];

  const wallParts = isFull
    ? createBatteryWallPartDefs(
        parts,
        spec,
        'Outer 360° V-Hull UHPC Armor',
        'Watertight double-wall concrete battery V-hull sized to dock beneath Mother and roll cleanly into 20-ft (1×) or 40-ft (2×) ISO containers.'
      )
    : null;

  const pBulk = isFull
    ? createPartDef(parts, {
        id: 'bulkheads',
        name: 'Watertight Transverse Bulkheads',
        category: 'Structure',
        color: '#64748b',
        dimensionsMm: '4 Transverse Ring Diaphragms (50mm thick)',
        materialSpec: 'Printed Partition Coamings',
        toleranceSpec: 'Frames 1,500×580mm Top & 1,440×520mm Bottom Bays',
        description:
          'Divides Daughter-U into independent watertight cells framing the top micro-UAV bay and bottom ventral drop bay.',
      })
    : null;
  const pRebar = isFull
    ? createPartDef(parts, {
        id: 'rebar_tendons',
        name: 'Chine Tendons, Pressure Core & HPA',
        category: 'Reinforcement',
        color: '#fbbf24',
        dimensionsMm: '6× Ø16mm Tendons · Ø480mm Core · 4,500 PSI HPA',
        materialSpec: 'CFRP/Stainless Tendons + Alloy Electronics Pod',
        toleranceSpec: '100% embedded inside tapered wall cavity',
        description:
          'Longitudinal post-tensioning tendons, tapered steel frames, central autonomy cylinder, and high-pressure emergency blow cylinder.',
      })
    : null;
  const pTopBay = isFull
    ? createPartDef(parts, {
        id: 'top_bay',
        name: 'Top Dorsal Payload Bay',
        category: 'Payload Bay',
        color: '#38bdf8',
        dimensionsMm: '1,500 × 580 × 260 mm · 82° Twin Gullwing Doors',
        materialSpec: 'Contoured Flush Stealth Hatch + Micro-UAV Tray',
        toleranceSpec: 'Watertight double-lip EPDM seal',
        description:
          'Articulated twin dorsal doors along the contoured upper ridge open 82° to deploy a pop-up reconnaissance micro-UAV or comms relay.',
      })
    : null;
  const pBotBay = isFull
    ? createPartDef(parts, {
        id: 'bottom_bay',
        name: 'Bottom Ventral Drop Bay',
        category: 'Payload Bay',
        color: '#f59e0b',
        dimensionsMm: '1,440 × 520 × 240 mm · 78° Hinged Keel Doors',
        materialSpec: 'Reinforced Keel Doors + Deployable MCM Pod',
        toleranceSpec: '180 kg seabed payload release',
        description:
          'Twin downward-hinged keel doors release seabed sensors, mine-countermeasure pods, or micro-ROVs.',
      })
    : null;
  const pProp = isFull
    ? createPartDef(parts, {
        id: 'propulsion_sensors',
        name: 'Dive Planes, Docking Skids, Probe & Hoist Lugs',
        category: 'Propulsion',
        color: '#a78bfa',
        dimensionsMm: 'X-Stern Planes · Bow Docking Probe · 4× Hoist Padeyes',
        materialSpec: 'Composite Planes + UHMW Keel Skids + Alloy Padeyes',
        toleranceSpec: 'Direct mate to Mother ventral hoist yoke & ISO rails',
        description:
          'X-stern dive planes, bow capture probe, 4× flush shoulder hoist-lock padeyes for Mother V-yoke recovery, and twin UHMW keel docking skids.',
      })
    : null;
  const pTurbopump = isFull
    ? createPartDef(parts, {
        id: 'turbopump_system',
        name: 'Turbopump & Bilge Manifold',
        category: 'Propulsion',
        color: '#0ea5e9',
        dimensionsMm: '1× Ø290 × 540 mm · DN32 Aft Bilge Header',
        materialSpec: 'Titanium Volute + 6-Rib Cooling Jacket + Helical Rotor',
        toleranceSpec: '1,650 L/min @ 185 kPa · Inside 4.80m ISO LOA',
        description:
          'Scaled water-cooled microturbine pumpjet mounted astern within Daughter-U’s 4.80m ISO envelope, piped to the 3-zone aft bilge ballast manifold.',
      })
    : null;
  const pBallast = isFull
    ? createPartDef(parts, {
        id: 'ballast_zones',
        name: '3-Zone Hydrostatic Ballast Cells',
        category: 'Hydrostatics',
        color: '#06b6d4',
        dimensionsMm: 'Z1 Keel (480kg) · Z2 Sides (620kg) · Z3 Crown (190kg)',
        materialSpec: 'Solenoid-Controlled Flood Chambers',
        toleranceSpec: '2,560 kg max displacement',
        description:
          'Independent ballast manifolds allowing low-visibility skimming or neutrally buoyant submerged transit.',
      })
    : null;

  // Fitted Drydock Keel Blocks (standalone full mode only — sized cleanly under keel, zero clipping!)
  const cradleGroup = new THREE.Group();
  root.add(cradleGroup);
  if (isFull) {
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x78502e, roughness: 0.9 });
    const padMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65, metalness: 0.45 });
    for (const x of [-1.45, 0, 1.45]) {
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.24, WORLD_CONSTANTS.bedY - 0.04, 1.06), woodMat);
      base.position.set(x, (WORLD_CONSTANTS.bedY - 0.04) * 0.5, 0);
      cradleGroup.add(base);
      for (const side of [-1, 1]) {
        const chock = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.07, 0.14), padMat);
        chock.position.set(x, WORLD_CONSTANTS.bedY - 0.01, side * 0.38);
        cradleGroup.add(chock);
      }
    }
  }

  const hullGroup = new THREE.Group();
  root.add(hullGroup);

  const steelMat = createClippedSteelMat(mats.hullClipPlane);
  const tendonMat = createTendonMat(mats.hullClipPlane);
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.42,
    metalness: 0.78,
    clippingPlanes: [mats.hullClipPlane],
  });
  const hpaMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.3,
    metalness: 0.65,
    clippingPlanes: [mats.hullClipPlane],
  });
  const stealthMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.35,
    metalness: 0.65,
    clippingPlanes: [mats.hullClipPlane],
  });
  const bayInteriorMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.6,
    metalness: 0.55,
    clippingPlanes: [mats.hullClipPlane],
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.55,
    clippingPlanes: [mats.hullClipPlane],
  });

  // Embedded Rebar, Tendons, Core Cylinder & Marine BMS (100% inside tapered wall bounds!)
  const internalGroup = new THREE.Group();
  hullGroup.add(internalGroup);
  const addBar = (a: THREE.Vector3, b: THREE.Vector3, r: number, mat: THREE.Material) => {
    internalGroup.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(a, b), 2, r, 5, false), mat));
  };
  const vBilge = spec.vBilge ?? 0.34;
  const vSheer = spec.vSheer ?? 0.72;
  const pK = getDaughterUSection(0.06, false);
  const pB = getDaughterUSection(vBilge, false);
  const pS = getDaughterUSection(vSheer, false);
  const pR = getDaughterUSection(0.94, false);

  if (isFull) {
    addBar(new THREE.Vector3(-1.75, pK.y + 0.04, 0), new THREE.Vector3(1.75, pK.y + 0.04, 0), 0.016, tendonMat);
    addBar(new THREE.Vector3(-1.35, pR.y - 0.03, 0), new THREE.Vector3(1.2, pR.y - 0.03, 0), 0.014, tendonMat);
    const rxList = [-1.45, -0.78, 0.92, 1.38];
    for (const side of [-1, 1]) {
      const zBilgeMid = (pB.halfW + getDaughterUSection(vBilge, true).halfW) * 0.5;
      const zSheerMid = (pS.halfW + getDaughterUSection(vSheer, true).halfW) * 0.5;
      addBar(
        new THREE.Vector3(-1.38, pB.y, side * zBilgeMid),
        new THREE.Vector3(1.32, pB.y, side * zBilgeMid),
        0.014,
        tendonMat
      );
      addBar(
        new THREE.Vector3(-1.25, pS.y, side * zSheerMid),
        new THREE.Vector3(1.12, pS.y, side * zSheerMid),
        0.013,
        tendonMat
      );
      for (const rx of rxList) {
        const zK = Math.max(0.06, getLocalHullHalfWidthAtX('daughter_u', rx, 0.06, true) + 0.03);
        const zB = (getLocalHullHalfWidthAtX('daughter_u', rx, vBilge, false) + getLocalHullHalfWidthAtX('daughter_u', rx, vBilge, true)) * 0.5;
        const zS = (getLocalHullHalfWidthAtX('daughter_u', rx, vSheer, false) + getLocalHullHalfWidthAtX('daughter_u', rx, vSheer, true)) * 0.5;
        const zR = Math.max(0.06, getLocalHullHalfWidthAtX('daughter_u', rx, 0.94, true) + 0.02);
        addBar(new THREE.Vector3(rx, pK.y + 0.04, side * zK), new THREE.Vector3(rx, pB.y, side * zB), 0.01, steelMat);
        addBar(new THREE.Vector3(rx, pB.y, side * zB), new THREE.Vector3(rx, pS.y, side * zS), 0.01, steelMat);
        addBar(new THREE.Vector3(rx, pS.y, side * zS), new THREE.Vector3(rx, pR.y, side * zR), 0.01, steelMat);
      }
    }
  }
  const coreCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 2.6, 14), coreMat);
  coreCyl.rotation.z = Math.PI / 2;
  coreCyl.position.set(-0.08, WORLD_CONSTANTS.bedY + spec.hullHeightM * 0.508, 0);
  internalGroup.add(coreCyl);

  const hpa = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.84, 10), hpaMat);
  hpa.rotation.z = Math.PI / 2;
  hpa.position.set(-1.25, WORLD_CONSTANTS.bedY + 0.38, 0);
  internalGroup.add(hpa);

  // Compact Concrete Battery BMS Controller linked to central core
  const duBms = createMarineBmsUnit(mats.hullClipPlane, 0.34);
  duBms.position.set(1.08, WORLD_CONSTANTS.bedY + spec.hullHeightM * 0.56, 0);
  internalGroup.add(duBms);
  registerToPart('daughter_u', pRebar, internalGroup);
  registerToPart('daughter_u', wallParts?.pCollectors ?? null, duBms);

  const layerHeight = spec.hullHeightM / spec.totalLayers;
  const { layers, ionSystem } = buildLayeredBatteryHull({
    vesselId: 'daughter_u',
    spec,
    mats,
    hullGroup,
    mode,
    wallParts,
    shearZigzags: 28,
    lightTopThresholdV: spec.vSheer ?? 0.72,
    getLayerContours: (v) => ({
      outer: [{ curve: buildDaughterULayerCurve(v, false), closed: true }],
      inner: [{ curve: buildDaughterULayerCurve(v, true), closed: true }],
    }),
    onLayerBuilt: (i, v, extras) => {
      if (!isFull) return;
      const pIn = getDaughterUSection(v, true);
      for (const bx of spec.bulkheadX) {
        if (bx > pIn.sternX + 0.05 && bx < pIn.bowX - 0.05) {
          const localW = getLocalHullHalfWidthAtX('daughter_u', bx, v, true);
          if (localW > 0.1) {
            const bh = new THREE.Mesh(new THREE.BoxGeometry(0.048, layerHeight * 1.12, localW * 1.96), mats.concreteInnerMat);
            bh.position.set(bx, pIn.y, 0);
            hullGroup.add(bh);
            extras.push(bh);
            registerToPart('daughter_u', pBulk, bh);
          }
        }
      }
    },
  });

  // Contoured Flush Top & Bottom Hull Closures (exact planform shape -> ZERO overhanging boxes!)
  const deckGroup = new THREE.Group();
  const pTop = getDaughterUSection(1.0, false);
  const topDeckSlab = createPlanDeckSlab(
    buildDaughterUPlanShape(1.0, false),
    0.055,
    pTop.y + 0.015,
    mats.lightConcreteTopMat,
    [{ xMin: -0.64, xMax: 0.84, zMin: -0.28, zMax: 0.28 }]
  );
  deckGroup.add(topDeckSlab);
  const botKeelSlab = createPlanDeckSlab(
    buildDaughterUPlanShape(0.0, false),
    0.05,
    WORLD_CONSTANTS.bedY + 0.04,
    mats.concreteInnerMat,
    [{ xMin: -0.66, xMax: 0.76, zMin: -0.24, zMax: 0.24 }]
  );
  deckGroup.add(botKeelSlab);
  registerToPart('daughter_u', wallParts?.pOuter ?? null, deckGroup);
  hullGroup.add(deckGroup);

  // Top Dorsal Payload Bay
  const topBayGroup = new THREE.Group();
  hullGroup.add(topBayGroup);
  const topTub = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.24, 0.56), bayInteriorMat);
  topTub.position.set(0.1, pTop.y - 0.13, 0);
  topBayGroup.add(topTub);

  const topPayload = new THREE.Group();
  topPayload.position.set(0.1, pTop.y - 0.14, 0);
  topPayload.add(new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.09, 0.16), glowMat));
  topPayload.add(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.03, 0.44), hpaMat));
  topBayGroup.add(topPayload);

  const duTopDoorL = new THREE.Group();
  duTopDoorL.position.set(0.1, pTop.y + 0.02, 0.29);
  const duTopLMesh = new THREE.Mesh(new THREE.BoxGeometry(1.49, 0.04, 0.29), mats.lightConcreteTopMat);
  duTopLMesh.position.set(0, 0, -0.145);
  duTopDoorL.add(duTopLMesh);
  topBayGroup.add(duTopDoorL);

  const duTopDoorR = new THREE.Group();
  duTopDoorR.position.set(0.1, pTop.y + 0.02, -0.29);
  const duTopRMesh = new THREE.Mesh(new THREE.BoxGeometry(1.49, 0.04, 0.29), mats.lightConcreteTopMat);
  duTopRMesh.position.set(0, 0, 0.145);
  duTopDoorR.add(duTopRMesh);
  topBayGroup.add(duTopDoorR);
  topBayGroup.add(
    createBoltedHatchCoaming({
      centerX: 0.1,
      y: pTop.y + 0.014,
      lengthM: 1.5,
      widthM: 0.58,
      frameWidthM: 0.042,
      frameHeightM: 0.024,
      boltCountX: 8,
      boltCountZ: 4,
      clip: mats.hullClipPlane,
      includeBolts: isFull,
    })
  );
  registerToPart('daughter_u', pTopBay, topBayGroup);

  // Bottom Ventral Drop Bay
  const botBayGroup = new THREE.Group();
  hullGroup.add(botBayGroup);
  const botY = WORLD_CONSTANTS.bedY + 0.05;
  const botTub = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.23, 0.48), bayInteriorMat);
  botTub.position.set(0.05, botY + 0.125, 0);
  botBayGroup.add(botTub);

  const dropPod = new THREE.Group();
  dropPod.position.set(0.05, botY + 0.12, 0);
  const podCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.9, 10), hpaMat);
  podCyl.rotation.z = Math.PI / 2;
  dropPod.add(podCyl);
  const podNose = new THREE.Mesh(new THREE.SphereGeometry(0.105, 10, 10), glowMat);
  podNose.position.set(0.45, 0, 0);
  dropPod.add(podNose);
  botBayGroup.add(dropPod);

  const duBotDoorL = new THREE.Group();
  duBotDoorL.position.set(0.05, botY - 0.005, 0.245);
  const duBotLMesh = new THREE.Mesh(new THREE.BoxGeometry(1.43, 0.04, 0.245), mats.concreteInnerMat);
  duBotLMesh.position.set(0, 0, -0.1225);
  duBotDoorL.add(duBotLMesh);
  botBayGroup.add(duBotDoorL);

  const duBotDoorR = new THREE.Group();
  duBotDoorR.position.set(0.05, botY - 0.005, -0.245);
  const duBotRMesh = new THREE.Mesh(new THREE.BoxGeometry(1.43, 0.04, 0.245), mats.concreteInnerMat);
  duBotRMesh.position.set(0, 0, 0.1225);
  duBotDoorR.add(duBotRMesh);
  botBayGroup.add(duBotDoorR);
  botBayGroup.add(
    createBoltedHatchCoaming({
      centerX: 0.05,
      y: botY - 0.006,
      lengthM: 1.44,
      widthM: 0.5,
      frameWidthM: 0.04,
      frameHeightM: 0.022,
      boltCountX: 8,
      boltCountZ: 4,
      clip: mats.hullClipPlane,
      upsideDown: true,
      includeBolts: isFull,
    })
  );
  registerToPart('daughter_u', pBotBay, botBayGroup);

  // Outfitting: X-Stern Planes, Canards, Keel Docking Skids, Flush Shoulder Padeyes & Bow Probe
  const outfittingGroup = new THREE.Group();
  hullGroup.add(outfittingGroup);
  const sternY = WORLD_CONSTANTS.bedY + spec.hullHeightM * 0.46;
  for (const ang of [Math.PI / 4, -Math.PI / 4]) {
    const plane = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.032, 0.96), stealthMat);
    plane.position.set(-1.95, sternY, 0);
    plane.rotation.x = ang;
    outfittingGroup.add(plane);
  }
  for (const side of [-1, 1]) {
    const canard = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.028, 0.26), stealthMat);
    canard.position.set(1.42, sternY, side * 0.68);
    outfittingGroup.add(canard);

    const keelSkid = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.042, 0.07), stealthMat);
    keelSkid.position.set(0.05, WORLD_CONSTANTS.bedY + 0.028, side * 0.36);
    outfittingGroup.add(keelSkid);

    // Flush dorsal hoist-lock padeyes seated squarely on hull shoulder
    for (const lx of [-1.02, 0.98]) {
      const shW = getLocalHullHalfWidthAtX('daughter_u', lx, 0.86, false);
      const padeye = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.075, 0.095), hpaMat);
      padeye.position.set(lx, WORLD_CONSTANTS.bedY + 1.02, side * Math.max(0.24, shW - 0.05));
      outfittingGroup.add(padeye);
    }
  }

  const bowProbe = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.09, 0.22, 12), hpaMat);
  bowProbe.rotation.z = -Math.PI / 2;
  bowProbe.position.set(2.29, sternY, 0);
  outfittingGroup.add(bowProbe);
  const bowCollar = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.022, 8, 14), stealthMat);
  bowCollar.rotation.y = Math.PI / 2;
  bowCollar.position.set(2.18, sternY, 0);
  outfittingGroup.add(bowCollar);

  const mast = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.065, 0.1), stealthMat);
  mast.position.set(-1.08, pTop.y + 0.04, 0);
  outfittingGroup.add(mast);
  const sensor = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.07, 0.13), glowMat);
  sensor.position.set(-0.88, pTop.y + 0.06, 0);
  outfittingGroup.add(sensor);
  registerToPart('daughter_u', pProp, outfittingGroup);

  // Upgraded v2 COTS Rim Drive POD 50.0 Cartridge Thruster (Ø341×240mm) + Bilge Manifold
  const turbopumpGroup = new THREE.Group();
  hullGroup.add(turbopumpGroup);
  const duPod = createRimDrivePodAssembly({
    podSize: '50',
    diameterM: 0.341,
    lengthM: 0.24,
    clip: mats.hullClipPlane,
    includeJetPlume: true,
    detailLevel: isFull ? 'full' : 'compact',
  });
  duPod.group.position.set(-2.22, sternY, 0);
  turbopumpGroup.add(duPod.group);

  // Stern transom cartridge adapter sleeve joining POD 50.0 flange to aft bulkhead
  const duAdapterSleeve = new THREE.Mesh(
    new THREE.CylinderGeometry(0.185, 0.165, 0.22, 18),
    stealthMat
  );
  duAdapterSleeve.rotation.z = Math.PI / 2;
  duAdapterSleeve.position.set(-2.02, sternY, 0);
  turbopumpGroup.add(duAdapterSleeve);

  if (isFull) {
    const duManifold = createBallastManifoldAssembly({
      widthM: 0.42,
      pipeRadiusM: 0.018,
      pumpFeedPoints: [
        new THREE.Vector3(-2.08, sternY + 0.12, -0.07),
        new THREE.Vector3(-2.08, sternY + 0.12, 0.07),
      ],
      origin: new THREE.Vector3(-1.32, WORLD_CONSTANTS.bedY + 0.17, 0),
      clip: mats.hullClipPlane,
    });
    turbopumpGroup.add(duManifold);
  }
  registerToPart('daughter_u', pTurbopump, turbopumpGroup);

  const ballastMeshes = isFull ? buildZonedBallastVolumes(hullGroup, spec, mats) : [];
  ballastMeshes.forEach((bm) => registerToPart('daughter_u', pBallast, bm));

  const dimensionGroup = new THREE.Group();
  const iso20Group = isFull ? buildIsoContainerOverlay('daughter_u', 'iso_20ft') : new THREE.Group();
  const iso40Group = isFull ? buildIsoContainerOverlay('daughter_u', 'iso_40ft') : new THREE.Group();
  iso20Group.visible = false;
  iso40Group.visible = false;

  if (isFull) {
    hullGroup.add(dimensionGroup, iso20Group, iso40Group);
    addDimensionCallout(
      dimensionGroup,
      new THREE.Vector3(-2.4, WORLD_CONSTANTS.bedY + 0.05, 1.25),
      new THREE.Vector3(2.4, WORLD_CONSTANTS.bedY + 0.05, 1.25),
      'LOA 4.800 m',
      0x38bdf8,
      '#38bdf8',
      new THREE.Vector3(0, 0.22, 0.12),
      0.26
    );
    addDimensionCallout(
      dimensionGroup,
      new THREE.Vector3(2.6, WORLD_CONSTANTS.bedY + 0.05, -0.875),
      new THREE.Vector3(2.6, WORLD_CONSTANTS.bedY + 0.05, 0.875),
      'BEAM 1.750 m',
      0xf59e0b,
      '#fbbf24',
      new THREE.Vector3(0.16, 0.22, 0),
      0.26
    );
    addDimensionCallout(
      dimensionGroup,
      new THREE.Vector3(-0.65, pTop.y + 0.2, -0.45),
      new THREE.Vector3(0.85, pTop.y + 0.2, -0.45),
      'TOP BAY 1.50×0.58m',
      0x10b981,
      '#34d399',
      new THREE.Vector3(0, 0.24, 0),
      0.26
    );
  }

  const bayRig = {
    topBayGroup,
    duTopDoorL,
    duTopDoorR,
    topPayload,
    botBayGroup,
    duBotDoorL,
    duBotDoorR,
    dropPod,
    turbopumpGroup,
    pumpImpellers: [duPod.impeller],
    pumpPlumes: [duPod.jetPlume],
  };

  return {
    spec,
    root,
    cradleGroup,
    hullGroup,
    dimensionGroup,
    iso20Group,
    iso40Group,
    layers,
    deckGroup,
    outfittingGroup,
    ballastMeshes,
    ionSystem,
    parts,
    bayRig,
  };
}

export function buildDaughterUVessel(scene: THREE.Scene, mats: SharedCadMaterials): VesselBuildResult {
  const res = buildDaughterUAssembly(mats, 'full');
  res.root.visible = false;
  scene.add(res.root);
  return res;
}

// =========================================================================
// REUSABLE BUILDER 4: DAUGHTER-C (5.7m MANNED — STANDALONE OR DOCKED INSIDE MOTHER)
// =========================================================================
export function buildDaughterCAssembly(
  mats: SharedCadMaterials,
  mode: BuildMode = 'full'
): VesselBuildResult {
  const spec = VESSEL_SPECS.daughter_c;
  const isFull = mode === 'full';
  const root = new THREE.Group();
  const parts: RuntimePart[] = [];

  const wallParts = isFull
    ? createBatteryWallPartDefs(
        parts,
        spec,
        'Outer Crewed Stealth Concrete Hull',
        'Watertight 8-layer structural concrete battery hull engineered to seat 2–4 crew, dock completely INSIDE Mother’s upper hangar, and roll through 20-ft / 40-ft ISO containers.'
      )
    : null;

  const pBulk = isFull
    ? createPartDef(parts, {
        id: 'bulkheads',
        name: 'Cockpit & Bay Structural Bulkheads',
        category: 'Structure',
        color: '#64748b',
        dimensionsMm: '3 Transverse Bulkheads at [-1.88, +1.28, +1.96] + Closed Transom',
        materialSpec: 'Printed Watertight Partitions (65mm thick)',
        toleranceSpec: 'Isolates bow gear locker, 3.10m SCUBA cabin & stern motor well',
        description:
          'Cleanly isolates the forward top gear locker, extended 4-diver submerged SCUBA cabin, and enclosed recessed stern propulsion well.',
      })
    : null;
  const pRebar = isFull
    ? createPartDef(parts, {
        id: 'rebar_tendons',
        name: 'Rebar Cage, Tendons & Keel HPA',
        category: 'Reinforcement',
        color: '#fbbf24',
        dimensionsMm: 'Ø20mm Chine Tendons · Dual 4,500 PSI Keel HPA',
        materialSpec: 'CFRP Post-Tension Strands + Tapered Stainless Ribs',
        toleranceSpec: '100% embedded inside tapered bow & hull wall cavity',
        description:
          'Reinforces the 5.75m × 2.16m × 1.72m wet-sub hull while dual forward keel HPA bottles supply emergency blow & reserve breathing air.',
      })
    : null;
  const pCrew = isFull
    ? createPartDef(parts, {
        id: 'crew_cabin',
        name: '4-Diver SCUBA Cabin, 4× Tanks & Floor Hatch',
        category: 'Crew Module',
        color: '#10b981',
        dimensionsMm: '3,100 × 1,380 × 1,220 mm · 4× SCUBA Cradles · 720×620mm Floor Hatch',
        materialSpec: '4 Diver Seats · 4× 300-Bar SCUBA Cylinders & Regulators · BIBS Rails',
        toleranceSpec: '818 mm mid-cabin workspace · Direct internal hatch into lower loading bay',
        description:
          'Submerged wet-sub cockpit seating 4 SCUBA divers with dedicated back-mounted 300-bar SCUBA tank cradles, DIN valves, over-shoulder regulator hoses, side BIBS rails, and a hinged internal floor access hatch opening directly into the loading bay below.',
      })
    : null;
  const pTopBay = isFull
    ? createPartDef(parts, {
        id: 'top_bay',
        name: 'Forward Top Gear & Comms Bay',
        category: 'Payload Bay',
        color: '#38bdf8',
        dimensionsMm: '520 × 540 × 320 mm · 70° Damped Bow Hatch',
        materialSpec: 'Contoured Flush UHPC Bow Hatch + Gas Struts',
        toleranceSpec: 'Zero foredeck gap · +90 mm internal bow wall clearance',
        description:
          'Flush-mounted bow gear locker forward of the cockpit bulkhead (+1.28) storing spare dive masks, reels, and folding satcom mast.',
      })
    : null;
  const pBotBay = isFull
    ? createPartDef(parts, {
        id: 'bottom_bay',
        name: 'Sub-Floor Loading & Diver Lockout Bay',
        category: 'Payload Bay',
        color: '#f59e0b',
        dimensionsMm: '1,180 × 700 × 420 mm · Internal Ladder Trunk + 78° Keel Doors',
        materialSpec: 'Open-Top Illuminated Bay + Roller Cargo Crates + Twin Keel Doors',
        toleranceSpec: 'Directly reachable from cabin floor hatch above & subsea keel below',
        description:
          'Illuminated ventral loading bay directly beneath the cabin floor access hatch with stainless access rungs and modular dive-cargo crates reachable internally by submerged SCUBA crew or deployable out the bottom keel doors.',
      })
    : null;
  const pProp = isFull
    ? createPartDef(parts, {
        id: 'propulsion_sensors',
        name: 'Transom Mount, Docking Skids & Flush Hoist Lugs',
        category: 'Propulsion',
        color: '#a78bfa',
        dimensionsMm: 'Enclosed Transom Mount · UHMW Skids · 4× Flush Padeyes',
        materialSpec: 'Marine Alloy Yoke + UHMW Keel Skids',
        toleranceSpec: 'Zero overhang · Mates directly to Mother internal hangar rails',
        description:
          'Twin UHMW keel docking skids matching Mother’s upper hangar & ISO tracks, plus 4× flush gunwale hoist padeyes seated strictly on top concrete.',
      })
    : null;
  const pTurbopump = isFull
    ? createPartDef(parts, {
        id: 'turbopump_system',
        name: 'Dual-Stage Turbopump & Manifold',
        category: 'Propulsion',
        color: '#0ea5e9',
        dimensionsMm: '1× Ø340 × 580 mm + Recessed HX · DN40 Transom Header',
        materialSpec: 'Titanium Dual-Pass Heat Exchanger + Bronze Helical Rotor',
        toleranceSpec: '2,850 L/min @ 235 kPa · Tucked 520 mm below deck line',
        description:
          'Water-cooled dual-stage microturbine pumpjet cleanly recessed inside the enclosed stern transom pocket with zero collision or overhang.',
      })
    : null;
  const pBallast = isFull
    ? createPartDef(parts, {
        id: 'ballast_zones',
        name: '3-Zone Hydrostatic Ballast Tanks',
        category: 'Hydrostatics',
        color: '#06b6d4',
        dimensionsMm: 'Z1 Keel (1.18t) · Z2 Sides (1.52t) · Z3 Crown (0.44t)',
        materialSpec: 'Tri-Zone Seawater Trim Chambers',
        toleranceSpec: '6,250 kg max submerged displacement',
        description:
          'Transitions Daughter-C cleanly between surface transit and fully submerged SCUBA diver operations.',
      })
    : null;

  // Fitted Symmetrical Wooden Drydock Blocks (standalone full mode only — <= 1.36m wide, never protruding!)
  const cradleGroup = new THREE.Group();
  root.add(cradleGroup);
  if (isFull) {
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x78502e, roughness: 0.9 });
    const padMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65, metalness: 0.45 });
    for (const x of [-1.75, 0, 1.75]) {
      const block = new THREE.Mesh(new THREE.BoxGeometry(0.28, WORLD_CONSTANTS.bedY - 0.04, 1.34), woodMat);
      block.position.set(x, (WORLD_CONSTANTS.bedY - 0.04) * 0.5, 0);
      cradleGroup.add(block);
      for (const side of [-1, 1]) {
        const pad = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.06, 0.16), padMat);
        pad.position.set(x, WORLD_CONSTANTS.bedY - 0.01, side * 0.52);
        cradleGroup.add(pad);
      }
    }
  }

  const hullGroup = new THREE.Group();
  root.add(hullGroup);

  const steelMat = createClippedSteelMat(mats.hullClipPlane);
  const tendonMat = createTendonMat(mats.hullClipPlane);
  const hpaMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.3,
    metalness: 0.65,
    clippingPlanes: [mats.hullClipPlane],
  });
  const scubaTankMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.28,
    metalness: 0.52,
    clippingPlanes: [mats.hullClipPlane],
  });
  const scubaValveMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.25,
    metalness: 0.88,
    clippingPlanes: [mats.hullClipPlane],
  });
  const scubaHoseMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.85,
    metalness: 0.1,
    clippingPlanes: [mats.hullClipPlane],
  });
  const stainlessMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.25,
    metalness: 0.85,
    clippingPlanes: [mats.hullClipPlane],
  });
  const stealthMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.38,
    metalness: 0.6,
    clippingPlanes: [mats.hullClipPlane],
  });
  const seatMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.7,
    metalness: 0.2,
    clippingPlanes: [mats.hullClipPlane],
  });
  const canopyGlassMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x075985,
    emissiveIntensity: 0.35,
    roughness: 0.15,
    metalness: 0.4,
    transparent: true,
    opacity: 0.72,
    clippingPlanes: [mats.hullClipPlane],
  });
  const bayInteriorMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.6,
    metalness: 0.55,
    clippingPlanes: [mats.hullClipPlane],
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x059669,
    emissiveIntensity: 0.6,
    clippingPlanes: [mats.hullClipPlane],
  });
  const bayLedMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    clippingPlanes: [mats.hullClipPlane],
  });

  // FIXED Internal Rebar & Tendons: every rib clamped strictly to exact local wall midline at x!
  const internalGroup = new THREE.Group();
  hullGroup.add(internalGroup);
  const addBar = (a: THREE.Vector3, b: THREE.Vector3, r: number, mat: THREE.Material) => {
    internalGroup.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(a, b), 2, r, 5, false), mat));
  };
  const vBilge = spec.vBilge ?? 0.30;
  const p0 = getDaughterCSection(0.05, false);
  const pB = getDaughterCSection(vBilge, false);
  const p1 = getDaughterCSection(0.95, false);
  const rxList = [-1.88, 1.28, 1.72];

  if (isFull) {
    for (const side of [-1, 1]) {
      const zMidB = (pB.halfW + getDaughterCSection(vBilge, true).halfW) * 0.5;
      const zMidT = (p1.halfW + getDaughterCSection(0.95, true).halfW) * 0.5;
      addBar(
        new THREE.Vector3(-2.3, pB.y, side * zMidB),
        new THREE.Vector3(1.36, pB.y, side * zMidB),
        0.018,
        tendonMat
      );
      addBar(
        new THREE.Vector3(-2.2, p1.y, side * zMidT),
        new THREE.Vector3(1.24, p1.y, side * zMidT),
        0.016,
        tendonMat
      );
      for (const rx of rxList) {
        const z0 = (getLocalHullHalfWidthAtX('daughter_c', rx, 0.05, false) + getLocalHullHalfWidthAtX('daughter_c', rx, 0.05, true)) * 0.5;
        const zB = (getLocalHullHalfWidthAtX('daughter_c', rx, vBilge, false) + getLocalHullHalfWidthAtX('daughter_c', rx, vBilge, true)) * 0.5;
        const z1 = (getLocalHullHalfWidthAtX('daughter_c', rx, 0.95, false) + getLocalHullHalfWidthAtX('daughter_c', rx, 0.95, true)) * 0.5;
        addBar(new THREE.Vector3(rx, p0.y, side * z0), new THREE.Vector3(rx, pB.y, side * zB), 0.011, steelMat);
        addBar(new THREE.Vector3(rx, pB.y, side * zB), new THREE.Vector3(rx, p1.y, side * z1), 0.011, steelMat);
      }
      // Dual 4,500 PSI reserve HPA tanks tucked cleanly FORWARD of the sub-floor loading bay (X = +0.30..+1.26)
      const hpa = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.96, 10), hpaMat);
      hpa.rotation.z = Math.PI / 2;
      hpa.position.set(0.78, WORLD_CONSTANTS.bedY + 0.26, side * 0.22);
      internalGroup.add(hpa);
    }
  }
  const dcBms = createMarineBmsUnit(mats.hullClipPlane, 0.42);
  dcBms.position.set(-1.56, WORLD_CONSTANTS.bedY + 0.24, 0);
  internalGroup.add(dcBms);
  registerToPart('daughter_c', pRebar, internalGroup);
  registerToPart('daughter_c', wallParts?.pCollectors ?? null, dcBms);

  const layerHeight = spec.hullHeightM / spec.totalLayers;
  const { layers, ionSystem } = buildLayeredBatteryHull({
    vesselId: 'daughter_c',
    spec,
    mats,
    hullGroup,
    mode,
    wallParts,
    shearZigzags: 32,
    lightTopThresholdV: spec.vSheer ?? 0.74,
    getLayerContours: (v) => ({
      outer: [{ curve: buildDaughterCLayerCurve(v, false), closed: true }],
      inner: [{ curve: buildDaughterCLayerCurve(v, true), closed: true }],
    }),
    onLayerBuilt: (i, v, extras) => {
      if (!isFull) return;
      const pIn = getDaughterCSection(v, true);
      for (const bx of spec.bulkheadX) {
        if (bx > pIn.transomX && bx < pIn.bowX - 0.12) {
          const localW = getLocalHullHalfWidthAtX('daughter_c', bx, v, true);
          if (localW > 0.16) {
            const bh = new THREE.Mesh(
              new THREE.BoxGeometry(0.06, layerHeight * 1.12, localW * 1.96),
              mats.concreteInnerMat
            );
            bh.position.set(bx, pIn.y, 0);
            hullGroup.add(bh);
            extras.push(bh);
            registerToPart('daughter_c', pBulk, bh);
          }
        }
      }
    },
  });

  // Contoured Flush Deck Plate with Clean Cutouts for Extended 3.10m SCUBA Cabin & Bow Gear Locker
  const deckGroup = new THREE.Group();
  const pTop = getDaughterCSection(1.0, false);
  const deckY = pTop.y;
  const gearX = DAUGHTER_C_LAYOUT.gearBayCenterX; // 1.60
  const gearLen = DAUGHTER_C_LAYOUT.gearBayLengthM; // 0.52
  const gearW = DAUGHTER_C_LAYOUT.gearBayWidthM; // 0.54
  const topDeckSlab = createPlanDeckSlab(
    buildDaughterCPlanShape(1.0, false),
    0.075,
    deckY + 0.02,
    mats.lightConcreteTopMat,
    [
      { xMin: -1.84, xMax: 1.24, zMin: -0.62, zMax: 0.62 },
      { xMin: gearX - gearLen * 0.5, xMax: gearX + gearLen * 0.5, zMin: -gearW * 0.5, zMax: gearW * 0.5 },
    ]
  );
  deckGroup.add(topDeckSlab);

  const botX = DAUGHTER_C_LAYOUT.bottomBayCenterX; // -0.46
  const botLen = DAUGHTER_C_LAYOUT.bottomBayLengthM; // 1.18
  const botW = 0.70;
  const botDeckSlab = createPlanDeckSlab(
    buildDaughterCPlanShape(0.0, false),
    0.06,
    WORLD_CONSTANTS.bedY + 0.05,
    mats.concreteInnerMat,
    [{ xMin: botX - botLen * 0.5, xMax: botX + botLen * 0.5, zMin: -botW * 0.5, zMax: botW * 0.5 }]
  );
  deckGroup.add(botDeckSlab);

  // Solid closed motor-well floor shelf at bottom of transom pocket (v = 0.28)
  const motorWellFloor = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.06, 0.88), mats.concreteInnerMat);
  motorWellFloor.position.set(-2.38, WORLD_CONSTANTS.bedY + 0.42, 0);
  deckGroup.add(motorWellFloor);
  registerToPart('daughter_c', wallParts?.pOuter ?? null, deckGroup);
  hullGroup.add(deckGroup);

  // =========================================================================
  // 4-DIVER SUBMERGED SCUBA CABIN + 4× BACK-MOUNTED SCUBA TANKS + FLOOR ACCESS HATCH
  // =========================================================================
  const crewGroup = new THREE.Group();
  hullGroup.add(crewGroup);
  const cabinFloorCenterY = WORLD_CONSTANTS.bedY + DAUGHTER_C_LAYOUT.cabinFloorCenterOffsetY; // bedY + 0.50
  const cabinFloorY = cabinFloorCenterY + 0.03; // bedY + 0.53 (gives 0.45m open loading bay below!)
  const fhStart = DAUGHTER_C_LAYOUT.floorHatchStartX; // -0.82
  const fhEnd = DAUGHTER_C_LAYOUT.floorHatchEndX; // -0.10
  const fhHalfW = DAUGHTER_C_LAYOUT.floorHatchHalfW; // 0.31
  const fhLen = fhEnd - fhStart; // 0.72
  const fhCenterX = (fhStart + fhEnd) * 0.5; // -0.46

  // 4-Piece Cabin Floor Deck Framing the REAL OPEN 720×620mm Internal Loading-Bay Hatch!
  const aftFloorLen = fhStart - DAUGHTER_C_LAYOUT.cabinStartX; // 1.03m (-1.85..-0.82)
  const aftFloor = new THREE.Mesh(new THREE.BoxGeometry(aftFloorLen, 0.06, 1.28), bayInteriorMat);
  aftFloor.position.set(DAUGHTER_C_LAYOUT.cabinStartX + aftFloorLen * 0.5, cabinFloorCenterY, 0);
  crewGroup.add(aftFloor);

  const foreFloorLen = DAUGHTER_C_LAYOUT.cabinEndX - fhEnd; // 1.35m (-0.10..+1.25)
  const foreFloor = new THREE.Mesh(new THREE.BoxGeometry(foreFloorLen, 0.06, 1.28), bayInteriorMat);
  foreFloor.position.set(fhEnd + foreFloorLen * 0.5, cabinFloorCenterY, 0);
  crewGroup.add(foreFloor);

  for (const side of [-1, 1]) {
    const stripW = 0.64 - fhHalfW; // 0.33m
    const sideStrip = new THREE.Mesh(new THREE.BoxGeometry(fhLen, 0.06, stripW), bayInteriorMat);
    sideStrip.position.set(fhCenterX, cabinFloorCenterY, side * (fhHalfW + stripW * 0.5));
    crewGroup.add(sideStrip);

    // High-visibility safety coaming rails flanking floor access opening
    const coamSide = new THREE.Mesh(new THREE.BoxGeometry(fhLen + 0.06, 0.035, 0.035), hpaMat);
    coamSide.position.set(fhCenterX, cabinFloorY + 0.015, side * (fhHalfW + 0.018));
    crewGroup.add(coamSide);
  }
  for (const ex of [fhStart - 0.018, fhEnd + 0.018]) {
    const coamEnd = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, fhHalfW * 2 + 0.07), hpaMat);
    coamEnd.position.set(ex, cabinFloorY + 0.015, 0);
    crewGroup.add(coamEnd);
  }

  // Hinged Internal Cabin Floor Access Hatch (flips open 81° upward/forward cleanly between diver rows!)
  const dcFloorHatch = new THREE.Group();
  dcFloorHatch.position.set(fhEnd, cabinFloorY + 0.01, 0);
  const hatchFrame = new THREE.Mesh(new THREE.BoxGeometry(fhLen, 0.038, fhHalfW * 2), stealthMat);
  hatchFrame.position.set(-fhLen * 0.5, 0.012, 0);
  dcFloorHatch.add(hatchFrame);
  // Central acrylic bay-inspection viewport + amber grab handle + non-slip tread ribs
  const hatchWindow = new THREE.Mesh(new THREE.BoxGeometry(fhLen * 0.46, 0.044, fhHalfW * 1.15), canopyGlassMat);
  hatchWindow.position.set(-fhLen * 0.5, 0.014, 0);
  dcFloorHatch.add(hatchWindow);
  const hatchHandle = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 0.24), hpaMat);
  hatchHandle.position.set(-fhLen + 0.08, 0.045, 0);
  dcFloorHatch.add(hatchHandle);
  for (const hz of [-fhHalfW + 0.05, fhHalfW - 0.05]) {
    const hingePin = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.08, 8), stainlessMat);
    hingePin.rotation.x = Math.PI / 2;
    hingePin.position.set(-0.015, 0.025, hz);
    dcFloorHatch.add(hingePin);
  }
  crewGroup.add(dcFloorHatch);
  // Bolted marine perimeter coaming collar & recessed dark EPDM gasket around internal cabin floor hatch
  crewGroup.add(
    createBoltedHatchCoaming({
      centerX: fhCenterX,
      y: cabinFloorY + 0.008,
      lengthM: fhLen,
      widthM: fhHalfW * 2,
      frameWidthM: 0.028,
      frameHeightM: 0.024,
      boltCountX: 6,
      boltCountZ: 5,
      clip: mats.hullClipPlane,
      includeBolts: isFull,
    })
  );

  // 4 Diver Suspension Seats + 4 Individual Back-Mounted 300-Bar SCUBA Tanks, Cradles, Valves & Regulators!
  const seatRows: { seatX: number; tankX: number }[] = [
    { seatX: DAUGHTER_C_LAYOUT.frontSeatX, tankX: DAUGHTER_C_LAYOUT.frontTankX },
    { seatX: DAUGHTER_C_LAYOUT.aftSeatX, tankX: DAUGHTER_C_LAYOUT.aftTankX },
  ];
  const tankR = DAUGHTER_C_LAYOUT.scubaCylinderRadiusM; // 0.092m (Ø184mm)
  const tankCylH = 0.52; // + 0.092m shoulder dome + 0.14m DIN valve = 0.75m total height -> +310mm below canopy!

  for (const row of seatRows) {
    for (const side of [-1, 1]) {
      const sz = side * DAUGHTER_C_LAYOUT.seatZ; // ±0.34m

      // Diver shock-absorbing seat with open tank-pass cutout frame
      const pedestal = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.28), stealthMat);
      pedestal.position.set(row.seatX, cabinFloorY + 0.07, sz);
      crewGroup.add(pedestal);

      const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.10, 0.38), seatMat);
      cushion.position.set(row.seatX, cabinFloorY + 0.18, sz);
      crewGroup.add(cushion);

      // Contoured side-bolster backrest cradling diver's back in front of SCUBA cylinder
      const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.52, 0.36), seatMat);
      backrest.position.set(row.seatX - 0.18, cabinFloorY + 0.45, sz);
      backrest.rotation.z = 0.1;
      crewGroup.add(backrest);

      const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.13, 0.22), hpaMat);
      headrest.position.set(row.seatX - 0.21, cabinFloorY + 0.75, sz);
      crewGroup.add(headrest);

      // Dedicated Back-Mounted SCUBA Tank Cradle & Retaining Bands directly behind diver!
      const cradleBase = new THREE.Mesh(new THREE.CylinderGeometry(tankR + 0.016, tankR + 0.02, 0.07, 14), stealthMat);
      cradleBase.position.set(row.tankX, cabinFloorY + 0.09, sz);
      crewGroup.add(cradleBase);

      const cradlePost = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.56, 0.16), stealthMat);
      cradlePost.position.set(row.tankX + tankR + 0.025, cabinFloorY + 0.36, sz);
      crewGroup.add(cradlePost);

      // Full-Scale 300-Bar Aluminum/Yellow SCUBA Cylinder (Ø184mm × 660mm)
      const tankBody = new THREE.Mesh(new THREE.CylinderGeometry(tankR, tankR, tankCylH, 16), scubaTankMat);
      tankBody.position.set(row.tankX, cabinFloorY + 0.12 + tankCylH * 0.5, sz);
      crewGroup.add(tankBody);

      const tankDome = new THREE.Mesh(new THREE.SphereGeometry(tankR, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), scubaTankMat);
      tankDome.position.set(row.tankX, cabinFloorY + 0.12 + tankCylH, sz);
      crewGroup.add(tankDome);

      // Twin black steel tank-retention cam straps
      for (const bandY of [0.28, 0.52]) {
        const band = new THREE.Mesh(new THREE.TorusGeometry(tankR + 0.008, 0.012, 6, 16), stealthMat);
        band.rotation.x = Math.PI / 2;
        band.position.set(row.tankX, cabinFloorY + bandY, sz);
        crewGroup.add(band);
      }

      // Brass/Chrome K-DIN Pillar Valve, First-Stage Regulator & Submersible Pressure Gauge (SPG)
      const valveStem = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.11, 10), scubaValveMat);
      valveStem.position.set(row.tankX, cabinFloorY + 0.12 + tankCylH + tankR + 0.04, sz);
      crewGroup.add(valveStem);

      const valveKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.08, 10), scubaHoseMat);
      valveKnob.rotation.x = Math.PI / 2;
      valveKnob.position.set(row.tankX, cabinFloorY + 0.12 + tankCylH + tankR + 0.08, sz + side * 0.04);
      crewGroup.add(valveKnob);

      const firstStage = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.075, 10), stainlessMat);
      firstStage.rotation.z = Math.PI / 2;
      firstStage.position.set(row.tankX + 0.04, cabinFloorY + 0.12 + tankCylH + tankR + 0.06, sz);
      crewGroup.add(firstStage);

      // Curved black over-shoulder regulator demand hose & 2nd-stage mouthpiece clipped at diver chest!
      const vTopY = cabinFloorY + 0.12 + tankCylH + tankR + 0.06;
      const hoseCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(row.tankX + 0.06, vTopY, sz),
        new THREE.Vector3(row.seatX - 0.10, vTopY + 0.03, sz + side * 0.15),
        new THREE.Vector3(row.seatX + 0.06, cabinFloorY + 0.64, sz + side * 0.16),
        new THREE.Vector3(row.seatX + 0.08, cabinFloorY + 0.56, sz + side * 0.05),
      ]);
      const regHose = new THREE.Mesh(new THREE.TubeGeometry(hoseCurve, 14, 0.011, 6, false), scubaHoseMat);
      crewGroup.add(regHose);

      // 2nd-stage mouthpiece regulator housing + glowing submersible pressure gauge
      const secondStage = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.036, 10), hpaMat);
      secondStage.rotation.z = Math.PI / 2;
      secondStage.position.set(row.seatX + 0.08, cabinFloorY + 0.56, sz + side * 0.05);
      crewGroup.add(secondStage);
    }
  }

  // Twin Built-In Breathing System (BIBS) Backup Air Rails along Port & Starboard Cockpit Coamings
  for (const side of [-1, 1]) {
    const bibsPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 2.4, 8), stainlessMat);
    bibsPipe.rotation.z = Math.PI / 2;
    bibsPipe.position.set(-0.35, cabinFloorY + 0.54, side * 0.56);
    crewGroup.add(bibsPipe);
    for (const bx of [0.35, -1.12]) {
      const bibsPort = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.055, 0.055), bayLedMat);
      bibsPort.position.set(bx, cabinFloorY + 0.54, side * 0.54);
      crewGroup.add(bibsPort);
    }
  }

  // Waterproof Wet-Sub Helm Console & Illuminated Navigation MFDs (X = +1.04)
  const consoleBox = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.44, 1.06), stealthMat);
  consoleBox.position.set(1.04, cabinFloorY + 0.42, 0);
  crewGroup.add(consoleBox);
  for (const side of [-1, 1]) {
    const mfd = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.17, 0.34), glowMat);
    mfd.position.set(0.90, cabinFloorY + 0.56, side * 0.28);
    mfd.rotation.z = -0.35;
    crewGroup.add(mfd);
  }

  // Extended Twin Sculpted Wet-Sub Stealth Canopies covering the full 3.10m SCUBA cabin
  const canLen = 3.08;
  const canHalfW = 0.63;
  const canCenterX = -0.30;
  const dcCanopyL = new THREE.Group();
  dcCanopyL.position.set(canCenterX, deckY + 0.02, canHalfW);
  const canFrameL = new THREE.Mesh(new THREE.BoxGeometry(canLen, 0.055, canHalfW - 0.01), mats.lightConcreteTopMat);
  canFrameL.position.set(0, 0, -(canHalfW - 0.01) * 0.5);
  dcCanopyL.add(canFrameL);
  const canWinL = new THREE.Mesh(new THREE.BoxGeometry(canLen - 0.44, 0.065, (canHalfW - 0.02) * 0.68), canopyGlassMat);
  canWinL.position.set(0, 0.028, -(canHalfW - 0.01) * 0.5);
  dcCanopyL.add(canWinL);
  crewGroup.add(dcCanopyL);

  const dcCanopyR = new THREE.Group();
  dcCanopyR.position.set(canCenterX, deckY + 0.02, -canHalfW);
  const canFrameR = new THREE.Mesh(new THREE.BoxGeometry(canLen, 0.055, canHalfW - 0.01), mats.lightConcreteTopMat);
  canFrameR.position.set(0, 0, (canHalfW - 0.01) * 0.5);
  dcCanopyR.add(canFrameR);
  const canWinR = new THREE.Mesh(new THREE.BoxGeometry(canLen - 0.44, 0.065, (canHalfW - 0.02) * 0.68), canopyGlassMat);
  canWinR.position.set(0, 0.028, (canHalfW - 0.01) * 0.5);
  dcCanopyR.add(canWinR);
  crewGroup.add(dcCanopyR);
  registerToPart('daughter_c', pCrew, crewGroup);

  // Forward Top Gear Bay (cleanly framed inside cutout ahead of +1.28 bulkhead + damped 70° hatch)
  const topBayGroup = new THREE.Group();
  hullGroup.add(topBayGroup);
  const gearTub = new THREE.Mesh(new THREE.BoxGeometry(gearLen, 0.3, gearW), bayInteriorMat);
  gearTub.position.set(gearX, deckY - 0.16, 0);
  topBayGroup.add(gearTub);
  const gearCrate = new THREE.Mesh(new THREE.BoxGeometry(gearLen * 0.68, 0.18, gearW * 0.64), hpaMat);
  gearCrate.position.set(gearX, deckY - 0.18, 0);
  topBayGroup.add(gearCrate);

  const dcTopDoor = new THREE.Group();
  dcTopDoor.position.set(gearX + gearLen * 0.5, deckY + 0.025, 0);
  const dcTopDoorMesh = new THREE.Mesh(new THREE.BoxGeometry(gearLen + 0.02, 0.05, gearW + 0.04), mats.lightConcreteTopMat);
  dcTopDoorMesh.position.set(-(gearLen + 0.02) * 0.5, 0, 0);
  dcTopDoor.add(dcTopDoorMesh);
  const dcTopSeal = new THREE.Mesh(new THREE.BoxGeometry(gearLen - 0.04, 0.02, gearW - 0.04), stealthMat);
  dcTopSeal.position.set(-(gearLen + 0.02) * 0.5, -0.025, 0);
  dcTopDoor.add(dcTopSeal);
  topBayGroup.add(dcTopDoor);
  registerToPart('daughter_c', pTopBay, topBayGroup);

  // =========================================================================
  // OPEN-TOP SUB-FLOOR LOADING & DIVER LOCKOUT BAY (REACHABLE THROUGH FLOOR HATCH!)
  // =========================================================================
  const botBayGroup = new THREE.Group();
  hullGroup.add(botBayGroup);
  const botY = WORLD_CONSTANTS.bedY + 0.05; // 0.53
  const bayWallH = cabinFloorCenterY - 0.03 - botY; // 0.42m vertical trunk straight into cabin floor!

  // 4-Wall Open-Top Steel Coaming Trunk (NO ceiling lid blocking crew access from floor hatch above!)
  for (const side of [-1, 1]) {
    const sideWall = new THREE.Mesh(new THREE.BoxGeometry(botLen, bayWallH, 0.035), bayInteriorMat);
    sideWall.position.set(botX, botY + bayWallH * 0.5, side * (botW * 0.5 + 0.015));
    botBayGroup.add(sideWall);

    // Internal loading-bay cargo roller rails & waterproof LED work-light strips
    const rollerRail = new THREE.Mesh(new THREE.BoxGeometry(botLen - 0.08, 0.028, 0.045), stainlessMat);
    rollerRail.position.set(botX, botY + 0.07, side * (botW * 0.5 - 0.035));
    botBayGroup.add(rollerRail);

    const bayLight = new THREE.Mesh(new THREE.BoxGeometry(botLen * 0.72, 0.022, 0.016), bayLedMat);
    bayLight.position.set(botX, botY + bayWallH - 0.045, side * (botW * 0.5 - 0.008));
    botBayGroup.add(bayLight);
  }
  for (const ex of [botX - botLen * 0.5 - 0.015, botX + botLen * 0.5 + 0.015]) {
    const endWall = new THREE.Mesh(new THREE.BoxGeometry(0.035, bayWallH, botW + 0.06), bayInteriorMat);
    endWall.position.set(ex, botY + bayWallH * 0.5, 0);
    botBayGroup.add(endWall);
  }

  // Stainless Internal Diver Access Rungs descending aft side of floor hatch trunk into loading bay
  for (const ry of [0.14, 0.29]) {
    const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.38, 8), stainlessMat);
    rung.rotation.x = Math.PI / 2;
    rung.position.set(fhStart + 0.035, botY + ry, 0);
    botBayGroup.add(rung);
  }

  // Modular Diver Cargo & Payload Roller Assembly inside Loading Bay (accessible from top OR deployed below!)
  const diverPod = new THREE.Group();
  diverPod.position.set(botX, botY + 0.18, 0);
  const crateA = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.20, 0.48), glowMat);
  crateA.position.set(-0.26, 0, 0);
  diverPod.add(crateA);
  const crateB = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.20, 0.48), hpaMat);
  crateB.position.set(0.24, 0, 0);
  diverPod.add(crateB);
  // Top pull-handles so divers inside cabin can grab/lift cargo cases straight through floor hatch!
  for (const hx of [-0.26, 0.24]) {
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.035, 0.22), stainlessMat);
    grip.position.set(hx, 0.115, 0);
    diverPod.add(grip);
  }
  botBayGroup.add(diverPod);

  const dcBotDoorL = new THREE.Group();
  dcBotDoorL.position.set(botX, botY - 0.005, botW * 0.5);
  const dcBotLMesh = new THREE.Mesh(new THREE.BoxGeometry(botLen + 0.02, 0.045, botW * 0.5), mats.concreteInnerMat);
  dcBotLMesh.position.set(0, 0, -botW * 0.25);
  dcBotDoorL.add(dcBotLMesh);
  botBayGroup.add(dcBotDoorL);

  const dcBotDoorR = new THREE.Group();
  dcBotDoorR.position.set(botX, botY - 0.005, -botW * 0.5);
  const dcBotRMesh = new THREE.Mesh(new THREE.BoxGeometry(botLen + 0.02, 0.045, botW * 0.5), mats.concreteInnerMat);
  dcBotRMesh.position.set(0, 0, botW * 0.25);
  dcBotDoorR.add(dcBotRMesh);
  botBayGroup.add(dcBotDoorR);
  registerToPart('daughter_c', pBotBay, botBayGroup);

  // Outfitting: Recessed Transom Yoke, Keel Docking Skids & 100% FLUSH Gunwale Hoist Padeyes
  const outfittingGroup = new THREE.Group();
  hullGroup.add(outfittingGroup);
  const dcPumpY = WORLD_CONSTANTS.bedY + 0.68; // Clean clearance above motorWellFloor & +820mm below deckY!
  const transomMount = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.16, 0.72), stealthMat);
  transomMount.position.set(-2.22, dcPumpY + 0.24, 0);
  outfittingGroup.add(transomMount);

  for (const side of [-1, 1]) {
    const keelSkid = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.042, 0.08), stealthMat);
    keelSkid.position.set(-0.1, WORLD_CONSTANTS.bedY + 0.028, side * 0.52);
    outfittingGroup.add(keelSkid);

    // Flush gunwale hoist padeyes strictly on solid top deck concrete outside cockpit cutout (ZERO floating cleats!)
    for (const lx of [-1.60, 1.15]) {
      const gunwaleW = getLocalHullHalfWidthAtX('daughter_c', lx, 1.0, false);
      const padeye = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.065, 0.068), hpaMat);
      padeye.position.set(lx, deckY + 0.045, side * Math.max(0.665, gunwaleW - 0.072));
      outfittingGroup.add(padeye);
    }
  }
  registerToPart('daughter_c', pProp, outfittingGroup);

  // Twin Stern Rim Drive POD 50.0 Cartridge Thrusters (2× Ø341×240mm) recessed cleanly inside stern pocket
  const turbopumpGroup = new THREE.Group();
  hullGroup.add(turbopumpGroup);
  const dcPumpImpellers: THREE.Object3D[] = [];
  const dcPumpPlumes: THREE.Object3D[] = [];

  for (const side of [-1, 1]) {
    const pz = side * 0.235;
    const dcPod = createRimDrivePodAssembly({
      podSize: '50',
      diameterM: 0.341,
      lengthM: 0.24,
      clip: mats.hullClipPlane,
      includeJetPlume: true,
      detailLevel: isFull ? 'full' : 'compact',
    });
    dcPod.group.position.set(-2.48, dcPumpY, pz);
    turbopumpGroup.add(dcPod.group);
    dcPumpImpellers.push(dcPod.impeller);
    dcPumpPlumes.push(dcPod.jetPlume);

    const podStrut = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.09, 0.09), stealthMat);
    podStrut.position.set(-2.28, dcPumpY + 0.14, pz);
    turbopumpGroup.add(podStrut);
  }

  if (isFull) {
    const dcManifold = createBallastManifoldAssembly({
      widthM: 0.48,
      pipeRadiusM: 0.02,
      pumpFeedPoints: [
        new THREE.Vector3(-2.36, dcPumpY + 0.14, -0.235),
        new THREE.Vector3(-2.36, dcPumpY + 0.14, 0.235),
      ],
      origin: new THREE.Vector3(-2.04, WORLD_CONSTANTS.bedY + 0.62, 0),
      clip: mats.hullClipPlane,
    });
    turbopumpGroup.add(dcManifold);
  }
  registerToPart('daughter_c', pTurbopump, turbopumpGroup);

  const ballastMeshes = isFull ? buildZonedBallastVolumes(hullGroup, spec, mats) : [];
  ballastMeshes.forEach((bm) => registerToPart('daughter_c', pBallast, bm));

  const dimensionGroup = new THREE.Group();
  const iso20Group = isFull ? buildIsoContainerOverlay('daughter_c', 'iso_20ft') : new THREE.Group();
  const iso40Group = isFull ? buildIsoContainerOverlay('daughter_c', 'iso_40ft') : new THREE.Group();
  iso20Group.visible = false;
  iso40Group.visible = false;

  if (isFull) {
    hullGroup.add(dimensionGroup, iso20Group, iso40Group);
    const halfLoa = spec.hullLengthM * 0.5;
    const halfBm = spec.hullBeamM * 0.5;
    addDimensionCallout(
      dimensionGroup,
      new THREE.Vector3(-halfLoa, WORLD_CONSTANTS.bedY + 0.05, halfBm + 0.35),
      new THREE.Vector3(halfLoa, WORLD_CONSTANTS.bedY + 0.05, halfBm + 0.35),
      `LOA ${spec.hullLengthM.toFixed(3)} m`,
      0x38bdf8,
      '#38bdf8',
      new THREE.Vector3(0, 0.26, 0.14),
      0.34
    );
    addDimensionCallout(
      dimensionGroup,
      new THREE.Vector3(halfLoa + 0.25, WORLD_CONSTANTS.bedY + 0.05, -halfBm),
      new THREE.Vector3(halfLoa + 0.25, WORLD_CONSTANTS.bedY + 0.05, halfBm),
      `BEAM ${spec.hullBeamM.toFixed(3)} m`,
      0xf59e0b,
      '#fbbf24',
      new THREE.Vector3(0.2, 0.26, 0),
      0.34
    );
    addDimensionCallout(
      dimensionGroup,
      new THREE.Vector3(canCenterX - canLen * 0.5, deckY + 0.25, 0),
      new THREE.Vector3(canCenterX + canLen * 0.5, deckY + 0.25, 0),
      `4P SCUBA CABIN ${spec.bays[0].lengthM.toFixed(2)}m + FLOOR HATCH`,
      0x10b981,
      '#34d399',
      new THREE.Vector3(0, 0.34, 0),
      0.34
    );
  }

  const bayRig = {
    crewGroup,
    dcCanopyL,
    dcCanopyR,
    dcFloorHatch,
    topBayGroup,
    dcTopDoor,
    gearCrate,
    botBayGroup,
    dcBotDoorL,
    dcBotDoorR,
    diverPod,
    turbopumpGroup,
    pumpImpellers: dcPumpImpellers,
    pumpPlumes: dcPumpPlumes,
  };

  return {
    spec,
    root,
    cradleGroup,
    hullGroup,
    dimensionGroup,
    iso20Group,
    iso40Group,
    layers,
    deckGroup,
    outfittingGroup,
    ballastMeshes,
    ionSystem,
    parts,
    bayRig,
  };
}

export function buildDaughterCVessel(scene: THREE.Scene, mats: SharedCadMaterials): VesselBuildResult {
  const res = buildDaughterCAssembly(mats, 'full');
  res.root.visible = false;
  scene.add(res.root);
  return res;
}

// =========================================================================
// REUSABLE BUILDER 2: MOTHER SWATH (17.4m × 7.6m × 5.1m)
// CARRIES 1× REAL DAUGHTER-U BELOW + 1× REAL DAUGHTER-C INSIDE
// =========================================================================
export function buildMotherAssembly(
  mats: SharedCadMaterials,
  mode: BuildMode = 'full'
): VesselBuildResult {
  const spec = VESSEL_SPECS.mother;
  const isFull = mode === 'full';
  const root = new THREE.Group();
  const parts: RuntimePart[] = [];

  const wallParts = isFull
    ? createBatteryWallPartDefs(
        parts,
        spec,
        'Outer UHPC Stealth SWATH Hull',
        'Watertight 8-layer structural concrete battery SWATH carrier with smooth non-pinching twin pontoons/struts, carrying 1× real Daughter-U drone below and 1× real Daughter-C manned craft inside.'
      )
    : null;

  const pBulk = isFull
    ? createPartDef(parts, {
        id: 'bulkheads',
        name: 'Bridge Deck, Hangar Walkways & Bulkheads',
        category: 'Structure',
        color: '#64748b',
        dimensionsMm: 'Contoured Bridge Deck · Internal Hangar: 6,800 × 3,200 × 2,340 mm',
        materialSpec: 'Contoured Extruded Concrete Decks & Portal Jambs',
        toleranceSpec: 'Zero exterior shelf protrusion · +520 mm side crew catwalks',
        description:
          'Hull-conformal bridge deck dividing the lower Daughter-U moonpool from the upper enclosed SCUBA Daughter-C manned hangar, with twin boarding walkways and sealed stern portal jambs.',
      })
    : null;
  const pRebar = isFull
    ? createPartDef(parts, {
        id: 'rebar_tendons',
        name: 'Post-Tensioned Tendons & Pressure Cores',
        category: 'Reinforcement',
        color: '#fbbf24',
        dimensionsMm: 'Ø28 mm Chine Tendons · Twin Ø720 mm Pontoon Cores',
        materialSpec: 'CFRP Post-Tension Tendons + 4,500 PSI HPA Banks',
        toleranceSpec: '220 kN prestress per chine',
        description:
          'Longitudinal post-tensioning tendons and twin submerged pontoon machinery cores housing emergency 4,500 PSI HPA blow banks.',
      })
    : null;
  const pFrontTop = isFull
    ? createPartDef(parts, {
        id: 'front_top_bays',
        name: 'Front-Top Recessed UAV Bays',
        category: 'Payload Bay',
        color: '#38bdf8',
        dimensionsMm: '3,600 × 2,240 × 960 mm · +140 mm Closed Cap Clearance',
        materialSpec: 'Stealth Gullwing Doors + Elevating 4× UAV Rack',
        toleranceSpec: 'Zero cap protrusion when closed',
        description:
          'Forward dorsal launch bay with 4× vertical canisters cleanly recessed below the closed gullwing hatches, elevating smoothly upon opening.',
      })
    : null;
  const pVentralBay = isFull
    ? createPartDef(parts, {
        id: 'bottom_back_bays',
        name: 'Ventral Moonpool & Sliding Pocket Doors (Below)',
        category: 'Launch Bay',
        color: '#f59e0b',
        dimensionsMm: '6,200 × 2,800 × 1,720 mm · Lateral Pocket Doors',
        materialSpec: 'Overhead I-Beam Hoist Rails + Horizontal Sliding Doors',
        toleranceSpec: 'Zero workshop floor clipping · +300 mm overhead rail gap',
        description:
          'Underbelly moonpool bay between Mother’s twin SWATH struts fitted with horizontal pocket doors that slide laterally into the struts (never hitting the floor) and overhead hoist rails for Daughter-U.',
      })
    : null;
  const pDockedDU = isFull
    ? createPartDef(parts, {
        id: 'docked_daughter_u',
        name: 'Docked Daughter-U Drone (Below · Real 3DCP Model)',
        category: 'Deployed Asset',
        color: '#10b981',
        dimensionsMm: '4,800 × 1,750 × 1,180 mm (Reused Real Daughter-U)',
        materialSpec: 'Full 8-Layer Concrete Battery Daughter-U + V-Chock Hoist Yoke',
        toleranceSpec: '+525 mm/side · +300 mm overhead · +195 mm door clearance',
        description:
          'Reuses the actual 4.8m 3D-printed Daughter-U autonomous drone suspended beneath Mother on an articulated overhead V-chock hoist yoke with bow capture cone.',
      })
    : null;
  const pUpperHangar = isFull
    ? createPartDef(parts, {
        id: 'upper_hangar_bay',
        name: 'Internal Hangar Hatches & Stern Ramp (Inside)',
        category: 'Launch Bay',
        color: '#fb923c',
        dimensionsMm: '6,800 × 3,200 × 2,340 mm · 78° Hatches + 76° Stern Ramp',
        materialSpec: 'Armored Dorsal Clamshells + Hydraulic Stern Launch Ramp',
        toleranceSpec: 'Interlocked launch · +620 mm headroom above SCUBA Daughter-C',
        description:
          'Enclosed main-hull hangar above Mother’s bridge deck featuring twin dorsal armored inspection hatches, UHMW keel launch rails, and an articulated aft stern ramp for SCUBA Daughter-C deployment.',
      })
    : null;
  const pDockedDC = isFull
    ? createPartDef(parts, {
        id: 'docked_daughter_c',
        name: 'Docked SCUBA Daughter-C 4P (Inside · Real 3DCP Model)',
        category: 'Deployed Asset',
        color: '#34d399',
        dimensionsMm: '5,750 × 2,160 × 1,720 mm (Reused Real SCUBA Daughter-C)',
        materialSpec: 'Full 8-Layer Concrete Battery Daughter-C (4 Divers + 4× SCUBA Tanks)',
        toleranceSpec: '+520 mm/side boarding walkway · +620 mm hangar headroom',
        description:
          'Reuses the actual 5.75m 3D-printed wet-sub SCUBA Daughter-C tactical craft docked cleanly INSIDE Mother’s upper enclosed hangar bay for dry crew boarding and stern ramp launch.',
      })
    : null;
  const pProp = isFull
    ? createPartDef(parts, {
        id: 'propulsion_sensors',
        name: 'Dive Planes, Bow Bullnoses & Retractable Visor',
        category: 'Propulsion',
        color: '#a78bfa',
        dimensionsMm: 'Twin Pontoon Bullnoses · Rudder Skegs · Flush Mast',
        materialSpec: 'Low-RCS Composite Fins + Optical Bridge Visor',
        toleranceSpec: 'Flush stow <= 5.45 m inside Turtle flow-through well-deck',
        description:
          'Bow docking bullnoses, bow pitch canards, stern rudder skegs, and a flush-stowed EO-IR mast sized for bow or stern transit inside Turtle.',
      })
    : null;
  const pTurbopump = isFull
    ? createPartDef(parts, {
        id: 'turbopump_system',
        name: 'Turbopump Drive & Manifold (2×)',
        category: 'Propulsion',
        color: '#0ea5e9',
        dimensionsMm: '2× Ø560 × 980 mm · DN80 Bridge 3-Zone Header',
        materialSpec: 'Titanium Volute + 8-Rib Seawater Jacket + Bronze Impellers',
        toleranceSpec: '14,800 L/min @ 320 kPa · 4,200 RPM max',
        description:
          'Twin scaled water-cooled axial-centrifugal microturbine turbopumps driving main stern thrust and rapid 3-zone ballast dewatering.',
      })
    : null;
  const pBallast = isFull
    ? createPartDef(parts, {
        id: 'ballast_zones',
        name: '3-Zone Hydrostatic Ballast Chambers',
        category: 'Hydrostatics',
        color: '#06b6d4',
        dimensionsMm: 'Z1 Pontoons (12.8t) · Z2 Struts (11.4t) · Z3 Crown (3.8t)',
        materialSpec: 'Compartmentalized Seawater Flood Chambers',
        toleranceSpec: '62,500 kg submerged displacement',
        description:
          'Floods lower pontoons first for rock-steady SWATH metacentric height while blowing Z3 crown first on emergency surfacing.',
      })
    : null;

  // Fitted Drydock Keel Blocks (standalone full mode only)
  const cradleGroup = new THREE.Group();
  root.add(cradleGroup);
  if (isFull) {
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x78502e, roughness: 0.9 });
    for (const x of [-5.2, -1.7, 1.8, 5.2]) {
      for (const side of [-1, 1]) {
        const block = new THREE.Mesh(new THREE.BoxGeometry(0.46, WORLD_CONSTANTS.bedY, 1.16), woodMat);
        block.position.set(x, WORLD_CONSTANTS.bedY * 0.5, side * (spec.pontoonZ ?? 2.88));
        cradleGroup.add(block);
      }
    }
  }

  const hullGroup = new THREE.Group();
  root.add(hullGroup);

  const steelMat = createClippedSteelMat(mats.hullClipPlane);
  const tendonMat = createTendonMat(mats.hullClipPlane);
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.42,
    metalness: 0.78,
    clippingPlanes: [mats.hullClipPlane],
  });
  const hpaMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.3,
    metalness: 0.65,
    clippingPlanes: [mats.hullClipPlane],
  });
  const stealthMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.35,
    metalness: 0.65,
    clippingPlanes: [mats.hullClipPlane],
  });
  const bayInteriorMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.6,
    metalness: 0.55,
    clippingPlanes: [mats.hullClipPlane],
  });
  const deckSteelMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.62,
    metalness: 0.58,
    clippingPlanes: [mats.hullClipPlane],
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.55,
    clippingPlanes: [mats.hullClipPlane],
  });

  // Internal Tendons, Pontoon Cores & Marine BMS Cabinet
  const internalGroup = new THREE.Group();
  hullGroup.add(internalGroup);
  const pontoonCenterY = WORLD_CONSTANTS.bedY + (spec.vPontoonTop ?? 0.21) * 0.5 * spec.hullHeightM;
  const vStrutTop = spec.vStrutTop ?? 0.45;
  const bridgeFloorY = WORLD_CONSTANTS.bedY + vStrutTop * spec.hullHeightM;

  if (isFull) {
    for (const side of [-1, 1]) {
      const pz = side * (spec.pontoonZ ?? 2.88);
      const pTube = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 11.8, 14), coreMat);
      pTube.rotation.z = Math.PI / 2;
      pTube.position.set(0, pontoonCenterY, pz);
      internalGroup.add(pTube);

      const hpaBank = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 3.8, 10), hpaMat);
      hpaBank.rotation.z = Math.PI / 2;
      hpaBank.position.set(0.8, pontoonCenterY + 0.28, pz);
      internalGroup.add(hpaBank);

      const pLow = getMotherSection(vStrutTop, 0.18);
      const pTopS = getMotherSection(0.96, 0.18);
      internalGroup.add(
        new THREE.Mesh(
          new THREE.TubeGeometry(
            new THREE.LineCurve3(
              new THREE.Vector3(-5.2, pLow.y, side * pLow.halfW),
              new THREE.Vector3(5.0, pLow.y, side * pLow.halfW)
            ),
            2,
            0.032,
            5,
            false
          ),
          tendonMat
        )
      );
      internalGroup.add(
        new THREE.Mesh(
          new THREE.TubeGeometry(
            new THREE.LineCurve3(
              new THREE.Vector3(-4.8, pTopS.y, side * pTopS.halfW),
              new THREE.Vector3(4.0, pTopS.y, side * pTopS.halfW)
            ),
            2,
            0.028,
            5,
            false
          ),
          tendonMat
        )
      );
      for (const rx of [-5.0, -2.0, 0.8, 3.4, 5.0]) {
        internalGroup.add(
          new THREE.Mesh(
            new THREE.TubeGeometry(
              new THREE.LineCurve3(
                new THREE.Vector3(rx, pLow.y, side * (pLow.halfW - 0.1)),
                new THREE.Vector3(rx * 0.9, pTopS.y, side * (pTopS.halfW - 0.08))
              ),
              2,
              0.018,
              5,
              false
            ),
            steelMat
          )
        );
      }
    }
  }
  const motherBms = createMarineBmsUnit(mats.hullClipPlane, 0.95);
  motherBms.position.set(1.15, bridgeFloorY + 0.36, 0);
  internalGroup.add(motherBms);
  registerToPart('mother', pRebar, internalGroup);
  registerToPart('mother', wallParts?.pCollectors ?? null, motherBms);

  // Build Watertight 8-Layer Concrete Battery SWATH Hull
  const layerHeight = spec.hullHeightM / spec.totalLayers;
  const { layers, ionSystem } = buildLayeredBatteryHull({
    vesselId: 'mother',
    spec,
    mats,
    hullGroup,
    mode,
    wallParts,
    shearZigzags: 40,
    lightTopThresholdV: 0.82,
    getLayerContours: (v) => ({
      outer: buildMotherLayerContours(v, 0),
      inner: buildMotherLayerContours(v, spec.wallOffset ?? 0.44),
    }),
    onLayerBuilt: (i, v, extras) => {
      if (!isFull) return;
      // Transverse bulkheads strictly forward of Daughter-C hangar (X = +0.60, +5.40) so hangar is 100% open!
      if (v >= vStrutTop) {
        const sIn = getMotherSection(v, spec.wallOffset ?? 0.44);
        if (sIn.mode === 'single') {
          for (const bx of [0.65, 5.35]) {
            if (bx > sIn.sternShoulderX && bx < sIn.bowShoulderX) {
              const bh = new THREE.Mesh(
                new THREE.BoxGeometry(0.14, layerHeight * 1.12, sIn.halfW * 1.92),
                mats.concreteInnerMat
              );
              bh.position.set(bx, sIn.y, 0);
              hullGroup.add(bh);
              extras.push(bh);
              registerToPart('mother', pBulk, bh);
            }
          }
        }
      }
    },
  });

  // Hull-Conformal Contoured Bridge Deck & Roof Deck (ZERO protruding rectangular side shelves!)
  const deckGroup = new THREE.Group();
  const sTop = getMotherSection(1.0, 0.02);
  const topY = sTop.y;

  // Main Bridge Floor Slab at Y = bedY + 2.58m (exact hull shape -> zero side protrusion!)
  const bridgeDeckSlab = createPlanDeckSlab(
    buildMotherPlanShape(vStrutTop, 0.14),
    0.2,
    WORLD_CONSTANTS.bedY + MOTHER_LAYOUT.bridgeDeckTopOffsetY,
    mats.concreteInnerMat
  );
  deckGroup.add(bridgeDeckSlab);

  // Watertight Strut Top Cap Plates sealing Mother's twin lower struts where they extend aft/fore of the upper hull!
  const mStrutSec = getMotherSection(vStrutTop - 0.005, 0.02);
  if (mStrutSec.mode === 'twin') {
    for (const side of [-1, 1]) {
      const zC = side * mStrutSec.centerZ;
      const zOut = zC + side * mStrutSec.halfW;
      const zIn = zC - side * mStrutSec.halfW;
      const sShape = new THREE.Shape();
      if (side > 0) {
        sShape.moveTo(mStrutSec.tailX, zC);
        sShape.lineTo(mStrutSec.midAft, zOut);
        sShape.lineTo(mStrutSec.midFore, zOut);
        sShape.lineTo(mStrutSec.noseX, zC);
        sShape.lineTo(mStrutSec.midFore, zIn);
        sShape.lineTo(mStrutSec.midAft, zIn);
      } else {
        sShape.moveTo(mStrutSec.tailX, zC);
        sShape.lineTo(mStrutSec.midAft, zIn);
        sShape.lineTo(mStrutSec.midFore, zIn);
        sShape.lineTo(mStrutSec.noseX, zC);
        sShape.lineTo(mStrutSec.midFore, zOut);
        sShape.lineTo(mStrutSec.midAft, zOut);
      }
      sShape.closePath();
      const strutCap = createPlanDeckSlab(
        sShape,
        0.16,
        WORLD_CONSTANTS.bedY + MOTHER_LAYOUT.bridgeDeckTopOffsetY - 0.06,
        mats.concreteOuterMat
      );
      deckGroup.add(strutCap);
    }
  }

  // Contoured Roof Deck with clean cutouts for Front-Top UAV Bay & Internal Daughter-C Hangar Hatches
  const roofDeckSlab = createPlanDeckSlab(
    buildMotherPlanShape(1.0, 0.04),
    0.1,
    topY + 0.02,
    mats.lightConcreteTopMat,
    [
      {
        xMin: MOTHER_LAYOUT.frontTopCenterX - MOTHER_LAYOUT.frontTopLengthM * 0.5,
        xMax: MOTHER_LAYOUT.frontTopCenterX + MOTHER_LAYOUT.frontTopLengthM * 0.5,
        zMin: -MOTHER_LAYOUT.frontTopWidthM * 0.5,
        zMax: MOTHER_LAYOUT.frontTopWidthM * 0.5,
      },
      {
        xMin: MOTHER_LAYOUT.hangarStartX + 0.08,
        xMax: MOTHER_LAYOUT.hangarEndX - 0.08,
        zMin: -MOTHER_LAYOUT.hangarWidthM * 0.5,
        zMax: MOTHER_LAYOUT.hangarWidthM * 0.5,
      },
    ]
  );
  deckGroup.add(roofDeckSlab);

  // Enclosed Stern Hangar Portal Jamb End-Caps (sealing the C-channel wall cut faces cleanly at X = -6.28m)
  const jambH = MOTHER_LAYOUT.hangarHeightM + 0.06;
  for (const side of [-1, 1]) {
    const jambCap = new THREE.Mesh(new THREE.BoxGeometry(0.18, jambH, 0.46), mats.concreteOuterMat);
    jambCap.position.set(
      MOTHER_LAYOUT.sternRampX,
      WORLD_CONSTANTS.bedY + MOTHER_LAYOUT.bridgeDeckTopOffsetY + jambH * 0.5,
      side * (MOTHER_LAYOUT.hangarWidthM * 0.5 + 0.25)
    );
    deckGroup.add(jambCap);

    // Internal crew boarding walkways along Port & Starboard sides of Daughter-C inside Mother's hangar!
    const catwalk = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.07, 0.46), deckSteelMat);
    catwalk.position.set(
      MOTHER_LAYOUT.hangarCenterX,
      WORLD_CONSTANTS.bedY + MOTHER_LAYOUT.bridgeDeckTopOffsetY + 0.04,
      side * 1.38
    );
    deckGroup.add(catwalk);

    // Internal hangar UHMW keel skid rails for Daughter-C (matches Daughter-C skid spacing z = ±0.52m)
    const dcSkidRail = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.06, 0.14), hpaMat);
    dcSkidRail.position.set(
      MOTHER_LAYOUT.hangarCenterX,
      WORLD_CONSTANTS.bedY + MOTHER_LAYOUT.bridgeDeckTopOffsetY + 0.04,
      side * 0.52
    );
    deckGroup.add(dcSkidRail);
  }
  registerToPart('mother', pBulk, deckGroup);
  hullGroup.add(deckGroup);

  // 1. FRONT-TOP RECESSED DORSAL UAV BAY (ZERO CAP CLIPPING!)
  const frontTopGroup = new THREE.Group();
  hullGroup.add(frontTopGroup);
  const fcx = MOTHER_LAYOUT.frontTopCenterX;
  const topBayTub = new THREE.Mesh(
    new THREE.BoxGeometry(MOTHER_LAYOUT.frontTopLengthM, MOTHER_LAYOUT.frontTopHeightM, MOTHER_LAYOUT.frontTopWidthM),
    bayInteriorMat
  );
  topBayTub.position.set(fcx, topY - 0.52, 0);
  frontTopGroup.add(topBayTub);

  // Canister rack recessed to topY - 0.80 so canister caps (top +0.62) sit at topY - 0.18 (+180mm below closed doors!)
  const canisterRackBaseY = topY - 0.80;
  const canisterRack = new THREE.Group();
  canisterRack.position.set(fcx, canisterRackBaseY, 0);
  frontTopGroup.add(canisterRack);
  for (const [cx, cz] of [
    [-0.95, -0.52],
    [-0.95, 0.52],
    [0.95, -0.52],
    [0.95, 0.52],
  ]) {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.58, 12), stealthMat);
    pod.position.set(cx, 0.26, cz);
    canisterRack.add(pod);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.25, 0.1, 12), hpaMat);
    cap.position.set(cx, 0.58, cz);
    canisterRack.add(cap);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.022, 8, 14), glowMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(cx, 0.53, cz);
    canisterRack.add(ring);
  }

  const frontTopDoorL = new THREE.Group();
  frontTopDoorL.position.set(fcx, topY + 0.025, 1.13);
  const doorLMesh = new THREE.Mesh(new THREE.BoxGeometry(3.64, 0.08, 1.12), mats.lightConcreteTopMat);
  doorLMesh.position.set(0, 0, -0.56);
  frontTopDoorL.add(doorLMesh);
  const sealL = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.025, 0.05), glowMat);
  sealL.position.set(0, 0.042, -1.1);
  frontTopDoorL.add(sealL);
  frontTopGroup.add(frontTopDoorL);

  const frontTopDoorR = new THREE.Group();
  frontTopDoorR.position.set(fcx, topY + 0.025, -1.13);
  const doorRMesh = new THREE.Mesh(new THREE.BoxGeometry(3.64, 0.08, 1.12), mats.lightConcreteTopMat);
  doorRMesh.position.set(0, 0, 0.56);
  frontTopDoorR.add(doorRMesh);
  const sealR = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.025, 0.05), glowMat);
  sealR.position.set(0, 0.042, 1.1);
  frontTopDoorR.add(sealR);
  frontTopGroup.add(frontTopDoorR);
  registerToPart('mother', pFrontTop, frontTopGroup);

  // 2. VENTRAL UNDERBELLY MOONPOOL & FLOOR-SAFE HORIZONTAL SLIDING POCKET DOORS (FOR 1× REAL DAUGHTER-U BELOW!)
  const ventralBayGroup = new THREE.Group();
  hullGroup.add(ventralBayGroup);
  const vcx = MOTHER_LAYOUT.ventralCenterX;
  const vLen = MOTHER_LAYOUT.ventralLengthM;
  const vHalfW = MOTHER_LAYOUT.ventralWidthM * 0.5; // 1.40m
  const duKeelY = WORLD_CONSTANTS.bedY + MOTHER_LAYOUT.daughterUKeelOffsetY;
  const pocketDoorY = WORLD_CONSTANTS.bedY + MOTHER_LAYOUT.ventralPocketDoorOffsetY;

  for (const side of [-1, 1]) {
    // Overhead bridge hoist I-beam rails under bridge deck
    const rail = new THREE.Mesh(new THREE.BoxGeometry(vLen - 0.2, 0.12, 0.18), hpaMat);
    rail.position.set(vcx, WORLD_CONSTANTS.bedY + MOTHER_LAYOUT.ventralRailBottomOffsetY + 0.06, side * 0.42);
    ventralBayGroup.add(rail);

    // Lateral moonpool guide fender beams & vertical rollers flanking Daughter-U
    const sideBeam = new THREE.Mesh(new THREE.BoxGeometry(vLen - 0.2, 0.18, 0.14), stealthMat);
    sideBeam.position.set(vcx, duKeelY + 0.56, side * (vHalfW + 0.04));
    ventralBayGroup.add(sideBeam);

    for (const rx of [-4.8, -2.7, -0.6]) {
      const sideRoller = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.34, 10), hpaMat);
      sideRoller.position.set(rx, duKeelY + 0.56, side * (vHalfW - 0.04));
      ventralBayGroup.add(sideRoller);
    }

    // Recessed horizontal pocket door track guides anchored firmly to lower SWATH struts
    const trackGuide = new THREE.Mesh(new THREE.BoxGeometry(vLen + 0.1, 0.14, 0.9), deckSteelMat);
    trackGuide.position.set(vcx, pocketDoorY, side * 1.92);
    ventralBayGroup.add(trackGuide);
  }

  // Forward bow capture cone & wet-mate charging umbilical (catches Daughter-U nose probe!)
  const bowCup = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.13, 0.38, 12), hpaMat);
  bowCup.rotation.z = Math.PI / 2;
  bowCup.position.set(vcx + 2.52, duKeelY + 0.54, 0);
  ventralBayGroup.add(bowCup);
  const arrestorArm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.05, 0.26), stealthMat);
  arrestorArm.position.set(vcx + 2.74, duKeelY + 1.02, 0);
  ventralBayGroup.add(arrestorArm);

  // Horizontal Sliding Pocket Doors (slide outward along ±Z into strut pockets — ZERO floor clipping!)
  const pocketDoorL = new THREE.Group();
  pocketDoorL.position.set(vcx, pocketDoorY, 0);
  const pDoorLMesh = new THREE.Mesh(new THREE.BoxGeometry(vLen, 0.09, vHalfW - 0.02), mats.concreteInnerMat);
  pDoorLMesh.position.set(0, 0, (vHalfW - 0.02) * 0.5 + 0.01);
  pocketDoorL.add(pDoorLMesh);
  const pTrimL = new THREE.Mesh(new THREE.BoxGeometry(vLen - 0.06, 0.035, 0.07), hpaMat);
  pTrimL.position.set(0, -0.045, 0.05);
  pocketDoorL.add(pTrimL);
  ventralBayGroup.add(pocketDoorL);

  const pocketDoorR = new THREE.Group();
  pocketDoorR.position.set(vcx, pocketDoorY, 0);
  const pDoorRMesh = new THREE.Mesh(new THREE.BoxGeometry(vLen, 0.09, vHalfW - 0.02), mats.concreteInnerMat);
  pDoorRMesh.position.set(0, 0, -((vHalfW - 0.02) * 0.5 + 0.01));
  pocketDoorR.add(pDoorRMesh);
  const pTrimR = new THREE.Mesh(new THREE.BoxGeometry(vLen - 0.06, 0.035, 0.07), hpaMat);
  pTrimR.position.set(0, -0.045, -0.05);
  pocketDoorR.add(pTrimR);
  ventralBayGroup.add(pocketDoorR);
  registerToPart('mother', pVentralBay, ventralBayGroup);

  // REAL REUSED DAUGHTER-U DRONE SUSPENDED BELOW MOTHER ON HOIST YOKE!
  const dockedDuGroup = new THREE.Group();
  hullGroup.add(dockedDuGroup);
  const dockedDuWrap = new THREE.Group();
  const duBasePos = new THREE.Vector3(vcx, duKeelY, 0);
  dockedDuWrap.position.copy(duBasePos);
  const realDaughterU = buildDaughterUAssembly(mats, 'docked');
  realDaughterU.hullGroup.position.y = -WORLD_CONSTANTS.bedY; // Local Y=0 = exact bottom keel!
  dockedDuWrap.add(realDaughterU.hullGroup);
  dockedDuWrap.add(createHoistYokeCradle(mats.hullClipPlane));
  dockedDuGroup.add(dockedDuWrap);
  registerToPart('mother', pDockedDU, dockedDuGroup);

  // 3. INTERNAL UPPER HANGAR HATCHES & STERN LAUNCH RAMP (FOR 1× REAL DAUGHTER-C INSIDE MOTHER!)
  const upperHangarGroup = new THREE.Group();
  hullGroup.add(upperHangarGroup);
  const hcx = MOTHER_LAYOUT.hangarCenterX;
  const hLen = MOTHER_LAYOUT.hangarLengthM - 0.14;
  const hHalfW = MOTHER_LAYOUT.hangarWidthM * 0.5;

  const hangarHatchL = new THREE.Group();
  hangarHatchL.position.set(hcx, topY + 0.025, hHalfW + 0.02);
  const hHatchLMesh = new THREE.Mesh(new THREE.BoxGeometry(hLen, 0.09, hHalfW), mats.lightConcreteTopMat);
  hHatchLMesh.position.set(0, 0, -hHalfW * 0.5);
  hangarHatchL.add(hHatchLMesh);
  const hTrimL = new THREE.Mesh(new THREE.BoxGeometry(hLen - 0.1, 0.03, 0.07), glowMat);
  hTrimL.position.set(0, 0.048, -hHalfW + 0.04);
  hangarHatchL.add(hTrimL);
  upperHangarGroup.add(hangarHatchL);

  const hangarHatchR = new THREE.Group();
  hangarHatchR.position.set(hcx, topY + 0.025, -(hHalfW + 0.02));
  const hHatchRMesh = new THREE.Mesh(new THREE.BoxGeometry(hLen, 0.09, hHalfW), mats.lightConcreteTopMat);
  hHatchRMesh.position.set(0, 0, hHalfW * 0.5);
  hangarHatchR.add(hHatchRMesh);
  const hTrimR = new THREE.Mesh(new THREE.BoxGeometry(hLen - 0.1, 0.03, 0.07), glowMat);
  hTrimR.position.set(0, 0.048, hHalfW - 0.04);
  hangarHatchR.add(hTrimR);
  upperHangarGroup.add(hangarHatchR);

  // Articulated Stern Hangar Ramp sealing the aft open C-portal at X = -6.25m
  const sternRampH = MOTHER_LAYOUT.hangarHeightM + 0.04;
  const sternRamp = new THREE.Group();
  sternRamp.position.set(MOTHER_LAYOUT.sternRampX, WORLD_CONSTANTS.bedY + MOTHER_LAYOUT.bridgeDeckTopOffsetY, 0);
  const rampPlate = new THREE.Mesh(new THREE.BoxGeometry(0.18, sternRampH, MOTHER_LAYOUT.hangarWidthM + 0.06), stealthMat);
  rampPlate.position.set(0, sternRampH * 0.5, 0);
  sternRamp.add(rampPlate);
  const rampStripe = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.12, MOTHER_LAYOUT.hangarWidthM - 0.12), hpaMat);
  rampStripe.position.set(0, sternRampH - 0.22, 0);
  sternRamp.add(rampStripe);
  upperHangarGroup.add(sternRamp);
  // Bolted perimeter weather-tight coaming frame & recessed EPDM seal strip around Mother upper hangar hatch
  upperHangarGroup.add(
    createBoltedHatchCoaming({
      centerX: hcx,
      y: topY + 0.016,
      lengthM: hLen,
      widthM: MOTHER_LAYOUT.hangarWidthM,
      frameWidthM: 0.095,
      frameHeightM: 0.036,
      boltCountX: 16,
      boltCountZ: 8,
      clip: mats.hullClipPlane,
      includeBolts: isFull,
    })
  );
  registerToPart('mother', pUpperHangar, upperHangarGroup);

  // REAL REUSED DAUGHTER-C MANNED 2–4P CRAFT DOCKED INSIDE MOTHER'S UPPER HANGAR!
  const dockedDcGroup = new THREE.Group();
  hullGroup.add(dockedDcGroup);
  const dockedDcWrap = new THREE.Group();
  const dcBasePos = new THREE.Vector3(hcx, WORLD_CONSTANTS.bedY + MOTHER_LAYOUT.daughterCKeelOffsetY, 0);
  dockedDcWrap.position.copy(dcBasePos);
  const realDaughterC = buildDaughterCAssembly(mats, 'docked');
  realDaughterC.hullGroup.position.y = -WORLD_CONSTANTS.bedY; // Local Y=0 = exact bottom keel!
  dockedDcWrap.add(realDaughterC.hullGroup);
  dockedDcGroup.add(dockedDcWrap);
  registerToPart('mother', pDockedDC, dockedDcGroup);

  // Outfitting: Forward Visor, Flush Mast, Bow Fairlead, Bullnoses, Dive Planes & Rudder Skegs
  const outfittingGroup = new THREE.Group();
  hullGroup.add(outfittingGroup);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.22, 1.85), glowMat);
  visor.position.set(6.48, topY - 0.42, 0);
  visor.rotation.z = -0.56;
  outfittingGroup.add(visor);
  const mastPylon = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.1, 0.34), stealthMat);
  mastPylon.position.set(5.65, topY + 0.04, 0);
  outfittingGroup.add(mastPylon);

  const bowFairlead = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.56), hpaMat);
  bowFairlead.position.set(7.82, bridgeFloorY + 0.14, 0);
  outfittingGroup.add(bowFairlead);

  for (const side of [-1, 1]) {
    const pz = side * (spec.pontoonZ ?? 2.88);
    const aftFin = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.07, 1.32), stealthMat);
    aftFin.position.set(-7.35, pontoonCenterY, pz);
    outfittingGroup.add(aftFin);
    const canard = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.07, 1.12), stealthMat);
    canard.position.set(5.8, pontoonCenterY, pz - side * 0.72);
    canard.rotation.x = side * 0.24;
    outfittingGroup.add(canard);

    const bowNoseCap = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.3, 10), hpaMat);
    bowNoseCap.rotation.z = -Math.PI / 2;
    bowNoseCap.position.set(8.56, pontoonCenterY, pz);
    outfittingGroup.add(bowNoseCap);

    const rudderSkeg = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.7, 0.06), stealthMat);
    rudderSkeg.position.set(-8.46, pontoonCenterY, pz);
    outfittingGroup.add(rudderSkeg);
  }
  registerToPart('mother', pProp, outfittingGroup);

  // 4× Pontoon Rim Drive POD 50.0 Cluster (2× per SWATH pontoon = 200 kW) + Forward-Midship Bridge Manifold
  const turbopumpGroup = new THREE.Group();
  hullGroup.add(turbopumpGroup);
  const motherPumpImpellers: THREE.Object3D[] = [
    ...(realDaughterU.bayRig.pumpImpellers as THREE.Object3D[]),
    ...(realDaughterC.bayRig.pumpImpellers as THREE.Object3D[]),
  ];
  const motherPumpPlumes: THREE.Object3D[] = [
    ...(realDaughterU.bayRig.pumpPlumes as THREE.Object3D[]),
    ...(realDaughterC.bayRig.pumpPlumes as THREE.Object3D[]),
  ];

  for (const side of [-1, 1]) {
    const pz = side * (spec.pontoonZ ?? 2.88);

    // Twin-cartridge transom saddle carrier tying both POD 50.0 units solidly to SWATH pontoon stern
    const saddleBar = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.26, 0.92), stealthMat);
    saddleBar.position.set(-7.84, pontoonCenterY, pz);
    turbopumpGroup.add(saddleBar);

    for (const pairOffset of [-0.26, 0.26]) {
      const podOut = createRimDrivePodAssembly({
        podSize: '50',
        diameterM: 0.341,
        lengthM: 0.24,
        clip: mats.hullClipPlane,
        includeJetPlume: true,
        detailLevel: isFull ? 'full' : 'compact',
      });
      podOut.group.position.set(-8.06, pontoonCenterY, pz + pairOffset);
      turbopumpGroup.add(podOut.group);
      motherPumpImpellers.push(podOut.impeller);
      motherPumpPlumes.push(podOut.jetPlume);
    }
  }

  if (isFull) {
    const motherManifold = createBallastManifoldAssembly({
      widthM: 1.45,
      pipeRadiusM: 0.04,
      pumpFeedPoints: [
        new THREE.Vector3(-7.75, pontoonCenterY + 0.08, -(spec.pontoonZ ?? 2.88)),
        new THREE.Vector3(-7.75, pontoonCenterY + 0.08, spec.pontoonZ ?? 2.88),
      ],
      origin: new THREE.Vector3(0.95, bridgeFloorY - 0.16, 0),
      clip: mats.hullClipPlane,
    });
    turbopumpGroup.add(motherManifold);
  }
  registerToPart('mother', pTurbopump, turbopumpGroup);

  const ballastMeshes = isFull ? buildZonedBallastVolumes(hullGroup, spec, mats) : [];
  ballastMeshes.forEach((bm) => registerToPart('mother', pBallast, bm));

  const dimensionGroup = new THREE.Group();
  const iso20Group = new THREE.Group();
  const iso40Group = new THREE.Group();
  iso20Group.visible = false;
  iso40Group.visible = false;

  if (isFull) {
    hullGroup.add(dimensionGroup, iso20Group, iso40Group);
    addDimensionCallout(
      dimensionGroup,
      new THREE.Vector3(-8.7, WORLD_CONSTANTS.bedY + 0.1, 4.4),
      new THREE.Vector3(8.7, WORLD_CONSTANTS.bedY + 0.1, 4.4),
      'LOA 17.400 m',
      0x38bdf8,
      '#38bdf8',
      new THREE.Vector3(0, 0.45, 0.2),
      0.7
    );
    addDimensionCallout(
      dimensionGroup,
      new THREE.Vector3(9.1, WORLD_CONSTANTS.bedY + 0.1, -3.8),
      new THREE.Vector3(9.1, WORLD_CONSTANTS.bedY + 0.1, 3.8),
      'BEAM 7.600 m',
      0xf59e0b,
      '#fbbf24',
      new THREE.Vector3(0.3, 0.45, 0),
      0.7
    );
    addDimensionCallout(
      dimensionGroup,
      new THREE.Vector3(MOTHER_LAYOUT.hangarStartX, topY + 0.45, -1.7),
      new THREE.Vector3(MOTHER_LAYOUT.hangarEndX, topY + 0.45, -1.7),
      'INTERNAL HANGAR 6.80×3.20m (1× SCUBA DC)',
      0x34d399,
      '#34d399',
      new THREE.Vector3(0, 0.48, 0),
      0.7
    );
    addDimensionCallout(
      dimensionGroup,
      new THREE.Vector3(MOTHER_LAYOUT.ventralStartX, pocketDoorY - 0.35, -vHalfW),
      new THREE.Vector3(MOTHER_LAYOUT.ventralStartX, pocketDoorY - 0.35, vHalfW),
      'VENTRAL BAY 6.20×2.80m (1× DAUGHTER-U)',
      0xf59e0b,
      '#fbbf24',
      new THREE.Vector3(-0.7, -0.42, 0),
      0.66
    );
  }

  const bayRig = {
    frontTopGroup,
    frontTopDoorL,
    frontTopDoorR,
    canisterRack,
    canisterRackBaseY,
    ventralBayGroup,
    pocketDoorL,
    pocketDoorR,
    dockedDuGroup,
    dockedDuWrap,
    duBasePos,
    upperHangarGroup,
    hangarHatchL,
    hangarHatchR,
    sternRamp,
    dockedDcGroup,
    dockedDcWrap,
    dcBasePos,
    turbopumpGroup,
    pumpImpellers: motherPumpImpellers,
    pumpPlumes: motherPumpPlumes,
  };

  return {
    spec,
    root,
    cradleGroup,
    hullGroup,
    dimensionGroup,
    iso20Group,
    iso40Group,
    layers,
    deckGroup,
    outfittingGroup,
    ballastMeshes,
    ionSystem,
    parts,
    bayRig,
  };
}

export function buildMotherVessel(scene: THREE.Scene, mats: SharedCadMaterials): VesselBuildResult {
  const res = buildMotherAssembly(mats, 'full');
  res.root.visible = false;
  scene.add(res.root);
  return res;
}

// =========================================================================
// BUILDER 1: GRAND MOTHERSHIP "TURTLE" (48.0m × 23.8m × 13.8m FLOW-THROUGH CARRIER)
// CARRIES 2× REAL MOTHERS (GO FORWARD OUT BOW OR BACKWARD OUT STERN),
// ELEVATED 8-CREW QUARTERS ABOVE BOW TUNNEL & TWIN 31m SPONSON ENGINE ROOMS
// =========================================================================
export function buildTurtleAssembly(
  mats: SharedCadMaterials,
  mode: BuildMode = 'full',
  anisotropy = 4
): VesselBuildResult {
  const spec = VESSEL_SPECS.turtle;
  const isFull = mode === 'full';
  const root = new THREE.Group();
  const parts: RuntimePart[] = [];
  const wallParts = isFull
    ? createBatteryWallPartDefs(
        parts,
        spec,
        'Outer Armored 3DCP Turtle Carapace',
        '48.0m × 23.8m × 13.8m flow-through double-hull structural concrete battery carrier with open bow-to-stern twin Mother well-decks, elevated 8-crew habitation above the bow tunnel, twin 31m sponson engine rooms, and a 4× 40-ft ISO cargo well.'
      )
    : null;

  const pBulk = createPartDef(parts, {
    id: 'bulkheads',
    name: 'Bridge Deck, Full Center Pier & Structural Jambs',
    category: 'Structure',
    color: '#64748b',
    dimensionsMm: '2× Flow-Through Well-Decks: 44,400 × 8,300 × 6,150 mm · 1.2m Pier',
    materialSpec: 'Hull-Conformal Reinforced 3DCP Bridge Deck & Diaphragms',
    toleranceSpec: '+350 mm/side · +700 mm overhead · +13.5m fore & aft tunnel clearance',
    description:
      'Spanning monolithic bridge deck, full-length bow-to-stern central boarding pier dividing Port and Starboard flow-through tunnels, and structural frames supporting the elevated habitation & 4× 40-ft ISO cargo deck above.',
  });
  const pBerthing = createPartDef(parts, {
    id: 'crew_berthing',
    name: 'Elevated Crew Berthing — 8 Sleeping Racks & Lockers',
    category: 'Habitation',
    color: '#60a5fa',
    dimensionsMm: '8,200 × 5,800 × 3,100 mm · 4× Double Racks (8 Berths)',
    materialSpec: 'Steel Sea-Keeping Bunk Racks + Concrete Battery Partition Wall',
    toleranceSpec: 'Elevated ABOVE bow tunnel · Center-pier boarding ladder down to Mothers',
    description:
      'Elevated port-forward crew quarters sleeping 8 personnel across 4 double-tier bunk stacks with lee-rails, ladders, reading lights, 8 personal lockers, bridge companionway staircase, and vertical boarding trunk down to both Mothers.',
  });
  const pGalley = createPartDef(parts, {
    id: 'galley_mess',
    name: 'Elevated Galley, Food Storage & 8-Seat Mess',
    category: 'Habitation',
    color: '#fbbf24',
    dimensionsMm: '8,200 × 5,800 × 3,100 mm · 30-Day Provisions',
    materialSpec: 'Stainless Galley, Walk-In Reefer, Dry Ration Racks & Mess Table',
    toleranceSpec: 'Full 8-person dining capacity + concrete battery partition wall',
    description:
      'Elevated starboard-forward galley equipped with stainless prep counter, twin induction cooktops, convection oven, walk-in refrigerated freezer, dry food storage shelving, and an 8-seat bolted marine mess table.',
  });
  const pShower = createPartDef(parts, {
    id: 'shower_head',
    name: 'Elevated Shower & Sanitary Head Wet Room (2×2)',
    category: 'Habitation',
    color: '#22d3ee',
    dimensionsMm: '3,400 × 9,000 × 3,100 mm · 2× Showers · 2× Heads',
    materialSpec: 'Enclosed Glass Shower Stalls, Vanity, Potable & Greywater Tanks',
    toleranceSpec: 'Hot-water heater + pressurized freshwater distribution',
    description:
      'Forward sanitary wet-room complex above the bow tunnel featuring 2 enclosed marine shower stalls with grated drain pans, 2 marine toilets, double stainless vanity sink/mirror, hot-water heater, and freshwater/greywater holding tanks.',
  });
  const pEngineRooms = createPartDef(parts, {
    id: 'engine_rooms',
    name: 'Twin 31m Sponson Engine Rooms (Port & Stbd)',
    category: 'Machinery',
    color: '#f43f5e',
    dimensionsMm: '2× [31,000 × 1,610 × 4,600 mm] · Twin Hybrid Generators & Drives',
    materialSpec: 'Dual Microturbine Gen-Sets, Electric Drives, BMS Switchgear & HPA',
    toleranceSpec: 'Direct shaft-coupled to twin Ø1,800 mm stern azimuth pods',
    description:
      'Twin full-length watertight machinery halls inside Turtle’s outer side hulls housing dual hybrid microturbine generators, electric azimuth drives, high-voltage concrete-battery BMS switchgear, cooling heat exchangers, and 4,500 PSI HPA banks.',
  });
  const pRebar = createPartDef(parts, {
    id: 'rebar_tendons',
    name: 'Post-Tensioned Tendons & HPA Banks',
    category: 'Reinforcement',
    color: '#eab308',
    dimensionsMm: 'Ø42 mm CFRP/Stainless Tendons · 4,500 PSI HPA',
    materialSpec: 'High-Tensile CFRP Strands + Grade 316L Sleeves',
    toleranceSpec: '380 kN prestress per longitudinal tendon',
    description:
      'Longitudinal post-tensioning tendons keep the 48.0m × 23.8m × 13.8m structural concrete hull under permanent axial compression against ocean hogging/sagging loads.',
  });
  const pTopDeck = createPartDef(parts, {
    id: 'top_cargo_deck',
    name: 'Flush Cargo Hatches & ISO Container Well',
    category: 'Cargo Deck',
    color: '#f59e0b',
    dimensionsMm: '25,400 × 5,800 mm Clear Well · 16× Twist-Locks · 108° Flush Hatches',
    materialSpec: 'Non-Skid Flight-Rated Hatch Leaves + ISO 1161 Corner Locks',
    toleranceSpec: '+839 mm flush clearance over 1-high · 108° open clears 2-high stack',
    description:
      'Elevated upper container well with flight-deck-rated flush folding hatch leaves that seal flat for helicopter landings and swing 108° wide open for vertical helicopter delivery and 2-high stacking.',
  });
  const pContainers = createPartDef(parts, {
    id: 'iso_containers',
    name: 'Up to 8× 40-ft ISO Shipping Containers (2-High Stack)',
    category: 'Payload Bay',
    color: '#0ea5e9',
    dimensionsMm: '4× Flush (1-High) or 8× Stacked (2-High) · 12,192 × 2,438 × 2,591 mm',
    materialSpec: 'Corten Corrugated ISO 668 Containers + Inter-Box Twist-Locks',
    toleranceSpec: 'Toggleable 0 / 2 / 4 (flush) / 8 (2-high stacked via helicopter)',
    description:
      'Full-scale 40-ft ISO shipping containers delivered and stacked directly onto Turtle by heavy-lift helicopter: 4× sit completely flush beneath the closed Flight Deck, or stack 2-high (8× total, 243.8 t) with hatches open 108°.',
  });
  const pCaptainsDeck = createPartDef(parts, {
    id: 'captains_deck',
    name: "Captain's Deck, Bridge Wings & Air-Boss Overlook",
    category: 'Superstructure',
    color: '#38bdf8',
    dimensionsMm: '8,000 × 10,800 × 3,000 mm Glazed Bridge · 16.8m Wings · +4.8m Mast',
    materialSpec: 'Panoramic Glazed Command Bridge, Captain Chair, Helms & SGSI',
    toleranceSpec: '+7.0m clear of Helo forward rotor · +1.52m clear below Subsea Factory gantry',
    description:
      'Full panoramic windowed Captain’s Deck overlooking both the bow and aft Flight Deck, complete with elevated Captain & XO chairs, twin helm consoles, illuminated chart table, aft Air-Boss flight-control desk, open port/starboard bridge wings with red/green nav lamps, glide-slope indicator, and radar/satcom mast.',
  });
  const pFlightDeckHelo = createPartDef(parts, {
    id: 'flight_deck_helo',
    name: 'Flight Deck (Helideck) & Heavy-Lift Cargo Helicopter',
    category: 'Aviation',
    color: '#facc15',
    dimensionsMm: '25,400 × 15,600 mm CAP-437 Helideck (Ø13m H) · Tandem-Rotor Helo',
    materialSpec: 'Non-Skid Helideck + Safety Nets + Green LEDs + Twin-Rotor Skycrane',
    toleranceSpec: 'Supports direct landing on closed deck OR 40-ft container sling stacking',
    description:
      'Marked offshore heavy-lift helicopter Flight Deck with yellow Ø13m aiming circle, bold white H, perimeter safety nets, green deck-edge lights, and an interactive tandem-rotor heavy-lift helicopter able to land on deck or sling-deliver/stack 40-ft ISO containers.',
  });
  const pWellGate = createPartDef(parts, {
    id: 'well_deck_gate',
    name: 'Twin Bow & Stern Floodgates + 43.2m Keel Skids',
    category: 'Launch Bay',
    color: '#f97316',
    dimensionsMm: '4× [8,220 × 6,050 mm] Gates (2 Bow + 2 Stern) · 43.2m UHMW Tracks',
    materialSpec: 'Duplex Stainless Apron Floodgates + Retractable Midship Locks',
    toleranceSpec: '91° flat apron (+176mm below Mother keels, +324mm above floor)',
    description:
      'Independent Port & Starboard Bow AND Stern hydraulic floodgates allow both Mothers to transit or launch forward out the bow OR backward out the stern along continuous 43.2 m UHMW keel tracks.',
  });
  const pMothers = createPartDef(parts, {
    id: 'docked_mothers',
    name: '2× Docked Real Mothers (Forward/Backward Launch)',
    category: 'Deployed Asset',
    color: '#10b981',
    dimensionsMm: '2× [17,400 × 7,600 × 5,450 mm] + 2× DU Below + 2× SCUBA DC Inside',
    materialSpec: 'Full Reusable 8-Layer Concrete Battery Fleet (6 Craft Total)',
    toleranceSpec: '+350 mm/side · +700 mm overhead · +13.5m bow & stern run-out',
    description:
      'Reuses TWO complete 17.4m 3DCP Mother SWATH carriers side-by-side—each carrying its real Daughter-U drone below and real SCUBA Daughter-C manned craft inside—independently launchable FORWARD out the bow OR BACKWARD out the stern.',
  });
  const pProp = createPartDef(parts, {
    id: 'propulsion_sensors',
    name: 'Outboard Bow Hydroplanes & Twin Ø1,800mm Azimuths',
    category: 'Propulsion',
    color: '#a78bfa',
    dimensionsMm: '2× Ø1,800 mm Azimuth Turbopumps · Outboard Bow Dive Planes',
    materialSpec: 'Titanium Shrouds + Bronze Impellers + Duplex Dive Planes',
    toleranceSpec: 'Hydroplanes sit +2.89m outboard of Bow Floodgates · Azimuths +615mm outboard of Stern Gates',
    description:
      'Twin outer-sponson Ø1,800 mm shrouded azimuth turbopumps and outboard bow hydroplanes positioned completely clear of the forward and aft Mother flow-through gates.',
  });
  const pBallast = createPartDef(parts, {
    id: 'ballast_zones',
    name: '3-Zone Hydrostatic Ballast Chambers',
    category: 'Hydrostatics',
    color: '#06b6d4',
    dimensionsMm: 'Z1 Sponsons (228t) · Z2 Side Walls (184t) · Z3 Carapace (64t)',
    materialSpec: 'Baffled Seawater Flood Chambers',
    toleranceSpec: '1,080,000 kg max submerged displacement',
    description:
      'Ballasts Turtle down to flood both Port and Starboard bow-to-stern flow-through well-decks for forward or backward launch of both Mother carriers.',
  });

  // Fitted Drydock Keel Blocks under Full-Length Outer Sponsons & Center Pier (standalone full mode only)
  const cradleGroup = new THREE.Group();
  root.add(cradleGroup);
  if (isFull) {
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x78502e, roughness: 0.9 });
    for (let x = -20.0; x <= 20.0; x += 8.0) {
      for (const side of [-1, 1]) {
        const block = new THREE.Mesh(new THREE.BoxGeometry(0.95, WORLD_CONSTANTS.bedY, 2.3), woodMat);
        block.position.set(x, WORLD_CONSTANTS.bedY * 0.5, side * TURTLE_LAYOUT.outerSponsonCenterZ);
        cradleGroup.add(block);
      }
      const cBlock = new THREE.Mesh(new THREE.BoxGeometry(0.85, WORLD_CONSTANTS.bedY, 1.05), woodMat);
      cBlock.position.set(x, WORLD_CONSTANTS.bedY * 0.5, 0);
      cradleGroup.add(cBlock);
    }
  }

  const hullGroup = new THREE.Group();
  root.add(hullGroup);

  const steelMat = createClippedSteelMat(mats.hullClipPlane);
  const tendonMat = createTendonMat(mats.hullClipPlane);
  const hpaMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.32,
    metalness: 0.65,
    clippingPlanes: [mats.hullClipPlane],
  });
  const stealthMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.36,
    metalness: 0.65,
    clippingPlanes: [mats.hullClipPlane],
  });
  const steelDeckMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.65,
    metalness: 0.55,
    clippingPlanes: [mats.hullClipPlane],
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.55,
    clippingPlanes: [mats.hullClipPlane],
  });

  // Longitudinal Post-Tension Tendons & Upper Carapace Steel Ribs
  const internalGroup = new THREE.Group();
  hullGroup.add(internalGroup);
  const vStrutTop = spec.vStrutTop ?? 0.50;
  const wellCeilingY = WORLD_CONSTANTS.bedY + TURTLE_LAYOUT.wellCeilingOffsetY;
  const pontoonCenterY = WORLD_CONSTANTS.bedY + 1.25;

  if (isFull) {
    for (const side of [-1, 1]) {
      const sLow = getTurtleSection(vStrutTop, 0.25);
      const sTopS = getTurtleSection(0.96, 0.25);
      internalGroup.add(
        new THREE.Mesh(
          new THREE.TubeGeometry(
            new THREE.LineCurve3(
              new THREE.Vector3(-20.0, sLow.y, side * sLow.halfW),
              new THREE.Vector3(18.0, sLow.y, side * sLow.halfW)
            ),
            2,
            0.052,
            6,
            false
          ),
          tendonMat
        )
      );
      internalGroup.add(
        new THREE.Mesh(
          new THREE.TubeGeometry(
            new THREE.LineCurve3(
              new THREE.Vector3(-19.5, sTopS.y, side * sTopS.halfW),
              new THREE.Vector3(17.5, sTopS.y, side * sTopS.halfW)
            ),
            2,
            0.046,
            6,
            false
          ),
          tendonMat
        )
      );
      for (const rx of [-19.0, -11.0, -3.0, 5.0, 12.0, 18.0]) {
        internalGroup.add(
          new THREE.Mesh(
            new THREE.TubeGeometry(
              new THREE.LineCurve3(
                new THREE.Vector3(rx, sLow.y, side * (sLow.halfW - 0.16)),
                new THREE.Vector3(rx * 0.94, sTopS.y, side * (sTopS.halfW - 0.16))
              ),
              2,
              0.028,
              5,
              false
            ),
            steelMat
          )
        );
      }
    }
  }
  registerToPart('turtle', pRebar, internalGroup);

  // Build Watertight 8-Layer Concrete Battery Flow-Through Carapace
  const layerHeight = spec.hullHeightM / spec.totalLayers;
  const { layers, ionSystem } = buildLayeredBatteryHull({
    vesselId: 'turtle',
    spec,
    mats,
    hullGroup,
    mode,
    wallParts,
    shearZigzags: 48,
    lightTopThresholdV: 0.84,
    getLayerContours: (v) => ({
      outer: buildTurtleLayerContours(v, 0),
      inner: buildTurtleLayerContours(v, spec.wallOffset ?? 0.58),
    }),
    onLayerBuilt: (i, v, extras) => {
      if (!isFull) return;
      if (v >= vStrutTop && v < vStrutTop + 0.014) {
        // Monolithic spanning bridge deck slab above BOTH full-length well-deck tunnels (exact hull polygon!)
        const bridgeSlab = createPlanDeckSlab(
          buildTurtleCarapacePlanShape(vStrutTop, 0.24),
          0.36,
          wellCeilingY + 0.08,
          mats.concreteInnerMat
        );
        hullGroup.add(bridgeSlab);
        extras.push(bridgeSlab);
        registerToPart('turtle', pBulk, bridgeSlab);

        // Heavy transverse steel box girders across full 44.4m flow-through tunnel (+700mm above 5.45m Mothers!)
        const beamY = WORLD_CONSTANTS.bedY + TURTLE_LAYOUT.bridgeBeamBottomOffsetY + 0.22;
        for (const bx of [-20.0, -14.0, -8.0, -2.0, 4.0, 10.0, 16.0, 20.0]) {
          const beam = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.44, 18.0), stealthMat);
          beam.position.set(bx, beamY, 0);
          hullGroup.add(beam);
          extras.push(beam);
          registerToPart('turtle', pBulk, beam);
        }
      }
      if (v >= vStrutTop + 0.04) {
        const sIn = getTurtleSection(v, spec.wallOffset ?? 0.58);
        if (sIn.mode === 'single') {
          // Transverse watertight bulkhead at X = +6.0m isolating Aft-Mid Cargo Well from Elevated Forward Habitation!
          const bx = 6.0;
          if (bx < sIn.bowShoulderX) {
            const bh = new THREE.Mesh(
              new THREE.BoxGeometry(0.24, layerHeight * 1.15, sIn.halfW * 1.88),
              mats.concreteInnerMat
            );
            bh.position.set(bx, sIn.y, 0);
            hullGroup.add(bh);
            extras.push(bh);
            registerToPart('turtle', pBulk, bh);
          }
        }
      }
    },
  });

  // Elevated Forward 8-Crew Habitation Complex (Above Bow Tunnel) & Twin 31m Sponson Engine Rooms (full mode)
  const interior = isFull ? buildTurtleInteriorComplex(mats) : null;
  if (interior && wallParts) {
    hullGroup.add(
      interior.berthingGroup,
      interior.galleyGroup,
      interior.showerGroup,
      interior.engineRoomsGroup
    );
    registerToPart('turtle', pBerthing, interior.berthingGroup);
    registerToPart('turtle', pGalley, interior.galleyGroup);
    registerToPart('turtle', pShower, interior.showerGroup);
    registerToPart('turtle', pEngineRooms, interior.engineRoomsGroup);

    // Register Turtle's interior structural concrete battery partition walls into their respective Battery Wall layers!
    interior.batteryPartitionOuter.forEach((m) => registerToPart('turtle', wallParts.pOuter, m));
    interior.batteryPartitionCathode.forEach((m) => registerToPart('turtle', wallParts.pCathode, m));
    interior.batteryPartitionWebs.forEach((m) => registerToPart('turtle', wallParts.pWebs, m));
    interior.batteryPartitionElectrolyte.forEach((m) => registerToPart('turtle', wallParts.pElectrolyte, m));
    interior.batteryPartitionAnode.forEach((m) => registerToPart('turtle', wallParts.pAnode, m));
    interior.batteryPartitionCollectorsPos.forEach((m) => registerToPart('turtle', wallParts.pCollectors, m));
    interior.batteryPartitionCollectorsNeg.forEach((m) => registerToPart('turtle', wallParts.pCollectors, m));
    interior.batteryPartitionInner.forEach((m) => registerToPart('turtle', wallParts.pInner, m));
  }

  // Hull-Conformal Top Carapace Roof Deck with clean ISO Cargo Well Cutout!
  const deckGroup = new THREE.Group();
  const sTop = getTurtleSection(1.0, 0.02);
  const cargoDeckY = WORLD_CONSTANTS.bedY + TURTLE_LAYOUT.cargoDeckOffsetY; // bedY + 10.10m!
  const roofSlab = createPlanDeckSlab(
    buildTurtleCarapacePlanShape(1.0, 0.02),
    0.26,
    sTop.y + 0.02,
    mats.lightConcreteTopMat,
    [
      {
        xMin: TURTLE_LAYOUT.cargoWellStartX,
        xMax: TURTLE_LAYOUT.cargoWellEndX,
        zMin: -TURTLE_LAYOUT.cargoWellWidthM * 0.5,
        zMax: TURTLE_LAYOUT.cargoWellWidthM * 0.5,
      },
    ]
  );
  deckGroup.add(roofSlab);

  // Full-Length Center Boarding Pier Catwalk (43.4m bow-to-stern between Port & Starboard Mothers!)
  const pierY = WORLD_CONSTANTS.bedY + 3.40;
  const pierDeck = new THREE.Mesh(new THREE.BoxGeometry(43.4, 0.14, 1.18), steelDeckMat);
  pierDeck.position.set(0, pierY, 0);
  deckGroup.add(pierDeck);
  const tSponsonSec = getTurtleSection(vStrutTop - 0.005, 0.03);
  for (const side of [-1, 1]) {
    const railBar = new THREE.Mesh(new THREE.BoxGeometry(42.8, 0.05, 0.05), hpaMat);
    railBar.position.set(0, pierY + 0.96, side * 0.54);
    deckGroup.add(railBar);

    // Exact Hull-Conformal Sponson Top Caps sealing bow & stern outer sponson ends 100% FLUSH (ZERO protruding ears!)
    if (tSponsonSec.mode === 'through_tunnel') {
      const zOut = side * tSponsonSec.outerZ;
      const zIn = side * tSponsonSec.innerWellZ;
      const zMid = (zOut + zIn) * 0.5;
      const spShape = new THREE.Shape();
      if (side > 0) {
        spShape.moveTo(tSponsonSec.tailX, zMid);
        spShape.lineTo(tSponsonSec.midAft, zOut);
        spShape.lineTo(tSponsonSec.midFore, zOut);
        spShape.lineTo(tSponsonSec.bowX, zMid);
        spShape.lineTo(tSponsonSec.midFore, zIn);
        spShape.lineTo(tSponsonSec.midAft, zIn);
      } else {
        spShape.moveTo(tSponsonSec.tailX, zMid);
        spShape.lineTo(tSponsonSec.midAft, zIn);
        spShape.lineTo(tSponsonSec.midFore, zIn);
        spShape.lineTo(tSponsonSec.bowX, zMid);
        spShape.lineTo(tSponsonSec.midFore, zOut);
        spShape.lineTo(tSponsonSec.midAft, zOut);
      }
      spShape.closePath();
      const sponsonCap = createPlanDeckSlab(spShape, 0.22, wellCeilingY + 0.04, mats.concreteOuterMat);
      deckGroup.add(sponsonCap);
    }
  }
  if (isFull) {
    // Subtle Giga-Yard v2 2.8m segmental precast ring-joint seam ribs along Turtle's outer hull
    deckGroup.add(createTurtlePrecastRingSeams(mats.hullClipPlane));
  }
  registerToPart('turtle', wallParts?.pOuter ?? null, deckGroup);
  hullGroup.add(deckGroup);

  // ELEVATED TOP ISO CONTAINER CARGO DECK (25.4m × 5.8m well + 16 Twist-Locks + Folding Stealth Shrouds)
  const topDeckGroup = new THREE.Group();
  hullGroup.add(topDeckGroup);
  const cwX = TURTLE_LAYOUT.cargoWellCenterX; // -7.50m (X = -20.2..+5.2m -> cleanly aft of habitation & bridge!)

  const deckPlate = new THREE.Mesh(new THREE.BoxGeometry(25.4, 0.22, 5.8), steelDeckMat);
  deckPlate.position.set(cwX, cargoDeckY, 0);
  deckPlate.receiveShadow = true;
  topDeckGroup.add(deckPlate);

  // Structural box columns transferring elevated Cargo Deck loads down onto the spanning Bridge Deck Slab
  const colH = cargoDeckY - 0.11 - (wellCeilingY + 0.06);
  for (const px of [-19.5, -13.5, -7.5, -1.5, 4.5]) {
    for (const side of [-1, 1]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.36, colH, 0.36), stealthMat);
      col.position.set(px, wellCeilingY + 0.06 + colH * 0.5, side * 2.75);
      topDeckGroup.add(col);
    }
  }

  const centerWalkway = new THREE.Mesh(new THREE.BoxGeometry(25.2, 0.06, 0.28), hpaMat);
  centerWalkway.position.set(cwX, cargoDeckY + 0.13, 0);
  topDeckGroup.add(centerWalkway);

  const c40 = ISO_CONTAINERS.iso_40ft;
  const bayCentersX = [cwX - c40.lengthM * 0.5 - 0.18, cwX + c40.lengthM * 0.5 + 0.18];
  const bayCentersZ = [-(c40.widthM * 0.5 + 0.16), c40.widthM * 0.5 + 0.16];
  for (const cx of bayCentersX) {
    for (const cz of bayCentersZ) {
      for (const dx of [-c40.lengthM * 0.485, c40.lengthM * 0.485]) {
        for (const dz of [-c40.widthM * 0.47, c40.widthM * 0.47]) {
          const lockSocket = createIso1161TwistLockSocket(mats.hullClipPlane);
          lockSocket.position.set(cx + dx, cargoDeckY + 0.16, cz + dz);
          if (dz < 0) lockSocket.rotation.y = Math.PI;
          topDeckGroup.add(lockSocket);
        }
      }
    }
  }

  const nonSkidDeckMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.86,
    metalness: 0.22,
    clippingPlanes: [mats.hullClipPlane],
  });

  const turtleShroudL = new THREE.Group();
  turtleShroudL.position.set(cwX, sTop.y + 0.04, 3.0);
  const shroudLMesh = new THREE.Mesh(new THREE.BoxGeometry(25.5, 0.14, 2.98), nonSkidDeckMat);
  shroudLMesh.position.set(0, 0, -1.49);
  turtleShroudL.add(shroudLMesh);
  const shroudTrimL = new THREE.Mesh(new THREE.BoxGeometry(25.3, 0.04, 0.1), hpaMat);
  shroudTrimL.position.set(0, 0.075, -2.92);
  turtleShroudL.add(shroudTrimL);
  topDeckGroup.add(turtleShroudL);

  const turtleShroudR = new THREE.Group();
  turtleShroudR.position.set(cwX, sTop.y + 0.04, -3.0);
  const shroudRMesh = new THREE.Mesh(new THREE.BoxGeometry(25.5, 0.14, 2.98), nonSkidDeckMat);
  shroudRMesh.position.set(0, 0, 1.49);
  turtleShroudR.add(shroudRMesh);
  const shroudTrimR = new THREE.Mesh(new THREE.BoxGeometry(25.3, 0.04, 0.1), hpaMat);
  shroudTrimR.position.set(0, 0.075, 2.92);
  turtleShroudR.add(shroudTrimR);
  topDeckGroup.add(turtleShroudR);
  registerToPart('turtle', pTopDeck, topDeckGroup);

  // UP TO 8× FULL-SCALE 40-FT ISO SHIPPING CONTAINERS (TIER 1: 0..3 FLUSH, TIER 2: 4..7 STACKED 2-HIGH!)
  const containersGroup = new THREE.Group();
  hullGroup.add(containersGroup);
  const containerColors = [
    ['#1d4ed8', 'TRTL-401A'],
    ['#0f766e', 'TRTL-402B'],
    ['#b45309', 'TRTL-403C'],
    ['#334155', 'TRTL-404D'],
    ['#0369a1', 'TRTL-405E'],
    ['#047857', 'TRTL-406F'],
    ['#c2410c', 'TRTL-407G'],
    ['#475569', 'TRTL-408H'],
  ];
  const containerMeshes: THREE.Group[] = [];
  let cIdx = 0;
  const maxTiers = isFull ? 2 : 1; // Docked Turtle inside Subsea Factory keeps Flight Deck 100% flush (Tier 1 only!)
  for (let tier = 0; tier < maxTiers; tier++) {
    for (const cx of bayCentersX) {
      for (const cz of bayCentersZ) {
        const [hex, code] = containerColors[cIdx++];
        const cTex = createContainerCorrugatedTexture(hex, code, anisotropy);
        const cMat = new THREE.MeshStandardMaterial({
          map: cTex,
          roughness: 0.58,
          metalness: 0.35,
          clippingPlanes: [mats.hullClipPlane],
        });
        const cWrap = new THREE.Group();
        const tierY = cargoDeckY + 0.24 + c40.heightM * (0.5 + tier) + tier * 0.04;
        cWrap.position.set(cx, tierY, cz);
        const box = new THREE.Mesh(new THREE.BoxGeometry(c40.lengthM, c40.heightM, c40.widthM), cMat);
        box.castShadow = true;
        box.receiveShadow = true;
        cWrap.add(box);
        for (const dx of [-c40.lengthM * 0.49, c40.lengthM * 0.49]) {
          for (const dy of [-c40.heightM * 0.48, c40.heightM * 0.48]) {
            for (const dz of [-c40.widthM * 0.48, c40.widthM * 0.48]) {
              const corner = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.24), hpaMat);
              corner.position.set(dx, dy, dz);
              cWrap.add(corner);
            }
          }
        }
        containersGroup.add(cWrap);
        containerMeshes.push(cWrap);
      }
    }
  }
  registerToPart('turtle', pContainers, containersGroup);

  // FLIGHT DECK (CAP-437 HELIDECK): NON-SKID SURFACING, MARKED Ø13m H PAD, SAFETY NETS, GREEN DECK LIGHTS & HELO!
  const flightDeckGroup = new THREE.Group();
  hullGroup.add(flightDeckGroup);
  const greenLedMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    emissive: 0x16a34a,
    emissiveIntensity: 0.95,
    clippingPlanes: [mats.hullClipPlane],
  });
  const redNavMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 0.95,
    clippingPlanes: [mats.hullClipPlane],
  });
  const safetyNetMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.5,
    metalness: 0.65,
    transparent: true,
    opacity: 0.62,
    wireframe: true,
    clippingPlanes: [mats.hullClipPlane],
  });

  // Flanking non-skid Flight Deck outer steel deck panels (|Z| = 3.04..7.82m) + forward apron ahead of cargo hatches
  for (const side of [-1, 1]) {
    const flankDeck = new THREE.Mesh(new THREE.BoxGeometry(26.2, 0.1, 4.78), nonSkidDeckMat);
    flankDeck.position.set(cwX + 0.1, sTop.y + 0.06, side * 5.43);
    flankDeck.receiveShadow = true;
    flightDeckGroup.add(flankDeck);

    // Fold-out aluminum perimeter safety net along Port & Starboard flight deck edge (Z = ±8.35m)
    const netFrame = new THREE.Mesh(new THREE.BoxGeometry(26.2, 0.08, 1.05), safetyNetMat);
    netFrame.position.set(cwX + 0.1, sTop.y + 0.02, side * 8.45);
    netFrame.rotation.x = side * -0.22;
    flightDeckGroup.add(netFrame);
    const netRail = new THREE.Mesh(new THREE.BoxGeometry(26.2, 0.06, 0.06), steelMat);
    netRail.position.set(cwX + 0.1, sTop.y + 0.14, side * 8.95);
    flightDeckGroup.add(netRail);

    // Recessed Green Helideck Perimeter Edge Lights + Yellow Tie-Down Padeyes
    for (let lx = -19.5; lx <= 5.5; lx += 3.5) {
      const led = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.12, 8), greenLedMat);
      led.position.set(lx, sTop.y + 0.14, side * 7.72);
      flightDeckGroup.add(led);
    }
    for (const px of [-14.0, -8.2, -2.4]) {
      const padeye = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.04, 6, 12), hpaMat);
      padeye.rotation.x = Math.PI / 2;
      padeye.position.set(px, sTop.y + 0.12, side * 4.65);
      flightDeckGroup.add(padeye);
    }
  }

  // Forward apron deck connecting Cargo Well end (+5.2m) to Captain's Deck aft wall (+10.2m)
  const foreApron = new THREE.Mesh(new THREE.BoxGeometry(4.9, 0.1, 15.6), nonSkidDeckMat);
  foreApron.position.set(7.65, sTop.y + 0.06, 0);
  foreApron.receiveShadow = true;
  flightDeckGroup.add(foreApron);

  // Aft perimeter safety net & green lights across stern flight deck lip
  const aftNet = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.08, 12.6), safetyNetMat);
  aftNet.position.set(-21.15, sTop.y + 0.02, 0);
  aftNet.rotation.z = -0.22;
  flightDeckGroup.add(aftNet);
  for (let lz = -5.5; lz <= 5.5; lz += 2.75) {
    const led = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.12, 8), greenLedMat);
    led.position.set(-20.45, sTop.y + 0.14, lz);
    flightDeckGroup.add(led);
  }

  // Crisp CAP-437 Helideck Marking Overlay (Ø13m Yellow Circle + Bold White "H") atop closed flush Flight Deck
  const flightDeckTex = createFlightDeckTexture(anisotropy);
  const flightDeckPadOverlay = new THREE.Mesh(
    new THREE.PlaneGeometry(15.0, 15.0),
    new THREE.MeshStandardMaterial({
      map: flightDeckTex,
      roughness: 0.82,
      metalness: 0.15,
      clippingPlanes: [mats.hullClipPlane],
    })
  );
  flightDeckPadOverlay.rotation.x = -Math.PI / 2;
  flightDeckPadOverlay.rotation.z = -Math.PI / 2; // Orient "H" and stencils neatly facing bow (+X)
  flightDeckPadOverlay.position.set(TURTLE_LAYOUT.heloPadCenterX, sTop.y + 0.135, 0);
  flightDeckPadOverlay.receiveShadow = true;
  flightDeckGroup.add(flightDeckPadOverlay);

  // HEAVY-LIFT TWIN-ROTOR CARGO HELICOPTER (CH-47 / SKYCRANE CLASS — LANDS ON H PAD OR SLINGS 40FT CONTAINERS!)
  const heloLandedPos = new THREE.Vector3(TURTLE_LAYOUT.heloPadCenterX, sTop.y + 0.14, 0);
  // Hover aligned cleanly over Aft-Port container stack (bayCentersX[0], bayCentersZ[1]) so slung 40ft stacks visibly!
  const heloHoverPos = new THREE.Vector3(bayCentersX[0], sTop.y + 9.4, bayCentersZ[1]);
  const turtleHeloWrap = new THREE.Group();
  turtleHeloWrap.position.copy(heloLandedPos);
  turtleHeloWrap.visible = false;
  const heloRotorF = new THREE.Group();
  const heloRotorR = new THREE.Group();
  const heloSlingGroup = new THREE.Group();

  if (isFull) {
    const heloBodyMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.42,
      metalness: 0.52,
      clippingPlanes: [mats.hullClipPlane],
    });
    const heloStripeMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.35,
      metalness: 0.3,
      clippingPlanes: [mats.hullClipPlane],
    });
    const heloGlassMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0369a1,
      emissiveIntensity: 0.35,
      roughness: 0.12,
      metalness: 0.85,
      transparent: true,
      opacity: 0.72,
      clippingPlanes: [mats.hullClipPlane],
    });
    const bladeMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.4,
      metalness: 0.55,
      clippingPlanes: [mats.hullClipPlane],
    });
    const rotorDiscMat = new THREE.MeshBasicMaterial({
      color: 0x94a3b8,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
      clippingPlanes: [mats.hullClipPlane],
    });
    const tireMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.9,
      metalness: 0.1,
      clippingPlanes: [mats.hullClipPlane],
    });

    // Main twin-rotor cargo fuselage (13.4m long, bottom belly at Y = +0.85m above tires!)
    const fuselage = new THREE.Mesh(new THREE.BoxGeometry(11.4, 2.25, 2.55), heloBodyMat);
    fuselage.position.set(0, 1.98, 0);
    fuselage.castShadow = true;
    turtleHeloWrap.add(fuselage);

    // Nose radome + panoramic glazed cockpit facing +X (bow)
    const nose = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.75, 2.2), heloBodyMat);
    nose.position.set(6.4, 1.72, 0);
    turtleHeloWrap.add(nose);
    const cockpitGlass = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.92, 2.26), heloGlassMat);
    cockpitGlass.position.set(6.25, 2.28, 0);
    cockpitGlass.rotation.z = -0.35;
    turtleHeloWrap.add(cockpitGlass);

    // High-vis Naval SAR/Cargo amber fuselage stripe & side fuel sponsons
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.34, 2.62), heloStripeMat);
    stripe.position.set(0, 1.78, 0);
    turtleHeloWrap.add(stripe);
    for (const side of [-1, 1]) {
      const sponson = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.95, 0.65), stealthMat);
      sponson.position.set(-0.2, 1.32, side * 1.48);
      turtleHeloWrap.add(sponson);
      // Twin side turbine nacelles aft
      const enginePod = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.36, 2.8, 12), stealthMat);
      enginePod.rotation.z = Math.PI / 2;
      enginePod.position.set(-4.3, 2.68, side * 1.52);
      turtleHeloWrap.add(enginePod);
    }

    // Forward & Aft Tandem Rotor Pylons (staggered height like CH-47 Chinook for zero blade overlap strike!)
    const fwdPylon = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.15, 1.3), heloBodyMat);
    fwdPylon.position.set(5.4, 3.1, 0);
    turtleHeloWrap.add(fwdPylon);
    const aftPylon = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.85, 1.4), heloBodyMat);
    aftPylon.position.set(-5.6, 3.45, 0);
    turtleHeloWrap.add(aftPylon);

    // Quad heavy landing gear struts + twin-wheel bogies resting cleanly on local Y = 0
    for (const [gx, gz] of [
      [3.8, 1.55],
      [3.8, -1.55],
      [-3.9, 1.55],
      [-3.9, -1.55],
    ]) {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.05, 8), steelMat);
      strut.position.set(gx, 0.65, gz);
      turtleHeloWrap.add(strut);
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.28, 12), tireMat);
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(gx, 0.32, gz);
      turtleHeloWrap.add(wheel);
    }

    // Build Tandem 3-Blade Main Rotors (Radius = 5.8m -> Ø11.6m disc -> +7.0m clear of Captain's Deck!)
    const populateRotor = (rotorGroup: THREE.Group, hubX: number, hubY: number) => {
      rotorGroup.position.set(hubX, hubY, 0);
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.65, 10), steelMat);
      shaft.position.set(0, -0.22, 0);
      rotorGroup.add(shaft);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.28, 12), heloStripeMat);
      rotorGroup.add(hub);
      for (let b = 0; b < 3; b++) {
        const arm = new THREE.Group();
        arm.rotation.y = (b * Math.PI * 2) / 3;
        const blade = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.06, 0.42), bladeMat);
        blade.position.set(2.9, 0.04, 0);
        arm.add(blade);
        const tip = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.07, 0.44), heloStripeMat);
        tip.position.set(5.55, 0.04, 0);
        arm.add(tip);
        rotorGroup.add(arm);
      }
      const disc = new THREE.Mesh(new THREE.RingGeometry(0.8, 5.8, 36), rotorDiscMat);
      disc.rotation.x = -Math.PI / 2;
      disc.position.y = 0.02;
      rotorGroup.add(disc);
      turtleHeloWrap.add(rotorGroup);
    };
    populateRotor(heloRotorF, 5.4, 3.85);
    populateRotor(heloRotorR, -5.6, 4.55);
    heloRotorR.rotation.y = Math.PI / 3;

    // 4-Point Heavy Cargo Sling + Yellow 40-ft ISO Spreader Bar + Slung Red-Orange 40-ft ISO Container!
    heloSlingGroup.visible = false;
    const slingCableMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.4,
      metalness: 0.82,
      clippingPlanes: [mats.hullClipPlane],
    });
    const spreaderY = -2.85;
    // Yellow ISO 40-ft Lifting Spreader Beam Frame
    const spLen = c40.lengthM + 0.16;
    const spW = c40.widthM + 0.16;
    for (const side of [-1, 1]) {
      const sideRail = new THREE.Mesh(new THREE.BoxGeometry(spLen, 0.24, 0.18), heloStripeMat);
      sideRail.position.set(0, spreaderY, side * (spW * 0.5));
      heloSlingGroup.add(sideRail);
    }
    for (const endX of [-spLen * 0.5, 0, spLen * 0.5]) {
      const crossBar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, spW + 0.18), heloStripeMat);
      crossBar.position.set(endX, spreaderY, 0);
      heloSlingGroup.add(crossBar);
    }
    // 4 Angled Braided Steel Sling Cables from Helo Belly Hooks (±2.2, 0.85, 0) to Spreader Corners
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const pTop = new THREE.Vector3(sx * 2.2, 0.85, sz * 0.35);
        const pBot = new THREE.Vector3(sx * (spLen * 0.48), spreaderY + 0.1, sz * (spW * 0.48));
        const cable = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.LineCurve3(pTop, pBot), 2, 0.042, 6, false),
          slingCableMat
        );
        heloSlingGroup.add(cable);
      }
    }
    // Slung 40-ft ISO Container locked directly beneath Spreader Frame
    const slungTex = createContainerCorrugatedTexture('#dc2626', 'HELO-40X', anisotropy);
    const slungMat = new THREE.MeshStandardMaterial({
      map: slungTex,
      roughness: 0.55,
      metalness: 0.35,
      clippingPlanes: [mats.hullClipPlane],
    });
    const slungBox = new THREE.Mesh(new THREE.BoxGeometry(c40.lengthM, c40.heightM, c40.widthM), slungMat);
    slungBox.position.set(0, spreaderY - 0.14 - c40.heightM * 0.5, 0);
    slungBox.castShadow = true;
    heloSlingGroup.add(slungBox);
    turtleHeloWrap.add(heloSlingGroup);
  }
  flightDeckGroup.add(turtleHeloWrap);
  registerToPart('turtle', pFlightDeckHelo, flightDeckGroup);

  // PANORAMIC CAPTAIN'S DECK / COMMAND BRIDGE (X = +10.2..+18.2m, 3.0m TALL, GLAZED INTERIOR + BRIDGE WINGS!)
  const captainsDeckGroup = new THREE.Group();
  hullGroup.add(captainsDeckGroup);
  const bCx = 14.2; // Center of X = +10.2..+18.2m (8.0m long!)
  const bLen = 8.0;
  const bW = 10.8; // Z = ±5.4m (well inside 16.4m top carapace!)
  const bH = TURTLE_LAYOUT.bridgeHeightM; // 3.00m full standing Captain's Deck!
  const bBaseY = sTop.y + 0.04;
  const bridgeGlassMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.22,
    roughness: 0.08,
    metalness: 0.25,
    transparent: true,
    opacity: 0.32,
    side: THREE.DoubleSide,
    depthWrite: false,
    clippingPlanes: [mats.hullClipPlane],
  });
  const chairLeatherMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.72,
    metalness: 0.15,
    clippingPlanes: [mats.hullClipPlane],
  });
  const chartGlowMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.65,
    clippingPlanes: [mats.hullClipPlane],
  });

  // Solid Bridge Deck Floor + Lower Armored Coaming Sill (0.95m tall)
  const bridgeFloor = new THREE.Mesh(new THREE.BoxGeometry(bLen, 0.18, bW), steelDeckMat);
  bridgeFloor.position.set(bCx, bBaseY + 0.09, 0);
  captainsDeckGroup.add(bridgeFloor);

  // Perimeter lower armored parapet walls (front, aft, port, stbd) leaving 1.65m tall wrap-around panoramic windows!
  const frontSill = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.96, bW), mats.lightConcreteTopMat);
  frontSill.position.set(bCx + bLen * 0.5 - 0.14, bBaseY + 0.56, 0);
  captainsDeckGroup.add(frontSill);
  const aftSill = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.96, bW), mats.lightConcreteTopMat);
  aftSill.position.set(bCx - bLen * 0.5 + 0.14, bBaseY + 0.56, 0);
  captainsDeckGroup.add(aftSill);
  for (const side of [-1, 1]) {
    const sideSill = new THREE.Mesh(new THREE.BoxGeometry(bLen, 0.96, 0.28), mats.lightConcreteTopMat);
    sideSill.position.set(bCx, bBaseY + 0.56, side * (bW * 0.5 - 0.14));
    captainsDeckGroup.add(sideSill);

    // Structural window mullions around corners & mid-spans
    for (const mx of [bCx - 3.85, bCx - 1.3, bCx + 1.3, bCx + 3.85]) {
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.26, bH - 0.3, 0.26), stealthMat);
      mullion.position.set(mx, bBaseY + bH * 0.5, side * (bW * 0.5 - 0.14));
      captainsDeckGroup.add(mullion);
    }
    // Side panoramic glazing
    const sideWin = new THREE.Mesh(new THREE.PlaneGeometry(bLen - 0.5, 1.72), bridgeGlassMat);
    sideWin.position.set(bCx, bBaseY + 1.9, side * (bW * 0.5 - 0.12));
    if (side < 0) sideWin.rotation.y = Math.PI;
    captainsDeckGroup.add(sideWin);
  }
  // Forward & Aft Panoramic Windows (Aft window gives Air Boss direct line-of-sight over Flight Deck!)
  for (const mz of [-2.7, 0, 2.7]) {
    const fMul = new THREE.Mesh(new THREE.BoxGeometry(0.22, bH - 0.3, 0.22), stealthMat);
    fMul.position.set(bCx + bLen * 0.5 - 0.14, bBaseY + bH * 0.5, mz);
    captainsDeckGroup.add(fMul);
    const aMul = new THREE.Mesh(new THREE.BoxGeometry(0.22, bH - 0.3, 0.22), stealthMat);
    aMul.position.set(bCx - bLen * 0.5 + 0.14, bBaseY + bH * 0.5, mz);
    captainsDeckGroup.add(aMul);
  }
  const frontWin = new THREE.Mesh(new THREE.PlaneGeometry(bW - 0.5, 1.72), bridgeGlassMat);
  frontWin.rotation.y = Math.PI / 2;
  frontWin.position.set(bCx + bLen * 0.5 - 0.12, bBaseY + 1.9, 0);
  captainsDeckGroup.add(frontWin);
  const aftWin = new THREE.Mesh(new THREE.PlaneGeometry(bW - 0.5, 1.72), bridgeGlassMat);
  aftWin.rotation.y = -Math.PI / 2;
  aftWin.position.set(bCx - bLen * 0.5 + 0.12, bBaseY + 1.9, 0);
  captainsDeckGroup.add(aftWin);

  // Overhanging Armored Bridge Roof Brow (Y = bBaseY + 3.00m) + Low-Profile Radar/Satcom Mast (+4.80m above crown!)
  const bridgeRoof = new THREE.Mesh(new THREE.BoxGeometry(bLen + 0.9, 0.28, bW + 0.8), mats.lightConcreteTopMat);
  bridgeRoof.position.set(bCx, bBaseY + bH - 0.14, 0);
  bridgeRoof.castShadow = true;
  captainsDeckGroup.add(bridgeRoof);

  // Open Port & Starboard Bridge Wings (Z = ±5.4..±8.4m) with Safety Railings, Wing Repeaters & Red/Green Nav Lamps!
  for (const side of [-1, 1]) {
    const wingDeck = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.18, 3.0), steelDeckMat);
    wingDeck.position.set(bCx + 0.4, bBaseY + 0.09, side * (bW * 0.5 + 1.5));
    captainsDeckGroup.add(wingDeck);
    const wingWall = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.96, 0.16), stealthMat);
    wingWall.position.set(bCx + 0.4, bBaseY + 0.58, side * (bW * 0.5 + 2.95));
    captainsDeckGroup.add(wingWall);
    const wingForeWall = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.96, 3.0), stealthMat);
    wingForeWall.position.set(bCx + 2.25, bBaseY + 0.58, side * (bW * 0.5 + 1.5));
    captainsDeckGroup.add(wingForeWall);
    // Wing Docking Repeater Console
    const wingPod = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.08, 0.72), stealthMat);
    wingPod.position.set(bCx + 1.2, bBaseY + 0.68, side * (bW * 0.5 + 2.2));
    captainsDeckGroup.add(wingPod);
    // Maritime Navigation Lamp: Port (+Z) = RED, Starboard (-Z) = GREEN
    const navLamp = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.28, 0.26),
      side > 0 ? redNavMat : greenLedMat
    );
    navLamp.position.set(bCx + 2.28, bBaseY + 1.15, side * (bW * 0.5 + 2.88));
    captainsDeckGroup.add(navLamp);
  }

  // Interior Captain's Deck Furnishings (visible right through the panoramic windows!)
  if (isFull) {
    // Forward Twin Helm & Propulsion Consoles + Glowing Tactical Displays
    const helmConsole = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.98, 6.2), stealthMat);
    helmConsole.position.set(bCx + 2.75, bBaseY + 0.66, 0);
    captainsDeckGroup.add(helmConsole);
    for (const mz of [-2.1, -0.7, 0.7, 2.1]) {
      const mfd = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.42, 0.85), chartGlowMat);
      mfd.position.set(bCx + 2.52, bBaseY + 1.26, mz);
      mfd.rotation.z = 0.35;
      captainsDeckGroup.add(mfd);
    }

    // Elevated Captain's Command Chair (Port-Center, gold trim) & XO Chair (Stbd-Center)
    const makeBridgeChair = (x: number, z: number, facingX: number, accentMat: THREE.Material) => {
      const ch = new THREE.Group();
      ch.position.set(x, bBaseY + 0.18, z);
      ch.rotation.y = facingX > 0 ? 0 : Math.PI;
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 0.58, 10), steelMat);
      ped.position.y = 0.29;
      ch.add(ped);
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.14, 0.64), chairLeatherMat);
      seat.position.y = 0.62;
      ch.add(seat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.86, 0.6), chairLeatherMat);
      back.position.set(-0.26, 1.05, 0);
      ch.add(back);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.62), accentMat);
      trim.position.set(-0.26, 1.48, 0);
      ch.add(trim);
      captainsDeckGroup.add(ch);
    };
    makeBridgeChair(bCx + 0.95, 1.35, 1, hpaMat); // Captain's Chair (Gold trim)
    makeBridgeChair(bCx + 0.95, -1.35, 1, glowMat); // Executive Officer Chair (Cyan trim)
    makeBridgeChair(bCx + 1.85, 0.85, 1, steelMat); // Helmsman 1
    makeBridgeChair(bCx + 1.85, -0.85, 1, steelMat); // Helmsman 2

    // Center Illuminated Navigation Chart Table
    const chartBase = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.92, 2.2), stealthMat);
    chartBase.position.set(bCx - 0.85, bBaseY + 0.62, 0);
    captainsDeckGroup.add(chartBase);
    const chartTop = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.06, 2.04), chartGlowMat);
    chartTop.position.set(bCx - 0.85, bBaseY + 1.11, 0);
    captainsDeckGroup.add(chartTop);

    // Aft Flight-Deck Air-Boss Control Desk facing aft (-X) directly over the Helideck!
    const airBossDesk = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.96, 4.4), stealthMat);
    airBossDesk.position.set(bCx - 3.05, bBaseY + 0.66, 0);
    captainsDeckGroup.add(airBossDesk);
    const airBossScreens = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.42, 3.6), greenLedMat);
    airBossScreens.position.set(bCx - 2.75, bBaseY + 1.24, 0);
    airBossScreens.rotation.z = -0.3;
    captainsDeckGroup.add(airBossScreens);
    makeBridgeChair(bCx - 2.15, 0, -1, greenLedMat); // Air-Boss Chair facing Flight Deck!

    // Internal Companionway Hatch down into Elevated 8-Crew Habitation Deck directly below
    const compHatch = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.22, 1.2), hpaMat);
    compHatch.position.set(bCx - 1.2, bBaseY + 0.2, 3.8);
    captainsDeckGroup.add(compHatch);
  }

  // Aft Stabilized Glide-Slope Indicator (SGSI) & Helideck Floodlights on Captain's Deck aft brow
  const sgsiBox = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.48, 1.4), stealthMat);
  sgsiBox.position.set(bCx - bLen * 0.5 - 0.45, bBaseY + bH - 0.22, 0);
  captainsDeckGroup.add(sgsiBox);
  const sgsiLight = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.26, 1.15), greenLedMat);
  sgsiLight.position.set(bCx - bLen * 0.5 - 0.65, bBaseY + bH - 0.22, 0);
  captainsDeckGroup.add(sgsiLight);

  // Low-Profile Radar & Dual Satcom Mast atop Captain's Deck roof (top cleanly at sTop.y + 4.80m -> clears Factory gantry!)
  const bridgeMast = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.65, 1.1), stealthMat);
  bridgeMast.position.set(bCx - 0.4, bBaseY + bH + 0.78, 0);
  bridgeMast.rotation.z = 0.1;
  captainsDeckGroup.add(bridgeMast);
  const radarWing = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 4.2), glowMat);
  radarWing.position.set(bCx - 0.5, bBaseY + bH + 1.65, 0);
  captainsDeckGroup.add(radarWing);
  for (const side of [-1, 1]) {
    const satDome = new THREE.Mesh(new THREE.SphereGeometry(0.62, 14, 10), mats.lightConcreteTopMat);
    satDome.position.set(bCx + 1.6, bBaseY + bH + 0.48, side * 3.1);
    captainsDeckGroup.add(satDome);
  }
  registerToPart('turtle', pCaptainsDeck, captainsDeckGroup);

  // FULL-LENGTH FLOW-THROUGH WELL-DECK SKIDS, FENDERS & BOTH BOW + STERN FLOODGATES!
  const wellGateGroup = new THREE.Group();
  hullGroup.add(wellGateGroup);
  const motherPontoonOffsetZ = VESSEL_SPECS.mother.pontoonZ ?? 2.88;

  for (const baySide of [-1, 1]) {
    const mz = baySide * TURTLE_LAYOUT.motherCenterZ; // ±4.80m

    // Continuous 43.2m UHMW-PE keel skid tracks running Bow-to-Stern (ZERO fixed bow chocks blocking forward launch!)
    for (const pSide of [-1, 1]) {
      const pz = mz + pSide * motherPontoonOffsetZ;
      const skidTrack = new THREE.Mesh(new THREE.BoxGeometry(43.2, 0.14, 0.96), steelDeckMat);
      skidTrack.position.set(0, WORLD_CONSTANTS.bedY + 0.19, pz);
      wellGateGroup.add(skidTrack);

      const uhmwStrip = new THREE.Mesh(new THREE.BoxGeometry(42.8, 0.04, 0.72), hpaMat);
      uhmwStrip.position.set(0, WORLD_CONSTANTS.bedY + 0.28, pz);
      wellGateGroup.add(uhmwStrip);
    }

    // Continuous outer sponson & center pier fender beams (42.8m bow-to-stern)
    const outerFender = new THREE.Mesh(new THREE.BoxGeometry(42.8, 0.42, 0.16), hpaMat);
    outerFender.position.set(0, WORLD_CONSTANTS.bedY + 2.6, baySide * (TURTLE_LAYOUT.outerSponsonInnerZ + 0.04));
    wellGateGroup.add(outerFender);

    const innerFender = new THREE.Mesh(new THREE.BoxGeometry(42.8, 0.4, 0.12), hpaMat);
    innerFender.position.set(0, WORLD_CONSTANTS.bedY + 2.6, baySide * TURTLE_LAYOUT.centerPierFenderZ);
    wellGateGroup.add(innerFender);

    for (let rx = -20.0; rx <= 20.0; rx += 5.0) {
      const rOut = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.68, 10), stealthMat);
      rOut.position.set(rx, WORLD_CONSTANTS.bedY + 2.6, baySide * (TURTLE_LAYOUT.outerSponsonInnerZ - 0.05));
      wellGateGroup.add(rOut);

      const rIn = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.68, 10), stealthMat);
      rIn.position.set(rx, WORLD_CONSTANTS.bedY + 2.6, baySide * (TURTLE_LAYOUT.centerPierFenderZ + 0.04));
      wellGateGroup.add(rIn);
    }

    // Retractable Side Pier Mooring Winches at midship (X = ±7.5m, Z = ±0.68 -> 100% clear of Mother passage!)
    for (const wx of [-7.5, 7.5]) {
      const winch = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.42, 0.26), hpaMat);
      winch.position.set(wx, WORLD_CONSTANTS.bedY + 3.62, baySide * 0.56);
      wellGateGroup.add(winch);
    }
  }

  // Independent Port & Starboard Floodgates at BOTH Stern (X = -22.2m) AND Bow (X = +22.2m)!
  // Hinged at Y = bedY + 0.10m so when open 91° flat, top face clears Mother keels (+176mm) & bottom clears floor (+324mm)!
  const makeFloodGate = (gateX: number, zCenter: number, stripeMat: THREE.Material) => {
    const g = new THREE.Group();
    g.position.set(gateX, WORLD_CONSTANTS.bedY + 0.10, zCenter);
    const gateH = TURTLE_LAYOUT.gateHeightM + 0.12; // 6.07m -> seals flush to 6.45m bridge girder when closed!
    const gateW = TURTLE_LAYOUT.wellWidthEachM - 0.08; // 8.22m -> outer edge |Z| = 8.91m (+615mm clear of azimuth pods!)
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.28, gateH, gateW), stealthMat);
    door.position.set(0, gateH * 0.5, 0);
    g.add(door);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, gateW - 0.24), stripeMat);
    stripe.position.set(0, gateH - 0.34, 0);
    g.add(stripe);
    wellGateGroup.add(g);
    return g;
  };
  const sternGatePort = makeFloodGate(TURTLE_LAYOUT.sternGateX, TURTLE_LAYOUT.motherCenterZ, hpaMat);
  const sternGateStbd = makeFloodGate(TURTLE_LAYOUT.sternGateX, -TURTLE_LAYOUT.motherCenterZ, hpaMat);
  const bowGatePort = makeFloodGate(TURTLE_LAYOUT.bowGateX, TURTLE_LAYOUT.motherCenterZ, glowMat);
  const bowGateStbd = makeFloodGate(TURTLE_LAYOUT.bowGateX, -TURTLE_LAYOUT.motherCenterZ, glowMat);
  registerToPart('turtle', pWellGate, wellGateGroup);

  // 2× REAL REUSED MOTHERS CENTERED MIDSHIP (X = 0 -> CAN LAUNCH FORWARD OUT BOW OR BACKWARD OUT STERN!)
  const dockedMothersGroup = new THREE.Group();
  hullGroup.add(dockedMothersGroup);

  const motherPortBasePos = new THREE.Vector3(
    TURTLE_LAYOUT.motherCenterX,
    WORLD_CONSTANTS.bedY + TURTLE_LAYOUT.motherSkidTopOffsetY,
    TURTLE_LAYOUT.motherCenterZ
  );
  const motherStbdBasePos = new THREE.Vector3(
    TURTLE_LAYOUT.motherCenterX,
    WORLD_CONSTANTS.bedY + TURTLE_LAYOUT.motherSkidTopOffsetY,
    -TURTLE_LAYOUT.motherCenterZ
  );

  const motherPortWrap = new THREE.Group();
  motherPortWrap.position.copy(motherPortBasePos);
  const realMotherPort = buildMotherAssembly(mats, 'docked');
  realMotherPort.hullGroup.position.y = -WORLD_CONSTANTS.bedY;
  motherPortWrap.add(realMotherPort.hullGroup);
  dockedMothersGroup.add(motherPortWrap);

  const motherStbdWrap = new THREE.Group();
  motherStbdWrap.position.copy(motherStbdBasePos);
  const realMotherStbd = buildMotherAssembly(mats, 'docked');
  realMotherStbd.hullGroup.position.y = -WORLD_CONSTANTS.bedY;
  motherStbdWrap.add(realMotherStbd.hullGroup);
  dockedMothersGroup.add(motherStbdWrap);
  registerToPart('turtle', pMothers, dockedMothersGroup);

  // OUTBOARD BOW HYDROPLANES + TWIN Ø1,800mm AZIMUTH PODS (Captain's Deck now built in its own dedicated group!)
  const outfittingGroup = new THREE.Group();
  hullGroup.add(outfittingGroup);
  const turtlePumpImpellers: THREE.Object3D[] = [
    ...(realMotherPort.bayRig.pumpImpellers as THREE.Object3D[]),
    ...(realMotherStbd.bayRig.pumpImpellers as THREE.Object3D[]),
  ];
  const turtlePumpPlumes: THREE.Object3D[] = [
    ...(realMotherPort.bayRig.pumpPlumes as THREE.Object3D[]),
    ...(realMotherStbd.bayRig.pumpPlumes as THREE.Object3D[]),
  ];

  // Twin Outer-Sponson Water-Cooled Ø1,800mm Azimuth Turbopumps + 12× Rim Drive POD 75.0 Cluster + Bow Hydroplanes
  const pod75ClusterXs = [-21.2, -20.1, -19.0];
  const pod75ClusterYs = [pontoonCenterY + 0.35, pontoonCenterY + 1.15];
  for (const side of [-1, 1]) {
    const pz = side * TURTLE_LAYOUT.outerSponsonCenterZ; // ±10.425m (+615mm clear of open stern gates!)
    const tPump = createScaledTurbopumpAssembly({
      diameterM: 1.8,
      lengthM: 2.2,
      clip: mats.hullClipPlane,
      finCount: 8,
      includeJetPlume: true,
      detailLevel: 'full',
    });
    tPump.group.position.set(-23.6, pontoonCenterY + 0.35, pz);
    outfittingGroup.add(tPump.group);
    turtlePumpImpellers.push(tPump.impeller);
    turtlePumpPlumes.push(tPump.jetPlume);

    // 6× v2 COTS Rim Drive POD 75.0 outboard sponson cluster per side (12× total = 900 kW, strictly within 23.8m beam!)
    const podCarrierRail = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.48, 0.36), stealthMat);
    podCarrierRail.position.set(-20.1, pontoonCenterY + 0.75, side * 11.24);
    outfittingGroup.add(podCarrierRail);

    for (const px of pod75ClusterXs) {
      for (const py of pod75ClusterYs) {
        const pod75 = createRimDrivePodAssembly({
          podSize: '75',
          diameterM: 0.47,
          lengthM: 0.315,
          clip: mats.hullClipPlane,
          includeJetPlume: true,
          detailLevel: isFull ? 'full' : 'compact',
        });
        pod75.group.position.set(px, py, side * 11.55);
        outfittingGroup.add(pod75.group);
        turtlePumpImpellers.push(pod75.impeller);
        turtlePumpPlumes.push(pod75.jetPlume);
      }
    }

    // Outboard bow diving hydroplanes mounted outside outer sponsons (|Z| = 11.8..13.8m -> 2.89m clear of Bow Gates!)
    const canard = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.18, 2.0), stealthMat);
    canard.position.set(19.5, pontoonCenterY + 0.65, side * 12.8);
    outfittingGroup.add(canard);
  }
  registerToPart('turtle', pProp, outfittingGroup);

  const ballastMeshes = isFull ? buildZonedBallastVolumes(hullGroup, spec, mats) : [];
  ballastMeshes.forEach((bm) => registerToPart('turtle', pBallast, bm));

  const dimensionGroup = new THREE.Group();
  if (isFull) {
    hullGroup.add(dimensionGroup);
    addDimensionCallout(
      dimensionGroup,
      new THREE.Vector3(-24.0, WORLD_CONSTANTS.bedY + 0.2, 13.4),
      new THREE.Vector3(24.0, WORLD_CONSTANTS.bedY + 0.2, 13.4),
      'LOA 48.000 m (BOW & STERN LAUNCH)',
      0x38bdf8,
      '#38bdf8',
      new THREE.Vector3(0, 0.8, 0.35),
      1.35
    );
    addDimensionCallout(
      dimensionGroup,
      new THREE.Vector3(25.2, WORLD_CONSTANTS.bedY + 0.2, -11.9),
      new THREE.Vector3(25.2, WORLD_CONSTANTS.bedY + 0.2, 11.9),
      'BEAM 23.800 m (2× MOTHERS)',
      0xf59e0b,
      '#fbbf24',
      new THREE.Vector3(0.55, 0.8, 0),
      1.35
    );
    addDimensionCallout(
      dimensionGroup,
      new THREE.Vector3(-25.2, WORLD_CONSTANTS.bedY, 12.8),
      new THREE.Vector3(-25.2, WORLD_CONSTANTS.bedY + spec.hullHeightM, 12.8),
      'HEIGHT 13.800 m',
      0xa78bfa,
      '#c4b5fd',
      new THREE.Vector3(-1.8, 0, 0.3),
      1.2
    );
    addDimensionCallout(
      dimensionGroup,
      new THREE.Vector3(TURTLE_LAYOUT.cargoWellStartX, sTop.y + 0.65, -8.3),
      new THREE.Vector3(TURTLE_LAYOUT.cargoWellEndX, sTop.y + 0.65, -8.3),
      'FLIGHT DECK 25.4×15.6m (UP TO 8×40FT ISO)',
      0xfacc15,
      '#fde047',
      new THREE.Vector3(0, 0.85, 0),
      1.2
    );
    addDimensionCallout(
      dimensionGroup,
      new THREE.Vector3(10.2, sTop.y + 3.5, 6.2),
      new THREE.Vector3(18.2, sTop.y + 3.5, 6.2),
      "CAPTAIN'S DECK & BRIDGE WINGS",
      0x38bdf8,
      '#7dd3fc',
      new THREE.Vector3(0, 0.85, 0),
      1.15
    );
  }

  const iso20Group = new THREE.Group();
  const iso40Group = new THREE.Group();
  iso20Group.visible = false;
  iso40Group.visible = false;
  hullGroup.add(iso20Group, iso40Group);

  const bayRig = {
    turtleShroudL,
    turtleShroudR,
    flightDeckGroup,
    flightDeckPadOverlay,
    captainsDeckGroup,
    turtleHeloWrap,
    heloRotorF,
    heloRotorR,
    heloSlingGroup,
    heloLandedPos,
    heloHoverPos,
    containersGroup,
    containerMeshes,
    bowGatePort,
    bowGateStbd,
    sternGatePort,
    sternGateStbd,
    motherPortWrap,
    motherPortBasePos,
    motherStbdWrap,
    motherStbdBasePos,
    interiorGroups: interior
      ? [
          interior.berthingGroup,
          interior.galleyGroup,
          interior.showerGroup,
          interior.engineRoomsGroup,
        ]
      : [],
    pumpImpellers: turtlePumpImpellers,
    pumpPlumes: turtlePumpPlumes,
  };

  return {
    spec,
    root,
    cradleGroup,
    hullGroup,
    dimensionGroup,
    iso20Group,
    iso40Group,
    layers,
    deckGroup,
    outfittingGroup,
    ballastMeshes,
    ionSystem,
    parts,
    bayRig,
  };
}

export function buildTurtleVessel(
  scene: THREE.Scene,
  mats: SharedCadMaterials,
  anisotropy = 4
): VesselBuildResult {
  const res = buildTurtleAssembly(mats, 'full', anisotropy);
  res.root.visible = false;
  scene.add(res.root);
  return res;
}
