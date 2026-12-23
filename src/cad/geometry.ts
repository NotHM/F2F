import * as THREE from 'three';
import { FACTORY_LAYOUT, MOTHER_LAYOUT, TURTLE_LAYOUT, VESSEL_SPECS, WORLD_CONSTANTS } from './specs';

function smoothstep(t: number): number {
  const c = THREE.MathUtils.clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

export interface LayerContour {
  curve: THREE.CatmullRomCurve3;
  closed: boolean;
}

export function buildCrispFacetedCurve(
  rawVertices: THREE.Vector3[],
  closed = true,
  chamferMax = 0.055
): THREE.CatmullRomCurve3 {
  const pts: THREE.Vector3[] = [];
  const n = rawVertices.length;
  for (let i = 0; i < n; i++) {
    const curr = rawVertices[i];
    if (!closed && i === 0) {
      const next = rawVertices[1];
      const dNext = curr.distanceTo(next);
      const c2 = Math.min(chamferMax, dNext * 0.2);
      pts.push(curr.clone(), curr.clone().lerp(next, c2 / Math.max(0.001, dNext)));
      continue;
    }
    if (!closed && i === n - 1) {
      const prev = rawVertices[n - 2];
      const dPrev = curr.distanceTo(prev);
      const c1 = Math.min(chamferMax, dPrev * 0.2);
      pts.push(curr.clone().lerp(prev, c1 / Math.max(0.001, dPrev)), curr.clone());
      continue;
    }
    const prev = rawVertices[(i - 1 + n) % n];
    const next = rawVertices[(i + 1) % n];
    const dPrev = curr.distanceTo(prev);
    const dNext = curr.distanceTo(next);
    const c1 = Math.min(chamferMax, dPrev * 0.22);
    const c2 = Math.min(chamferMax, dNext * 0.22);
    pts.push(
      curr.clone().lerp(prev, c1 / Math.max(0.001, dPrev)),
      curr.clone(),
      curr.clone().lerp(next, c2 / Math.max(0.001, dNext))
    );
  }
  return new THREE.CatmullRomCurve3(pts, closed, 'catmullrom', 0.08);
}

export function buildShearWebCurve(
  outerCurve: THREE.CatmullRomCurve3,
  innerCurve: THREE.CatmullRomCurve3,
  zigzags = 36,
  closed = true
): THREE.CatmullRomCurve3 {
  const pts: THREE.Vector3[] = [];
  const totalSteps = closed ? zigzags * 2 : zigzags * 2 + 1;
  for (let k = 0; k < totalSteps; k++) {
    const t = closed ? k / totalSteps : k / (totalSteps - 1);
    const pOut = outerCurve.getPointAt(t);
    const pIn = innerCurve.getPointAt(t);
    const blend = k % 2 === 0 ? 0.24 : 0.78;
    pts.push(pOut.clone().lerp(pIn, blend));
  }
  return new THREE.CatmullRomCurve3(pts, closed, 'catmullrom', 0.04);
}

/**
 * Interpolates a curve halfway (or at fraction f) between outerCurve and innerCurve
 * using uniform arc-length parameterization so sharp bow/stern chamfers stay aligned.
 */
export function buildInterpolatedLayerCurve(
  outerCurve: THREE.CatmullRomCurve3,
  innerCurve: THREE.CatmullRomCurve3,
  frac: number,
  samples = 84,
  closed = true
): THREE.CatmullRomCurve3 {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < samples; i++) {
    const t = closed ? i / samples : i / (samples - 1);
    const pOut = outerCurve.getPointAt(t);
    const pIn = innerCurve.getPointAt(t);
    pts.push(pOut.clone().lerp(pIn, frac));
  }
  return new THREE.CatmullRomCurve3(pts, closed, 'centripetal', 0.02);
}

