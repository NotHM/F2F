import * as THREE from 'three';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { SCAD_ASSETS, scadAssetUrl, type ScadAssetMeta } from './scadCatalog';
import { WORLD_CONSTANTS } from './specs';
import type { ScadInspectAssetId } from './types';

export interface LoadedScadGeometry {
  asset: ScadAssetMeta;
  geometry: THREE.BufferGeometry;
  triangleCount: number;
  rawBboxMm: [number, number, number];
  scaledBox: THREE.Box3;
  scaledSphere: THREE.Sphere;
}

export interface ScadMeshGroupResult {
  group: THREE.Group;
  mainMesh: THREE.Mesh;
  edgeLines: THREE.LineSegments;
  box: THREE.Box3;
  sphere: THREE.Sphere;
  disposeInstance: () => void;
}

const geometryCache = new Map<ScadInspectAssetId, LoadedScadGeometry>();
const inFlightLoads = new Map<ScadInspectAssetId, Promise<LoadedScadGeometry>>();

/**
 * Loads, transforms (OpenSCAD Z-up mm -> Three.js Y-up m), aligns to WORLD_CONSTANTS.bedY,
 * and caches a binary STL BufferGeometry for crisp 3D inspection.
 */
export async function loadScadAssetGeometry(assetId: ScadInspectAssetId): Promise<LoadedScadGeometry> {
  const cached = geometryCache.get(assetId);
  if (cached) return cached;

  const existingPromise = inFlightLoads.get(assetId);
  if (existingPromise) return existingPromise;

  const asset = SCAD_ASSETS[assetId];
  const url = scadAssetUrl(asset.stlPath);

  const loadPromise = (async () => {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`STL unavailable (${response.status}): ${asset.stlPath}`);
    }
    const arrayBuffer = await response.arrayBuffer();
    if (arrayBuffer.byteLength < 84) {
      throw new Error(`Invalid or empty STL payload for ${asset.stlPath}`);
    }

    const loader = new STLLoader();
    const geometry = loader.parse(arrayBuffer);

    // Measure raw OpenSCAD mm bounding box before orientation transform
    geometry.computeBoundingBox();
    const rawBox = geometry.boundingBox ? geometry.boundingBox.clone() : new THREE.Box3();
    const rawSize = new THREE.Vector3();
    rawBox.getSize(rawSize);
    const rawBboxMm: [number, number, number] = [
      +rawSize.x.toFixed(1),
      +rawSize.y.toFixed(1),
      +rawSize.z.toFixed(1),
    ];

    // Exact OpenSCAD Z-up right-handed (+X bow, +Y port, +Z up) -> Three.js Y-up (+X bow, +Y up, -Z port)
    geometry.rotateX(-Math.PI / 2);
    geometry.computeBoundingBox();

    const rotBox = geometry.boundingBox ? geometry.boundingBox.clone() : new THREE.Box3();
    const rotSize = new THREE.Vector3();
    rotBox.getSize(rotSize);

    let scaleFactor = 0.001; // 1 mm -> 0.001 m
    if (asset.scaleMode === 'turntable_fit') {
      const maxSpan = Math.max(rotSize.x, rotSize.y, rotSize.z, 1e-4);
      scaleFactor = (asset.turntableTargetSpanM ?? 4.0) / maxSpan;
    }

    geometry.scale(scaleFactor, scaleFactor, scaleFactor);
    geometry.computeBoundingBox();

    const scaledRawBox = geometry.boundingBox ? geometry.boundingBox.clone() : new THREE.Box3();
    const center = new THREE.Vector3();
    scaledRawBox.getCenter(center);

    // Center X/Z at 0 and seat exact keel/bottom face cleanly on WORLD_CONSTANTS.bedY
    geometry.translate(-center.x, WORLD_CONSTANTS.bedY - scaledRawBox.min.y, -center.z);
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();

    const posAttr = geometry.getAttribute('position');
    const triangleCount = geometry.index
      ? Math.floor(geometry.index.count / 3)
      : posAttr
      ? Math.floor(posAttr.count / 3)
      : 0;

    const scaledBox = geometry.boundingBox ? geometry.boundingBox.clone() : new THREE.Box3();
    const scaledSphere = geometry.boundingSphere
      ? geometry.boundingSphere.clone()
      : new THREE.Sphere(new THREE.Vector3(0, WORLD_CONSTANTS.bedY + 1, 0), 2.5);

    const result: LoadedScadGeometry = {
      asset,
      geometry,
      triangleCount,
      rawBboxMm,
      scaledBox,
      scaledSphere,
    };

    geometryCache.set(assetId, result);
    return result;
  })();

  inFlightLoads.set(assetId, loadPromise);
  try {
    return await loadPromise;
  } finally {
    inFlightLoads.delete(assetId);
  }
}

