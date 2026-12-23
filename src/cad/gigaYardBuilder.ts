import * as THREE from 'three';
import { GIGAYARD_LAYOUT } from './manufacturingCatalog';
import { WORLD_CONSTANTS } from './specs';
import {
  createContainerCorrugatedTexture,
  createDimensionLabelSprite,
  createHazardStripeTexture,
} from './textures';
import {
  buildMotherAssembly,
  buildTurtleAssembly,
  createPlanDeckSlab,
  type SharedCadMaterials,
} from './vesselBuilders';

export interface GigaYardBuildResult {
  root: THREE.Group;
  dimensionGroup: THREE.Group;
  lockWater: THREE.Mesh;
  lockWaterMaxH: number;
  lockFloorY: number;
  lockGate: THREE.Group;
  testTurtleWrap: THREE.Group;
  testTurtleBasePos: THREE.Vector3;
  leakRing: THREE.Group;
  craneTrolley: THREE.Group;
  craneModule: THREE.Group;
  brickConveyorItems: THREE.Mesh[];
  pumpImpellers: THREE.Object3D[];
}

/**
 * Builds the v2 4-Station Coastal "Giga-Yard" (290m × 110m):
 *   1. Cast & Print Tent (tilt-up 2.8m ring molds + COBOD BOD3 nose cell + LC³ silos + ec³ brick press)
 *   2. ≤65 °C DEF-Safe Steam-Cure Tunnel (12–16 hr overnight cure)
 *   3. Segmental Assembly & ISO Cartridge Drop Bay (Goliath crane + Turtle + staged COTS modules)
 *   4. Stepped Open-Top Flood Test Lock Pit (displacement blocks + 6× Xylem Flygt PL 7101 + launch gate)
 *   + Off-line Side Rework Pad (hydro-scarify / 3DCP patch spur — never blocks main takt line!)
 */
