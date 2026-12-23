import * as THREE from 'three';

export function createConcrete3DCPTexture(anisotropy = 4): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#b4becb';
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 8) {
    const grad = ctx.createLinearGradient(0, y, 0, y + 8);
    grad.addColorStop(0.0, 'rgba(55, 65, 81, 0.55)');
    grad.addColorStop(0.35, 'rgba(218, 224, 234, 0.30)');
    grad.addColorStop(0.85, 'rgba(130, 142, 158, 0.16)');
    grad.addColorStop(1.0, 'rgba(45, 55, 72, 0.58)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, y, 256, 8);
  }

  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const s = 140 + Math.floor(Math.random() * 65);
    ctx.fillStyle = `rgba(${s}, ${s + 4}, ${s + 10}, 0.24)`;
    ctx.fillRect(x, y, 2, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 2);
  tex.anisotropy = anisotropy;
  return tex;
}

export function createCarbonConcrete3DCPTexture(anisotropy = 4): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#252c38';
  ctx.fillRect(0, 0, 256, 256);

  // Horizontal 3DCP extruded carbon-cement filament ridges
  for (let y = 0; y < 256; y += 8) {
    const grad = ctx.createLinearGradient(0, y, 0, y + 8);
    grad.addColorStop(0.0, 'rgba(6, 10, 18, 0.72)');
    grad.addColorStop(0.35, 'rgba(110, 130, 155, 0.22)');
    grad.addColorStop(0.85, 'rgba(20, 26, 36, 0.28)');
    grad.addColorStop(1.0, 'rgba(6, 10, 18, 0.74)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, y, 256, 8);
  }

  // Percolating carbon-black & conductive fiber micro-speckle
  for (let i = 0; i < 2800; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const bright = Math.random() > 0.72;
    ctx.fillStyle = bright ? 'rgba(148, 163, 184, 0.22)' : 'rgba(8, 12, 20, 0.34)';
    ctx.fillRect(x, y, 2, 1.5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 2);
  tex.anisotropy = anisotropy;
  return tex;
}

export function createWarehouseFloorTexture(anisotropy = 4): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#151e2e';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 2600; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const shade = 18 + Math.floor(Math.random() * 20);
    ctx.fillStyle = `rgb(${shade}, ${shade + 7}, ${shade + 16})`;
    ctx.fillRect(x, y, 2, 2);
  }

  ctx.strokeStyle = 'rgba(56, 189, 248, 0.12)';
  ctx.lineWidth = 2;
  ctx.strokeRect(0, 0, 512, 512);
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.72)';
  ctx.beginPath();
  ctx.moveTo(256, 0);
  ctx.lineTo(256, 512);
  ctx.moveTo(0, 256);
  ctx.lineTo(512, 256);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 10);
  tex.anisotropy = anisotropy;
  return tex;
}

export function createHazardStripeTexture(anisotropy = 4): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#0f172a';
  for (let x = -64; x < 320; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 24, 0);
    ctx.lineTo(x + 56, 64);
    ctx.lineTo(x + 32, 64);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 1);
  tex.anisotropy = anisotropy;
  return tex;
}

export function createContainerCorrugatedTexture(
  baseHex: string,
  codeText: string,
  anisotropy = 4
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 256);

  // Corrugated steel ribs
  for (let x = 0; x < 512; x += 16) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
    ctx.fillRect(x, 12, 6, 232);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(x + 6, 12, 3, 232);
  }

  // Top/Bottom steel frame rails
  ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
  ctx.fillRect(0, 0, 512, 16);
  ctx.fillRect(0, 240, 512, 16);

  // ISO stencil plate
  ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
  ctx.fillRect(310, 32, 176, 64);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 20px JetBrains Mono, monospace';
  ctx.fillText(codeText, 322, 60);
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 14px JetBrains Mono, monospace';
  ctx.fillText('ISO 668 · 40FT', 322, 84);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

