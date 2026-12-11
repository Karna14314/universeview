import type { KeplerOrbit } from '../utils/orbitalMechanics';

/**
 * Legacy Solar System runtime specs, transcribed verbatim from
 * `installStarSystems` in `_reference/legacy-30k.html` (see
 * `_reference/solar-visual-audit.md` §3b):
 * - Sun spec: lines 25430–25439
 * - `solarPlanets` array: lines 25441–25452 (one object per planet)
 * - Moon specs: lines 25471–25519
 * - Wiring (orbit derivation, seed `round(au*1000)+17`, opacities): 25454–25469
 *
 * These authored legacy values (radii, AU, periods, colours) are used as-is
 * for the 1:1 recreation; `src/data/astronomy-facts.json` remains the
 * precise-values catalog for non-visual reference.
 */

export type LegacyAtmo = false | { color: number; intensity: number };

export interface LegacyRings {
  inner: number;
  outer: number;
  color: number;
  opacity: number;
}

export const LEGACY_SUN_SPEC = {
  radius: 6.5,
  colorCore: 0xfff8df,
  colorEdge: 0xff8c28,
  colorCorona: 0xffc864,
  lightIntensity: 4.5,
  lightDistance: 650,
  viewDistance: 36,
} as const;

export interface LegacyPlanetSpec {
  id: string;
  preset: string;
  type: string;
  au: number;
  period: number;
  e: number;
  iDeg: number;
  /** Authored render radius (legacy `r`). */
  r: number;
  tiltDeg: number;
  m0: number;
  /** Legacy factory `rotationSpeed` (rad/sim-day). */
  rot: number;
  orbitCol: number;
  clouds: boolean;
  atmo: LegacyAtmo;
  rings?: LegacyRings;
  viewDist: number;
}

export const LEGACY_SOLAR_PLANETS: LegacyPlanetSpec[] = [
  { id: 'mercury', preset: 'mercury', type: 'rocky', au: 0.387, period: 88.0, e: 0.206, iDeg: 7.0, r: 0.85, tiltDeg: 0.03, m0: 0.3, rot: 0.06, orbitCol: 0x9ca3af, clouds: false, atmo: false, viewDist: 5.5 },
  { id: 'venus', preset: 'venus', type: 'rocky', au: 0.723, period: 224.7, e: 0.007, iDeg: 3.39, r: 1.42, tiltDeg: 177.3, m0: 1.9, rot: -0.02, orbitCol: 0xfcd34d, clouds: true, atmo: { color: 0xf6cf74, intensity: 1.05 }, viewDist: 7.5 },
  { id: 'earth', preset: 'earth', type: 'ocean', au: 1.0, period: 365.25, e: 0.017, iDeg: 0.0, r: 1.5, tiltDeg: 23.44, m0: 3.2, rot: 0.42, orbitCol: 0x38bdf8, clouds: true, atmo: { color: 0x4fb8ff, intensity: 1.0 }, viewDist: 8.5 },
  { id: 'mars', preset: 'mars', type: 'rocky', au: 1.524, period: 687.0, e: 0.094, iDeg: 1.85, r: 1.05, tiltDeg: 25.19, m0: 4.5, rot: 0.4, orbitCol: 0xe87948, clouds: false, atmo: { color: 0xe68b5a, intensity: 0.45 }, viewDist: 6.5 },
  { id: 'ceres', preset: 'ceres', type: 'rocky', au: 2.77, period: 1680.0, e: 0.076, iDeg: 10.6, r: 0.48, tiltDeg: 4.0, m0: 2.5, rot: 0.65, orbitCol: 0x94a3b8, clouds: false, atmo: false, viewDist: 5.0 },
  { id: 'jupiter', preset: 'jupiter', type: 'gas', au: 5.2, period: 4331.0, e: 0.049, iDeg: 1.31, r: 5.2, tiltDeg: 3.13, m0: 0.8, rot: 0.85, orbitCol: 0xe8b95a, clouds: false, atmo: { color: 0xe8c48e, intensity: 0.72 }, viewDist: 25 },
  { id: 'saturn', preset: 'saturn', type: 'gas', au: 9.57, period: 10747.0, e: 0.052, iDeg: 2.49, r: 4.4, tiltDeg: 26.73, m0: 2.9, rot: 0.78, orbitCol: 0xfde68a, clouds: false, atmo: { color: 0xf2d99b, intensity: 0.65 }, rings: { inner: 6.1, outer: 10.8, color: 0xe8dcc2, opacity: 0.94 }, viewDist: 26 },
  { id: 'uranus', preset: 'uranus', type: 'gas', au: 19.17, period: 30589.0, e: 0.047, iDeg: 0.77, r: 3.1, tiltDeg: 97.77, m0: 4.2, rot: -0.5, orbitCol: 0x67e8f9, clouds: false, atmo: { color: 0x99f6e4, intensity: 0.78 }, rings: { inner: 4.4, outer: 5.8, color: 0x678a96, opacity: 0.38 }, viewDist: 16 },
  { id: 'neptune', preset: 'neptune', type: 'gas', au: 30.18, period: 59800.0, e: 0.01, iDeg: 1.77, r: 3.0, tiltDeg: 28.32, m0: 5.6, rot: 0.56, orbitCol: 0x3b82f6, clouds: false, atmo: { color: 0x60a5fa, intensity: 0.85 }, viewDist: 15 },
  { id: 'pluto', preset: 'pluto', type: 'ice', au: 39.48, period: 90560.0, e: 0.249, iDeg: 17.16, r: 0.65, tiltDeg: 122.5, m0: 1.1, rot: -0.15, orbitCol: 0xcbd5e1, clouds: false, atmo: { color: 0xa5d8ff, intensity: 0.35 }, viewDist: 5.5 },
];

