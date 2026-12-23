import * as THREE from 'three';

export interface TurbopumpBuildConfig {
  diameterM: number;
  lengthM: number;
  clip: THREE.Plane;
  finCount?: number;
  includeJetPlume?: boolean;
  includeUpperHeatExchanger?: boolean;
  detailLevel?: 'full' | 'compact';
}

export interface TurbopumpBuildOutput {
  group: THREE.Group;
  impeller: THREE.Group;
  jetPlume: THREE.Group;
}

/**
 * Builds a water-cooled axial-centrifugal microturbine turbopump assembly centered at (0, 0, 0)
 * oriented along the X axis (+X = forward bellmouth intake, -X = aft vectored discharge nozzle).
 */
export function createScaledTurbopumpAssembly(cfg: TurbopumpBuildConfig): TurbopumpBuildOutput {
  const {
    diameterM,
    lengthM,
    clip,
    finCount = 7,
    includeJetPlume = true,
    includeUpperHeatExchanger = false,
    detailLevel = 'full',
  } = cfg;

  const group = new THREE.Group();
  const outerR = diameterM * 0.5;
  const boreR = outerR * 0.72;
  const halfL = lengthM * 0.5;

  const titaniumMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.34,
    metalness: 0.84,
    clippingPlanes: [clip],
    side: THREE.DoubleSide,
  });
  const coolingJacketMat = new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    emissive: 0x0c4a6e,
    emissiveIntensity: 0.25,
    roughness: 0.26,
    metalness: 0.72,
    clippingPlanes: [clip],
  });
  const bronzeRotorMat = new THREE.MeshStandardMaterial({
    color: 0xd4a359,
    roughness: 0.22,
    metalness: 0.9,
    clippingPlanes: [clip],
  });
  const brassFlangeMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.32,
    metalness: 0.76,
    clippingPlanes: [clip],
  });
  const statorMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.4,
    metalness: 0.78,
    clippingPlanes: [clip],
  });
  const jetMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
    clippingPlanes: [clip],
  });

  const radialSegs = detailLevel === 'full' ? 24 : 16;

  // 1. Machined Titanium Volute Shroud + Bellmouth Intake (closed annular wall Lathe profile)
  const lathePts = [
    new THREE.Vector2(boreR * 0.86, -halfL),
    new THREE.Vector2(boreR * 0.96, -halfL * 0.45),
    new THREE.Vector2(boreR * 1.0, 0),
    new THREE.Vector2(boreR * 1.03, halfL * 0.62),
    new THREE.Vector2(outerR * 1.06, halfL),
    new THREE.Vector2(outerR * 1.12, halfL * 0.96),
    new THREE.Vector2(outerR * 1.0, halfL * 0.65),
    new THREE.Vector2(outerR * 1.0, -halfL * 0.38),
    new THREE.Vector2(outerR * 0.9, -halfL * 0.88),
    new THREE.Vector2(outerR * 0.78, -halfL),
    new THREE.Vector2(boreR * 0.86, -halfL),
  ];
  const voluteGeo = new THREE.LatheGeometry(lathePts, radialSegs);
  const voluteMesh = new THREE.Mesh(voluteGeo, titaniumMat);
  voluteMesh.rotation.z = -Math.PI / 2;
  voluteMesh.castShadow = true;
  group.add(voluteMesh);

  // 2. Water-Cooling Jacket Sleeve & Circumferential Heat-Rejection Fin Ribs
  const jacketLen = lengthM * 0.5;
  const jacketSleeve = new THREE.Mesh(
    new THREE.CylinderGeometry(outerR * 1.015, outerR * 1.015, jacketLen, radialSegs, 1, true),
    coolingJacketMat
  );
  jacketSleeve.rotation.z = Math.PI / 2;
  jacketSleeve.position.set(lengthM * 0.04, 0, 0);
  group.add(jacketSleeve);

  const finSpacing = (jacketLen * 0.84) / Math.max(1, finCount - 1);
  const finTubeR = Math.max(0.008, outerR * 0.055);
  for (let f = 0; f < finCount; f++) {
    const fx = lengthM * 0.04 - jacketLen * 0.42 + f * finSpacing;
    const fin = new THREE.Mesh(
      new THREE.TorusGeometry(outerR * 1.035, finTubeR, 8, radialSegs),
      f === 0 || f === finCount - 1 ? brassFlangeMat : coolingJacketMat
    );
    fin.rotation.y = Math.PI / 2;
    fin.position.set(fx, 0, 0);
    group.add(fin);
  }

  if (detailLevel === 'full') {
    for (const side of [-1, 1]) {
      const pZ = side * outerR * 0.92;
      const bypassCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(halfL * 0.76, outerR * 0.35, pZ * 0.9),
        new THREE.Vector3(halfL * 0.46, outerR * 0.46, pZ * 1.24),
        new THREE.Vector3(-halfL * 0.25, outerR * 0.42, pZ * 1.2),
        new THREE.Vector3(-halfL * 0.46, outerR * 0.22, pZ * 0.92),
      ]);
      const bypassTube = new THREE.Mesh(
        new THREE.TubeGeometry(bypassCurve, 14, Math.max(0.01, outerR * 0.065), 8, false),
        coolingJacketMat
      );
      group.add(bypassTube);
    }

    const intakeCollar = new THREE.Mesh(
      new THREE.TorusGeometry(outerR * 1.05, Math.max(0.012, outerR * 0.075), 8, radialSegs),
      brassFlangeMat
    );
    intakeCollar.rotation.y = Math.PI / 2;
    intakeCollar.position.set(halfL * 0.85, 0, 0);
    group.add(intakeCollar);
  }

  // 3. Optional Upper Dual-Stage Microturbine Heat Exchanger Cowl (for Daughter-C Transom Unit)
  if (includeUpperHeatExchanger) {
    const hxY = outerR * 2.25;
    const riserStrut = new THREE.Mesh(
      new THREE.BoxGeometry(lengthM * 0.46, hxY, outerR * 0.44),
      titaniumMat
    );
    riserStrut.position.set(halfL * 0.16, hxY * 0.5, 0);
    group.add(riserStrut);

    const upperTurbineCore = new THREE.Mesh(
      new THREE.CylinderGeometry(outerR * 0.74, outerR * 0.82, lengthM * 0.92, 16),
      titaniumMat
    );
    upperTurbineCore.rotation.z = Math.PI / 2;
    upperTurbineCore.position.set(halfL * 0.18, hxY + outerR * 0.4, 0);
    group.add(upperTurbineCore);

    const hxJacket = new THREE.Mesh(
      new THREE.CylinderGeometry(outerR * 0.86, outerR * 0.86, lengthM * 0.56, 16),
      coolingJacketMat
    );
    hxJacket.rotation.z = Math.PI / 2;
    hxJacket.position.set(halfL * 0.12, hxY + outerR * 0.4, 0);
    group.add(hxJacket);

    for (let i = 0; i < 4; i++) {
      const rib = new THREE.Mesh(
        new THREE.TorusGeometry(outerR * 0.88, Math.max(0.01, outerR * 0.05), 8, 18),
        brassFlangeMat
      );
      rib.rotation.y = Math.PI / 2;
      rib.position.set(halfL * (0.36 - i * 0.18), hxY + outerR * 0.4, 0);
      group.add(rib);
    }

    const cavPlate = new THREE.Mesh(
      new THREE.BoxGeometry(lengthM * 0.74, Math.max(0.024, outerR * 0.16), outerR * 1.9),
      brassFlangeMat
    );
    cavPlate.position.set(0, outerR * 1.12, 0);
    group.add(cavPlate);
  }

  // 4. Fixed Stator Diffuser Vanes & Center Tailcone Pod
  const statorPodR = boreR * 0.3;
  const statorPod = new THREE.Mesh(
    new THREE.CylinderGeometry(statorPodR, statorPodR * 0.42, lengthM * 0.34, 14),
    statorMat
  );
  statorPod.rotation.z = -Math.PI / 2;
  statorPod.position.set(-halfL * 0.42, 0, 0);
  group.add(statorPod);

  const statorTailCone = new THREE.Mesh(
    new THREE.ConeGeometry(statorPodR * 0.58, lengthM * 0.24, 14),
    bronzeRotorMat
  );
  statorTailCone.rotation.z = Math.PI / 2;
  statorTailCone.position.set(-halfL * 0.82, 0, 0);
  group.add(statorTailCone);

  const statorVaneCount = detailLevel === 'full' ? 6 : 4;
  const vaneSpan = boreR * 0.94 - statorPodR * 0.75;
  for (let v = 0; v < statorVaneCount; v++) {
    const angle = (v / statorVaneCount) * Math.PI * 2;
    const vane = new THREE.Mesh(
      new THREE.BoxGeometry(lengthM * 0.22, vaneSpan, Math.max(0.012, outerR * 0.06)),
      statorMat
    );
    const rMid = statorPodR * 0.75 + vaneSpan * 0.5;
    vane.position.set(-halfL * 0.36, Math.cos(angle) * rMid, Math.sin(angle) * rMid);
    vane.rotation.x = angle;
    group.add(vane);
  }

  // 5. Spinning 5-Blade Helical Mixed-Flow Impeller Rotor Group (rotates around X axis)
  const impeller = new THREE.Group();
  impeller.position.set(halfL * 0.1, 0, 0);
  group.add(impeller);

  const hubR = boreR * 0.32;
  const driveShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(hubR * 0.56, hubR * 0.68, lengthM * 0.54, 14),
    statorMat
  );
  driveShaft.rotation.z = Math.PI / 2;
  driveShaft.position.set(halfL * 0.08, 0, 0);
  impeller.add(driveShaft);

  const rotorHub = new THREE.Mesh(
    new THREE.CylinderGeometry(hubR * 0.78, hubR * 1.05, lengthM * 0.26, 16),
    bronzeRotorMat
  );
  rotorHub.rotation.z = -Math.PI / 2;
  impeller.add(rotorHub);

  const noseSpinner = new THREE.Mesh(
    new THREE.ConeGeometry(hubR * 0.82, lengthM * 0.2, 16),
    bronzeRotorMat
  );
  noseSpinner.rotation.z = -Math.PI / 2;
  noseSpinner.position.set(halfL * 0.24, 0, 0);
  impeller.add(noseSpinner);

  const bladeLenY = boreR * 0.94 - hubR * 0.7;
  const bladeChord = lengthM * 0.24;
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(-bladeChord * 0.42, 0);
  bladeShape.lineTo(bladeChord * 0.48, 0);
  bladeShape.lineTo(bladeChord * 0.24, bladeLenY);
  bladeShape.lineTo(-bladeChord * 0.48, bladeLenY * 0.92);
  bladeShape.closePath();

  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
    depth: Math.max(0.01, outerR * 0.055),
    bevelEnabled: true,
    bevelThickness: Math.max(0.003, outerR * 0.015),
    bevelSize: Math.max(0.003, outerR * 0.015),
    bevelSegments: 2,
  });
  bladeGeo.translate(0, 0, -Math.max(0.005, outerR * 0.0275));

  const bladeCount = 5;
  for (let b = 0; b < bladeCount; b++) {
    const spoke = new THREE.Group();
    spoke.rotation.x = (b / bladeCount) * Math.PI * 2;
    const blade = new THREE.Mesh(bladeGeo, bronzeRotorMat);
    blade.position.set(0, hubR * 0.65, 0);
    blade.rotation.y = 0.56;
    spoke.add(blade);
    impeller.add(spoke);
  }

  // 6. Discharge Flow Wake Rings (visible & pulsing aft along -X when pumpThrottle > 0)
  const jetPlume = new THREE.Group();
  jetPlume.visible = false;
  if (includeJetPlume) {
    for (let r = 0; r < 3; r++) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(boreR * (0.76 - r * 0.1), Math.max(0.01, outerR * 0.06), 8, 18),
        jetMat
      );
      ring.rotation.y = Math.PI / 2;
      ring.position.set(-halfL - (r + 0.5) * lengthM * 0.28, 0, 0);
      ring.userData.baseX = ring.position.x;
      ring.userData.phaseIdx = r;
      jetPlume.add(ring);
    }
  }
  group.add(jetPlume);

  return { group, impeller, jetPlume };
}