// =========================================================================
// 0. STATIONARY UNDERWATER SEABED 3DCP PRESSURE-VAULT FACTORY (78.0m × 40.0m × 28.0m)
// Architectural bedrock-anchored concrete vault — NOT a floating ship!
// =========================================================================
export function getFactorySection(v: number, inset = 0) {
  const s = VESSEL_SPECS.factory;
  const y = WORLD_CONSTANTS.bedY + v * s.hullHeightM;
  const r = s.beadRadiusM;
  // Wide gravity-base concrete footing skirt at bedrock base tapering into heavy vertical pressure vault walls
  const footingFlare = (1 - smoothstep(Math.min(1, v / 0.10))) * 0.85;

  const outerZ = FACTORY_LAYOUT.wingWallOuterZ - r + footingFlare - inset;
  const innerZ = FACTORY_LAYOUT.wingWallInnerZ + r + inset;
  const westLockX = FACTORY_LAYOUT.seaGateX + inset; // -34.6m subsea launch lock portal
  const eastWallX = FACTORY_LAYOUT.outerLengthM * 0.5 + 4.0 - r + footingFlare * 0.5 - inset; // +42.85m flat architectural back wall (zero ship bow!)
  const innerEastX = FACTORY_LAYOUT.basinEndX + r + inset; // +24.15m forward gantry vault wall

  return {
    mode: 'seabed_vault' as const,
    y,
    outerZ,
    innerZ,
    sternX: westLockX,
    bowX: eastWallX,
    innerForwardX: innerEastX,
    halfW: outerZ,
  };
}

export function buildFactoryLayerContours(v: number, inset = 0): LayerContour[] {
  const s = getFactorySection(v, inset);
  const y = s.y;
  // Clean 8-vertex symmetrical rectangular concrete seabed vault (ZERO ship bow!)
  // Constant topology across all 104 layers -> 100% continuous 8-layer concrete battery pressure walls!
  const verts = [
    new THREE.Vector3(s.sternX, y, s.outerZ),
    new THREE.Vector3(s.bowX, y, s.outerZ),
    new THREE.Vector3(s.bowX, y, -s.outerZ),
    new THREE.Vector3(s.sternX, y, -s.outerZ),
    new THREE.Vector3(s.sternX, y, -s.innerZ),
    new THREE.Vector3(s.innerForwardX, y, -s.innerZ),
    new THREE.Vector3(s.innerForwardX, y, s.innerZ),
    new THREE.Vector3(s.sternX, y, s.innerZ),
  ];
  return [{ curve: buildCrispFacetedCurve(verts, true, 0.32), closed: true }];
}

export function buildFactoryOuterFootprintShape(v: number, inset = 0): THREE.Shape {
  const s = getFactorySection(v, inset);
  const shape = new THREE.Shape();
  shape.moveTo(s.sternX, s.outerZ);
  shape.lineTo(s.bowX, s.outerZ);
  shape.lineTo(s.bowX, -s.outerZ);
  shape.lineTo(s.sternX, -s.outerZ);
  shape.closePath();
  return shape;
}

export function buildFactoryWallCapShape(v: number, inset = 0): THREE.Shape {
  const s = getFactorySection(v, inset);
  const shape = new THREE.Shape();
  shape.moveTo(s.sternX, s.outerZ);
  shape.lineTo(s.bowX, s.outerZ);
  shape.lineTo(s.bowX, -s.outerZ);
  shape.lineTo(s.sternX, -s.outerZ);
  shape.lineTo(s.sternX, -s.innerZ);
  shape.lineTo(s.innerForwardX, -s.innerZ);
  shape.lineTo(s.innerForwardX, s.innerZ);
  shape.lineTo(s.sternX, s.innerZ);
  shape.closePath();
  return shape;
}