/**
 * Builds a styled Three.js render group from a cached OpenSCAD BufferGeometry with
 * machined metallic-concrete PBR shading, crisp CAD crease highlights, optional inspection
 * turntable plinth for standalone detail parts, and live clip/X-ray/wireframe bindings.
 */
export function createScadPrecisionMeshGroup(
  loaded: LoadedScadGeometry,
  opts: {
    clip: THREE.Plane;
    xrayMode: boolean;
    wireframeMode: boolean;
  }
): ScadMeshGroupResult {
  const { clip, xrayMode, wireframeMode } = opts;
  const group = new THREE.Group();
  group.name = `scad_precision_${loaded.asset.id}`;

  const isDetailPart = loaded.asset.category === 'detail_part';

  const mainMat = new THREE.MeshStandardMaterial({
    color: isDetailPart ? 0xdbeafe : 0xcbd5e1,
    roughness: isDetailPart ? 0.36 : 0.48,
    metalness: isDetailPart ? 0.38 : 0.28,
    clippingPlanes: [clip],
    clipShadows: true,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
    transparent: xrayMode,
    opacity: xrayMode ? 0.26 : 1.0,
    depthWrite: !xrayMode,
    wireframe: wireframeMode,
  });

  const mainMesh = new THREE.Mesh(loaded.geometry, mainMat);
  mainMesh.castShadow = true;
  mainMesh.receiveShadow = true;
  mainMesh.userData.isScadMain = true;
  group.add(mainMesh);

  // Crisp CAD feature-edge crease lines (suppressed if triangle count is huge or wireframe is active)
  const edgeThresholdDeg = loaded.triangleCount > 120000 ? 32 : 22;
  const edgeGeo = new THREE.EdgesGeometry(loaded.geometry, edgeThresholdDeg);
  const edgeMat = new THREE.LineBasicMaterial({
    color: isDetailPart ? 0x38bdf8 : 0x7dd3fc,
    transparent: true,
    opacity: xrayMode ? 0.65 : 0.36,
    clippingPlanes: [clip],
  });
  const edgeLines = new THREE.LineSegments(edgeGeo, edgeMat);
  edgeLines.visible = !wireframeMode;
  edgeLines.userData.isScadEdges = true;
  group.add(edgeLines);

  const disposableGeos: THREE.BufferGeometry[] = [edgeGeo];
  const disposableMats: THREE.Material[] = [mainMat, edgeMat];

  // Sleek machined turntable plinth for standalone detail parts (ec³ Brick, POD 75, Test Coupon)
  if (loaded.asset.scaleMode === 'turntable_fit') {
    const plinthRadius = Math.max(2.35, loaded.scaledSphere.radius * 1.08);
    const plinthGeo = new THREE.CylinderGeometry(plinthRadius, plinthRadius + 0.16, 0.14, 48);
    const plinthMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.42,
      metalness: 0.72,
    });
    const plinth = new THREE.Mesh(plinthGeo, plinthMat);
    plinth.position.set(0, WORLD_CONSTANTS.bedY - 0.075, 0);
    plinth.receiveShadow = true;
    group.add(plinth);

    const ringGeo = new THREE.TorusGeometry(plinthRadius - 0.04, 0.022, 8, 64);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.72,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, WORLD_CONSTANTS.bedY - 0.005, 0);
    group.add(ring);

    disposableGeos.push(plinthGeo, ringGeo);
    disposableMats.push(plinthMat, ringMat);
  }

  return {
    group,
    mainMesh,
    edgeLines,
    box: loaded.scaledBox.clone(),
    sphere: loaded.scaledSphere.clone(),
    disposeInstance: () => {
      // Never dispose loaded.geometry because it lives in geometryCache!
      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
    },
  };
}

/**
 * Live-updates X-ray transparency and wireframe toggles on an active OpenSCAD precision group.
 */
export function applyScadGroupViewModes(
  group: THREE.Group | null,
  opts: { xrayMode: boolean; wireframeMode: boolean }
): void {
  if (!group) return;
  const { xrayMode, wireframeMode } = opts;
  group.traverse((node) => {
    if (node.userData.isScadMain && (node as THREE.Mesh).isMesh) {
      const mat = (node as THREE.Mesh).material as THREE.MeshStandardMaterial;
      mat.transparent = xrayMode;
      mat.opacity = xrayMode ? 0.26 : 1.0;
      mat.depthWrite = !xrayMode;
      mat.wireframe = wireframeMode;
      mat.needsUpdate = true;
    } else if (node.userData.isScadEdges && (node as THREE.LineSegments).isLineSegments) {
      node.visible = !wireframeMode;
      const mat = (node as THREE.LineSegments).material as THREE.LineBasicMaterial;
      mat.opacity = xrayMode ? 0.65 : 0.36;
      mat.needsUpdate = true;
    }
  });
}
