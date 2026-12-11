import * as THREE from 'three';
import { clamp01, createNoise3D, createRng } from './noise';
import type { RgbTriple } from './noise';

/**
 * Cloud-layer and planetary-ring canvas textures, ported from the legacy
 * factory (`generateCloudTexture` lines 24897–24914 and
 * `generateRingTexture` 24916–24935). Widths are caller-scaled by
 * `QualityProfile.particleMultiplier`.
 */

export function generateCloudTexture(
  seed: number,
  width: number,
  height: number,
  tint: RgbTriple = [235, 248, 255],
  densityBias = 0.52,
): THREE.CanvasTexture {
  const n3 = createNoise3D(seed + 404);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas context unavailable');
  const img = ctx.createImageData(width, height);
  for (let py = 0; py < height; py++) {
    const phi = (py / (height - 1)) * Math.PI;
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);
    for (let px = 0; px < width; px++) {
      const theta = (px / width) * Math.PI * 2;
      const nn = n3.fbm(sinPhi * Math.cos(theta) * 3.8, cosPhi * 3.8, sinPhi * Math.sin(theta) * 3.8, 3);
      const alpha = Math.max(0, (nn - densityBias) / (1 - densityBias));
      const idx = (py * width + px) * 4;
      img.data[idx] = tint[0];
      img.data[idx + 1] = tint[1];
      img.data[idx + 2] = tint[2];
      img.data[idx + 3] = Math.floor(Math.pow(alpha, 1.25) * 218);
    }
  }
  ctx.putImageData(img, 0, 0);
  return new THREE.CanvasTexture(canvas);
}

export function generateRingTexture(
  seed: number,
  colorHex: THREE.ColorRepresentation,
  isSaturn: boolean,
  width = 512,
): THREE.CanvasTexture {
  const rng = createRng(seed + 909);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = 16;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas context unavailable');
  const base = new THREE.Color(colorHex);
  for (let x = 0; x < width; x++) {
    const u = x / (width - 1);
    const edge = Math.sin(u * Math.PI);
    let gap = 1.0;
    let band = 0.45 + 0.55 * Math.sin(u * 48 + rng() * 1.4) * Math.cos(u * 21);
    if (isSaturn) {
      gap = u > 0.58 && u < 0.66 ? 0.06 : u > 0.87 && u < 0.895 ? 0.14 : u < 0.22 ? 0.42 : 1.0;
      band = 0.55 + 0.45 * Math.sin(u * 82) * Math.cos(u * 31);
    } else {
      gap = (u > 0.56 && u < 0.62) || (u > 0.28 && u < 0.31) ? 0.12 : 1.0;
    }
    const a = clamp01(edge * Math.abs(band) * gap * (isSaturn ? 0.94 : 0.85));
    ctx.fillStyle = `rgba(${Math.floor(base.r * 255 * (0.82 + rng() * 0.18))},${Math.floor(base.g * 255 * (0.82 + rng() * 0.18))},${Math.floor(base.b * 255 * (0.82 + rng() * 0.18))},${a.toFixed(3)})`;
    ctx.fillRect(x, 0, 1, 16);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