// =========================================================================
// 1. TURTLE (48.0m × 23.8m × 13.8m FLOW-THROUGH TWIN-MOTHER CARRIER)
// =========================================================================
export function getTurtleSection(v: number, inset = 0) {
  const s = VESSEL_SPECS.turtle;
  const y = WORLD_CONSTANTS.bedY + v * s.hullHeightM;
  const vPontoonTop = s.vPontoonTop ?? 0.16;
  const vStrutTop = s.vStrutTop ?? 0.50;
  const r = s.beadRadiusM;
  const maxOuterZ = s.hullBeamM * 0.5 - r; // 11.90 - 0.092 = 11.808

  if (v < vStrutTop) {
    // Full-length Bow-to-Stern Flow-Through Tunnel: Twin Outer Sponsons + Center Pier (ZERO bow wall blocking Mothers!)
    const flareT = smoothstep(Math.min(1, v / vPontoonTop));

    const outerZ = THREE.MathUtils.lerp(11.35, maxOuterZ, flareT) - inset;
    const innerWellZ = THREE.MathUtils.lerp(9.12, TURTLE_LAYOUT.outerSponsonInnerZ + r, flareT) + inset;

    const tailX = THREE.MathUtils.lerp(-23.2, -23.9, flareT) + inset * 0.85;
    const bowX = THREE.MathUtils.lerp(23.2, 23.9, flareT) - inset * 0.85;
    const midFore = 20.6 - inset * 0.5;
    const midAft = -20.6 + inset * 0.5;

    // Center dividing boarding pier running cleanly from Stern Gate (-22.2) to Bow Gate (+22.2)
    const pierHalfW = Math.max(0.16, TURTLE_LAYOUT.centerPierHalfW - r - inset * 0.52);
    const pierTailX = TURTLE_LAYOUT.wellStartX + 0.18 + inset * 0.5;
    const pierForeX = TURTLE_LAYOUT.wellEndX - 0.18 - inset * 0.5;

    return {
      mode: 'through_tunnel' as const,
      y,
      outerZ,
      innerWellZ,
      tailX,
      bowX,
      midFore,
      midAft,
      pierHalfW,
      pierTailX,
      pierForeX,
      halfW: outerZ,
    };
  } else {
    // Seamless elevated armored upper carapace housing Elevated 8-Crew Quarters (forward) + 4x 40ft ISO Cargo Well (aft-mid)
    const t = (v - vStrutTop) / (1 - vStrutTop);
    const halfW = Math.max(4.5, THREE.MathUtils.lerp(maxOuterZ, 8.2, t) - inset);
    const bowX = THREE.MathUtils.lerp(23.85, 20.8, t) - inset * 1.1;
    const sternX = THREE.MathUtils.lerp(-23.85, -21.8, t) + inset * 1.05;
    const bowShoulderX = THREE.MathUtils.lerp(20.6, 18.6, t) - inset * 0.55;
    const sternShoulderX = THREE.MathUtils.lerp(-21.8, -20.6, t) + inset * 0.55;
    const tipHalfW = Math.max(2.0, THREE.MathUtils.lerp(6.4, 4.8, t) - inset * 0.55);

    return {
      mode: 'single' as const,
      y,
      halfW,
      bowX,
      sternX,
      bowShoulderX,
      sternShoulderX,
      tipHalfW,
    };
  }
}

export function buildTurtleLayerContours(v: number, inset = 0): LayerContour[] {
  const s = getTurtleSection(v, inset);
  const y = s.y;
  if (s.mode === 'through_tunnel') {
    const contours: LayerContour[] = [];
    // Loops 1 & 2: Port & Starboard full-length outer side sponsons (housing twin Engine Rooms!)
    const midSponsonZ = (s.outerZ + s.innerWellZ) * 0.5;
    for (const side of [1, -1]) {
      const zOut = side * s.outerZ;
      const zIn = side * s.innerWellZ;
      const zMid = side * midSponsonZ;
      const verts =
        side > 0
          ? [
              new THREE.Vector3(s.tailX, y, zMid),
              new THREE.Vector3(s.midAft, y, zOut),
              new THREE.Vector3(s.midFore, y, zOut),
              new THREE.Vector3(s.bowX, y, zMid),
              new THREE.Vector3(s.midFore, y, zIn),
              new THREE.Vector3(s.midAft, y, zIn),
            ]
          : [
              new THREE.Vector3(s.tailX, y, zMid),
              new THREE.Vector3(s.midAft, y, zIn),
              new THREE.Vector3(s.midFore, y, zIn),
              new THREE.Vector3(s.bowX, y, zMid),
              new THREE.Vector3(s.midFore, y, zOut),
              new THREE.Vector3(s.midAft, y, zOut),
            ];
      contours.push({ curve: buildCrispFacetedCurve(verts, true, 0.14), closed: true });
    }

    // Loop 3: Full-length central boarding pier dividing Port & Starboard flow-through tunnels
    const pierVerts = [
      new THREE.Vector3(s.pierTailX, y, s.pierHalfW),
      new THREE.Vector3(s.pierForeX, y, s.pierHalfW),
      new THREE.Vector3(s.pierForeX, y, -s.pierHalfW),
      new THREE.Vector3(s.pierTailX, y, -s.pierHalfW),
    ];
    contours.push({ curve: buildCrispFacetedCurve(pierVerts, true, 0.06), closed: true });
    return contours;
  }

  // Single elevated armored upper carapace loop
  const topVerts = [
    new THREE.Vector3(s.sternX, y, s.tipHalfW),
    new THREE.Vector3(s.sternShoulderX, y, s.halfW),
    new THREE.Vector3(s.bowShoulderX, y, s.halfW),
    new THREE.Vector3(s.bowX, y, s.tipHalfW),
    new THREE.Vector3(s.bowX, y, -s.tipHalfW),
    new THREE.Vector3(s.bowShoulderX, y, -s.halfW),
    new THREE.Vector3(s.sternShoulderX, y, -s.halfW),
    new THREE.Vector3(s.sternX, y, -s.tipHalfW),
  ];
  return [{ curve: buildCrispFacetedCurve(topVerts, true, 0.14), closed: true }];
}

