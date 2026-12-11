import * as THREE from 'three';
import { raDecDistToCanonical, starDistLyToUnits } from '../core/CosmicScale';
import type { FloatingOrigin } from '../core/FloatingOrigin';
import type { QualityProfile } from '../core/QualityProfile';
import type { ExoplanetHost } from '../data/cosmosLoader';
import { Disposables } from '../utils/disposables';
import { computeOrbitalPosition } from '../utils/orbitalMechanics';
import type { KeplerOrbit } from '../utils/orbitalMechanics';
import { addHitSphere, createOrbitLineHelper, createStarObject, updateStarObject } from '../utils/realmHelpers';
import type { StarObject, TrackFn } from '../utils/realmHelpers';
import { createSolarPlanet } from './solarPlanetFactory';
import type { BuiltSolarPlanet, SolarPlanetSpec } from './solarPlanetFactory';

interface HydratedPlanet {
  anchor: THREE.Group;
  spec: SolarPlanetSpec;
  built: BuiltSolarPlanet | null;
  orbit: KeplerOrbit;
  sector: THREE.Group;
}

function blackbodyColor(teffK: number): { core: number; edge: number; corona: number } {
  if (teffK >= 9500) return { core: 0xdbeafe, edge: 0x60a5fa, corona: 0x3b82f6 };
  if (teffK >= 6500) return { core: 0xf8fafc, edge: 0x93c5fd, corona: 0x60a5fa };
  if (teffK >= 5200) return { core: 0xfff5d6, edge: 0xfbbf24, corona: 0xf59e0b };
  if (teffK >= 3900) return { core: 0xffd89e, edge: 0xf97316, corona: 0xea580c };
  return { core: 0xffb38a, edge: 0xef4444, corona: 0xdc2626 };
}

function slugify(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function idxSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return Math.abs(h);
}

/**
 * Hydrates confirmed NASA Exoplanet Archive host systems and their planets
 * at true `(RA, Dec, Distance)` coordinates, baking planet textures lazily
 * only when a host sector comes within `maxRenderDist`.
 */
export class ExoplanetHydrator {
  private readonly root = new THREE.Group();
  private readonly disposables = new Disposables();
  private readonly track: TrackFn = <T extends { dispose: () => void }>(res: T): T => this.disposables.track(res);
  private readonly stars: Array<{ star: StarObject; sector: THREE.Group }> = [];
  private readonly planets: HydratedPlanet[] = [];
  private readonly tmp = new THREE.Vector3();
  private readonly floatingOrigin: FloatingOrigin;
  private orbitLinesVisible = false;

  constructor(scene: THREE.Scene, floatingOrigin: FloatingOrigin, orbitLinesVisible = false) {
    this.floatingOrigin = floatingOrigin;
    this.orbitLinesVisible = orbitLinesVisible;
    this.root.name = 'exoplanet-hydrator';
    scene.add(this.root);
  }

  setOrbitLinesVisible(visible: boolean): void {
    this.orbitLinesVisible = visible;
  }

  hydrate(hosts: ExoplanetHost[], quality: QualityProfile, onDone?: () => void): void {
    let idx = 0;
    const step = (): void => {
      const end = Math.min(hosts.length, idx + 12);
      for (; idx < end; idx++) this.buildHost(hosts[idx], quality);
      this.floatingOrigin.syncAllSectors();
      if (idx < hosts.length) requestAnimationFrame(step);
      else onDone?.();
    };
    requestAnimationFrame(step);
  }

