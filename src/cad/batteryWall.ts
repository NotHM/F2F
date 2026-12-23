import * as THREE from 'three';
import { buildInterpolatedLayerCurve } from './geometry';
import { BATTERY_CHEMISTRIES } from './specs';
import type { BatteryChemistryId, BatteryCircuitMode } from './types';

export interface BatteryWallMaterials {
  dielectricCoatMat: THREE.MeshStandardMaterial;
  concreteOuterMat: THREE.MeshStandardMaterial;
  lightConcreteTopMat: THREE.MeshStandardMaterial;
  concreteInnerMat: THREE.MeshStandardMaterial;
  freshConcreteMat: THREE.MeshStandardMaterial;
  cathodeMat: THREE.MeshStandardMaterial;
  anodeMat: THREE.MeshStandardMaterial;
  collectorPosMat: THREE.MeshStandardMaterial;
  collectorNegMat: THREE.MeshStandardMaterial;
  shearWebMat: THREE.MeshStandardMaterial;
  electrolyteFluidMat: THREE.MeshStandardMaterial;
  ghostMat: THREE.MeshStandardMaterial;
  ballastMatZ1: THREE.MeshStandardMaterial;
  ballastMatZ2: THREE.MeshStandardMaterial;
  ballastMatZ3: THREE.MeshStandardMaterial;
  hullClipPlane: THREE.Plane;
}

export interface IonParticleEntry {
  outerPt: THREE.Vector3;
  innerPt: THREE.Vector3;
  frac: number;
  speed: number;
  phase: number;
}

export interface VesselIonSystem {
  group: THREE.Group;
  cationPoints: THREE.Points;
  anionPoints: THREE.Points;
  cations: IonParticleEntry[];
  anions: IonParticleEntry[];
  nanoLines: THREE.LineSegments;
}

/**
 * Merges an array of indexed BufferGeometries sharing position/normal/uv attributes
 * into a single BufferGeometry for ultra-low draw calls on docked nested vessels.
 */
