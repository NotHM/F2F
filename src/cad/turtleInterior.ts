import * as THREE from 'three';
import {
  createFlatConcreteBatteryWall,
  createMarineBmsUnit,
  type BatteryWallMaterials,
} from './batteryWall';
import { TURTLE_LAYOUT, WORLD_CONSTANTS } from './specs';

export interface TurtleInteriorResult {
  berthingGroup: THREE.Group;
  galleyGroup: THREE.Group;
  showerGroup: THREE.Group;
  engineRoomsGroup: THREE.Group;
  batteryPartitionOuter: THREE.Mesh[];
  batteryPartitionCathode: THREE.Mesh[];
  batteryPartitionWebs: THREE.Mesh[];
  batteryPartitionElectrolyte: THREE.Mesh[];
  batteryPartitionAnode: THREE.Mesh[];
  batteryPartitionCollectorsPos: THREE.Mesh[];
  batteryPartitionCollectorsNeg: THREE.Mesh[];
  batteryPartitionInner: THREE.Mesh[];
}

/**
 * Builds Turtle's full forward 8-person crew habitation complex (8 sleeping racks, galley,
 * walk-in cold/dry food storage, 8-seat mess, 2x showers, 2x heads, vanity & water tanks)
 * using 8-layer structural concrete battery partition walls wherever possible, plus twin
 * port & starboard sponson engine rooms with hybrid microturbine generators, drive motors,
 * concrete-battery BMS switchgear, heat exchangers, and HPA/RO auxiliary machinery.
 */
