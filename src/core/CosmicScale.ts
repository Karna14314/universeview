/**
 * Canonical 3D coordinate conversions from real equatorial sky coordinates
 * (Right Ascension in degrees, Declination in degrees, and distance)
 * into UniverseView's continuous 3D floating-origin world space.
 */

export const SOL_ORIGIN: readonly [number, number, number] = [4200, 120, 2600];

const DEG_TO_RAD = Math.PI / 180;

/**
 * Converts equatorial `(raDeg, decDeg)` and a rendered radial distance from Sol
 * into canonical `[x, y, z]` world coordinates.
 * Mapping: +X = vernal equinox (RA 0h), +Y = north celestial pole (Dec +90°),
 * -Z = RA 6h (right-handed Y-up astronomical sky convention).
 */
export function raDecDistToCanonical(
  raDeg: number,
  decDeg: number,
  distUnits: number,
): [number, number, number] {
  const ra = raDeg * DEG_TO_RAD;
  const dec = decDeg * DEG_TO_RAD;
  const cosDec = Math.cos(dec);
  const x = SOL_ORIGIN[0] + distUnits * cosDec * Math.cos(ra);
  const y = SOL_ORIGIN[1] + distUnits * Math.sin(dec);
  const z = SOL_ORIGIN[2] - distUnits * cosDec * Math.sin(ra);
  return [
    Math.round(x * 10) / 10,
    Math.round(y * 10) / 10,
    Math.round(z * 10) / 10,
  ];
}

/** Local stellar neighborhood scale: 1 light-year = 250 world units. */
export function starDistLyToUnits(ly: number): number {
  return Math.max(80, ly * 250);
}

/** Extragalactic scale: 1 million light-years = 320,000 world units. */
export function galaxyDistMlyToUnits(mly: number): number {
  return Math.max(40000, mly * 320000);
}

/**
 * Galactic Center (Sagittarius A* / Milky Way core) at RA 17h45m40s (266.417°),
 * Dec -29°00'28" (-29.008°), ~27,000 ly at galactic scale (1.5 u/ly => 40,500 u).
 */
export const MILKY_WAY_CORE_CANON: [number, number, number] = raDecDistToCanonical(
  266.417,
  -29.008,
  40500,
);