export function mergeIndexedGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  if (geos.length === 0) return new THREE.BufferGeometry();
  if (geos.length === 1) return geos[0].clone();

  let totalVerts = 0;
  let totalIdx = 0;
  for (const g of geos) {
    const pos = g.attributes.position;
    if (!pos) continue;
    totalVerts += pos.count;
    totalIdx += g.index ? g.index.count : pos.count;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const indices = new Uint32Array(totalIdx);

  let vOff = 0;
  let iOff = 0;

  for (const g of geos) {
    const pos = g.attributes.position;
    if (!pos) continue;
    if (!g.attributes.normal) g.computeVertexNormals();
    const norm = g.attributes.normal;
    const uv = g.attributes.uv;

    positions.set(pos.array as Float32Array, vOff * 3);
    if (norm) normals.set(norm.array as Float32Array, vOff * 3);
    if (uv) uvs.set(uv.array as Float32Array, vOff * 2);

    if (g.index) {
      const idxArr = g.index.array;
      for (let k = 0; k < idxArr.length; k++) {
        indices[iOff + k] = idxArr[k] + vOff;
      }
      iOff += idxArr.length;
    } else {
      for (let k = 0; k < pos.count; k++) {
        indices[iOff + k] = vOff + k;
      }
      iOff += pos.count;
    }
    vOff += pos.count;
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  return merged;
}

/**
 * Builds a watertight lofted quad-strip ribbon connecting two consecutive 3DCP contour layers.
 * Eliminates see-through gaps on sloped hulls while supporting progressive drawRange print replay.
 */
export function createLoftedRibbonGeometry(
  lowerCurve: THREE.CatmullRomCurve3,
  upperCurve: THREE.CatmullRomCurve3,
  segments: number,
  closed: boolean,
  uRepeat = 8,
  vStart = 0,
  vEnd = 0.25
): THREE.BufferGeometry {
  const ringPts = segments + 1;
  const positions = new Float32Array(ringPts * 2 * 3);
  const uvs = new Float32Array(ringPts * 2 * 2);
  const indices = new Uint32Array(segments * 6);

  const pLow = new THREE.Vector3();
  const pHigh = new THREE.Vector3();

  for (let i = 0; i <= segments; i++) {
    const t = closed && i === segments ? 0 : i / segments;
    lowerCurve.getPointAt(t, pLow);
    upperCurve.getPointAt(t, pHigh);

    const v0 = i * 2;
    const v1 = v0 + 1;

    positions[v0 * 3] = pLow.x;
    positions[v0 * 3 + 1] = pLow.y;
    positions[v0 * 3 + 2] = pLow.z;

    positions[v1 * 3] = pHigh.x;
    positions[v1 * 3 + 1] = pHigh.y;
    positions[v1 * 3 + 2] = pHigh.z;

    const u = (i / segments) * uRepeat;
    uvs[v0 * 2] = u;
    uvs[v0 * 2 + 1] = vStart;
    uvs[v1 * 2] = u;
    uvs[v1 * 2 + 1] = vEnd;
  }

  for (let i = 0; i < segments; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    const idx = i * 6;
    indices[idx] = a;
    indices[idx + 1] = c;
    indices[idx + 2] = b;
    indices[idx + 3] = b;
    indices[idx + 4] = c;
    indices[idx + 5] = d;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Offsets a horizontal contour curve slightly outward (positive offsetM) or inward (negative offsetM)
 * perpendicular to its tangent in the XZ plane — used for conformal dielectric marine seal coating.
 */
export function buildOffsetContourCurve(
  outerCurve: THREE.CatmullRomCurve3,
  innerCurve: THREE.CatmullRomCurve3,
  outwardDistanceM: number,
  samples = 64,
  closed = true
): THREE.CatmullRomCurve3 {
  const pts: THREE.Vector3[] = [];
  const pOut = new THREE.Vector3();
  const pIn = new THREE.Vector3();
  const dir = new THREE.Vector3();

  for (let i = 0; i < samples; i++) {
    const t = closed ? i / samples : i / (samples - 1);
    outerCurve.getPointAt(t, pOut);
    innerCurve.getPointAt(t, pIn);
    dir.subVectors(pOut, pIn);
    dir.y = 0;
    const len = dir.length();
    if (len > 0.001) {
      dir.multiplyScalar(outwardDistanceM / len);
      pts.push(pOut.clone().add(dir));
    } else {
      pts.push(pOut.clone());
    }
  }
  return new THREE.CatmullRomCurve3(pts, closed, 'catmullrom', 0.06);
}

/**
 * Builds embedded positive (+) copper or negative (-) tin-copper woven collector mesh
 * bars and top collector busbar strictly within ONE contiguous topological wall regime
 * using straight layer-to-layer segments (zero stray curved wires poking outside hulls!).
 */
export function buildConformalCollectorMeshGeometry(
  curves: { curve: THREE.CatmullRomCurve3; closed: boolean }[],
  verticalWireCount: number,
  wireRadiusM: number,
  busbarRadiusM: number
): THREE.BufferGeometry {
  if (curves.length < 2) return new THREE.BufferGeometry();
  const parts: THREE.BufferGeometry[] = [];
  const first = curves[0];
  const last = curves[curves.length - 1];

  // Top, mid & bottom continuous horizontal collector busbars
  parts.push(new THREE.TubeGeometry(last.curve, 52, busbarRadiusM, 5, last.closed));
  const midIdx = Math.floor(curves.length * 0.5);
  parts.push(new THREE.TubeGeometry(curves[midIdx].curve, 48, wireRadiusM * 1.05, 5, curves[midIdx].closed));
  parts.push(new THREE.TubeGeometry(first.curve, 48, wireRadiusM * 1.05, 5, first.closed));

  // Piecewise straight vertical collector fibers staying 100% inside the electrode wall cavity
  for (let w = 0; w < verticalWireCount; w++) {
    const t = first.closed ? w / verticalWireCount : 0.04 + (w / Math.max(1, verticalWireCount - 1)) * 0.92;
    for (let li = 0; li < curves.length - 1; li++) {
      const a = curves[li].curve.getPointAt(t);
      const b = curves[li + 1].curve.getPointAt(t);
      // Safety guard: never bridge across a large horizontal jump (> 1.4m between sampled layers)
      if (Math.hypot(a.x - b.x, a.z - b.z) > 1.4) continue;
      parts.push(new THREE.TubeGeometry(new THREE.LineCurve3(a, b), 1, wireRadiusM, 4, false));
    }
  }

  const merged = mergeIndexedGeometries(parts);
  parts.forEach((g) => g.dispose());
  return merged;
}

/**
 * Builds a flat 8-layer 3D-printed structural concrete battery/supercapacitor bulkhead or partition wall
 * (directly mirroring create3DCPStackedSlab + sinusoidal electrolyte web + collector busbars from
 * 3d_printed_structural_concrete_battery_supercapacitor_model.html) for Turtle's interior compartments.
 */
export function createFlatConcreteBatteryWall(opts: {
  lengthM: number;
  heightM: number;
  thicknessM: number;
  mats: BatteryWallMaterials;
  includeBmsTap?: boolean;
  ribs?: number;
}): {
  group: THREE.Group;
  outerMeshes: THREE.Mesh[];
  cathodeMeshes: THREE.Mesh[];
  webMeshes: THREE.Mesh[];
  electrolyteMeshes: THREE.Mesh[];
  anodeMeshes: THREE.Mesh[];
  collectorPosMeshes: THREE.Mesh[];
  collectorNegMeshes: THREE.Mesh[];
  innerMeshes: THREE.Mesh[];
} {
  const { lengthM, heightM, thicknessM, mats, includeBmsTap = false, ribs = 10 } = opts;
  const group = new THREE.Group();

  const outerMeshes: THREE.Mesh[] = [];
  const cathodeMeshes: THREE.Mesh[] = [];
  const webMeshes: THREE.Mesh[] = [];
  const electrolyteMeshes: THREE.Mesh[] = [];
  const anodeMeshes: THREE.Mesh[] = [];
  const collectorPosMeshes: THREE.Mesh[] = [];
  const collectorNegMeshes: THREE.Mesh[] = [];
  const innerMeshes: THREE.Mesh[] = [];

  const tOuter = thicknessM * 0.16;
  const tElec = thicknessM * 0.18;
  const tCore = thicknessM * 0.30;

  // 1. Outer 3DCP UHPC Face (+Z side)
  const outerSlab = new THREE.Mesh(new THREE.BoxGeometry(lengthM, heightM, tOuter), mats.concreteOuterMat);
  outerSlab.position.z = thicknessM * 0.42;
  group.add(outerSlab);
  outerMeshes.push(outerSlab);

  // 2. Positive (+) Collector Busbar
  const posBus = new THREE.Mesh(
    new THREE.BoxGeometry(lengthM * 0.96, 0.045, 0.025),
    mats.collectorPosMat
  );
  posBus.position.set(0, heightM * 0.5 - 0.04, thicknessM * 0.31);
  group.add(posBus);
  collectorPosMeshes.push(posBus);

  // 3. Conductive Carbon-Cement Cathode (+)
  const cathSlab = new THREE.Mesh(new THREE.BoxGeometry(lengthM - 0.04, heightM - 0.04, tElec), mats.cathodeMat);
  cathSlab.position.z = thicknessM * 0.24;
  group.add(cathSlab);
  cathodeMeshes.push(cathSlab);

  // 4. Sinusoidal 3DCP Electrolyte Shear-Web + Glowing Electrolyte Channel (center Z = 0)
  const elecVol = new THREE.Mesh(
    new THREE.BoxGeometry(lengthM - 0.06, heightM - 0.08, tCore),
    mats.electrolyteFluidMat
  );
  group.add(elecVol);
  electrolyteMeshes.push(elecVol);

  const zigs = Math.max(5, Math.round(lengthM * 1.6));
  const webPts: THREE.Vector3[] = [];
  for (let k = 0; k <= zigs * 2; k++) {
    const x = -lengthM * 0.46 + (k / (zigs * 2)) * (lengthM * 0.92);
    const z = k % 2 === 0 ? tCore * 0.42 : -tCore * 0.42;
    webPts.push(new THREE.Vector3(x, 0, z));
  }
  const webCurve = new THREE.CatmullRomCurve3(webPts, false, 'catmullrom', 0.15);
  const webGeo = new THREE.TubeGeometry(webCurve, zigs * 4, Math.min(0.024, tCore * 0.2), 5, false);
  const webBandGeos: THREE.BufferGeometry[] = [];
  const rowCount = Math.min(ribs, Math.max(4, Math.round(heightM * 3)));
  for (let r = 0; r < rowCount; r++) {
    const y = -heightM * 0.44 + (r / Math.max(1, rowCount - 1)) * (heightM * 0.88);
    const gClone = webGeo.clone();
    gClone.translate(0, y, 0);
    webBandGeos.push(gClone);
  }
  webGeo.dispose();
  const mergedWeb = mergeIndexedGeometries(webBandGeos);
  webBandGeos.forEach((g) => g.dispose());
  const webMesh = new THREE.Mesh(mergedWeb, mats.shearWebMat);
  group.add(webMesh);
  webMeshes.push(webMesh);

  // 5. Conductive Carbon-Cement Anode (-)
  const anodSlab = new THREE.Mesh(new THREE.BoxGeometry(lengthM - 0.04, heightM - 0.04, tElec), mats.anodeMat);
  anodSlab.position.z = -thicknessM * 0.24;
  group.add(anodSlab);
  anodeMeshes.push(anodSlab);

  // 6. Negative (-) Collector Busbar
  const negBus = new THREE.Mesh(
    new THREE.BoxGeometry(lengthM * 0.96, 0.045, 0.025),
    mats.collectorNegMat
  );
  negBus.position.set(0, heightM * 0.5 - 0.04, -thicknessM * 0.31);
  group.add(negBus);
  collectorNegMeshes.push(negBus);

  // 7. Inner 3DCP UHPC Containment Shell (-Z side)
  const innerSlab = new THREE.Mesh(new THREE.BoxGeometry(lengthM, heightM, tOuter), mats.concreteInnerMat);
  innerSlab.position.z = -thicknessM * 0.42;
  group.add(innerSlab);
  innerMeshes.push(innerSlab);

  if (includeBmsTap) {
    const bms = createMarineBmsUnit(mats.hullClipPlane, 0.55);
    bms.position.set(0, heightM * 0.5 + 0.14, 0);
    group.add(bms);
    collectorPosMeshes.push(...collectMeshes(bms));
  }

  return {
    group,
    outerMeshes,
    cathodeMeshes,
    webMeshes,
    electrolyteMeshes,
    anodeMeshes,
    collectorPosMeshes,
    collectorNegMeshes,
    innerMeshes,
  };
}

function collectMeshes(obj: THREE.Object3D): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  obj.traverse((n) => {
    if ((n as THREE.Mesh).isMesh) out.push(n as THREE.Mesh);
  });
  return out;
}

/**
 * Builds a scaled Marine Concrete-Battery BMS Enclosure + Copper (+)/Cyan (-) Busbar Tap
 * linking the hull wall collector grids to propulsion & hotel loads.
 */
export function createMarineBmsUnit(clip: THREE.Plane, scale = 1.0): THREE.Group {
  const grp = new THREE.Group();
  const boxMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.38,
    metalness: 0.78,
    clippingPlanes: [clip],
  });
  const posMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0x9a3412,
    emissiveIntensity: 0.2,
    roughness: 0.25,
    metalness: 0.88,
    clippingPlanes: [clip],
  });
  const negMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0369a1,
    emissiveIntensity: 0.2,
    roughness: 0.25,
    metalness: 0.88,
    clippingPlanes: [clip],
  });
  const ledMat = new THREE.MeshBasicMaterial({ color: 0x10b981, clippingPlanes: [clip] });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.95 * scale, 0.34 * scale, 0.48 * scale), boxMat);
  grp.add(chassis);
  const screen = new THREE.Mesh(new THREE.BoxGeometry(0.54 * scale, 0.12 * scale, 0.03 * scale), ledMat);
  screen.position.set(0, 0.04 * scale, 0.25 * scale);
  grp.add(screen);

  const posPost = new THREE.Mesh(new THREE.CylinderGeometry(0.045 * scale, 0.055 * scale, 0.24 * scale, 10), posMat);
  posPost.position.set(0.32 * scale, 0.22 * scale, 0.12 * scale);
  grp.add(posPost);

  const negPost = new THREE.Mesh(new THREE.CylinderGeometry(0.045 * scale, 0.055 * scale, 0.24 * scale, 10), negMat);
  negPost.position.set(-0.32 * scale, 0.22 * scale, -0.12 * scale);
  grp.add(negPost);

  return grp;
}