export function buildTurtleLayerCurves(v: number, inset = 0): THREE.CatmullRomCurve3[] {
  return buildTurtleLayerContours(v, inset).map((c) => c.curve);
}

/**
 * Exact 2D planform THREE.Shape (in X-Z coordinates, mapped via rotateX(-PI/2))
 * so Turtle's decks and bulkheads fit 100% flush inside the hull with zero overhang.
 */
export function buildTurtleCarapacePlanShape(v: number, inset = 0.2): THREE.Shape {
  const s = getTurtleSection(Math.max(v, VESSEL_SPECS.turtle.vStrutTop ?? 0.56), inset);
  const shape = new THREE.Shape();
  if (s.mode === 'single') {
    // Shape X = world X, Shape Y = -world Z (so rotateX(-PI/2) puts Shape Y at -Z -> use +Z = -shapeY)
    shape.moveTo(s.sternX, s.tipHalfW);
    shape.lineTo(s.sternShoulderX, s.halfW);
    shape.lineTo(s.bowShoulderX, s.halfW);
    shape.lineTo(s.bowX, s.tipHalfW);
    shape.lineTo(s.bowX, -s.tipHalfW);
    shape.lineTo(s.bowShoulderX, -s.halfW);
    shape.lineTo(s.sternShoulderX, -s.halfW);
    shape.lineTo(s.sternX, -s.tipHalfW);
    shape.closePath();
  }
  return shape;
}

// =========================================================================
// 2. MOTHER (17.4m × 7.6m × 5.1m STRUCTURAL BATTERY SWATH CARRIER)
// =========================================================================
export function getMotherSection(v: number, inset = 0) {
  const s = VESSEL_SPECS.mother;
  const y = WORLD_CONSTANTS.bedY + v * s.hullHeightM;
  const vPontoonTop = s.vPontoonTop ?? 0.21;
  const vStrutTop = s.vStrutTop ?? 0.45;
  const pontoonZ = s.pontoonZ ?? 2.88;
  const r = s.beadRadiusM;

  if (v < vPontoonTop) {
    // Smooth, monotonic bulbous torpedo pontoon (NO sharp pinch-in before strut!)
    const t = v / vPontoonTop;
    const bell = Math.sin(t * Math.PI); // 0 -> 1 -> 0
    const baseW = THREE.MathUtils.lerp(0.48, 0.68, smoothstep(t));
    const halfW = Math.max(0.14, baseW + 0.16 * bell - inset * 0.45);
    const noseX = THREE.MathUtils.lerp(7.95, 8.62, 0.35 + 0.65 * Math.sin(Math.min(1, t * 0.85 + 0.15) * Math.PI * 0.5)) - inset * 0.7;
    const tailX = THREE.MathUtils.lerp(-7.85, -8.52, 0.35 + 0.65 * Math.sin(Math.min(1, t * 0.85 + 0.15) * Math.PI * 0.5)) + inset * 0.7;
    return {
      mode: 'twin' as const,
      y,
      centerZ: pontoonZ,
      halfW,
      noseX,
      tailX,
      midFore: 5.5 - inset * 0.4,
      midAft: -5.6 + inset * 0.4,
    };
  } else if (v < vStrutTop) {
    // Smooth wave-piercing twin struts flaring cleanly to meet bridge outer edge
    const t = smoothstep((v - vPontoonTop) / (vStrutTop - vPontoonTop));
    const centerZ = THREE.MathUtils.lerp(pontoonZ, 2.98, t);
    const halfW = Math.max(0.16, THREE.MathUtils.lerp(0.68, 0.764, t) - inset * 0.42);
    const noseX = THREE.MathUtils.lerp(8.25, 8.35, t) - inset * 0.6;
    const tailX = THREE.MathUtils.lerp(-8.15, -7.85, t) + inset * 0.6;
    return {
      mode: 'twin' as const,
      y,
      centerZ,
      halfW,
      noseX,
      tailX,
      midFore: noseX - 2.2,
      midAft: tailX + 1.8,
    };
  } else {
    // Faceted enclosed upper superstructure housing 1x real Daughter-C (5.70×2.16×1.48m)
    const t = (v - vStrutTop) / (1 - vStrutTop);
    const baseHalfW = s.hullBeamM * 0.5 - r; // 3.744 (exact match to 2.98 + 0.764!)
    const halfW = Math.max(0.6, THREE.MathUtils.lerp(baseHalfW, 2.40, t) - inset);
    const bowX = THREE.MathUtils.lerp(8.35, 6.05, t) - inset * 1.05;
    const sternX = THREE.MathUtils.lerp(-6.45, -6.28, t) + inset * 0.85;
    const bowShoulderX = THREE.MathUtils.lerp(5.65, 4.45, t) - inset * 0.55;
    const sternShoulderX = THREE.MathUtils.lerp(-6.18, -6.02, t) + inset * 0.5;
    const tipHalfW = Math.max(0.45, THREE.MathUtils.lerp(2.1, 1.55, t) - inset * 0.45);
    const hasSternPortal = v >= 0.49 && v <= 0.92;
    const portalHalfW = MOTHER_LAYOUT.hangarWidthM * 0.5 + 0.06; // 1.66m clear opening for Daughter-C stern launch!
    return {
      mode: 'single' as const,
      y,
      halfW,
      bowX,
      sternX,
      bowShoulderX,
      sternShoulderX,
      tipHalfW,
      hasSternPortal,
      portalHalfW,
    };
  }
}