export function createDepthRulerTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#091628';
  ctx.fillRect(0, 0, 256, 1024);

  ctx.strokeStyle = 'rgba(56, 189, 248, 0.40)';
  ctx.fillStyle = '#7dd3fc';
  ctx.font = 'bold 26px JetBrains Mono, monospace';

  for (let i = 0; i <= 16; i++) {
    const y = 60 + i * 58;
    ctx.lineWidth = i % 2 === 0 ? 3 : 1.5;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(i % 2 === 0 ? 110 : 60, y);
    ctx.stroke();
    if (i % 2 === 0) {
      const label = i === 0 ? '0m WL' : `-${i * 2}m`;
      ctx.fillText(label, 122, y + 8);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createDimensionLabelSprite(
  text: string,
  color = '#38bdf8',
  scaleFactor = 1.0
): THREE.Sprite {
  const canvas = document.createElement('canvas');
  const measureCtx = canvas.getContext('2d')!;
  measureCtx.font = 'bold 30px JetBrains Mono, monospace';
  const textWidth = measureCtx.measureText(text).width;

  const width = Math.max(512, Math.ceil(textWidth + 96));
  const height = 96;
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'rgba(6, 12, 23, 0.92)';
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(12, 12, width - 24, height - 24, 14);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 30px JetBrains Mono, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, width * 0.5, height * 0.5 + 1);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set((width / 160) * scaleFactor, (height / 160) * scaleFactor, 1);
  sprite.renderOrder = 25;
  return sprite;
}

/**
 * Generates an offshore CAP-437 / NATO marine Flight Deck (Helideck) pad texture
 * with non-skid deck slate, crisp yellow Ø13m aiming circle, bold white H, perimeter ticks & TURTLE-01 stencil.
 */
export function createFlightDeckTexture(anisotropy = 4): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  // Dark non-skid flight deck base
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, 1024, 1024);

  // Non-skid fine mineral grit speckle
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 1024;
    const y = Math.random() * 1024;
    const v = 24 + Math.floor(Math.random() * 24);
    ctx.fillStyle = `rgba(${v}, ${v + 8}, ${v + 18}, 0.55)`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Subtle steel deck seam grid
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
  ctx.lineWidth = 2;
  for (let p = 64; p < 1024; p += 128) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 1024);
    ctx.moveTo(0, p);
    ctx.lineTo(1024, p);
    ctx.stroke();
  }

  // White dashed perimeter landing zone box
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 14;
  ctx.strokeRect(28, 28, 968, 968);

  // Corner yellow/black hazard chevrons
  ctx.fillStyle = '#facc15';
  const cSize = 56;
  ctx.fillRect(28, 28, cSize, 16);
  ctx.fillRect(28, 28, 16, cSize);
  ctx.fillRect(996 - cSize, 28, cSize, 16);
  ctx.fillRect(980, 28, 16, cSize);
  ctx.fillRect(28, 980, cSize, 16);
  ctx.fillRect(28, 996 - cSize, 16, cSize);
  ctx.fillRect(996 - cSize, 980, cSize, 16);
  ctx.fillRect(980, 996 - cSize, 16, cSize);

  // Outer white Touchdown Positioning Circle
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.9)';
  ctx.lineWidth = 16;
  ctx.beginPath();
  ctx.arc(512, 512, 430, 0, Math.PI * 2);
  ctx.stroke();

  // High-visibility CAP-437 Yellow Aiming Circle (TD/PM Circle)
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 38;
  ctx.beginPath();
  ctx.arc(512, 512, 345, 0, Math.PI * 2);
  ctx.stroke();

  // Centerline approach guide ticks
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(36, 498, 118, 28);
  ctx.fillRect(870, 498, 118, 28);

  // Bold White Helideck "H"
  ctx.fillStyle = '#ffffff';
  const barW = 68;
  const barH = 380;
  ctx.fillRect(342, 512 - barH / 2, barW, barH);
  ctx.fillRect(682 - barW, 512 - barH / 2, barW, barH);
  ctx.fillRect(342, 512 - 34, 340, 68);

  // Deck identification & weight-rating stencils
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 48px JetBrains Mono, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TURTLE-01 · FLIGHT DECK', 512, 84);
  ctx.fillStyle = '#facc15';
  ctx.font = 'bold 38px JetBrains Mono, monospace';
  ctx.fillText('24T HEAVY-LIFT · 8×40FT ISO', 512, 940);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
