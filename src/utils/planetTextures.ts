import * as THREE from 'three';
import { clamp01, createNoise3D, createRng, lerpRGB } from './noise';
import type { Noise3D, RgbTriple } from './noise';

/**
 * Procedural planet maps, ported from the legacy factory
 * (`generatePlanetMaps` legacy lines 24647–24895, `generateCloudTexture`
 * 24897–24914, `generateRingTexture` 24916–24935). Same techniques: seeded
 * 3D fbm/ridged noise sampled on the sphere, per-preset painting (Earth
 * continent polygons, crater fields, banded gas giants, Great Red Spot),
 * and parallel diffuse/bump/roughness(/emissive) canvas maps.
 */

interface Crater {
  x: number;
  y: number;
  z: number;
  r: number;
}

function createCraterList(rng: () => number, count: number): Crater[] {
  const craters: Crater[] = [];
  for (let i = 0; i < count; i++) {
    const theta = rng() * Math.PI * 2;
    const phi = Math.acos(2 * rng() - 1);
    craters.push({
      x: Math.sin(phi) * Math.cos(theta),
      y: Math.cos(phi),
      z: Math.sin(phi) * Math.sin(theta),
      r: 0.05 + rng() * 0.14,
    });
  }
  return craters;
}

function evalCraters(craters: Crater[], nx: number, ny: number, nz: number): number {
  let delta = 0;
  for (const cr of craters) {
    const dx = nx - cr.x;
    const dy = ny - cr.y;
    const dz = nz - cr.z;
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d < cr.r) {
      const q = d / cr.r;
      delta += q < 0.78 ? -0.25 * (1 - q / 0.78) : 0.14 * Math.sin(((q - 0.78) / 0.22) * Math.PI);
    }
  }
  return delta;
}

const EARTH_CONTINENTS: Array<Array<[number, number]>> = [
  [[-168, 68], [-140, 70], [-125, 55], [-123, 40], [-110, 25], [-95, 18], [-82, 25], [-80, 45], [-65, 50], [-75, 62], [-100, 72]],
  [[-80, 10], [-65, 8], [-50, 0], [-40, -15], [-55, -35], [-70, -55], [-75, -20]],
  [[-18, 35], [10, 37], [32, 30], [42, 10], [35, -10], [20, -35], [10, -30], [0, -5], [-15, 15]],
  [[-10, 36], [0, 50], [30, 60], [60, 70], [100, 75], [140, 65], [160, 55], [140, 40], [120, 25], [105, 10], [80, 25], [60, 25], [40, 35], [20, 35]],
  [[112, -12], [135, -10], [153, -25], [145, -38], [120, -35]],
  [[-55, 60], [-45, 75], [-25, 80], [-20, 65], [-40, 60]],
  [[45, -13], [50, -16], [48, -25], [43, -22]],
];

function pointInEarthPoly(lon: number, lat: number): boolean {
  for (const poly of EARTH_CONTINENTS) {
    let inside = false;
    for (let a = 0, b = poly.length - 1; a < poly.length; b = a++) {
      const xi = poly[a][0];
      const yi = poly[a][1];
      const xj = poly[b][0];
      const yj = poly[b][1];
      if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
    }
    if (inside) return true;
  }
  return false;
}

interface CanvasData {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  img: ImageData;
}

function createCanvasData(width: number, height: number): CanvasData {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas context unavailable');
  return { canvas, ctx, img: ctx.createImageData(width, height) };
}

export interface SolarPlanetMaps {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture | null;
}

interface PaintedPixel {
  rgb: RgbTriple;
  bump: number;
  rough: number;
  em: RgbTriple;
}