export function buildMotherLayerContours(v: number, inset = 0): LayerContour[] {
  const s = getMotherSection(v, inset);
  const y = s.y;
  if (s.mode === 'twin') {
    const contours: LayerContour[] = [];
    for (const side of [-1, 1]) {
      const cz = side * s.centerZ;
      contours.push({
        curve: buildCrispFacetedCurve(
          [
            new THREE.Vector3(s.tailX, y, cz),
            new THREE.Vector3(s.midAft, y, cz + s.halfW),
            new THREE.Vector3(s.midFore, y, cz + s.halfW),
            new THREE.Vector3(s.noseX, y, cz),
            new THREE.Vector3(s.midFore, y, cz - s.halfW),
            new THREE.Vector3(s.midAft, y, cz - s.halfW),
          ],
          true,
          0.08
        ),
        closed: true,
      });
    }
    return contours;
  }

  // Open stern portal C-curve for Daughter-C hangar zone (v = 0.52..0.92) so Daughter-C launches without wall clipping!
  if (s.hasSternPortal) {
    const pZ = Math.min(s.halfW - 0.15, s.portalHalfW);
    const jambX = MOTHER_LAYOUT.sternRampX;
    return [
      {
        curve: buildCrispFacetedCurve(
          [
            new THREE.Vector3(jambX, y, pZ),
            new THREE.Vector3(s.sternShoulderX, y, s.halfW),
            new THREE.Vector3(s.bowShoulderX, y, s.halfW),
            new THREE.Vector3(s.bowX, y, s.tipHalfW),
            new THREE.Vector3(s.bowX, y, -s.tipHalfW),
            new THREE.Vector3(s.bowShoulderX, y, -s.halfW),
            new THREE.Vector3(s.sternShoulderX, y, -s.halfW),
            new THREE.Vector3(jambX, y, -pZ),
          ],
          false,
          0.09
        ),
        closed: false,
      },
    ];
  }

  return [
    {
      curve: buildCrispFacetedCurve(
        [
          new THREE.Vector3(s.sternX, y, s.tipHalfW),
          new THREE.Vector3(s.sternShoulderX, y, s.halfW),
          new THREE.Vector3(s.bowShoulderX, y, s.halfW),
          new THREE.Vector3(s.bowX, y, s.tipHalfW),
          new THREE.Vector3(s.bowX, y, -s.tipHalfW),
          new THREE.Vector3(s.bowShoulderX, y, -s.halfW),
          new THREE.Vector3(s.sternShoulderX, y, -s.halfW),
          new THREE.Vector3(s.sternX, y, -s.tipHalfW),
        ],
        true,
        0.09
      ),
      closed: true,
    },
  ];
}