/**
 * Generates K+ (amber) & OH- (cyan) ion clouds and fractal carbon-black percolation tendrils
 * strictly inside the double-wall electrolyte & electrode cavity of a vessel for cutaway / X-ray viewing.
 */
export function createVesselIonAndNanoSystem(
  outerCurves: THREE.CatmullRomCurve3[],
  innerCurves: THREE.CatmullRomCurve3[],
  clip: THREE.Plane,
  ionCount = 240,
  particleSize = 0.14
): VesselIonSystem {
  const group = new THREE.Group();
  const cations: IonParticleEntry[] = [];
  const anions: IonParticleEntry[] = [];

  const catPos = new Float32Array(ionCount * 3);
  const aniPos = new Float32Array(ionCount * 3);

  const layerCount = Math.min(outerCurves.length, innerCurves.length);
  for (let i = 0; i < ionCount; i++) {
    const li = Math.floor(((i * 37) % Math.max(1, layerCount)));
    const t = ((i * 0.6180339887) % 1);
    const pOut = outerCurves[li].getPoint(t);
    const pIn = innerCurves[li].getPoint(t);

    const fracC = (i * 0.37) % 1;
    const fracA = (i * 0.73) % 1;
    cations.push({
      outerPt: pOut.clone(),
      innerPt: pIn.clone(),
      frac: fracC,
      speed: 0.28 + ((i % 7) * 0.05),
      phase: i * 0.41,
    });
    anions.push({
      outerPt: pOut.clone(),
      innerPt: pIn.clone(),
      frac: fracA,
      speed: 0.28 + ((i % 5) * 0.06),
      phase: i * 0.63,
    });

    const cInit = pOut.clone().lerp(pIn, 0.26 + fracC * 0.48);
    catPos[i * 3] = cInit.x;
    catPos[i * 3 + 1] = cInit.y;
    catPos[i * 3 + 2] = cInit.z;

    const aInit = pOut.clone().lerp(pIn, 0.26 + fracA * 0.48);
    aniPos[i * 3] = aInit.x;
    aniPos[i * 3 + 1] = aInit.y;
    aniPos[i * 3 + 2] = aInit.z;
  }

  const catGeo = new THREE.BufferGeometry();
  catGeo.setAttribute('position', new THREE.BufferAttribute(catPos, 3));
  const cationPoints = new THREE.Points(
    catGeo,
    new THREE.PointsMaterial({
      color: 0xfbbf24,
      size: particleSize,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      clippingPlanes: [clip],
    })
  );
  group.add(cationPoints);

  const aniGeo = new THREE.BufferGeometry();
  aniGeo.setAttribute('position', new THREE.BufferAttribute(aniPos, 3));
  const anionPoints = new THREE.Points(
    aniGeo,
    new THREE.PointsMaterial({
      color: 0x22d3ee,
      size: particleSize,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      clippingPlanes: [clip],
    })
  );
  group.add(anionPoints);

  // Fractal carbon-black percolation nanonetwork dendrites embedded inside the electrode walls
  const linePos: number[] = [];
  const seedCount = Math.min(48, Math.max(16, Math.floor(layerCount * 1.5)));
  for (let s = 0; s < seedCount; s++) {
    const li = Math.floor((s / seedCount) * Math.max(1, layerCount - 1));
    const t = ((s * 0.381966) % 1);
    const baseOut = outerCurves[li].getPoint(t);
    const baseIn = innerCurves[li].getPoint(t);
    const wallFrac = s % 2 === 0 ? 0.25 : 0.75;
    let cur = baseOut.clone().lerp(baseIn, wallFrac);
    const wallSpan = Math.max(0.05, baseOut.distanceTo(baseIn) * 0.16);
    for (let step = 0; step < 5; step++) {
      const ang = s * 1.7 + step * 2.1;
      const next = cur.clone().add(
        new THREE.Vector3(
          Math.cos(ang) * wallSpan * 1.8,
          Math.sin(ang * 1.3) * wallSpan * 1.4,
          Math.sin(ang * 0.7) * wallSpan * 1.2
        )
      );
      linePos.push(cur.x, cur.y, cur.z, next.x, next.y, next.z);
      cur = next;
    }
  }
  const nanoGeo = new THREE.BufferGeometry();
  nanoGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePos, 3));
  const nanoLines = new THREE.LineSegments(
    nanoGeo,
    new THREE.LineBasicMaterial({
      color: 0xfb923c,
      transparent: true,
      opacity: 0.55,
      clippingPlanes: [clip],
    })
  );
  group.add(nanoLines);

  return { group, cationPoints, anionPoints, cations, anions, nanoLines };
}