function paintPixel(
  preset: string,
  biome: string,
  n3: Noise3D,
  craters: Crater[],
  nx: number,
  ny: number,
  nz: number,
  lonDeg: number,
  latDeg: number,
): PaintedPixel {
  let rgb: RgbTriple = [128, 128, 128];
  let bump = 0.5;
  let rough = 0.85;
  let em: RgbTriple = [0, 0, 0];

  if (preset === 'mercury' || preset === 'moon' || preset === 'ceres' || preset === 'callisto') {
    const base = n3.fbm(nx * 3.1, ny * 3.1, nz * 3.1, 4);
    const h = clamp01(base * 0.68 + evalCraters(craters, nx, ny, nz) + 0.14);
    if (preset === 'mercury') rgb = lerpRGB([74, 70, 68], [164, 156, 146], h);
    else if (preset === 'moon') rgb = lerpRGB([95, 98, 102], [204, 206, 208], h * (base < 0.45 ? 0.62 : 1.0));
    else if (preset === 'ceres') {
      rgb = lerpRGB([68, 70, 74], [136, 138, 142], h);
      const dOcc = Math.hypot((lonDeg - 40) / 10, (latDeg - 19) / 10);
      if (dOcc < 0.55) rgb = lerpRGB(rgb, [238, 244, 250], 1.0 - dOcc / 0.55);
    } else rgb = lerpRGB([64, 58, 52], [156, 144, 126], h);
    bump = h;
    rough = 0.92;
  } else if (preset === 'venus') {
    const swirl = n3.fbm(nx * 2.4 + ny * 0.9, ny * 3.2, nz * 2.4, 3);
    const band = Math.sin((ny * 5.2 + swirl * 2.1) * Math.PI) * 0.5 + 0.5;
    rgb = lerpRGB([194, 152, 86], [244, 224, 166], band * 0.65 + swirl * 0.35);
    bump = 0.45 + band * 0.08;
    rough = 0.65;
  } else if (preset === 'earth') {
    const detail = n3.fbm(nx * 6.8 + 1.2, ny * 6.8 - 0.5, nz * 6.8 + 0.8, 4);
    const elevNoise = n3.ridged(nx * 5.4, ny * 5.4, nz * 5.4, 3);
    const absLat = Math.abs(latDeg);
    const warpLon = lonDeg + (detail - 0.5) * 14.0;
    const warpLat = latDeg + (detail - 0.5) * 9.0;
    const isLand = pointInEarthPoly(warpLon, warpLat) || (detail > 0.77 && absLat < 62);
    const shelf =
      !isLand &&
      (pointInEarthPoly(warpLon + 4, warpLat) || pointInEarthPoly(warpLon - 4, warpLat) ||
        pointInEarthPoly(warpLon, warpLat + 4) || pointInEarthPoly(warpLon, warpLat - 4));
    if (absLat > 70 - detail * 7.0) {
      rgb = [236, 245, 252];
      bump = 0.56;
      rough = 0.38;
    } else if (!isLand) {
      const depthT = shelf ? 0.88 : Math.pow(detail, 1.35) * 0.58;
      rgb = lerpRGB([7, 30, 84], [26, 134, 192], depthT);
      bump = 0.16;
      rough = 0.16;
    } else {
      const elev = Math.min(1, detail * 0.55 + elevNoise * 0.45);
      const aridBand = Math.max(0, 1 - Math.abs(absLat - 25) / 20) * (detail > 0.44 ? 1.0 : 0.35);
      const forest = lerpRGB([30, 102, 52], [86, 146, 68], detail);
      rgb = lerpRGB(lerpRGB(forest, [198, 168, 114], Math.min(1, aridBand * 1.15)), [222, 228, 234], Math.max(0, elev - 0.72) * 3.2);
      bump = 0.38 + elev * 0.58;
      rough = 0.78;
      if (elev < 0.56 && detail > 0.58 && absLat < 62) {
        const glow = (detail - 0.58) * 2.2;
        em = [255 * glow, 195 * glow, 105 * glow];
      }
    }
  } else if (preset === 'mars') {
    const base = n3.fbm(nx * 2.8, ny * 2.8, nz * 2.8, 4);
    const ridge = n3.ridged(nx * 5.0 + 1.1, ny * 5.0, nz * 5.0, 3);
    const valles = Math.abs(latDeg + 12 - Math.sin(lonDeg * 0.08) * 4) < 3.6 && lonDeg > -95 && lonDeg < -40;
    if (Math.abs(latDeg) > 74 - base * 5.0) {
      rgb = [238, 232, 226];
      bump = 0.7;
      rough = 0.44;
    } else {
      const h = clamp01(base * 0.72 + (1 - ridge) * 0.2 - (valles ? 0.38 : 0));
      rgb = h < 0.44 ? lerpRGB([66, 28, 20], [156, 66, 36], h / 0.44) : lerpRGB([156, 66, 36], [220, 126, 74], (h - 0.44) / 0.56);
      bump = h;
      rough = 0.88;
    }
  } else if (preset === 'jupiter') {
    const turb = n3.fbm(nx * 3.8, ny * 3.8, nz * 3.8, 4);
    const band = Math.sin((ny * 9.5 + (turb - 0.5) * 1.4) * Math.PI) * 0.5 + 0.5;
    const fine = Math.cos(ny * 22.0 + turb * 3.0) * 0.5 + 0.5;
    rgb = lerpRGB([148, 92, 62], [240, 224, 194], band * 0.7 + fine * 0.3);
    if (Math.abs(ny) > 0.72) rgb = lerpRGB(rgb, [118, 108, 102], (Math.abs(ny) - 0.72) * 2.6);
    const dLat = (latDeg + 22) / 9.5;
    const dLon = (lonDeg - 25) / 18;
    const d2 = dLat * dLat + dLon * dLon;
    if (d2 < 1.35 && d2 >= 1.0) rgb = lerpRGB(rgb, [245, 222, 186], (1.35 - d2) * 2.1);
    if (d2 < 1.0) rgb = lerpRGB(rgb, [204, 68, 40], (1.0 - d2) * 0.94);
    bump = 0.5 + band * 0.08;
    rough = 0.62;
  } else if (preset === 'saturn') {
    const turb = n3.fbm(nx * 3.0, ny * 3.0, nz * 3.0, 3);
    const band = Math.sin((ny * 10.5 + (turb - 0.5) * 0.6) * Math.PI) * 0.5 + 0.5;
    rgb = lerpRGB([188, 158, 108], [242, 225, 176], band);
    bump = 0.5;
    rough = 0.64;
  } else if (preset === 'uranus') {
    const haze = n3.fbm(nx * 2.4, ny * 2.4, nz * 2.4, 3);
    rgb = lerpRGB([126, 206, 218], [176, 238, 242], (Math.sin((ny * 4.0 + haze * 0.4) * Math.PI) * 0.5 + 0.5) * 0.6 + haze * 0.4);
    bump = 0.5;
    rough = 0.55;
  } else if (preset === 'neptune') {
    const turb = n3.fbm(nx * 3.4, ny * 3.4, nz * 3.4, 3);
    const band = Math.sin((ny * 6.5 + turb * 1.1) * Math.PI) * 0.5 + 0.5;
    rgb = lerpRGB([32, 72, 168], [62, 124, 226], band);
    const gds = Math.pow((latDeg + 20) / 10, 2) + Math.pow((lonDeg + 15) / 16, 2);
    if (gds < 1.0) rgb = lerpRGB(rgb, [14, 28, 86], (1.0 - gds) * 0.85);
    if (turb > 0.72 && Math.abs(ny) < 0.6) rgb = lerpRGB(rgb, [215, 238, 255], (turb - 0.72) * 2.8);
    bump = 0.5;
    rough = 0.54;
  } else if (preset === 'pluto') {
    const f = n3.fbm(nx * 2.8, ny * 2.8, nz * 2.8, 3);
    rgb = lerpRGB([92, 50, 42], [202, 182, 162], f);
    const hX = (lonDeg - 20) / 26;
    const hY = (latDeg - 10) / 22;
    if (hX * hX + Math.pow(hY - Math.sqrt(Math.min(1, Math.abs(hX))) * 0.55, 2) < 1.0) rgb = lerpRGB(rgb, [242, 234, 220], 0.9);
    bump = 0.45 + f * 0.35;
    rough = 0.72;
  } else if (preset === 'io') {
    const f = n3.fbm(nx * 3.6, ny * 3.6, nz * 3.6, 3);
    const cal = n3.ridged(nx * 5.2, ny * 5.2, nz * 5.2, 3);
    rgb = lerpRGB([224, 184, 52], [204, 108, 34], f);
    if (cal > 0.76) {
      rgb = [28, 22, 18];
      em = [255, 110, 20];
    }
    bump = 0.4 + f * 0.35;
    rough = 0.84;
  } else if (preset === 'europa' || preset === 'enceladus') {
    const ice = n3.fbm(nx * 3.2, ny * 3.2, nz * 3.2, 3);
    const cracks = n3.ridged(nx * 6.8, ny * 6.8, nz * 6.8, 3);
    const line = cracks > 0.74 ? (cracks - 0.74) / 0.26 : 0;
    rgb = lerpRGB(
      preset === 'enceladus' ? [232, 246, 255] : [224, 232, 238],
      preset === 'enceladus' ? [86, 178, 232] : [142, 92, 68],
      Math.min(1, line * 0.95),
    );
    bump = 0.65 - line * 0.35 + ice * 0.15;
    rough = 0.28 + line * 0.35;
  } else if (preset === 'titan') {
    const haze = n3.fbm(nx * 2.5, ny * 2.5, nz * 2.5, 3);
    rgb = lerpRGB([188, 128, 52], [232, 174, 88], haze);
    bump = 0.5;
    rough = 0.72;
  } else if (preset === 'ganymede' || preset === 'charon') {
    const f = n3.fbm(nx * 3.4, ny * 3.4, nz * 3.4, 3);
    rgb = preset === 'charon' ? lerpRGB([102, 96, 98], [168, 164, 162], f) : lerpRGB([96, 90, 82], [186, 178, 164], f);
    bump = 0.4 + f * 0.45;
    rough = 0.82;
  } else if (biome === 'ocean') {
    const cont = n3.fbm(nx * 2.1, ny * 2.1, nz * 2.1, 3);
    if (cont < 0.54) {
      rgb = lerpRGB([6, 24, 62], [22, 148, 178], Math.pow(cont / 0.54, 1.5));
      bump = 0.25;
      rough = 0.22;
    } else {
      const elev = Math.min(1, (cont - 0.54) / 0.46);
      rgb = lerpRGB(lerpRGB([194, 178, 128], [52, 118, 78], Math.min(1, elev * 2.2)), [220, 230, 235], Math.max(0, elev - 0.65) * 2.5);
      bump = 0.4 + elev * 0.55;
      rough = 0.78;
    }
  } else if (biome === 'volcanic') {
    const crust = n3.fbm(nx * 3.0, ny * 3.0, nz * 3.0, 3);
    const cracks = n3.ridged(nx * 5.2 + 1.4, ny * 5.2, nz * 5.2, 3);
    const lavaMask = Math.max(0, (cracks - 0.68) / 0.32);
    const rockCol = lerpRGB([22, 16, 18], [62, 34, 30], crust);
    const lavaCol = lerpRGB([255, 68, 12], [255, 204, 64], lavaMask);
    rgb = lerpRGB(rockCol, lavaCol, lavaMask);
    em = [lavaCol[0] * lavaMask * 0.9, lavaCol[1] * lavaMask * 0.9, lavaCol[2] * lavaMask * 0.4];
    bump = (1 - lavaMask) * crust;
    rough = lavaMask > 0.1 ? 0.35 : 0.92;
  } else if (biome === 'gas') {
    const turb = n3.fbm(nx * 3.4, ny * 3.4, nz * 3.4, 3);
    const band = Math.sin((ny * 7.5 + (turb - 0.5) * 2.2) * Math.PI) * 0.5 + 0.5;
    rgb = lerpRGB([118, 74, 52], [225, 178, 118], band);
    bump = 0.5 + band * 0.1;
    rough = 0.62;
  } else if (biome === 'ice') {
    const frost = n3.fbm(nx * 3.2, ny * 3.2, nz * 3.2, 3);
    const crack = n3.ridged(nx * 6.2, ny * 6.2, nz * 6.2, 3);
    const crevice = crack > 0.74 ? (crack - 0.74) / 0.26 : 0;
    rgb = lerpRGB(lerpRGB([165, 208, 232], [240, 250, 255], frost), [42, 110, 158], crevice * 0.85);
    bump = 0.65 - crevice * 0.5 + frost * 0.2;
    rough = 0.32 + crevice * 0.4;
  } else {
    const base = n3.fbm(nx * 2.6, ny * 2.6, nz * 2.6, 3);
    const canyon = n3.ridged(nx * 4.5 + 3.1, ny * 4.5, nz * 4.5, 3);
    const h = clamp01(base * 0.65 + (1 - canyon) * 0.25 + evalCraters(craters, nx, ny, nz));
    rgb = h < 0.45 ? lerpRGB([68, 36, 26], [152, 74, 38], h / 0.45) : lerpRGB([152, 74, 38], [212, 134, 72], (h - 0.45) / 0.55);
    bump = h;
    rough = 0.88;
  }

  return { rgb, bump, rough, em };
}