export function buildMotherLayerCurves(v: number, inset = 0): THREE.CatmullRomCurve3[] {
  return buildMotherLayerContours(v, inset).map((c) => c.curve);
}

export function buildMotherPlanShape(v: number, inset = 0.2): THREE.Shape {
  const s = getMotherSection(Math.max(v, VESSEL_SPECS.mother.vStrutTop ?? 0.48), inset);
  const shape = new THREE.Shape();
  if (s.mode === 'single') {
    shape.moveTo(s.sternX, s.tipHalfW);
    shape.lineTo(s.sternShoulderX, s.halfW);
    shape.lineTo(s.bowShoulderX, s.halfW);
    shape.lineTo(s.bowX, s.tipHalfW);
    shape.lineTo(s.bowX, -s.tipHalfW);
    shape.lineTo(s.bowShoulderX, -s.halfW);
    shape.lineTo(s.sternShoulderX, -s.halfW);
    shape.lineTo(s.sternX, -s.tipHalfW);
    shape.closePath();
  }
  return shape;
}

// =========================================================================
// 3. DAUGHTER-U (4.8m × 1.75m × 1.18m AUTONOMOUS V-HULL DRONE)
// =========================================================================
export function getDaughterUGradedGap(v: number): number {
  const s = VESSEL_SPECS.daughter_u;
  const vBilge = s.vBilge ?? 0.34;
  const vSheer = s.vSheer ?? 0.72;
  const gB = s.gapBottom ?? 0.28;
  const gS = s.gapSide ?? 0.22;
  const gT = s.gapTop ?? 0.16;
  if (v <= vBilge) return THREE.MathUtils.lerp(gB, gS, v / vBilge);
  if (v <= vSheer) return gS;
  return THREE.MathUtils.lerp(gS, gT, (v - vSheer) / (1 - vSheer));
}

export function getDaughterUSection(v: number, useInner = false) {
  const s = VESSEL_SPECS.daughter_u;
  const vBilge = s.vBilge ?? 0.34;
  const vSheer = s.vSheer ?? 0.72;
  const halfB = s.hullBeamM * 0.5 - s.beadRadiusM;
  const inset = useInner ? getDaughterUGradedGap(v) : 0;

  let halfW: number;
  if (v <= vBilge) halfW = THREE.MathUtils.lerp(0.28, halfB, v / vBilge);
  else if (v <= vSheer) halfW = THREE.MathUtils.lerp(halfB, halfB * 0.80, (v - vBilge) / (vSheer - vBilge));
  else halfW = THREE.MathUtils.lerp(halfB * 0.80, 0.36, (v - vSheer) / (1 - vSheer));
  halfW = Math.max(0.08, halfW - inset);

  const maxBowX = s.hullLengthM * 0.5 - s.beadRadiusM; // 2.374
  const minSternX = -2.18;

  let bowX: number;
  let sternX: number;
  if (v <= vBilge) {
    const t = v / vBilge;
    bowX = THREE.MathUtils.lerp(2.05, maxBowX, t) - inset * 0.92;
    sternX = THREE.MathUtils.lerp(-1.95, minSternX, t) + inset * 0.92;
  } else if (v <= vSheer) {
    const t = (v - vBilge) / (vSheer - vBilge);
    bowX = THREE.MathUtils.lerp(maxBowX, 1.94, t) - inset * 0.92;
    sternX = THREE.MathUtils.lerp(minSternX, -1.96, t) + inset * 0.92;
  } else {
    const t = (v - vSheer) / (1 - vSheer);
    bowX = THREE.MathUtils.lerp(1.94, 1.46, t) - inset * 0.92;
    sternX = THREE.MathUtils.lerp(-1.96, -1.62, t) + inset * 0.92;
  }
  const bowShoulderX = bowX - 0.70;
  const sternShoulderX = sternX + 0.56;
  const tipHalfW = Math.max(0.05, halfW * 0.30);
  const y = WORLD_CONSTANTS.bedY + v * s.hullHeightM;
  return { y, halfW, bowX, sternX, bowShoulderX, sternShoulderX, tipHalfW };
}

