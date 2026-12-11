export interface SbdbBody {
  id: string;
  name: string;
  shortName: string;
  kind: 'dwarf' | 'asteroid' | 'comet';
  aAU: number;
  e: number;
  iDeg: number;
  omDeg: number;
  wDeg: number;
  maDeg: number;
  periodDays: number;
  diameterKm: number | null;
  extent: string | null;
  rotPeriodHr: number | null;
  albedo: number | null;
  spec: string | null;
}

export interface ProbeDef {
  id: string;
  name: string;
  agency: string;
  target: string;
  au?: number;
  periodDays: number;
  e?: number;
  iDeg?: number;
  parentId?: string;
  orbitR?: number;
  desc: string;
  facts: string[];
}

export interface ConstellationsData {
  asterisms: Array<{ id: string; name: string; endpoints: number[][] }>;
  borders: number[][][];
  namedStars: Array<{ id: string; name: string; ra: number; dec: number; mag: number; spectral: string }>;
}

export interface ExoplanetHost {
  hostname: string;
  raDeg: number;
  decDeg: number;
  distPc: number | null;
  teffK: number;
  radSolar: number;
  massSolar: number;
  planets: Array<{ name: string; radEarth: number; periodDays: number; au: number; e: number }>;
}

export interface ExtraGalaxyDef {
  id: string;
  name: string;
  raDeg: number;
  decDeg: number;
  distMly: number;
  type: string;
  morphology: 'spiral' | 'barred-spiral' | 'elliptical' | 'irregular' | 'interacting';
  diameterLy: number;
}

export interface LoadedCosmosData {
  hipparcos: number[];
  constellations: ConstellationsData;
  minorBodies: { bodies: SbdbBody[]; probes: ProbeDef[] };
  exoplanets: ExoplanetHost[];
  extraGalaxies: ExtraGalaxyDef[];
}

async function fetchJson<T>(url: string, fallback: T): Promise<T> {
  try {
    const res = await fetch(url);
    if (!res.ok) return fallback;
    return (await res.json()) as T;
  } catch {
    return fallback;
  }
}

/**
 * Silently loads real astronomical catalogs from `public/data/` after
 * initial Solar System render so Frame 1 stays instantaneous and zero
 * external API calls happen at runtime.
 */
export async function loadCosmosDataSilently(): Promise<LoadedCosmosData> {
  const [hipparcos, constellations, minorBodies, exoplanets, extraGalaxies] = await Promise.all([
    fetchJson<number[]>('/data/hipparcos-stars.json', []),
    fetchJson<ConstellationsData>('/data/constellations.json', { asterisms: [], borders: [], namedStars: [] }),
    fetchJson<{ bodies: SbdbBody[]; probes: ProbeDef[] }>('/data/solar-minor-bodies.json', { bodies: [], probes: [] }),
    fetchJson<ExoplanetHost[]>('/data/exoplanet-systems.json', []),
    fetchJson<ExtraGalaxyDef[]>('/data/extra-galaxies.json', []),
  ]);
  return { hipparcos, constellations, minorBodies, exoplanets, extraGalaxies };
}
