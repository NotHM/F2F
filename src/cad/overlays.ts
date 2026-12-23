import * as THREE from 'three';
import { ISO_CONTAINERS, VESSEL_SPECS, WORLD_CONSTANTS } from './specs';
import { createDimensionLabelSprite } from './textures';
import type { IsoContainerMode, VesselId } from './types';

/**
 * Builds an ISO 668 Shipping Container clearance shell around Daughter-U or Daughter-C,
 * including steel roll-on skid cradle tracks, cross-tie sleepers, elastomer saddle chocks,
 * corner lashing turnbuckles, and the 2.340m × 2.280m rear door portal frame.
 */
export function buildIsoContainerOverlay(
  vesselId: VesselId,
  mode: IsoContainerMode
): THREE.Group {
  const grp = new THREE.Group();
  if (vesselId !== 'daughter_u' && vesselId !== 'daughter_c') {
    return grp;
  }

  const cSpec = ISO_CONTAINERS[mode];
  const vSpec = VESSEL_SPECS[vesselId];
  const is40 = mode === 'iso_40ft';
  const bedY = WORLD_CONSTANTS.bedY;

  const centerX = is40 ? -(vSpec.hullLengthM * 0.5 + 0.14) : 0;
  const floorY = bedY - 0.04;
  const centerY = floorY + cSpec.internalHeightM * 0.5;

  const fitsDoorW = vSpec.hullBeamM <= cSpec.doorWidthM - 0.04;
  const fitsLen = (is40 ? vSpec.hullLengthM * 2 + 0.2 : vSpec.hullLengthM) <= cSpec.internalLengthM;
  const ok = fitsDoorW && fitsLen;
  const accentHex = ok ? 0x10b981 : 0xf43f5e;
  const accentCss = ok ? '#34d399' : '#fb7185';

  // Outer ISO shell wireframe
  const outerBox = new THREE.BoxGeometry(cSpec.lengthM, cSpec.heightM, cSpec.widthM);
  const outerEdges = new THREE.LineSegments(
    new THREE.EdgesGeometry(outerBox),
    new THREE.LineBasicMaterial({ color: accentHex, transparent: true, opacity: 0.9 })
  );
  outerEdges.position.set(centerX, bedY - 0.1 + cSpec.heightM * 0.5, 0);
  grp.add(outerEdges);

  // Inner clear cargo envelope translucent box
  const innerBox = new THREE.BoxGeometry(cSpec.internalLengthM, cSpec.internalHeightM, cSpec.internalWidthM);
  const innerFill = new THREE.Mesh(
    innerBox,
    new THREE.MeshBasicMaterial({
      color: accentHex,
      transparent: true,
      opacity: ok ? 0.05 : 0.12,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  innerFill.position.set(centerX, centerY, 0);
  grp.add(innerFill);

  // Steel ISO Roll-On Transport Skid Cradle Frame
  const skidSteelMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.42,
    metalness: 0.78,
  });
  const rubberPadMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.55,
    metalness: 0.25,
  });
  const chainMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.35,
    metalness: 0.85,
  });

  const railHalfZ = vesselId === 'daughter_u' ? 0.38 : 0.52;
  const railLen = cSpec.internalLengthM - 0.22;
  for (const side of [-1, 1]) {
    // Longitudinal C-channel steel track
    const runner = new THREE.Mesh(new THREE.BoxGeometry(railLen, 0.055, 0.11), skidSteelMat);
    runner.position.set(centerX, floorY + 0.028, side * railHalfZ);
    grp.add(runner);

    // Top UHMW low-friction slide strip engaging hull keel skids
    const slideStrip = new THREE.Mesh(new THREE.BoxGeometry(railLen - 0.12, 0.016, 0.085), rubberPadMat);
    slideStrip.position.set(centerX, floorY + 0.06, side * railHalfZ);
    grp.add(slideStrip);
  }

  // Cross-tie steel sleepers + elastomer chocks + corner tie-downs for Primary Craft
  const tieX = vesselId === 'daughter_u' ? 1.25 : 1.45;
  const sleeperOffsets =
    vesselId === 'daughter_u' ? [-tieX, -0.42, 0.42, tieX] : [-tieX, -0.48, 0.48, tieX];
  const tieHalfSpanZ = railHalfZ + 0.42;
  for (const sx of sleeperOffsets) {
    const crossTie = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.045, tieHalfSpanZ * 2),
      skidSteelMat
    );
    crossTie.position.set(sx, floorY + 0.022, 0);
    grp.add(crossTie);

    for (const side of [-1, 1]) {
      const chock = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.12), rubberPadMat);
      chock.position.set(sx, floorY + 0.11, side * (railHalfZ + 0.14));
      chock.rotation.x = side * 0.42;
      grp.add(chock);
    }
  }

  // Diagonal Turnbuckle Lashing Chains anchoring primary hull chines directly onto cross-tie D-rings
  const chineAttachZ = vesselId === 'daughter_u' ? 0.48 : 0.66;
  const chineAttachY = vesselId === 'daughter_u' ? bedY + 0.28 : bedY + 0.34;
  const sleeperRingZ = tieHalfSpanZ - 0.05;
  for (const ax of [-tieX, tieX]) {
    for (const side of [-1, 1]) {
      const start = new THREE.Vector3(ax, chineAttachY, side * chineAttachZ);
      const end = new THREE.Vector3(ax, floorY + 0.048, side * sleeperRingZ);
      const strap = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.LineCurve3(start, end), 2, 0.018, 6, false),
        chainMat
      );
      grp.add(strap);
      const shackle = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.055, 0.09), rubberPadMat);
      shackle.position.copy(end);
      grp.add(shackle);
    }
  }

  // Rear Door Opening Portal Frame (2.340m W x 2.280m H) at X = centerX + length/2
  const doorFrameMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.85,
  });
  const doorX = centerX + cSpec.internalLengthM * 0.5;
  const doorPostH = cSpec.doorHeightM;
  const postL = new THREE.Mesh(new THREE.BoxGeometry(0.08, doorPostH, 0.08), doorFrameMat);
  postL.position.set(doorX, floorY + doorPostH * 0.5, cSpec.doorWidthM * 0.5);
  const postR = new THREE.Mesh(new THREE.BoxGeometry(0.08, doorPostH, 0.08), doorFrameMat);
  postR.position.set(doorX, floorY + doorPostH * 0.5, -cSpec.doorWidthM * 0.5);
  const headerBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, cSpec.doorWidthM + 0.08), doorFrameMat);
  headerBar.position.set(doorX, floorY + doorPostH, 0);
  grp.add(postL, postR, headerBar);

  // If 40-ft tandem mode, draw wireframe ghost silhouette of the 2nd unit end-to-end astern
  if (is40) {
    const unit2X = -(vSpec.hullLengthM + 0.24);
    const ghostGeo = new THREE.BoxGeometry(vSpec.hullLengthM, vSpec.hullHeightM, vSpec.hullBeamM);
    const ghostMesh = new THREE.Mesh(
      ghostGeo,
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.14,
        depthWrite: false,
      })
    );
    ghostMesh.position.set(unit2X, bedY + vSpec.hullHeightM * 0.5, 0);
    const ghostEdges = new THREE.LineSegments(
      new THREE.EdgesGeometry(ghostGeo),
      new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85 })
    );
    ghostEdges.position.copy(ghostMesh.position);
    grp.add(ghostMesh, ghostEdges);

    const tag2 = createDimensionLabelSprite(
      `UNIT #2 (${vSpec.hullLengthM.toFixed(1)}×${vSpec.hullBeamM.toFixed(2)}m)`,
      '#38bdf8',
      0.34
    );
    tag2.position.set(unit2X, bedY + vSpec.hullHeightM + 0.35, 0);
    grp.add(tag2);
  }

  const clearW = Math.round((cSpec.doorWidthM - vSpec.hullBeamM) * 1000);
  const clearL = Math.round(
    (cSpec.internalLengthM - (is40 ? vSpec.hullLengthM * 2 + 0.2 : vSpec.hullLengthM)) * 1000
  );
  const label = createDimensionLabelSprite(
    `${is40 ? '40FT ISO (2×)' : '20FT ISO (1×)'}: Door ${clearW >= 0 ? '+' : ''}${clearW}mm W · ${clearL >= 0 ? '+' : ''}${clearL}mm L`,
    accentCss,
    0.38
  );
  label.position.set(centerX, bedY + cSpec.heightM + 0.35, 0);
  grp.add(label);

  return grp;
}