export function buildDaughterULayerCurve(v: number, useInner = false): THREE.CatmullRomCurve3 {
  const p = getDaughterUSection(v, useInner);
  const y = p.y;
  return buildCrispFacetedCurve(
    [
      new THREE.Vector3(p.sternX, y, p.tipHalfW),
      new THREE.Vector3(p.sternShoulderX, y, p.halfW),
      new THREE.Vector3(p.bowShoulderX, y, p.halfW),
      new THREE.Vector3(p.bowX, y, p.tipHalfW),
      new THREE.Vector3(p.bowX, y, -p.tipHalfW),
      new THREE.Vector3(p.bowShoulderX, y, -p.halfW),
      new THREE.Vector3(p.sternShoulderX, y, -p.halfW),
      new THREE.Vector3(p.sternX, y, -p.tipHalfW),
    ],
    true,
    0.045
  );
}

export function buildDaughterUPlanShape(v: number, useInner = false): THREE.Shape {
  const p = getDaughterUSection(v, useInner);
  const shape = new THREE.Shape();
  shape.moveTo(p.sternX, p.tipHalfW);
  shape.lineTo(p.sternShoulderX, p.halfW);
  shape.lineTo(p.bowShoulderX, p.halfW);
  shape.lineTo(p.bowX, p.tipHalfW);
  shape.lineTo(p.bowX, -p.tipHalfW);
  shape.lineTo(p.bowShoulderX, -p.halfW);
  shape.lineTo(p.sternShoulderX, -p.halfW);
  shape.lineTo(p.sternX, -p.tipHalfW);
  shape.closePath();
  return shape;
}

// =========================================================================
// 4. DAUGHTER-C (5.7m × 2.16m × 1.48m MANNED 2–4 CREW CRAFT)
// =========================================================================
export function getDaughterCGradedGap(v: number): number {
  const s = VESSEL_SPECS.daughter_c;
  const vBilge = s.vBilge ?? 0.30;
  const vSheer = s.vSheer ?? 0.74;
  const gB = s.gapBottom ?? 0.34;
  const gS = s.gapSide ?? 0.24;
  const gT = s.gapTop ?? 0.16;
  if (v <= vBilge) return THREE.MathUtils.lerp(gB, gS, v / vBilge);
  if (v <= vSheer) return gS;
  return THREE.MathUtils.lerp(gS, gT, (v - vSheer) / (1 - vSheer));
}

export function getDaughterCSection(v: number, useInner = false) {
  const s = VESSEL_SPECS.daughter_c;
  const vBilge = s.vBilge ?? 0.30;
  const vSheer = s.vSheer ?? 0.74;
  const halfB = s.hullBeamM * 0.5 - s.beadRadiusM;
  const inset = useInner ? getDaughterCGradedGap(v) : 0;

  let halfW: number;
  if (v <= vBilge) halfW = THREE.MathUtils.lerp(0.42, halfB, v / vBilge);
  else if (v <= vSheer) halfW = THREE.MathUtils.lerp(halfB, halfB * 0.86, (v - vBilge) / (vSheer - vBilge));
  else halfW = THREE.MathUtils.lerp(halfB * 0.86, 0.74, (v - vSheer) / (1 - vSheer));
  halfW = Math.max(0.14, halfW - inset);

  const bowStart = 2.55;
  const bowPeak = s.hullLengthM * 0.5 - s.beadRadiusM; // 2.845
  const bowTop = 2.24;

  const bowX =
    v <= vBilge
      ? THREE.MathUtils.lerp(bowStart, bowPeak, v / vBilge) - inset * 1.0
      : THREE.MathUtils.lerp(bowPeak, bowTop, (v - vBilge) / (1 - vBilge)) - inset * 1.0;
  const shoulderBase = 1.44;
  const shoulderX =
    v <= vBilge ? shoulderBase : THREE.MathUtils.lerp(shoulderBase, shoulderBase - 0.14, (v - vBilge) / (1 - vBilge));
  const bowTipHalfW = Math.max(0.08, 0.24 - inset * 0.35);
  const sternBase = -(s.hullLengthM * 0.5 - s.beadRadiusM); // -2.82
  const sternOuterX = sternBase + (v > vBilge ? ((v - vBilge) / (1 - vBilge)) * 0.10 : 0) + inset * 0.55;
  const transomX = -1.94 + inset * 0.55;
  const motorWellHalfW = Math.min(halfW - 0.16, 0.42 + inset * 0.25);

  // Smooth ramp for transom recess depth so vertex topology is 100% consistent across all layers (zero twist/tears!)
  const recessBlend = smoothstep((v - 0.28) / 0.12);
  const activeTransomX = THREE.MathUtils.lerp(sternOuterX, transomX, recessBlend);
  const y = WORLD_CONSTANTS.bedY + v * s.hullHeightM;

  return {
    y,
    halfW,
    bowX,
    shoulderX,
    bowTipHalfW,
    sternOuterX,
    transomX,
    activeTransomX,
    motorWellHalfW,
    recessBlend,
  };
}