export interface RimDrivePodBuildConfig {
  podSize?: '75' | '50';
  diameterM?: number;
  lengthM?: number;
  clip: THREE.Plane;
  includeJetPlume?: boolean;
  detailLevel?: 'full' | 'compact';
}

/**
 * Builds a real v2 COTS Rim Drive Technology POD 75.0 (Ø470×315mm) or POD 50.0 (Ø341×240mm)
 * shaftless rim-driven cartridge thruster centered at (0, 0, 0) along the X axis
 * (+X = forward hydrodynamic inlet, -X = aft jet exit, +Y = seawater cooling manifold & IP68 HV gland,
 *  ±Z = twin sacrificial zinc anodes).
 * Returns `{ group, impeller, jetPlume }` so `pumpThrottle` spins the 5-blade hubless skew rotor live!
 */
export function createRimDrivePodAssembly(cfg: RimDrivePodBuildConfig): TurbopumpBuildOutput {
  const podSize = cfg.podSize ?? '75';
  const is75 = podSize === '75';
  const diameterM = cfg.diameterM ?? (is75 ? 0.47 : 0.341);
  const lengthM = cfg.lengthM ?? (is75 ? 0.315 : 0.24);
  const { clip, includeJetPlume = true, detailLevel = 'full' } = cfg;

  const group = new THREE.Group();
  const outerR = diameterM * 0.5;
  const rThroat = diameterM * 0.382;
  const rInlet = diameterM * 0.435;
  const rExit = diameterM * 0.398;
  const halfL = lengthM * 0.5;

  const flangePcd = is75 ? diameterM * (520 / 470) : diameterM * (385 / 341);
  const flangeOuterR = flangePcd * 0.5 + diameterM * 0.062;
  const flangeT = diameterM * 0.062;
  const flangeX = halfL * 0.30;

  const shroudTitaniumMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.32,
    metalness: 0.82,
    clippingPlanes: [clip],
    side: THREE.DoubleSide,
  });
  const rimBlueStatorMat = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    emissive: 0x0369a1,
    emissiveIntensity: 0.42,
    roughness: 0.22,
    metalness: 0.55,
    clippingPlanes: [clip],
    side: THREE.DoubleSide,
  });
  const copperWindingMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.28,
    metalness: 0.86,
    clippingPlanes: [clip],
  });
  const rotorAlloyMat = new THREE.MeshStandardMaterial({
    color: 0xd4a359,
    roughness: 0.22,
    metalness: 0.9,
    clippingPlanes: [clip],
    side: THREE.DoubleSide,
  });
  const flangeSteelMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.28,
    metalness: 0.88,
    clippingPlanes: [clip],
  });
  const boltDarkMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.36,
    metalness: 0.85,
    clippingPlanes: [clip],
  });
  const elastomerMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.88,
    metalness: 0.08,
    clippingPlanes: [clip],
  });
  const zincAnodeMat = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    roughness: 0.48,
    metalness: 0.65,
    clippingPlanes: [clip],
  });
  const jetMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.46,
    depthWrite: false,
    clippingPlanes: [clip],
  });

  // 1. 48-Segment Hydrodynamic Kort Nozzle Shroud (Closed NACA Airfoil Annular Wall via LatheGeometry)
  const shroudSegs = 48;
  const kortPts = [
    new THREE.Vector2(rExit, -halfL),
    new THREE.Vector2(rExit + outerR * 0.032, -halfL),
    new THREE.Vector2(outerR * 0.955, -halfL * 0.74),
    new THREE.Vector2(outerR * 1.0, -halfL * 0.38),
    new THREE.Vector2(outerR * 1.0, halfL * 0.40),
    new THREE.Vector2(outerR * 0.972, halfL * 0.78),
    new THREE.Vector2(rInlet + outerR * 0.055, halfL * 0.96),
    new THREE.Vector2(rInlet + outerR * 0.022, halfL),
    new THREE.Vector2(rInlet, halfL * 0.97),
    new THREE.Vector2(rThroat + outerR * 0.055, halfL * 0.68),
    new THREE.Vector2(rThroat, halfL * 0.32),
    new THREE.Vector2(rThroat, -halfL * 0.30),
    new THREE.Vector2(rExit, -halfL),
  ];
  const kortGeo = new THREE.LatheGeometry(kortPts, shroudSegs);
  const kortMesh = new THREE.Mesh(kortGeo, shroudTitaniumMat);
  kortMesh.rotation.z = -Math.PI / 2;
  kortMesh.castShadow = true;
  group.add(kortMesh);

  // 2. Recessed Epoxy-Potted Stator Ring (High-Contrast Rim Blue + Embedded Copper Stator Band)
  const statorLen = lengthM * 0.38;
  const statorOuterBand = new THREE.Mesh(
    new THREE.CylinderGeometry(outerR * 1.012, outerR * 1.012, statorLen, shroudSegs, 1, true),
    rimBlueStatorMat
  );
  statorOuterBand.rotation.z = Math.PI / 2;
  statorOuterBand.position.set(-lengthM * 0.02, 0, 0);
  group.add(statorOuterBand);

  const statorInnerLiner = new THREE.Mesh(
    new THREE.CylinderGeometry(rThroat * 0.992, rThroat * 0.992, statorLen * 0.92, shroudSegs, 1, true),
    rimBlueStatorMat
  );
  statorInnerLiner.rotation.z = Math.PI / 2;
  statorInnerLiner.position.set(-lengthM * 0.02, 0, 0);
  group.add(statorInnerLiner);

  if (detailLevel === 'full') {
    for (const sx of [-statorLen * 0.48, statorLen * 0.48]) {
      const trimRing = new THREE.Mesh(
        new THREE.TorusGeometry(outerR * 1.01, Math.max(0.004, outerR * 0.024), 8, 36),
        copperWindingMat
      );
      trimRing.rotation.y = Math.PI / 2;
      trimRing.position.set(-lengthM * 0.02 + sx, 0, 0);
      group.add(trimRing);
    }
  }

  // 3. 5-Blade Hubless Skewed Propeller + Permanent-Magnet Rotor Ring (spins live around X!)
  const impeller = new THREE.Group();
  impeller.position.set(-lengthM * 0.02, 0, 0);
  group.add(impeller);

  const rRotorOut = rThroat * 0.975;
  const rRotorIn = rThroat * 0.875;
  const rotorLen = lengthM * 0.25;
  const rotorRingPts = [
    new THREE.Vector2(rRotorIn, -rotorLen * 0.5),
    new THREE.Vector2(rRotorOut, -rotorLen * 0.5),
    new THREE.Vector2(rRotorOut, rotorLen * 0.5),
    new THREE.Vector2(rRotorIn, rotorLen * 0.5),
    new THREE.Vector2(rRotorIn, -rotorLen * 0.5),
  ];
  const rotorRingGeo = new THREE.LatheGeometry(rotorRingPts, detailLevel === 'full' ? 36 : 24);
  const rotorRingMesh = new THREE.Mesh(rotorRingGeo, rotorAlloyMat);
  rotorRingMesh.rotation.z = -Math.PI / 2;
  impeller.add(rotorRingMesh);

  // 5 inward-sweeping skewed hydrofoil blades leaving an unmistakable open central eye (hubless!)
  const rEye = diameterM * 0.095;
  const bladeSpan = rRotorIn + (rRotorOut - rRotorIn) * 0.25 - rEye;
  const bladeChord = lengthM * 0.24;
  const bladeThick = Math.max(0.004, outerR * 0.042);

  const skewShape = new THREE.Shape();
  skewShape.moveTo(-bladeChord * 0.46, 0);
  skewShape.lineTo(bladeChord * 0.44, 0);
  skewShape.quadraticCurveTo(bladeChord * 0.52, bladeSpan * 0.52, bladeChord * 0.14, bladeSpan);
  skewShape.quadraticCurveTo(-bladeChord * 0.12, bladeSpan * 1.02, -bladeChord * 0.34, bladeSpan * 0.88);
  skewShape.quadraticCurveTo(-bladeChord * 0.58, bladeSpan * 0.44, -bladeChord * 0.46, 0);
  skewShape.closePath();

  const skewBladeGeo = new THREE.ExtrudeGeometry(skewShape, {
    depth: bladeThick,
    bevelEnabled: detailLevel === 'full',
    bevelThickness: Math.max(0.0015, bladeThick * 0.22),
    bevelSize: Math.max(0.0015, bladeThick * 0.22),
    bevelSegments: 2,
  });
  skewBladeGeo.translate(0, 0, -bladeThick * 0.5);

  const bladeCount = 5;
  for (let b = 0; b < bladeCount; b++) {
    const spoke = new THREE.Group();
    spoke.rotation.x = (b / bladeCount) * Math.PI * 2;
    const blade = new THREE.Mesh(skewBladeGeo, rotorAlloyMat);
    // Project INWARD from rotor ring toward open central eye with realistic pitch + acoustic skew
    blade.position.set(0, rRotorIn + (rRotorOut - rRotorIn) * 0.18, 0);
    blade.rotation.z = Math.PI;
    blade.rotation.y = 0.62;
    blade.rotation.x = 0.26;
    spoke.add(blade);
    impeller.add(spoke);
  }

  // 4. 4-Bolt Cartridge Saddle Flange + M20/SHCS Cap Bolts + Elastomer O-Ring Collar
  const flangePts = [
    new THREE.Vector2(outerR * 0.96, -flangeT * 0.5),
    new THREE.Vector2(flangeOuterR, -flangeT * 0.5),
    new THREE.Vector2(flangeOuterR, flangeT * 0.5),
    new THREE.Vector2(outerR * 0.96, flangeT * 0.5),
    new THREE.Vector2(outerR * 0.96, -flangeT * 0.5),
  ];
  const flangeMesh = new THREE.Mesh(
    new THREE.LatheGeometry(flangePts, detailLevel === 'full' ? 36 : 24),
    flangeSteelMat
  );
  flangeMesh.rotation.z = -Math.PI / 2;
  flangeMesh.position.set(flangeX, 0, 0);
  group.add(flangeMesh);

  // Forward-face Viton O-ring pressure seal collar
  const oringR = outerR + diameterM * 0.018;
  const oringTubeR = Math.max(0.0035, diameterM * 0.011);
  const oringMesh = new THREE.Mesh(
    new THREE.TorusGeometry(oringR, oringTubeR, 8, detailLevel === 'full' ? 36 : 24),
    elastomerMat
  );
  oringMesh.rotation.y = Math.PI / 2;
  oringMesh.position.set(flangeX + flangeT * 0.52, 0, 0);
  group.add(oringMesh);

  // 4x M20 / SHCS Socket Head Cap Bolts at 45°/135°/225°/315° on cartridge saddle flange
  const boltHeadR = Math.max(0.007, diameterM * 0.034);
  const boltHeadH = Math.max(0.007, diameterM * 0.038);
  const boltShankR = boltHeadR * 0.64;
  const boltShankL = flangeT * 1.45;
  for (let i = 0; i < 4; i++) {
    const ang = Math.PI * 0.25 + (i * Math.PI) / 2;
    const by = Math.sin(ang) * (flangePcd * 0.5);
    const bz = Math.cos(ang) * (flangePcd * 0.5);

    const boss = new THREE.Mesh(
      new THREE.CylinderGeometry(boltHeadR * 1.45, boltHeadR * 1.55, flangeT * 1.06, 12),
      flangeSteelMat
    );
    boss.rotation.z = Math.PI / 2;
    boss.position.set(flangeX, by, bz);
    group.add(boss);

    const head = new THREE.Mesh(new THREE.CylinderGeometry(boltHeadR, boltHeadR, boltHeadH, 12), flangeSteelMat);
    head.rotation.z = Math.PI / 2;
    head.position.set(flangeX + flangeT * 0.5 + boltHeadH * 0.5, by, bz);
    group.add(head);

    if (detailLevel === 'full') {
      const hexRecess = new THREE.Mesh(
        new THREE.CylinderGeometry(boltHeadR * 0.54, boltHeadR * 0.54, boltHeadH * 0.22, 6),
        boltDarkMat
      );
      hexRecess.rotation.z = Math.PI / 2;
      hexRecess.position.set(flangeX + flangeT * 0.5 + boltHeadH * 0.94, by, bz);
      group.add(hexRecess);

      const shank = new THREE.Mesh(
        new THREE.CylinderGeometry(boltShankR, boltShankR, boltShankL, 10),
        boltDarkMat
      );
      shank.rotation.z = Math.PI / 2;
      shank.position.set(flangeX - flangeT * 0.25, by, bz);
      group.add(shank);
    }
  }

  // 5. Twin Sacrificial Zinc Anodes (Port & Starboard ±Z exterior cheeks)
  const anodeL = lengthM * 0.44;
  const anodeH = diameterM * 0.082;
  const anodeT = diameterM * 0.042;
  for (const side of [-1, 1]) {
    const anode = new THREE.Mesh(new THREE.BoxGeometry(anodeL, anodeH, anodeT), zincAnodeMat);
    anode.position.set(-lengthM * 0.06, 0, side * (outerR + anodeT * 0.36));
    group.add(anode);
    if (detailLevel === 'full') {
      for (const ax of [-anodeL * 0.28, anodeL * 0.28]) {
        const pin = new THREE.Mesh(
          new THREE.CylinderGeometry(anodeH * 0.16, anodeH * 0.16, anodeT * 1.12, 8),
          boltDarkMat
        );
        pin.rotation.x = Math.PI / 2;
        pin.position.set(-lengthM * 0.06 + ax, 0, side * (outerR + anodeT * 0.36));
        group.add(pin);
      }
    }
  }

  // 6. Seawater Cooling Manifold (+Y top of shroud) & Ribbed IP68 HV Power/Cooling Gland Boot
  const maniL = lengthM * 0.34;
  const maniH = diameterM * 0.098;
  const maniW = diameterM * 0.162;
  const coolingManifold = new THREE.Mesh(new THREE.BoxGeometry(maniL, maniH, maniW), flangeSteelMat);
  coolingManifold.position.set(-lengthM * 0.08, outerR - maniH * 0.12, 0);
  group.add(coolingManifold);

  if (detailLevel === 'full') {
    for (const side of [-1, 1]) {
      const barb = new THREE.Mesh(
        new THREE.CylinderGeometry(maniH * 0.24, maniH * 0.24, maniL + diameterM * 0.055, 10),
        rimBlueStatorMat
      );
      barb.rotation.z = Math.PI / 2;
      barb.position.set(-lengthM * 0.08, outerR + maniH * 0.2, side * (maniW * 0.32));
      group.add(barb);
    }
  }

  const glandR = diameterM * 0.042;
  const glandLen = diameterM * 0.125;
  const glandY = outerR + maniH * 0.14;
  const glandBaseX = flangeX + flangeT * 0.5;
  const glandBoot = new THREE.Mesh(
    new THREE.CylinderGeometry(glandR * 0.84, glandR * 1.15, glandLen, 14),
    elastomerMat
  );
  glandBoot.rotation.z = -Math.PI / 2;
  glandBoot.position.set(glandBaseX + glandLen * 0.5, glandY, 0);
  group.add(glandBoot);

  if (detailLevel === 'full') {
    for (let rib = 0; rib < 3; rib++) {
      const collar = new THREE.Mesh(
        new THREE.TorusGeometry(glandR * (1.06 - rib * 0.06), glandR * 0.16, 6, 14),
        elastomerMat
      );
      collar.rotation.y = Math.PI / 2;
      collar.position.set(glandBaseX + glandLen * (0.24 + rib * 0.24), glandY, 0);
      group.add(collar);
    }
    const hvStub = new THREE.Mesh(
      new THREE.CylinderGeometry(glandR * 0.54, glandR * 0.54, glandLen * 0.65, 10),
      copperWindingMat
    );
    hvStub.rotation.z = -Math.PI / 2;
    hvStub.position.set(glandBaseX + glandLen + glandLen * 0.3, glandY, 0);
    group.add(hvStub);
  }

  // 7. Discharge Flow Wake Rings (animated along -X when pumpThrottle > 0)
  const jetPlume = new THREE.Group();
  jetPlume.visible = false;
  if (includeJetPlume) {
    for (let r = 0; r < 3; r++) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(rThroat * (0.78 - r * 0.11), Math.max(0.008, outerR * 0.055), 8, 18),
        jetMat
      );
      ring.rotation.y = Math.PI / 2;
      ring.position.set(-halfL - (r + 0.5) * lengthM * 0.32, 0, 0);
      ring.userData.baseX = ring.position.x;
      ring.userData.phaseIdx = r;
      jetPlume.add(ring);
    }
  }
  group.add(jetPlume);

  return { group, impeller, jetPlume };
}