export function generateSolarPlanetMaps(
  preset: string,
  biome: string,
  seed: number,
  width: number,
  height: number,
): SolarPlanetMaps {
  const n3 = createNoise3D(seed);
  const rng = createRng(seed + 77);
  const diff = createCanvasData(width, height);
  const bumpC = createCanvasData(width, height);
  const roughC = createCanvasData(width, height);
  const needsEmissive = biome === 'volcanic' || preset === 'earth' || preset === 'io';
  const emissiveC = needsEmissive ? createCanvasData(width, height) : null;

  const craterCount =
    preset === 'mercury' || preset === 'moon' || preset === 'callisto' || preset === 'ceres'
      ? 32
      : biome === 'rocky'
        ? 18
        : 0;
  const craters = craterCount > 0 ? createCraterList(rng, craterCount) : [];

  for (let py = 0; py < height; py++) {
    const phi = (py / (height - 1)) * Math.PI;
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);
    const latDeg = 90 - (py / (height - 1)) * 180;
    for (let px = 0; px < width; px++) {
      const theta = (px / width) * Math.PI * 2;
      const lonDeg = (px / width) * 360 - 180;
      const nx = sinPhi * Math.cos(theta);
      const ny = cosPhi;
      const nz = sinPhi * Math.sin(theta);
      const idx = (py * width + px) * 4;
      const { rgb, bump, rough, em } = paintPixel(preset, biome, n3, craters, nx, ny, nz, lonDeg, latDeg);

      diff.img.data[idx] = rgb[0];
      diff.img.data[idx + 1] = rgb[1];
      diff.img.data[idx + 2] = rgb[2];
      diff.img.data[idx + 3] = 255;
      const bVal = Math.floor(clamp01(bump) * 255);
      bumpC.img.data[idx] = bVal;
      bumpC.img.data[idx + 1] = bVal;
      bumpC.img.data[idx + 2] = bVal;
      bumpC.img.data[idx + 3] = 255;
      const rVal = Math.floor(clamp01(rough) * 255);
      roughC.img.data[idx] = rVal;
      roughC.img.data[idx + 1] = rVal;
      roughC.img.data[idx + 2] = rVal;
      roughC.img.data[idx + 3] = 255;
      if (emissiveC) {
        emissiveC.img.data[idx] = Math.min(255, em[0]);
        emissiveC.img.data[idx + 1] = Math.min(255, em[1]);
        emissiveC.img.data[idx + 2] = Math.min(255, em[2]);
        emissiveC.img.data[idx + 3] = 255;
      }
    }
  }
  diff.ctx.putImageData(diff.img, 0, 0);
  bumpC.ctx.putImageData(bumpC.img, 0, 0);
  roughC.ctx.putImageData(roughC.img, 0, 0);
  if (emissiveC) emissiveC.ctx.putImageData(emissiveC.img, 0, 0);

  const map = new THREE.CanvasTexture(diff.canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bumpC.canvas);
  const roughnessMap = new THREE.CanvasTexture(roughC.canvas);
  let emissiveMap: THREE.CanvasTexture | null = null;
  if (emissiveC) {
    emissiveMap = new THREE.CanvasTexture(emissiveC.canvas);
    emissiveMap.colorSpace = THREE.SRGBColorSpace;
  }
  return { map, bumpMap, roughnessMap, emissiveMap };
}