  private buildHost(h: ExoplanetHost, quality: QualityProfile): void {
    const distLy = (h.distPc ?? 10) * 3.26156;
    const canon = raDecDistToCanonical(h.raDeg, h.decDeg, starDistLyToUnits(distLy));
    const sector = new THREE.Group();
    sector.name = `exo-${slugify(h.hostname)}`;
    sector.userData.sectorLabel = h.hostname;
    sector.userData.layerGroup = 'real';
    this.root.add(sector);
    this.floatingOrigin.attachSector(sector, canon[0], canon[1], canon[2], {
      maxRenderDist: 14000,
      layer: 'real',
      label: h.hostname,
    });

    const cols = blackbodyColor(h.teffK);
    const starRadius = THREE.MathUtils.clamp(2.2 + Math.log10(Math.max(0.1, h.radSolar)) * 1.4, 1.4, 4.5);
    const star = createStarObject(
      {
        radius: starRadius,
        colorCore: cols.core,
        colorEdge: cols.edge,
        colorCorona: cols.corona,
        lightIntensity: 2.2,
        lightDistance: 120,
      },
      quality,
      this.track,
    );
    sector.add(star.group);
    this.stars.push({ star, sector });

    addHitSphere(star.group, starRadius * 1.35, quality, {
      id: `exo-host-${slugify(h.hostname)}`,
      name: h.hostname,
      type: `Exoplanet Host Star (${Math.round(h.teffK)} K)`,
      category: 'Stars',
      system: h.hostname,
      credibility: 'Confirmed (NASA Exoplanet Archive)',
      description: `Host star at ${distLy.toFixed(1)} ly with ${h.planets.length} confirmed planet${h.planets.length === 1 ? '' : 's'}.`,
      facts: [
        `${distLy.toFixed(1)} ly · Teff ${Math.round(h.teffK)} K`,
        `R = ${h.radSolar.toFixed(2)} R☉ · M = ${h.massSolar.toFixed(2)} M☉`,
      ],
      canonical: canon,
      viewDistance: starRadius * 7.5,
      layer: 'real',
    }, this.track);

    h.planets.forEach((p, i) => {
      const a = 7.5 + 16.5 * Math.pow(Math.max(0.008, p.au), 0.55);
      const pRadius = THREE.MathUtils.clamp(0.28 + Math.pow(Math.max(0.3, p.radEarth), 0.42) * 0.24, 0.3, 1.6);
      const preset = p.radEarth > 6 ? 'jupiter' : p.radEarth > 2.2 ? 'neptune' : 'earth';
      const biome = p.radEarth > 6 ? 'gas' : p.radEarth > 2.2 ? 'ice' : 'terrestrial';
      const anchor = new THREE.Group();
      sector.add(anchor);
      const orbit: KeplerOrbit = {
        a,
        e: THREE.MathUtils.clamp(p.e ?? 0.02, 0, 0.7),
        i: 0.04 * ((i % 3) - 1),
        omega: (i * 1.1) % (Math.PI * 2),
        lan: (i * 0.7) % (Math.PI * 2),
        period: Math.max(1.5, p.periodDays),
        m0: (i * 1.7) % (Math.PI * 2),
      };
      computeOrbitalPosition(orbit, 0, this.tmp);
      anchor.position.copy(this.tmp);

      const spec: SolarPlanetSpec = {
        id: slugify(p.name),
        preset,
        biome,
        radius: pRadius,
        seed: (idxSeed(p.name) % 9000) + 100,
        axialTiltRad: 0.12,
        rotationSpeed: 0.6,
        quality,
        clouds: biome === 'terrestrial',
        atmosphere: biome === 'terrestrial' ? { color: 0x60a5fa, intensity: 0.55 } : false,
      };
      this.planets.push({ anchor, spec, built: null, orbit, sector });

      addHitSphere(anchor, Math.max(0.75, pRadius * 1.6), quality, {
        id: `exo-${slugify(p.name)}`,
        name: p.name,
        type: `Confirmed Exoplanet (${biome})`,
        category: 'Planets',
        system: h.hostname,
        credibility: 'Confirmed (NASA Exoplanet Archive)',
        description: `Orbits ${h.hostname} at ${p.au.toFixed(3)} AU every ${p.periodDays.toFixed(1)} days.`,
        facts: [
          `Radius: ${p.radEarth.toFixed(2)} R⊕ · Orbit: ${p.au.toFixed(3)} AU`,
          `Period: ${p.periodDays.toFixed(2)} days · Ecc: ${(p.e ?? 0).toFixed(2)}`,
        ],
        canonical: canon,
        viewDistance: Math.max(3.2, pRadius * 4.5),
        layer: 'real',
      }, this.track);
    });
  }

  update(deltaDays: number, elapsed: number, simDays: number, camera: THREE.Camera): void {
    for (const s of this.stars) {
      if (s.sector.visible) updateStarObject(s.star, elapsed, camera);
    }
    let bakedThisFrame = false;
    for (const p of this.planets) {
      if (!p.sector.visible) continue;
      if (!p.built) {
        if (bakedThisFrame) continue;
        bakedThisFrame = true;
        p.built = createSolarPlanet(p.spec);
        p.anchor.add(p.built.group);
        const line = createOrbitLineHelper(p.orbit, 0x4de8e0, 0.28, this.track);
        line.userData.isOrbitLine = true;
        line.visible = this.orbitLinesVisible;
        p.sector.add(line);
      }
      computeOrbitalPosition(p.orbit, simDays, this.tmp);
      p.anchor.position.copy(this.tmp);
      p.built.updateSpin(deltaDays);
    }
  }

  dispose(): void {
    for (const p of this.planets) p.built?.dispose();
    this.planets.length = 0;
    this.stars.length = 0;
    this.disposables.disposeAll();
    this.root.removeFromParent();
    this.root.clear();
  }
}