export function buildGigaYard(
  scene: THREE.Scene,
  mats: SharedCadMaterials,
  anisotropy = 4
): GigaYardBuildResult {
  const root = new THREE.Group();
  root.visible = false;
  scene.add(root);

  const g = GIGAYARD_LAYOUT;
  const dimensionGroup = new THREE.Group();
  root.add(dimensionGroup);

  const yardConcreteMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.88, metalness: 0.08 });
  const quayWallMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.84, metalness: 0.1 });
  const darkSteelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.72 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.3, metalness: 0.88 });
  const yellowCraneMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.36, metalness: 0.38 });
  const amberMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.34, metalness: 0.55 });
  const orangeMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.38, metalness: 0.4 });
  const flygtBlueMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.36, metalness: 0.55 });
  const cumminsRedMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.42, metalness: 0.45 });
  const lfpWhiteMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.52, metalness: 0.22 });
  const concreteRingMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.82, metalness: 0.06 });
  const brickMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65, metalness: 0.22 });
  const cyanGlowMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.7,
  });
  const amberGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xd97706,
    emissiveIntensity: 0.8,
  });
  const emeraldGlowMat = new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.85 });
  const tentFabricMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.72,
    metalness: 0.05,
    transparent: true,
    opacity: 0.52,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const steamWallMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.55,
    metalness: 0.45,
    transparent: true,
    opacity: 0.58,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  // -------------------------------------------------------------------------
  // 0. Coastal Concrete Quay Slab, Recessed Stepped Test Lock & Open Harbor
  // -------------------------------------------------------------------------
  const lockMinX = g.station4TestLockX - g.lockLengthM * 0.5; // +74
  const lockMaxX = g.station4TestLockX + g.lockLengthM * 0.5; // +130
  const lockHalfZ = g.lockWidthM * 0.5; // 13.4
  const lockFloorY = -g.lockDepthM; // -11.5m
  const harborWaterY = -1.2;

  const quayShape = new THREE.Shape();
  quayShape.moveTo(-162, -62);
  quayShape.lineTo(lockMaxX + 2, -62);
  quayShape.lineTo(lockMaxX + 2, -lockHalfZ);
  quayShape.lineTo(lockMinX, -lockHalfZ);
  quayShape.lineTo(lockMinX, lockHalfZ);
  quayShape.lineTo(lockMaxX + 2, lockHalfZ);
  quayShape.lineTo(lockMaxX + 2, 62);
  quayShape.lineTo(-162, 62);
  quayShape.closePath();

  const quaySlab = createPlanDeckSlab(quayShape, 13.5, 0, yardConcreteMat);
  root.add(quaySlab);

  // Recessed Test Lock Floor Slab (Y = -11.5m) + Contoured Displacement Blocks (4,200 m³ savings!)
  const lockFloor = new THREE.Mesh(
    new THREE.BoxGeometry(g.lockLengthM + 2, 1.5, g.lockWidthM + 2),
    quayWallMat
  );
  lockFloor.position.set(g.station4TestLockX, lockFloorY - 0.75, 0);
  lockFloor.receiveShadow = true;
  root.add(lockFloor);

  for (const side of [-1, 1]) {
    // Stepped side displacement benches inside test lock to shrink pumped water volume
    const bench = new THREE.Mesh(new THREE.BoxGeometry(g.lockLengthM - 2, 3.2, 2.2), quayWallMat);
    bench.position.set(g.station4TestLockX, lockFloorY + 1.6, side * (lockHalfZ - 1.1));
    root.add(bench);
    // Hazard edge stripes along top of lock coping
    const haz = new THREE.Mesh(
      new THREE.PlaneGeometry(g.lockLengthM + 1, 0.9),
      new THREE.MeshBasicMaterial({ map: createHazardStripeTexture(anisotropy) })
    );
    haz.rotation.x = -Math.PI / 2;
    haz.position.set(g.station4TestLockX, 0.04, side * (lockHalfZ + 0.55));
    root.add(haz);
  }
  // Center displacement block bench between Turtle outer sponsons
  const centerDispBlock = new THREE.Mesh(new THREE.BoxGeometry(g.lockLengthM - 4, 2.2, 6.2), quayWallMat);
  centerDispBlock.position.set(g.station4TestLockX, lockFloorY + 1.1, 0);
  root.add(centerDispBlock);

  // Seabed & Open Coastal Ocean Harbor extending East (+X) from the quay wall
  const seabed = new THREE.Mesh(
    new THREE.PlaneGeometry(420, 420),
    new THREE.MeshStandardMaterial({ color: 0x0a1c2e, roughness: 0.94, metalness: 0.05 })
  );
  seabed.rotation.x = -Math.PI / 2;
  seabed.position.set(190, -14.5, 0);
  root.add(seabed);

  const harborSea = new THREE.Mesh(
    new THREE.PlaneGeometry(240, 340),
    new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      emissive: 0x075985,
      emissiveIntensity: 0.28,
      roughness: 0.14,
      metalness: 0.26,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  harborSea.rotation.x = -Math.PI / 2;
  harborSea.position.set(lockMaxX + 122, harborWaterY, 0);
  root.add(harborSea);

  // Green/Red Harbor Channel Buoys guiding launched Turtles out east (+X)
  const portBuoyMat = new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.6 });
  const stbdBuoyMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xe11d48, emissiveIntensity: 0.6 });
  for (const bx of [158, 192, 226]) {
    const bp = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 1.1, 3.0, 10), portBuoyMat);
    bp.position.set(bx, harborWaterY + 0.9, 20);
    root.add(bp);
    const bs = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 1.1, 3.0, 10), stbdBuoyMat);
    bs.position.set(bx, harborWaterY + 0.9, -20);
    root.add(bs);
  }

  // Continuous Heavy-Rail SPMT Transfer Tracks along Stations 1 -> 3 + Spur to Rework Pad
  for (const side of [-1, 1]) {
    const track = new THREE.Mesh(new THREE.BoxGeometry(204, 0.18, 0.42), railMat);
    track.position.set(-28, 0.09, side * 10.4);
    root.add(track);
    const spur = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 36), railMat);
    spur.position.set(g.reworkPadX + side * 6.0, 0.09, 24);
    root.add(spur);
  }

  // -------------------------------------------------------------------------
  // Helper: Builds a single 2.8m Match-Cast Segmental Precast Turtle Ring Slice
  // -------------------------------------------------------------------------
  const makePrecastTurtleRing = (x: number, y: number, z: number, lenM = 2.8, mat: THREE.Material = concreteRingMat) => {
    const ring = new THREE.Group();
    ring.position.set(x, y, z);
    // Left & right outer sponson walls + center pier + bridge deck + upper carapace shell
    for (const side of [-1, 1]) {
      const sp = new THREE.Mesh(new THREE.BoxGeometry(lenM, 6.9, 2.9), mat);
      sp.position.set(0, 3.45, side * 10.4);
      ring.add(sp);
      const upWall = new THREE.Mesh(new THREE.BoxGeometry(lenM, 6.9, 1.4), mat);
      upWall.position.set(0, 10.35, side * 9.8);
      upWall.rotation.x = side * 0.44;
      ring.add(upWall);
    }
    const pier = new THREE.Mesh(new THREE.BoxGeometry(lenM, 6.9, 1.2), mat);
    pier.position.set(0, 3.45, 0);
    ring.add(pier);
    const bridgeDeck = new THREE.Mesh(new THREE.BoxGeometry(lenM, 0.65, 22.8), mat);
    bridgeDeck.position.set(0, 6.9, 0);
    ring.add(bridgeDeck);
    const topDeck = new THREE.Mesh(new THREE.BoxGeometry(lenM, 0.5, 16.4), mat);
    topDeck.position.set(0, 13.6, 0);
    ring.add(topDeck);
    // Cyan accent showing embedded ec³ Battery Brick core strip
    const ec3Strip = new THREE.Mesh(new THREE.BoxGeometry(lenM + 0.04, 0.35, 16.5), cyanGlowMat);
    ec3Strip.position.set(0, 7.15, 0);
    ring.add(ec3Strip);
    return ring;
  };

  // -------------------------------------------------------------------------
  // STATION 1: CAST & PRINT TENT (Tilt-Up Ring Molds + BOD3 + LC³ Silos + Brick Press)
  // -------------------------------------------------------------------------
  const s1X = g.station1CastX;
  for (let ax = -22; ax <= 22; ax += 11) {
    const arch = new THREE.Mesh(new THREE.TorusGeometry(19.5, 0.38, 8, 28, Math.PI), darkSteelMat);
    arch.rotation.y = Math.PI / 2;
    arch.position.set(s1X + ax, 0, 0);
    root.add(arch);
  }
  const tentCanopy = new THREE.Mesh(
    new THREE.CylinderGeometry(19.6, 19.6, 46, 24, 1, true, 0, Math.PI),
    tentFabricMat
  );
  tentCanopy.rotation.z = Math.PI / 2;
  tentCanopy.rotation.x = -Math.PI / 2;
  tentCanopy.position.set(s1X, 0, 0);
  root.add(tentCanopy);

  // 4 Reusable Steel Tilt-Up 2.8m Ring Molds + Freshly Cast Concrete Slices inside
  for (let i = 0; i < 4; i++) {
    const mx = s1X - 15 + i * 7.2;
    root.add(makePrecastTurtleRing(mx, 0.2, 0, 2.8, concreteRingMat));
    for (const side of [-1, 1]) {
      const moldFrame = new THREE.Mesh(new THREE.BoxGeometry(3.5, 14.5, 0.45), amberMat);
      moldFrame.position.set(mx, 7.25, side * 12.6);
      root.add(moldFrame);
    }
  }
  // COBOD BOD3 3DCP Gantry Cell at east end of Station 1 for tapered bow/stern nose cones
  const bodX = s1X + 16;
  for (const dx of [-4, 4]) {
    for (const dz of [-10, 10]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.45, 14, 0.45), darkSteelMat);
      post.position.set(bodX + dx, 7, dz);
      root.add(post);
    }
  }
  const bodBeam = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.7, 20.6), yellowCraneMat);
  bodBeam.position.set(bodX, 14.1, 0);
  root.add(bodBeam);

  // Twin COTS LC³ Ready-Mix Concrete Batch Silos + Carbon-Black & Seawater Tanks (North side, Z = -28)
  for (const sx of [s1X - 10, s1X - 2]) {
    const silo = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 15.5, 18), lfpWhiteMat);
    silo.position.set(sx, 9.5, -28);
    root.add(silo);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(2.4, 2.0, 18), amberMat);
    cap.position.set(sx, 18.2, -28);
    root.add(cap);
  }
  const carbonSilo = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, 12.5, 16), brickMat);
  carbonSilo.position.set(s1X + 6, 7.2, -28);
  root.add(carbonSilo);
  const swTank = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 8.5, 16), flygtBlueMat);
  swTank.position.set(s1X + 13, 4.4, -28);
  root.add(swTank);

  // Automated ec³ Battery Brick Press & Hi-Pot Conveyor (South side, Z = +28)
  const brickPress = new THREE.Mesh(new THREE.BoxGeometry(10, 5.5, 6), darkSteelMat);
  brickPress.position.set(s1X - 14, 2.75, 28);
  root.add(brickPress);
  const conveyor = new THREE.Mesh(new THREE.BoxGeometry(28, 0.8, 2.4), quayWallMat);
  conveyor.position.set(s1X + 4, 1.4, 28);
  root.add(conveyor);
  const hipotArch = new THREE.Mesh(new THREE.BoxGeometry(2.8, 4.0, 3.6), cyanGlowMat);
  hipotArch.position.set(s1X + 2, 2.6, 28);
  root.add(hipotArch);
  const brickConveyorItems: THREE.Mesh[] = [];
  for (let b = 0; b < 6; b++) {
    const bm = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.9, 1.2), brickMat);
    bm.position.set(s1X - 6 + b * 4.2, 2.25, 28);
    root.add(bm);
    brickConveyorItems.push(bm);
  }
  // Stacked Tested ec³ Battery Brick Pallets
  for (let p = 0; p < 4; p++) {
    const pallet = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.4, 3.2), brickMat);
    pallet.position.set(s1X + 20 + (p % 2) * 4.2, 1.2, 26 + Math.floor(p / 2) * 4.2);
    root.add(pallet);
    const band = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.25, 3.3), emeraldGlowMat);
    band.position.set(pallet.position.x, 2.2, pallet.position.z);
    root.add(band);
  }

  // -------------------------------------------------------------------------
  // STATION 2: ≤65 °C DEF-SAFE STEAM-CURE TUNNEL (12–16 hr overnight)
  // -------------------------------------------------------------------------
  const s2X = g.station2SteamX;
  const tunnelLen = 50;
  const tunnelW = 28;
  const tunnelH = 17.5;
  const tunnelRoof = new THREE.Mesh(new THREE.BoxGeometry(tunnelLen, 0.8, tunnelW + 0.8), darkSteelMat);
  tunnelRoof.position.set(s2X, tunnelH, 0);
  root.add(tunnelRoof);
  for (const side of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(tunnelLen, tunnelH, 0.5), steamWallMat);
    wall.position.set(s2X, tunnelH * 0.5, side * (tunnelW * 0.5));
    root.add(wall);
    const heatStrip = new THREE.Mesh(new THREE.BoxGeometry(tunnelLen - 2, 0.45, 0.65), amberGlowMat);
    heatStrip.position.set(s2X, tunnelH - 1.2, side * (tunnelW * 0.5));
    root.add(heatStrip);
  }
  // Steam boiler house beside tunnel (Z = -22)
  const boiler = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 12, 16), orangeMat);
  boiler.rotation.z = Math.PI / 2;
  boiler.position.set(s2X, 3.6, -22);
  root.add(boiler);
  // 10 Segmental Rings stacked inside Steam-Cure Tunnel
  for (let i = 0; i < 10; i++) {
    root.add(makePrecastTurtleRing(s2X - 20 + i * 4.4, 0.2, 0, 2.8, concreteRingMat));
  }

  // -------------------------------------------------------------------------
  // STATION 3: SEGMENTAL ASSEMBLY & ISO CARTRIDGE DROP BAY (Goliath Crane!)
  // -------------------------------------------------------------------------
  const s3X = g.station3AssemblyX;
  const asmTurtle = buildTurtleAssembly(mats, 'docked', anisotropy);
  asmTurtle.hullGroup.position.set(s3X, -WORLD_CONSTANTS.bedY + 0.25, 0);
  root.add(asmTurtle.hullGroup);

  // Subtle dark precast segmental ring joint bands around Station 3 Turtle
  const seamMat = new THREE.MeshBasicMaterial({ color: 0x0f172a, wireframe: true, transparent: true, opacity: 0.28 });
  for (let rx = -18; rx <= 18; rx += 3.0) {
    const seam = new THREE.Mesh(new THREE.BoxGeometry(0.14, 14.0, 24.0), seamMat);
    seam.position.set(s3X + rx, 7.1, 0);
    root.add(seam);
  }

  // Yellow Goliath Straddle Crane straddling Station 3
  const craneSpanZ = 40;
  const craneH = 32;
  for (const dx of [-1.2, 1.2]) {
    const girder = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.2, craneSpanZ + 4), yellowCraneMat);
    girder.position.set(s3X + 10 + dx, craneH, 0);
    root.add(girder);
  }
  for (const side of [-1, 1]) {
    for (const dx of [-6.5, 6.5]) {
      const leg = new THREE.Mesh(
        new THREE.TubeGeometry(
          new THREE.LineCurve3(
            new THREE.Vector3(s3X + 10 + dx, 0.4, side * (craneSpanZ * 0.5)),
            new THREE.Vector3(s3X + 10 + dx * 0.2, craneH - 0.5, side * (craneSpanZ * 0.5))
          ),
          2,
          0.62,
          8,
          false
        ),
        yellowCraneMat
      );
      root.add(leg);
    }
    const bogie = new THREE.Mesh(new THREE.BoxGeometry(16, 1.2, 1.6), darkSteelMat);
    bogie.position.set(s3X + 10, 0.6, side * (craneSpanZ * 0.5));
    root.add(bogie);
  }
  const craneTrolley = new THREE.Group();
  craneTrolley.position.set(s3X + 10, craneH - 1.0, 0);
  root.add(craneTrolley);
  const trolleyBox = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.4, 3.8), darkSteelMat);
  craneTrolley.add(trolleyBox);

  const craneModule = new THREE.Group();
  craneModule.position.set(0, -8.5, 0);
  craneTrolley.add(craneModule);
  const isoModTex = createContainerCorrugatedTexture('#0284c7', 'ISO-HAB-V2', anisotropy);
  const droppedIso = new THREE.Mesh(
    new THREE.BoxGeometry(12.19, 2.59, 2.44),
    new THREE.MeshStandardMaterial({ map: isoModTex, roughness: 0.5, metalness: 0.35 })
  );
  craneModule.add(droppedIso);
  for (const sx of [-5.8, 5.8]) {
    for (const sz of [-1.1, 1.1]) {
      const cable = new THREE.Mesh(
        new THREE.TubeGeometry(
          new THREE.LineCurve3(new THREE.Vector3(sx * 0.25, 8.2, sz * 0.8), new THREE.Vector3(sx, 1.3, sz)),
          2,
          0.07,
          6,
          false
        ),
        railMat
      );
      craneModule.add(cable);
    }
  }

  // Staged COTS Outfitting Cartridges on North Apron (Z = -30): ISO Modules, LFP Racks, Cummins QSK19, Rim Drive PODs
  for (let m = 0; m < 3; m++) {
    const tex = createContainerCorrugatedTexture(m === 0 ? '#0369a1' : m === 1 ? '#0f766e' : '#b45309', `MOD-40${m + 1}`, anisotropy);
    const mod = new THREE.Mesh(
      new THREE.BoxGeometry(12.19, 2.59, 2.44),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0.32 })
    );
    mod.position.set(s3X - 16 + m * 14, 1.3, -29);
    root.add(mod);
  }
  // White/emerald COTS LFP battery container racks + Red Cummins QSK19 gensets
  for (let l = 0; l < 2; l++) {
    const lfp = new THREE.Mesh(new THREE.BoxGeometry(6.05, 2.59, 2.44), lfpWhiteMat);
    lfp.position.set(s3X - 12 + l * 8, 1.3, -36);
    root.add(lfp);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(6.1, 0.35, 2.48), emeraldGlowMat);
    stripe.position.set(lfp.position.x, 2.2, lfp.position.z);
    root.add(stripe);
  }
  for (let e = 0; e < 2; e++) {
    const gen = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.2, 1.8), cumminsRedMat);
    gen.position.set(s3X + 8 + e * 6, 1.1, -36);
    root.add(gen);
  }

  // -------------------------------------------------------------------------
  // STATION 4: STEPPED FLOOD TEST LOCK PIT (6× Xylem Flygt PL 7101 + Gate + Turtle!)
  // -------------------------------------------------------------------------
  const pumpImpellers: THREE.Object3D[] = [];
  for (let p = 0; p < g.flygtPumpCount; p++) {
    const px = lockMinX + 6 + p * 8.5;
    // Vertical 1,200 mm Flygt PL 7101 column riser on North quay wall
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 13.5, 14), flygtBlueMat);
    col.position.set(px, -4.5, -(lockHalfZ + 1.8));
    root.add(col);
    const motorCap = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.68, 1.6, 14), darkSteelMat);
    motorCap.position.set(px, 2.6, -(lockHalfZ + 1.8));
    root.add(motorCap);
    // Horizontal discharge elbow pipe
    const disch = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 4.5, 10), railMat);
    disch.rotation.x = Math.PI / 2;
    disch.position.set(px, 1.4, -(lockHalfZ + 3.8));
    root.add(disch);
    pumpImpellers.push(motorCap);
  }

  // Independent Animated Flood Water inside Station 4 Test Lock
  const lockWaterMaxH = 10.3; // -11.5m floor -> -1.2m equalized harbor surface!
  const lwGeo = new THREE.BoxGeometry(g.lockLengthM - 0.3, lockWaterMaxH, g.lockWidthM - 0.3);
  lwGeo.translate(0, lockWaterMaxH * 0.5, 0);
  const lockWater = new THREE.Mesh(
    lwGeo,
    new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      emissive: 0x075985,
      emissiveIntensity: 0.32,
      roughness: 0.14,
      metalness: 0.22,
      transparent: true,
      opacity: 0.54,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  lockWater.position.set(g.station4TestLockX, lockFloorY + 0.04, 0);
  lockWater.scale.y = 0.001;
  lockWater.visible = false;
  root.add(lockWater);

  // Sliding/Hinged East Caisson Lock Gate at X = +130m
  const lockGate = new THREE.Group();
  lockGate.position.set(lockMaxX, lockFloorY, 0);
  const gatePlate = new THREE.Mesh(new THREE.BoxGeometry(1.1, 12.2, g.lockWidthM + 0.2), darkSteelMat);
  gatePlate.position.set(0, 6.1, 0);
  lockGate.add(gatePlate);
  const gateStripe = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.55, g.lockWidthM), amberMat);
  gateStripe.position.set(0, 11.4, 0);
  lockGate.add(gateStripe);
  root.add(lockGate);

  // Reused Docked Turtle inside Station 4 Test Lock (floats, leak-scans, launches East +X!)
  const testTurtleBasePos = new THREE.Vector3(g.station4TestLockX, lockFloorY + 0.55, 0);
  const testTurtleWrap = new THREE.Group();
  testTurtleWrap.position.copy(testTurtleBasePos);
  const lockTurtle = buildTurtleAssembly(mats, 'docked', anisotropy);
  lockTurtle.hullGroup.position.y = -WORLD_CONSTANTS.bedY;
  testTurtleWrap.add(lockTurtle.hullGroup);
  root.add(testTurtleWrap);

  // Glowing Emerald Acoustic/Dielectric Leak-Test Scan Ring
  const leakRing = new THREE.Group();
  leakRing.visible = false;
  for (const side of [-1, 1]) {
    const bx = new THREE.Mesh(new THREE.BoxGeometry(50, 0.28, 0.28), emeraldGlowMat);
    bx.position.set(0, 0, side * 12.6);
    leakRing.add(bx);
    const bz = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 25.2), emeraldGlowMat);
    bz.position.set(side * 25, 0, 0);
    leakRing.add(bz);
  }
  root.add(leakRing);

  // -------------------------------------------------------------------------
  // SIDE REWORK PAD (Off-Line Spur: Z = +38 — Never Blocks Main Takt Line!)
  // -------------------------------------------------------------------------
  const rwX = g.reworkPadX;
  const rwZ = g.reworkPadZ;
  const rwPad = new THREE.Mesh(new THREE.BoxGeometry(30, 0.24, 18), quayWallMat);
  rwPad.position.set(rwX, 0.12, rwZ);
  root.add(rwPad);
  const rwMother = buildMotherAssembly(mats, 'docked');
  rwMother.hullGroup.position.set(rwX, -WORLD_CONSTANTS.bedY + 0.35, rwZ);
  root.add(rwMother.hullGroup);
  for (const dx of [-12, 12]) {
    for (const dz of [-7.5, 7.5]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.45, 11, 0.45), darkSteelMat);
      p.position.set(rwX + dx, 5.5, rwZ + dz);
      root.add(p);
    }
  }
  const rwBeam = new THREE.Mesh(new THREE.BoxGeometry(25, 0.7, 15.8), orangeMat);
  rwBeam.position.set(rwX, 11.2, rwZ);
  root.add(rwBeam);

  // -------------------------------------------------------------------------
  // Station Architectural Labels
  // -------------------------------------------------------------------------
  const addLabel = (text: string, x: number, y: number, z: number, color: string) => {
    const sp = createDimensionLabelSprite(text, color, 3.2);
    sp.position.set(x, y, z);
    dimensionGroup.add(sp);
  };
  addLabel('1. CAST & PRINT (2.8m RINGS + ec³ BRICKS)', s1X, 24.5, 0, '#fbbf24');
  addLabel('2. STEAM-CURE TUNNEL (≤65°C · 14 hr)', s2X, 23.0, 0, '#f97316');
  addLabel('3. ASSEMBLY & ISO MODULE DROP', s3X, 37.5, 0, '#38bdf8');
  addLabel('4. TEST LOCK (6× FLYGT PL 7101 · ~21 min)', g.station4TestLockX, 16.5, 0, '#10b981');
  addLabel('REWORK PAD (OFF-LINE 3DCP PATCH)', rwX, 16.5, rwZ, '#f43f5e');

  return {
    root,
    dimensionGroup,
    lockWater,
    lockWaterMaxH,
    lockFloorY,
    lockGate,
    testTurtleWrap,
    testTurtleBasePos,
    leakRing,
    craneTrolley,
    craneModule,
    brickConveyorItems,
    pumpImpellers,
  };
}