/**
 * Updates live K+ / OH- ion migration inside the vessel's concrete battery wall electrolyte channels.
 */
export function stepVesselIonFlow(
  ionSys: VesselIonSystem | undefined,
  circuitMode: BatteryCircuitMode,
  showIons: boolean,
  time: number,
  dt: number
) {
  if (!ionSys) return;
  ionSys.cationPoints.visible = showIons;
  ionSys.anionPoints.visible = showIons;
  if (!showIons) return;

  const dir = circuitMode === 'charge' ? 1 : circuitMode === 'discharge' ? -1 : 0;
  const catAttr = ionSys.cationPoints.geometry.attributes.position as THREE.BufferAttribute;
  const aniAttr = ionSys.anionPoints.geometry.attributes.position as THREE.BufferAttribute;

  const count = ionSys.cations.length;
  for (let i = 0; i < count; i++) {
    const c = ionSys.cations[i];
    const a = ionSys.anions[i];

    if (dir !== 0) {
      c.frac += dir * c.speed * dt * 0.7;
      if (c.frac > 0.96) c.frac = 0.04;
      if (c.frac < 0.04) c.frac = 0.96;

      a.frac -= dir * a.speed * dt * 0.7;
      if (a.frac > 0.96) a.frac = 0.04;
      if (a.frac < 0.04) a.frac = 0.96;
    }

    const cf = 0.26 + c.frac * 0.48;
    const af = 0.26 + a.frac * 0.48;
    const jit = Math.sin(time * 2.8 + c.phase) * 0.025;

    catAttr.setXYZ(
      i,
      THREE.MathUtils.lerp(c.outerPt.x, c.innerPt.x, cf),
      THREE.MathUtils.lerp(c.outerPt.y, c.innerPt.y, cf) + jit,
      THREE.MathUtils.lerp(c.outerPt.z, c.innerPt.z, cf)
    );
    aniAttr.setXYZ(
      i,
      THREE.MathUtils.lerp(a.outerPt.x, a.innerPt.x, af),
      THREE.MathUtils.lerp(a.outerPt.y, a.innerPt.y, af) - jit,
      THREE.MathUtils.lerp(a.outerPt.z, a.innerPt.z, af)
    );
  }
  catAttr.needsUpdate = true;
  aniAttr.needsUpdate = true;
}