export interface LegacyMoonSpec {
  id: string;
  parentId: string;
  preset: string;
  type: string;
  /** Authored render radius (legacy `r`). */
  r: number;
  /** Legacy factory seed, or km value whose `km % 999` is the seed. */
  seed: number;
  rotationSpeed: number;
  orbitColor: number;
  orbitOpacity: number;
  orbit: KeplerOrbit;
  atmo: LegacyAtmo;
  viewDistance: number;
}

// Moon runtime specs, legacy lines 25471–25519. Orbit `i` values are radians
// exactly as passed to legacy `addOrbitingBody` calls.
export const LEGACY_MOONS: LegacyMoonSpec[] = [
  { id: 'moon', parentId: 'earth', preset: 'moon', type: 'rocky', r: 0.42, seed: 1001, rotationSpeed: 0.08, orbitColor: 0xcbd5e1, orbitOpacity: 0.24, orbit: { a: 4.6, e: 0.0549, i: 0.0898, omega: 0.4, lan: 0.2, period: 27.322, m0: 1.0 }, atmo: false, viewDistance: 4.5 },
  { id: 'phobos', parentId: 'mars', preset: 'mercury', type: 'rocky', r: 0.16, seed: 385, rotationSpeed: 0.3, orbitColor: 0xe87948, orbitOpacity: 0.18, orbit: { a: 2.3, e: 0.015, i: 0.02, omega: 0, lan: 0.1, period: 0.319, m0: 0.2 }, atmo: false, viewDistance: 3.2 },
  { id: 'deimos', parentId: 'mars', preset: 'mercury', type: 'rocky', r: 0.12, seed: 486, rotationSpeed: 0.3, orbitColor: 0xe87948, orbitOpacity: 0.18, orbit: { a: 3.4, e: 0.015, i: 0.02, omega: 0, lan: 0.1, period: 1.263, m0: 2.1 }, atmo: false, viewDistance: 3.2 },
  { id: 'io', parentId: 'jupiter', preset: 'io', type: 'volcanic', r: 0.46, seed: 122, rotationSpeed: 0.2, orbitColor: 0xfbbf24, orbitOpacity: 0.16, orbit: { a: 7.4, e: 0.005, i: 0.03, omega: 0, lan: 0.2, period: 1.769, m0: 0.0 }, atmo: false, viewDistance: 4.5 },
  { id: 'europa', parentId: 'jupiter', preset: 'europa', type: 'ice', r: 0.42, seed: 705, rotationSpeed: 0.2, orbitColor: 0xfbbf24, orbitOpacity: 0.16, orbit: { a: 9.6, e: 0.005, i: 0.03, omega: 0, lan: 0.2, period: 3.551, m0: 1.57 }, atmo: false, viewDistance: 4.5 },
  { id: 'ganymede', parentId: 'jupiter', preset: 'ganymede', type: 'rocky', r: 0.64, seed: 483, rotationSpeed: 0.2, orbitColor: 0xfbbf24, orbitOpacity: 0.16, orbit: { a: 12.2, e: 0.005, i: 0.03, omega: 0, lan: 0.2, period: 7.155, m0: 3.14 }, atmo: false, viewDistance: 4.5 },
  { id: 'callisto', parentId: 'jupiter', preset: 'callisto', type: 'rocky', r: 0.58, seed: 584, rotationSpeed: 0.2, orbitColor: 0xfbbf24, orbitOpacity: 0.16, orbit: { a: 15.4, e: 0.005, i: 0.03, omega: 0, lan: 0.2, period: 16.689, m0: 4.8 }, atmo: false, viewDistance: 4.5 },
  { id: 'mimas', parentId: 'saturn', preset: 'enceladus', type: 'ice', r: 0.24, seed: 724, rotationSpeed: 0.2, orbitColor: 0xe2e8f0, orbitOpacity: 0.14, orbit: { a: 11.2, e: 0.002, i: 0.015, omega: 0, lan: 0.1, period: 0.942, m0: 0.4 }, atmo: false, viewDistance: 4.0 },
  { id: 'tethys', parentId: 'saturn', preset: 'enceladus', type: 'ice', r: 0.34, seed: 913, rotationSpeed: 0.2, orbitColor: 0xe2e8f0, orbitOpacity: 0.14, orbit: { a: 13.8, e: 0.002, i: 0.015, omega: 0, lan: 0.1, period: 1.888, m0: 1.9 }, atmo: false, viewDistance: 4.0 },
  { id: 'dione', parentId: 'saturn', preset: 'enceladus', type: 'ice', r: 0.36, seed: 773, rotationSpeed: 0.2, orbitColor: 0xe2e8f0, orbitOpacity: 0.14, orbit: { a: 15.0, e: 0.002, i: 0.015, omega: 0, lan: 0.1, period: 2.737, m0: 3.8 }, atmo: false, viewDistance: 4.0 },
  { id: 'rhea', parentId: 'saturn', preset: 'enceladus', type: 'ice', r: 0.44, seed: 635, rotationSpeed: 0.2, orbitColor: 0xe2e8f0, orbitOpacity: 0.14, orbit: { a: 18.2, e: 0.002, i: 0.015, omega: 0, lan: 0.1, period: 4.518, m0: 5.1 }, atmo: false, viewDistance: 4.0 },
  { id: 'enceladus', parentId: 'saturn', preset: 'enceladus', type: 'ice', r: 0.38, seed: 601, rotationSpeed: 0.24, orbitColor: 0xbae6fd, orbitOpacity: 0.18, orbit: { a: 12.6, e: 0.0047, i: 0.01, omega: 0, lan: 0, period: 1.37, m0: 0.8 }, atmo: { color: 0xa5f3fc, intensity: 0.45 }, viewDistance: 4.2 },
  { id: 'titan', parentId: 'saturn', preset: 'titan', type: 'rocky', r: 0.72, seed: 602, rotationSpeed: 0.18, orbitColor: 0xf59e0b, orbitOpacity: 0.2, orbit: { a: 16.4, e: 0.0288, i: 0.02, omega: 0.5, lan: 0.3, period: 15.95, m0: 2.7 }, atmo: { color: 0xf59e0b, intensity: 1.15 }, viewDistance: 5.5 },
  { id: 'charon', parentId: 'pluto', preset: 'charon', type: 'ice', r: 0.34, seed: 901, rotationSpeed: 0.16, orbitColor: 0x94a3b8, orbitOpacity: 0.2, orbit: { a: 2.6, e: 0.0002, i: 0.01, omega: 0, lan: 0, period: 6.387, m0: 0.2 }, atmo: false, viewDistance: 4.0 },
];

