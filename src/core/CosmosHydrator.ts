import type * as THREE from 'three';
import { loadCosmosDataSilently } from '../data/cosmosLoader';
import { ExoplanetHydrator } from '../universes/ExoplanetHydrator';
import { ExtraGalaxiesHydrator } from '../universes/ExtraGalaxiesHydrator';
import { SolarProbesAndBodies } from '../universes/SolarProbesAndBodies';
import type { DeepSpace } from '../universes/DeepSpace';
import type { FloatingOrigin } from './FloatingOrigin';
import type { QualityProfile } from './QualityProfile';

/** Owns silent background hydration & per-frame updates for external JSON catalogs. */
export class CosmosHydrator {
  private probes: SolarProbesAndBodies | null = null;
  private exoplanets: ExoplanetHydrator | null = null;
  private galaxies: ExtraGalaxiesHydrator | null = null;

  async hydrate(
    scene: THREE.Scene,
    floatingOrigin: FloatingOrigin,
    deepSpace: DeepSpace,
    quality: QualityProfile,
    orbitLinesVisible: boolean,
    onUpdate: () => void,
  ): Promise<void> {
    const data = await loadCosmosDataSilently();
    deepSpace.hydrateSkyCatalog(data.hipparcos, data.constellations, quality);
    if (data.minorBodies.bodies.length || data.minorBodies.probes.length) {
      this.probes = new SolarProbesAndBodies(scene, floatingOrigin, orbitLinesVisible);
      this.probes.hydrate(data.minorBodies.bodies, data.minorBodies.probes, quality, onUpdate);
    }
    if (data.exoplanets.length) {
      this.exoplanets = new ExoplanetHydrator(scene, floatingOrigin, orbitLinesVisible);
      this.exoplanets.hydrate(data.exoplanets, quality, onUpdate);
    }
    if (data.extraGalaxies.length) {
      this.galaxies = new ExtraGalaxiesHydrator(scene, floatingOrigin, deepSpace);
      this.galaxies.hydrate(data.extraGalaxies, quality, onUpdate);
    }
  }

  setOrbitLinesVisible(visible: boolean): void {
    this.exoplanets?.setOrbitLinesVisible(visible);
  }

  update(deltaDays: number, elapsed: number, simDays: number, camera: THREE.Camera): void {
    this.probes?.update(deltaDays, simDays);
    this.exoplanets?.update(deltaDays, elapsed, simDays, camera);
    this.galaxies?.update(camera);
  }

  dispose(): void {
    this.probes?.dispose();
    this.exoplanets?.dispose();
    this.galaxies?.dispose();
  }
}