/**
 * Applies selected concrete battery chemistry (ec³ Supercap or Ni-Fe Redox) to shared PBR wall materials.
 */
export function applyBatteryChemistryMaterials(
  mats: BatteryWallMaterials,
  chemId: BatteryChemistryId,
  socNorm: number
) {
  const chem = BATTERY_CHEMISTRIES[chemId];
  mats.cathodeMat.color.setHex(chem.cathodeColor);
  mats.anodeMat.color.setHex(chem.anodeColor);
  mats.electrolyteFluidMat.color.setHex(chem.electrolyteGlowHex);
  mats.electrolyteFluidMat.emissive.setHex(chem.electrolyteGlowHex);
  const glow = 0.06 + socNorm * 0.24;
  mats.cathodeMat.emissiveIntensity = glow;
  mats.anodeMat.emissiveIntensity = glow;
}

/**
 * Helper to derive cathode (0.26), electrolyte mid (0.50), and anode (0.74) curves for a layer pair.
 */
export function deriveBatterySubCurves(
  outerCurve: THREE.CatmullRomCurve3,
  innerCurve: THREE.CatmullRomCurve3,
  samples: number,
  closed: boolean
) {
  return {
    cathode: buildInterpolatedLayerCurve(outerCurve, innerCurve, 0.30, samples, closed),
    electrolyte: buildInterpolatedLayerCurve(outerCurve, innerCurve, 0.50, samples, closed),
    anode: buildInterpolatedLayerCurve(outerCurve, innerCurve, 0.70, samples, closed),
  };
}
