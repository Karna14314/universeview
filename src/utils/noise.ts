/**
 * Seeded RNG and 3D value noise, ported from the legacy planet factory
 * (`createRng` / `createNoise3D`, legacy lines 24546–24600). Techniques are
 * preserved exactly: sfc-style integer hash RNG, permuted value noise with
 * smoothstep interpolation, fbm and ridged fbm.
 */
export type RgbTriple = [number, number, number];

export function createRng(seed: number): () => number {
  let a = (Number(seed) || 1337) >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Noise3D {
  noise: (x: number, y: number, z: number) => number;
  fbm: (x: number, y: number, z: number, octaves?: number) => number;
  ridged: (x: number, y: number, z: number, octaves?: number) => number;
}

export function createNoise3D(seed: number): Noise3D {
  const rng = createRng(seed);
  const perm = new Uint8Array(512);
  const vals = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    perm[i] = i;
    vals[i] = rng();
  }
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = perm[i];
    perm[i] = perm[j];
    perm[j] = tmp;
  }
  for (let i = 0; i < 256; i++) perm[i + 256] = perm[i];

  function noise(x: number, y: number, z: number): number {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const iz = Math.floor(z);
    const dx = x - ix;
    const dy = y - iy;
    const dz = z - iz;
    const fx = dx * dx * (3 - 2 * dx);
    const fy = dy * dy * (3 - 2 * dy);
    const fz = dz * dz * (3 - 2 * dz);
    const x0 = ix & 255;
    const x1 = (ix + 1) & 255;
    const y0 = iy & 255;
    const y1 = (iy + 1) & 255;
    const z0 = iz & 255;
    const z1 = (iz + 1) & 255;
    const p00 = perm[(perm[x0] + y0) & 255];
    const p10 = perm[(perm[x1] + y0) & 255];
    const p01 = perm[(perm[x0] + y1) & 255];
    const p11 = perm[(perm[x1] + y1) & 255];
    const n000 = vals[perm[(p00 + z0) & 255]];
    const n100 = vals[perm[(p10 + z0) & 255]];
    const n010 = vals[perm[(p01 + z0) & 255]];
    const n110 = vals[perm[(p11 + z0) & 255]];
    const n001 = vals[perm[(p00 + z1) & 255]];
    const n101 = vals[perm[(p10 + z1) & 255]];
    const n011 = vals[perm[(p01 + z1) & 255]];
    const n111 = vals[perm[(p11 + z1) & 255]];
    const nx00 = n000 + (n100 - n000) * fx;
    const nx10 = n010 + (n110 - n010) * fx;
    const nx01 = n001 + (n101 - n001) * fx;
    const nx11 = n011 + (n111 - n011) * fx;
    const nxy0 = nx00 + (nx10 - nx00) * fy;
    const nxy1 = nx01 + (nx11 - nx01) * fy;
    return nxy0 + (nxy1 - nxy0) * fz;
  }

  function fbm(x: number, y: number, z: number, octaves = 4): number {
    let sum = 0;
    let amp = 0.5;
    let freq = 1.0;
    let norm = 0;
    for (let i = 0; i < octaves; i++) {
      sum += amp * noise(x * freq, y * freq, z * freq);
      norm += amp;
      amp *= 0.5;
      freq *= 2.04;
    }
    return sum / norm;
  }

  function ridged(x: number, y: number, z: number, octaves = 3): number {
    let sum = 0;
    let amp = 0.5;
    let freq = 1.0;
    let norm = 0;
    for (let i = 0; i < octaves; i++) {
      const nn = 1.0 - Math.abs(noise(x * freq, y * freq, z * freq) * 2.0 - 1.0);
      sum += amp * nn * nn;
      norm += amp;
      amp *= 0.5;
      freq *= 2.1;
    }
    return sum / norm;
  }

  return { noise, fbm, ridged };
}

export function lerpRGB(c1: RgbTriple, c2: RgbTriple, t: number): RgbTriple {
  const k = Math.max(0, Math.min(1, t));
  return [c1[0] + (c2[0] - c1[0]) * k, c1[1] + (c2[1] - c1[1]) * k, c1[2] + (c2[2] - c1[2]) * k];
}

export function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

/** Deterministic small seed derived from a body id, for stable per-body art. */
export function seedFromId(id: string): number {
  let hash = 2166136261;
  for (let i = 0; i < id.length; i++) {
    hash ^= id.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % 100000;
}
