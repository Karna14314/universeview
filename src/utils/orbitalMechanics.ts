import * as THREE from 'three';

/**
 * Legacy orbital mechanics, ported verbatim from `installStarSystems`
 * (migration-map C1; legacy lines 25113–25136):
 * - `solarAUtoRender`: r = 10 + 26·AU^0.62
 * - `solveKepler`: 6-iteration Newton solve for eccentric anomaly
 * - `computeOrbitalPosition`: mean anomaly → Kepler → orbital plane →
 *   argument of periapsis → inclination → longitude of ascending node
 */

export const DEG_TO_RAD = Math.PI / 180;

/** Legacy render-distance curve: `10.0 + 26.0 * pow(max(0.01, au), 0.62)`. */
export function solarAUtoRender(au: number): number {
  return 10.0 + 26.0 * Math.pow(Math.max(0.01, au), 0.62);
}

/** Alias kept for readability at call sites. */
export const auToRenderDistance = solarAUtoRender;

export interface KeplerOrbit {
  /** Semi-major axis in render units. */
  a: number;
  e: number;
  /** Inclination in radians. */
  i: number;
  omega: number;
  lan: number;
  /** Orbital period in sim-days. */
  period: number;
  m0: number;
}

export function solveKepler(meanAnomaly: number, eccentricity: number): number {
  let anomaly = meanAnomaly;
  for (let iter = 0; iter < 6; iter++) {
    const f = anomaly - eccentricity * Math.sin(anomaly) - meanAnomaly;
    anomaly -= f / Math.max(1e-5, 1 - eccentricity * Math.cos(anomaly));
  }
  return anomaly;
}

export function computeOrbitalPosition(
  orbit: KeplerOrbit,
  simDays: number,
  outVec: THREE.Vector3,
): THREE.Vector3 {
  const { a, e = 0, i = 0, omega = 0, lan = 0, period = 100, m0 = 0 } = orbit;
  const meanAnomaly = (m0 + ((Math.PI * 2) / period) * simDays) % (Math.PI * 2);
  const eccentricAnomaly = e > 0.0001 ? solveKepler(meanAnomaly, e) : meanAnomaly;
  const xOrb = a * (Math.cos(eccentricAnomaly) - e);
  const zOrb = a * Math.sqrt(Math.max(0, 1 - e * e)) * Math.sin(eccentricAnomaly);
  const cosW = Math.cos(omega);
  const sinW = Math.sin(omega);
  const x1 = xOrb * cosW - zOrb * sinW;
  const z1 = xOrb * sinW + zOrb * cosW;
  const y2 = z1 * Math.sin(i);
  const z2 = z1 * Math.cos(i);
  const cosL = Math.cos(lan);
  const sinL = Math.sin(lan);
  outVec.set(x1 * cosL - z2 * sinL, y2, x1 * sinL + z2 * cosL);
  return outVec;
}