export const PLANET_INFO: Record<string, { name: string; type: string; description: string }> = {
  mercury: { name: 'Mercury', type: 'Terrestrial Planet', description: 'Innermost heavily cratered rocky world in an eccentric 88-day orbit.' },
  venus: { name: 'Venus', type: 'Cloud-Shrouded Terrestrial Planet', description: 'Wrapped in dense yellowish sulfuric-acid clouds spinning retrograde.' },
  earth: { name: 'Earth', type: 'Terrestrial Ocean World', description: 'Living ocean world with blue seas, continents, polar caps, swirling clouds, and Moon.' },
  mars: { name: 'Mars', type: 'Terrestrial Planet', description: 'Iron-oxide Red Planet marked by canyons and white polar ice caps.' },
  ceres: { name: 'Ceres', type: 'Main-Belt Dwarf Planet', description: 'Largest object in the Main Asteroid Belt with bright carbonate salt deposits.' },
  jupiter: { name: 'Jupiter', type: 'Gas Giant', description: 'Largest Solar System planet with zonal cloud belts, Great Red Spot, and Galilean moons.' },
  saturn: { name: 'Saturn', type: 'Ringed Gas Giant', description: 'Golden gas giant crowned by icy rings split by the Cassini Division.' },
  uranus: { name: 'Uranus', type: 'Ice Giant', description: 'Pale cyan ice giant rolling sideways at 97.77° axial tilt with faint vertical rings.' },
  neptune: { name: 'Neptune', type: 'Ice Giant', description: 'Deep-cobalt outer ice giant swept by bright methane cirrus clouds.' },
  pluto: { name: 'Pluto', type: 'Kuiper Belt Dwarf Planet', description: 'Kuiper Belt dwarf planet with bright nitrogen-ice basin and dark tholin plains.' },
};
