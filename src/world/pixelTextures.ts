import * as THREE from 'three';

function makeSeededRand(seedInit: number): () => number {
  let s = seedInit;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function finalizePixelTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

/**
 * 4-band stepped toon gradient map with NearestFilter for crisp 3D pixel-art shading.
 */
export function createPixelToonGradient(): THREE.DataTexture {
  const data = new Uint8Array([
    88, 88, 88, 255,
    148, 148, 148, 255,
    210, 210, 210, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Crisp 32x32 pixel-art forest ground tile with grass blades, mossy stones, and tiny blossoms.
 */
export function createPixelGroundTexture(): THREE.CanvasTexture {
  const size = 32;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = makeSeededRand(1337);

  // Base deep forest turf
  const grassPalette = ['#163529', '#1c4232', '#22503a', '#193b2d', '#285c42'];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = Math.floor(rand() * grassPalette.length);
      ctx.fillStyle = grassPalette[n];
      ctx.fillRect(x, y, 1, 1);
    }
  }

  // Pixel grass tufts (2-3px highlights)
  for (let i = 0; i < 24; i++) {
    const gx = Math.floor(rand() * size);
    const gy = Math.floor(rand() * size);
    ctx.fillStyle = rand() > 0.4 ? '#31704d' : '#3d865b';
    ctx.fillRect(gx, gy, 1, 1);
    if (rand() > 0.45) {
      ctx.fillRect((gx + 1) % size, gy, 1, 1);
    }
  }

  // Stepping stones / mossy cobbles (crisp 3x2 / 4x3 pixel clusters)
  const stones = [
    { x: 4, y: 5, w: 4, h: 3 },
    { x: 18, y: 9, w: 3, h: 3 },
    { x: 11, y: 21, w: 4, h: 2 },
    { x: 25, y: 24, w: 3, h: 3 },
  ];
  for (const st of stones) {
    // Dark outline shadow
    ctx.fillStyle = '#0f2021';
    ctx.fillRect(st.x, st.y + st.h, st.w, 1);
    // Stone body
    ctx.fillStyle = '#3f535e';
    ctx.fillRect(st.x, st.y, st.w, st.h);
    // Top-left pixel highlight
    ctx.fillStyle = '#607a87';
    ctx.fillRect(st.x, st.y, st.w - 1, 1);
    // Moss pixel
    ctx.fillStyle = '#2d7a4f';
    ctx.fillRect(st.x + st.w - 1, st.y, 1, 1);
  }

  // Scattered autumn/glow specks for visual velocity cues while moving
  const specks = ['#9e5b32', '#c27a3a', '#2da68d'];
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = specks[i % specks.length];
    ctx.fillRect(Math.floor(rand() * size), Math.floor(rand() * size), 1, 1);
  }

  return finalizePixelTexture(canvas, 34, 34);
}

/**
 * Crisp 16x16 pixel-art tree bark texture.
 */
export function createPixelBarkTexture(): THREE.CanvasTexture {
  const size = 16;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = makeSeededRand(2029);

  const barkCols = ['#3d2a1f', '#4c3426', '#5c402f', '#312118'];
  for (let x = 0; x < size; x++) {
    const colBase = barkCols[x % barkCols.length];
    for (let y = 0; y < size; y++) {
      ctx.fillStyle = rand() > 0.72 ? barkCols[Math.floor(rand() * barkCols.length)] : colBase;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return finalizePixelTexture(canvas, 1, 2);
}

/**
 * Crisp 16x16 pixel-art leaf / foliage texture.
 */
export function createPixelFoliageTexture(palette: string[]): THREE.CanvasTexture {
  const size = 16;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = makeSeededRand(9001 + palette[0].charCodeAt(1));

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const checker = (x + y) % 2 === 0;
      const idx = checker
        ? Math.floor(rand() * Math.min(2, palette.length))
        : Math.floor(rand() * palette.length);
      ctx.fillStyle = palette[idx];
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return finalizePixelTexture(canvas, 1, 1);
}

/**
 * Crisp 16x16 pixel-art mossy stone texture.
 */
export function createPixelRockTexture(): THREE.CanvasTexture {
  const size = 16;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = makeSeededRand(7741);

  const rockCols = ['#4b5c69', '#5a6e7d', '#3c4a54', '#6b8291'];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      ctx.fillStyle = rockCols[Math.floor(rand() * rockCols.length)];
      ctx.fillRect(x, y, 1, 1);
    }
  }
  // Pixel cracks
  ctx.fillStyle = '#2b363e';
  ctx.fillRect(3, 4, 4, 1);
  ctx.fillRect(6, 5, 1, 3);
  ctx.fillRect(10, 9, 3, 1);
  ctx.fillRect(12, 10, 1, 3);

  return finalizePixelTexture(canvas, 1, 1);
}

/**
 * Crisp 16x16 pixel-art armor/metal panel texture for voxel heroes & enemies.
 */
export function createPixelArmorTexture(): THREE.CanvasTexture {
  const size = 16;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#e6eef5';
  ctx.fillRect(0, 0, size, size);

  // Subtle pixel panel seam & rivet shading (multiplies cleanly with material.color)
  ctx.fillStyle = '#c4d2de';
  ctx.fillRect(0, 0, size, 1);
  ctx.fillRect(0, 0, 1, size);
  ctx.fillStyle = '#a8bac9';
  ctx.fillRect(0, size - 1, size, 1);
  ctx.fillRect(size - 1, 0, 1, size);
  ctx.fillRect(2, 2, 1, 1);
  ctx.fillRect(size - 3, 2, 1, 1);
  ctx.fillRect(2, size - 3, 1, 1);
  ctx.fillRect(size - 3, size - 3, 1, 1);

  return finalizePixelTexture(canvas, 1, 1);
}