/**
 * Builds an internal 3-zone ballast dewatering & cooling distribution manifold
 * connected to the stern turbopump intake tap.
 */
export function createBallastManifoldAssembly(opts: {
  widthM: number;
  pipeRadiusM: number;
  pumpFeedPoints: THREE.Vector3[];
  origin: THREE.Vector3;
  clip: THREE.Plane;
}): THREE.Group {
  const { widthM, pipeRadiusM, pumpFeedPoints, origin, clip } = opts;
  const grp = new THREE.Group();

  const headerMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.38,
    metalness: 0.8,
    clippingPlanes: [clip],
  });
  const z1Mat = new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    roughness: 0.3,
    metalness: 0.65,
    clippingPlanes: [clip],
  });
  const z2Mat = new THREE.MeshStandardMaterial({
    color: 0x06b6d4,
    roughness: 0.3,
    metalness: 0.65,
    clippingPlanes: [clip],
  });
  const z3Mat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    roughness: 0.3,
    metalness: 0.65,
    clippingPlanes: [clip],
  });
  const valveMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.32,
    metalness: 0.72,
    clippingPlanes: [clip],
  });

  const collector = new THREE.Mesh(
    new THREE.BoxGeometry(pipeRadiusM * 4.5, pipeRadiusM * 3.4, widthM),
    headerMat
  );
  collector.position.copy(origin);
  grp.add(collector);

  const zoneMats = [z1Mat, z2Mat, z3Mat];
  for (let z = 0; z < 3; z++) {
    const vz = origin.z + (z - 1) * (widthM * 0.3);
    const valveBody = new THREE.Mesh(
      new THREE.CylinderGeometry(pipeRadiusM * 1.45, pipeRadiusM * 1.45, pipeRadiusM * 4.2, 12),
      zoneMats[z]
    );
    valveBody.position.set(origin.x, origin.y + pipeRadiusM * 2.2, vz);
    grp.add(valveBody);

    const bonnet = new THREE.Mesh(
      new THREE.CylinderGeometry(pipeRadiusM * 1.0, pipeRadiusM * 1.0, pipeRadiusM * 1.8, 10),
      valveMat
    );
    bonnet.position.set(origin.x, origin.y + pipeRadiusM * 4.5, vz);
    grp.add(bonnet);
  }

  for (const targetPt of pumpFeedPoints) {
    const zSign = Math.sign(targetPt.z);
    const startPt = new THREE.Vector3(origin.x - pipeRadiusM * 1.8, origin.y, origin.z + zSign * widthM * 0.34);
    const mid1 = new THREE.Vector3(
      THREE.MathUtils.lerp(startPt.x, targetPt.x, 0.4),
      THREE.MathUtils.lerp(startPt.y, targetPt.y, 0.35),
      THREE.MathUtils.lerp(startPt.z, targetPt.z, 0.65)
    );
    const mid2 = new THREE.Vector3(
      THREE.MathUtils.lerp(startPt.x, targetPt.x, 0.8),
      targetPt.y,
      targetPt.z
    );
    const pipeGeo = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([startPt, mid1, mid2, targetPt]),
      14,
      pipeRadiusM,
      8,
      false
    );
    grp.add(new THREE.Mesh(pipeGeo, z2Mat));
  }

  return grp;
}