export function buildTurtleInteriorComplex(mats: BatteryWallMaterials): TurtleInteriorResult {
  const clip = mats.hullClipPlane;
  const floorY = WORLD_CONSTANTS.bedY + TURTLE_LAYOUT.habFloorOffsetY; // bedY + 3.20
  const roomH = TURTLE_LAYOUT.habCeilingOffsetY - TURTLE_LAYOUT.habFloorOffsetY; // 2.80m headroom

  const deckMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.72,
    metalness: 0.35,
    clippingPlanes: [clip],
  });
  const frameSteelMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.38,
    metalness: 0.82,
    clippingPlanes: [clip],
  });
  const stainlessMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.25,
    metalness: 0.88,
    clippingPlanes: [clip],
  });
  const mattressMat = new THREE.MeshStandardMaterial({
    color: 0x1e3a5f,
    roughness: 0.88,
    metalness: 0.04,
    clippingPlanes: [clip],
  });
  const pillowMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.9,
    metalness: 0.02,
    clippingPlanes: [clip],
  });
  const woodBenchMat = new THREE.MeshStandardMaterial({
    color: 0x92623a,
    roughness: 0.75,
    metalness: 0.08,
    clippingPlanes: [clip],
  });
  const crateAmberMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.55,
    metalness: 0.2,
    clippingPlanes: [clip],
  });
  const crateGreenMat = new THREE.MeshStandardMaterial({
    color: 0x15803d,
    roughness: 0.6,
    metalness: 0.15,
    clippingPlanes: [clip],
  });
  const waterTankMat = new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    roughness: 0.35,
    metalness: 0.5,
    clippingPlanes: [clip],
  });
  const ceramicMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.22,
    metalness: 0.08,
    clippingPlanes: [clip],
  });
  const showerGlassMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    roughness: 0.12,
    metalness: 0.15,
    transparent: true,
    opacity: 0.42,
    clippingPlanes: [clip],
  });
  const warmLightMat = new THREE.MeshBasicMaterial({
    color: 0xfef3c7,
    clippingPlanes: [clip],
  });
  const turbineMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.34,
    metalness: 0.84,
    clippingPlanes: [clip],
  });
  const accentAmberMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.32,
    metalness: 0.72,
    clippingPlanes: [clip],
  });
  const cyanCoolMat = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    emissive: 0x0369a1,
    emissiveIntensity: 0.22,
    roughness: 0.28,
    metalness: 0.65,
    clippingPlanes: [clip],
  });
  const emeraldLedMat = new THREE.MeshBasicMaterial({
    color: 0x10b981,
    clippingPlanes: [clip],
  });

  const batteryPartitionOuter: THREE.Mesh[] = [];
  const batteryPartitionCathode: THREE.Mesh[] = [];
  const batteryPartitionWebs: THREE.Mesh[] = [];
  const batteryPartitionElectrolyte: THREE.Mesh[] = [];
  const batteryPartitionAnode: THREE.Mesh[] = [];
  const batteryPartitionCollectorsPos: THREE.Mesh[] = [];
  const batteryPartitionCollectorsNeg: THREE.Mesh[] = [];
  const batteryPartitionInner: THREE.Mesh[] = [];

  const registerBatteryWall = (
    parent: THREE.Group,
    wall: ReturnType<typeof createFlatConcreteBatteryWall>
  ) => {
    parent.add(wall.group);
    batteryPartitionOuter.push(...wall.outerMeshes);
    batteryPartitionCathode.push(...wall.cathodeMeshes);
    batteryPartitionWebs.push(...wall.webMeshes);
    batteryPartitionElectrolyte.push(...wall.electrolyteMeshes);
    batteryPartitionAnode.push(...wall.anodeMeshes);
    batteryPartitionCollectorsPos.push(...wall.collectorPosMeshes);
    batteryPartitionCollectorsNeg.push(...wall.collectorNegMeshes);
    batteryPartitionInner.push(...wall.innerMeshes);
  };

  // =========================================================================
  // 1. ELEVATED CREW BERTHING — 8 SLEEPING RACKS (PORT UPPER DECK, X=7.2..15.4, Z=+1.6..+7.4)
  // Positioned cleanly ABOVE the Bow Flow-Through Well-Deck Tunnels (Y = bedY + 7.04..10.14m)!
  // =========================================================================
  const berthingGroup = new THREE.Group();
  const hx = 3.8; // Forward elevation shift keeping quarters cleanly clear of aft-mid ISO cargo deck

  // Anti-skid compartment floor deck
  const berthFloor = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.12, 5.8), deckMat);
  berthFloor.position.set(7.5 + hx, floorY - 0.06, 4.5);
  berthingGroup.add(berthFloor);

  // Structural Concrete Battery Partition Wall along central companionway (Z = +1.65m)
  const berthCorridorWall = createFlatConcreteBatteryWall({
    lengthM: 6.4,
    heightM: roomH - 0.16,
    thicknessM: 0.28,
    mats,
    includeBmsTap: true,
    ribs: 8,
  });
  berthCorridorWall.group.position.set(7.8 + hx, floorY + (roomH - 0.16) * 0.5, 1.65);
  registerBatteryWall(berthingGroup, berthCorridorWall);

  // 4 Double-Tier Bunk Rack Stacks = 8 Full-Size Crew Racks (2.05m × 0.88m each)
  const bunkRackCoords: [number, number][] = [
    [5.1 + hx, 6.55],
    [8.2 + hx, 6.55],
    [5.1 + hx, 2.75],
    [8.2 + hx, 2.75],
  ];

  for (const [rx, rz] of bunkRackCoords) {
    const rack = new THREE.Group();
    rack.position.set(rx, floorY, rz);

    const bunkL = 2.05;
    const bunkW = 0.88;
    const postH = 2.28;

    // 4 vertical corner steel posts
    for (const dx of [-bunkL * 0.48, bunkL * 0.48]) {
      for (const dz of [-bunkW * 0.46, bunkW * 0.46]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.055, postH, 0.055), frameSteelMat);
        post.position.set(dx, postH * 0.5, dz);
        rack.add(post);
      }
    }

    // Lower berth (+0.48m) & Upper berth (+1.50m -> 1.02m vertical sitting clearance)
    for (const tierY of [0.48, 1.50]) {
      const pan = new THREE.Mesh(new THREE.BoxGeometry(bunkL, 0.06, bunkW), frameSteelMat);
      pan.position.set(0, tierY, 0);
      rack.add(pan);

      const mattress = new THREE.Mesh(new THREE.BoxGeometry(bunkL - 0.08, 0.15, bunkW - 0.08), mattressMat);
      mattress.position.set(0, tierY + 0.105, 0);
      rack.add(mattress);

      const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.11, bunkW - 0.18), pillowMat);
      pillow.position.set(bunkL * 0.34, tierY + 0.21, 0);
      rack.add(pillow);

      // Sea-keeping safety lee-rail facing the center aisle
      const aisleSign = rz > 4.5 ? -1 : 1;
      const leeRail = new THREE.Mesh(new THREE.BoxGeometry(bunkL * 0.62, 0.04, 0.03), stainlessMat);
      leeRail.position.set(-0.1, tierY + 0.24, aisleSign * (bunkW * 0.46));
      rack.add(leeRail);

      // Reading light strip
      const light = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.03, 0.06), warmLightMat);
      light.position.set(bunkL * 0.36, tierY + 0.68, 0);
      rack.add(light);
    }

    // Vertical access ladder for top rack
    const aisleSign = rz > 4.5 ? -1 : 1;
    const ladZ = aisleSign * (bunkW * 0.49);
    for (const lx of [bunkL * 0.22, bunkL * 0.44]) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1.65, 6), stainlessMat);
      rail.position.set(lx, 0.88, ladZ);
      rack.add(rail);
    }
    for (let r = 0; r < 5; r++) {
      const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.24, 6), stainlessMat);
      rung.rotation.z = Math.PI / 2;
      rung.position.set(bunkL * 0.33, 0.32 + r * 0.3, ladZ);
      rack.add(rung);
    }

    berthingGroup.add(rack);
  }

  // 8 Individual Personal Gear Lockers along forward berthing bulkhead (X = 14.75m)
  for (let i = 0; i < 8; i++) {
    const lz = 2.25 + i * 0.62;
    const locker = new THREE.Mesh(new THREE.BoxGeometry(0.54, 1.98, 0.56), frameSteelMat);
    locker.position.set(10.95 + hx, floorY + 0.99, lz);
    berthingGroup.add(locker);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, 0.04), accentAmberMat);
    handle.position.set(10.66 + hx, floorY + 1.08, lz - 0.18);
    berthingGroup.add(handle);
  }

  // =========================================================================
  // 2. GALLEY, FOOD STORAGE & 8-PERSON MESS (STARBOARD UPPER DECK, X=7.2..15.4, Z=-7.4..-1.6)
  // =========================================================================
  const galleyGroup = new THREE.Group();

  const galleyFloor = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.12, 5.8), deckMat);
  galleyFloor.position.set(7.5 + hx, floorY - 0.06, -4.5);
  galleyGroup.add(galleyFloor);

  // Structural Concrete Battery Partition Wall along central companionway (Z = -1.65m)
  const galleyCorridorWall = createFlatConcreteBatteryWall({
    lengthM: 6.4,
    heightM: roomH - 0.16,
    thicknessM: 0.28,
    mats,
    includeBmsTap: false,
    ribs: 8,
  });
  galleyCorridorWall.group.position.set(7.8 + hx, floorY + (roomH - 0.16) * 0.5, -1.65);
  registerBatteryWall(galleyGroup, galleyCorridorWall);

  // Galley Stainless L-Counter, Induction Cooktop, Convection Oven & Sink (X = 7.6..11.8, Z = -6.75)
  const counterBase = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.9, 0.78), frameSteelMat);
  counterBase.position.set(6.0 + hx, floorY + 0.45, -6.75);
  galleyGroup.add(counterBase);
  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(4.26, 0.06, 0.84), stainlessMat);
  counterTop.position.set(6.0 + hx, floorY + 0.92, -6.75);
  galleyGroup.add(counterTop);

  // Twin induction cooktop burners + glowing control strip + convection oven door
  const cooktop = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.03, 0.58), deckMat);
  cooktop.position.set(5.1 + hx, floorY + 0.96, -6.72);
  galleyGroup.add(cooktop);
  for (const bx of [4.86 + hx, 5.34 + hx]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.015, 6, 16), accentAmberMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(bx, floorY + 0.98, -6.72);
    galleyGroup.add(ring);
  }
  const ovenDoor = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.52, 0.05), stainlessMat);
  ovenDoor.position.set(5.1 + hx, floorY + 0.48, -6.34);
  galleyGroup.add(ovenDoor);

  // Prep sink + faucet + overhead ventilation hood & dish lockers
  const sinkBasin = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.04, 0.5), deckMat);
  sinkBasin.position.set(6.85 + hx, floorY + 0.94, -6.72);
  galleyGroup.add(sinkBasin);
  const ventHood = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.36, 0.68), stainlessMat);
  ventHood.position.set(5.1 + hx, floorY + 2.28, -6.75);
  galleyGroup.add(ventHood);
  const upperCab = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.64, 0.44), frameSteelMat);
  upperCab.position.set(7.0 + hx, floorY + 2.16, -6.92);
  galleyGroup.add(upperCab);

  // Walk-In Cold Reefer / Freezer + Dry Food Provisions Rack (X = 12.6..15.0, Z = -7.0..-5.0)
  const reefer = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.32, 1.35), stainlessMat);
  reefer.position.set(9.85 + hx, floorY + 1.16, -6.45);
  galleyGroup.add(reefer);
  const reeferDoor = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.98, 0.06), ceramicMat);
  reeferDoor.position.set(9.85 + hx, floorY + 1.08, -5.75);
  galleyGroup.add(reeferDoor);
  const reeferTempLed = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.04), cyanCoolMat);
  reeferTempLed.position.set(10.62 + hx, floorY + 1.80, -5.75);
  galleyGroup.add(reeferTempLed);

  // Dry Provisions Shelving Rack with Color-Coded Food Ration Crates (30-Day Endurance)
  const shelfX = 10.75 + hx;
  const shelfZ = -3.65;
  for (const dz of [-0.95, 0.95]) {
    for (const dx of [-0.28, 0.28]) {
      const upright = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.18, 0.05), frameSteelMat);
      upright.position.set(shelfX + dx, floorY + 1.09, shelfZ + dz);
      galleyGroup.add(upright);
    }
  }
  for (let lv = 0; lv < 4; lv++) {
    const sy = floorY + 0.35 + lv * 0.54;
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.04, 1.98), stainlessMat);
    shelf.position.set(shelfX, sy, shelfZ);
    galleyGroup.add(shelf);
    for (let c = 0; c < 3; c++) {
      const crate = new THREE.Mesh(
        new THREE.BoxGeometry(0.48, 0.32, 0.52),
        (lv + c) % 2 === 0 ? crateAmberMat : crateGreenMat
      );
      crate.position.set(shelfX, sy + 0.18, shelfZ - 0.62 + c * 0.62);
      galleyGroup.add(crate);
    }
  }

  // 8-Person Marine Mess Table + Twin Fixed Benches (X = 9.2..12.2, Z = -3.75)
  const messTableTop = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.08, 1.15), woodBenchMat);
  messTableTop.position.set(6.75 + hx, floorY + 0.78, -3.75);
  galleyGroup.add(messTableTop);
  for (const px of [5.85 + hx, 7.65 + hx]) {
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.74, 10), frameSteelMat);
    ped.position.set(px, floorY + 0.37, -3.75);
    galleyGroup.add(ped);
  }
  for (const side of [-1, 1]) {
    const benchSeat = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.07, 0.42), woodBenchMat);
    benchSeat.position.set(6.75 + hx, floorY + 0.46, -3.75 + side * 0.88);
    galleyGroup.add(benchSeat);
    for (const bx of [5.8 + hx, 7.7 + hx]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.44, 0.36), frameSteelMat);
      leg.position.set(bx, floorY + 0.22, -3.75 + side * 0.88);
      galleyGroup.add(leg);
    }
  }

  // =========================================================================
  // 3. SHOWER & SANITARY HEAD WET ROOM (FORWARD UPPER DECK, X = 15.6..19.0, Z = -4.6..+4.6)
  // =========================================================================
  const showerGroup = new THREE.Group();

  const wetFloor = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.12, 9.0), deckMat);
  wetFloor.position.set(13.4 + hx, floorY - 0.06, 0);
  showerGroup.add(wetFloor);

  // Structural Concrete Battery Bulkhead separating Berthing/Galley from Wet Room (X = 15.5m)
  for (const side of [-1, 1]) {
    const wetWall = createFlatConcreteBatteryWall({
      lengthM: 3.4,
      heightM: roomH - 0.16,
      thicknessM: 0.28,
      mats,
      includeBmsTap: false,
      ribs: 8,
    });
    wetWall.group.rotation.y = Math.PI / 2;
    wetWall.group.position.set(11.7 + hx, floorY + (roomH - 0.16) * 0.5, side * 3.1);
    registerBatteryWall(showerGroup, wetWall);
  }

  // 2x Enclosed Marine Shower Stalls (Port side Z = +1.85, +3.25)
  for (const sz of [1.85, 3.25]) {
    const pan = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.1, 1.18), ceramicMat);
    pan.position.set(13.8 + hx, floorY + 0.05, sz);
    showerGroup.add(pan);

    const drain = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.02, 10), stainlessMat);
    drain.position.set(13.8 + hx, floorY + 0.11, sz);
    showerGroup.add(drain);

    // Glass front enclosure & side partition
    const glassFront = new THREE.Mesh(new THREE.BoxGeometry(0.04, 2.20, 1.12), showerGlassMat);
    glassFront.position.set(13.22 + hx, floorY + 1.15, sz);
    showerGroup.add(glassFront);

    const sideDiv = new THREE.Mesh(new THREE.BoxGeometry(1.16, 2.20, 0.06), ceramicMat);
    sideDiv.position.set(13.8 + hx, floorY + 1.15, sz + 0.59);
    showerGroup.add(sideDiv);

    // Shower riser column + overhead nozzle
    const riser = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.0, 8), stainlessMat);
    riser.position.set(14.32 + hx, floorY + 1.18, sz);
    showerGroup.add(riser);
    const showerHead = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.04, 0.08, 12), stainlessMat);
    showerHead.position.set(14.12 + hx, floorY + 2.15, sz);
    showerHead.rotation.z = 0.45;
    showerGroup.add(showerHead);
  }

  // 2x Enclosed Marine Heads (Toilets) + Double Stainless Vanity Sink (Starboard side Z = -1.85, -3.25)
  for (const hz of [-1.85, -3.25]) {
    const stallWall = new THREE.Mesh(new THREE.BoxGeometry(1.18, 2.15, 0.06), frameSteelMat);
    stallWall.position.set(13.8 + hx, floorY + 1.075, hz - 0.58);
    showerGroup.add(stallWall);

    const bowlBase = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.42, 12), ceramicMat);
    bowlBase.position.set(13.95 + hx, floorY + 0.21, hz);
    showerGroup.add(bowlBase);
    const bowlTop = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.17, 0.12, 12), ceramicMat);
    bowlTop.position.set(13.92 + hx, floorY + 0.44, hz);
    showerGroup.add(bowlTop);
    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.46, 0.36), ceramicMat);
    tank.position.set(14.24 + hx, floorY + 0.62, hz);
    showerGroup.add(tank);
  }

  // Double Stainless Vanity Sink + Mirror Cabinet (Center Forward X = 17.9, Z = 0)
  const vanity = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.85, 1.85), frameSteelMat);
  vanity.position.set(14.1 + hx, floorY + 0.425, 0);
  showerGroup.add(vanity);
  const vanityTop = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.05, 1.9), stainlessMat);
  vanityTop.position.set(14.1 + hx, floorY + 0.86, 0);
  showerGroup.add(vanityTop);
  const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.82, 1.65), showerGlassMat);
  mirror.position.set(14.38 + hx, floorY + 1.56, 0);
  showerGroup.add(mirror);

  // Pressurized Potable Water Heater + Freshwater & Greywater Tanks (X = 16.35, Z = ±4.15)
  const freshTank = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 1.82, 14), waterTankMat);
  freshTank.position.set(12.55 + hx, floorY + 0.94, 4.15);
  showerGroup.add(freshTank);
  const greyTank = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 1.82, 14), frameSteelMat);
  greyTank.position.set(12.55 + hx, floorY + 0.94, -4.15);
  showerGroup.add(greyTank);
  const heater = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 1.18, 12), accentAmberMat);
  heater.position.set(13.35 + hx, floorY + 0.64, 4.25);
  showerGroup.add(heater);

  // Central Companionway Floor + Staircase UP to Command Bridge + Center-Pier Boarding Trunk DOWN to Both Mothers
  const corridorFloor = new THREE.Mesh(new THREE.BoxGeometry(12.0, 0.12, 3.2), deckMat);
  corridorFloor.position.set(9.1 + hx, floorY - 0.06, 0);
  berthingGroup.add(corridorFloor);

  // Inclined companionway staircase rising from elevated habitation deck toward Command Bridge (X = 11.4 -> 13.8)
  for (let st = 0; st < 11; st++) {
    const tread = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.05, 0.95), stainlessMat);
    tread.position.set(7.6 + hx + st * 0.22, floorY + 0.28 + st * 0.29, 0);
    berthingGroup.add(tread);
  }

  // Enclosed Vertical Boarding Trunk inside Center Pier (Z = 0, |Z| <= 0.40m) connecting Crew Quarters down to Well-Deck Pier!
  const pierDeckY = WORLD_CONSTANTS.bedY + 3.4;
  const trunkH = floorY - pierDeckY;
  const trunkX = 8.0;
  for (const lz of [-0.26, 0.26]) {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, trunkH, 8), accentAmberMat);
    rail.position.set(trunkX, pierDeckY + trunkH * 0.5, lz);
    berthingGroup.add(rail);
  }
  const rungCount = 10;
  for (let r = 0; r < rungCount; r++) {
    const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.52, 6), stainlessMat);
    rung.rotation.x = Math.PI / 2;
    rung.position.set(trunkX, pierDeckY + 0.35 + r * (trunkH - 0.55) / (rungCount - 1), 0);
    berthingGroup.add(rung);
  }

  // =========================================================================
  // 4. TWIN FULL-LENGTH SPONSON ENGINE ROOMS (PORT & STBD, Z = ±10.425, X = -19.5..+11.5)
  // =========================================================================
  const engineRoomsGroup = new THREE.Group();
  const engFloorY = WORLD_CONSTANTS.bedY + 1.05;

  for (const side of [-1, 1]) {
    const ez = side * TURTLE_LAYOUT.outerSponsonCenterZ; // ±10.425m
    const engRoom = new THREE.Group();

    // Extended 30.0m engine room diamond-plate deck
    const erDeck = new THREE.Mesh(new THREE.BoxGeometry(30.0, 0.14, 1.56), deckMat);
    erDeck.position.set(-4.0, engFloorY - 0.07, ez);
    engRoom.add(erDeck);

    // 1. Twin Hybrid Microturbine / Diesel-Electric Generator Sets (Aft X = -7.2m & Fore X = +0.4m)
    for (const gx of [-7.2, 0.4]) {
      const genSkid = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.22, 1.02), frameSteelMat);
      genSkid.position.set(gx, engFloorY + 0.11, ez);
      engRoom.add(genSkid);

      const genBlock = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.28, 0.88), turbineMat);
      genBlock.position.set(gx, engFloorY + 0.86, ez);
      engRoom.add(genBlock);

      // Turbocharger / generator alternator drum + cooling ribs
      const altDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.3, 14), cyanCoolMat);
      altDrum.rotation.z = Math.PI / 2;
      altDrum.position.set(gx + 2.1, engFloorY + 0.84, ez);
      engRoom.add(altDrum);

      const exhaustPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 3.2, 10), stainlessMat);
      exhaustPipe.rotation.z = Math.PI / 2;
      exhaustPipe.position.set(gx + 0.1, engFloorY + 1.7, ez + side * 0.24);
      engRoom.add(exhaustPipe);
    }

    // 2. Main Electric Propulsion Drive Motor & Reduction Gearbox coupled to Stern Azimuth Pod (X = -15.8m)
    const driveMotor = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 2.55, 16), turbineMat);
    driveMotor.rotation.z = Math.PI / 2;
    driveMotor.position.set(-15.8, engFloorY + 0.68, ez);
    engRoom.add(driveMotor);

    for (let f = 0; f < 6; f++) {
      const fin = new THREE.Mesh(new THREE.TorusGeometry(0.51, 0.036, 6, 16), cyanCoolMat);
      fin.rotation.y = Math.PI / 2;
      fin.position.set(-16.8 + f * 0.4, engFloorY + 0.68, ez);
      engRoom.add(fin);
    }

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 7.6, 12), stainlessMat);
    shaft.rotation.z = Math.PI / 2;
    shaft.position.set(-19.8, engFloorY + 0.52, ez);
    engRoom.add(shaft);

    // 3. Structural Concrete Battery High-Voltage BMS & Switchgear Cabinet (X = +5.6m)
    const switchCab = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.25, 0.62), frameSteelMat);
    switchCab.position.set(5.6, engFloorY + 1.125, ez + side * 0.34);
    engRoom.add(switchCab);

    const statusBar = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 0.05), emeraldLedMat);
    statusBar.position.set(5.6, engFloorY + 1.84, ez + side * 0.02);
    engRoom.add(statusBar);

    const bmsUnit = createMarineBmsUnit(clip, 1.35);
    bmsUnit.position.set(5.6, engFloorY + 2.48, ez + side * 0.28);
    engRoom.add(bmsUnit);

    // 4. Seawater Heat Exchanger, 4,500 PSI HPA Compressor & RO Desalination Skids (X = -11.6m & +9.2m)
    const hxDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.30, 2.2, 12), cyanCoolMat);
    hxDrum.rotation.z = Math.PI / 2;
    hxDrum.position.set(-11.6, engFloorY + 0.74, ez - side * 0.26);
    engRoom.add(hxDrum);

    for (const py of [0.42, 0.94, 1.46]) {
      const hpaBottle = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 2.4, 12), accentAmberMat);
      hpaBottle.rotation.z = Math.PI / 2;
      hpaBottle.position.set(9.2, engFloorY + py, ez - side * 0.36);
      engRoom.add(hpaBottle);
    }

    // Overhead engine-room service monorail I-beam
    const monorail = new THREE.Mesh(new THREE.BoxGeometry(29.0, 0.18, 0.16), accentAmberMat);
    monorail.position.set(-4.0, engFloorY + 3.55, ez);
    engRoom.add(monorail);

    engineRoomsGroup.add(engRoom);
  }

  return {
    berthingGroup,
    galleyGroup,
    showerGroup,
    engineRoomsGroup,
    batteryPartitionOuter,
    batteryPartitionCathode,
    batteryPartitionWebs,
    batteryPartitionElectrolyte,
    batteryPartitionAnode,
    batteryPartitionCollectorsPos,
    batteryPartitionCollectorsNeg,
    batteryPartitionInner,
  };
}