export function buildDaughterCLayerCurve(v: number, useInner = false): THREE.CatmullRomCurve3 {
  const p = getDaughterCSection(v, useInner);
  const y = p.y;
  const fX = p.sternOuterX + 0.06 * p.recessBlend;
  // Constant 10-vertex topology across every layer -> watertight lofted ribbons with zero twisting or stern tears!
  const verts = [
    new THREE.Vector3(p.sternOuterX, y, p.halfW),
    new THREE.Vector3(p.shoulderX, y, p.halfW),
    new THREE.Vector3(p.bowX, y, p.bowTipHalfW),
    new THREE.Vector3(p.bowX, y, -p.bowTipHalfW),
    new THREE.Vector3(p.shoulderX, y, -p.halfW),
    new THREE.Vector3(p.sternOuterX, y, -p.halfW),
    new THREE.Vector3(fX, y, -p.motorWellHalfW),
    new THREE.Vector3(p.activeTransomX, y, -p.motorWellHalfW),
    new THREE.Vector3(p.activeTransomX, y, p.motorWellHalfW),
    new THREE.Vector3(fX, y, p.motorWellHalfW),
  ];
  return buildCrispFacetedCurve(verts, true, 0.045);
}

export function buildDaughterCPlanShape(v: number, useInner = false): THREE.Shape {
  const p = getDaughterCSection(v, useInner);
  const shape = new THREE.Shape();
  shape.moveTo(p.sternOuterX, p.halfW);
  shape.lineTo(p.shoulderX, p.halfW);
  shape.lineTo(p.bowX, p.bowTipHalfW);
  shape.lineTo(p.bowX, -p.bowTipHalfW);
  shape.lineTo(p.shoulderX, -p.halfW);
  shape.lineTo(p.sternOuterX, -p.halfW);
  shape.lineTo(p.sternOuterX, -p.motorWellHalfW);
  shape.lineTo(p.activeTransomX, -p.motorWellHalfW);
  shape.lineTo(p.activeTransomX, p.motorWellHalfW);
  shape.lineTo(p.sternOuterX, p.motorWellHalfW);
  shape.closePath();
  return shape;
}

/**
 * Exact local hull half-width Z at longitudinal coordinate x and normalized height v.
 * Guarantees internal rebar, bulkheads, seats, and gunwale padeyes stay strictly within tapered hull bounds.
 */
export function getLocalHullHalfWidthAtX(
  vesselId: 'daughter_u' | 'daughter_c',
  x: number,
  v: number,
  useInner = false
): number {
  if (vesselId === 'daughter_u') {
    const p = getDaughterUSection(v, useInner);
    if (x >= p.bowX || x <= p.sternX) return p.tipHalfW;
    if (x > p.bowShoulderX) {
      const t = (x - p.bowShoulderX) / Math.max(0.01, p.bowX - p.bowShoulderX);
      return THREE.MathUtils.lerp(p.halfW, p.tipHalfW, t);
    }
    if (x < p.sternShoulderX) {
      const t = (p.sternShoulderX - x) / Math.max(0.01, p.sternShoulderX - p.sternX);
      return THREE.MathUtils.lerp(p.halfW, p.tipHalfW, t);
    }
    return p.halfW;
  } else {
    const p = getDaughterCSection(v, useInner);
    if (x >= p.bowX) return p.bowTipHalfW;
    if (x > p.shoulderX) {
      const t = (x - p.shoulderX) / Math.max(0.01, p.bowX - p.shoulderX);
      return THREE.MathUtils.lerp(p.halfW, p.bowTipHalfW, t);
    }
    return p.halfW;
  }
}
