import * as THREE from 'three';
import { galaxyDistMlyToUnits, raDecDistToCanonical } from '../core/CosmicScale';
import type { FloatingOrigin } from '../core/FloatingOrigin';
import type { QualityProfile } from '../core/QualityProfile';
import type { ExtraGalaxyDef } from '../data/cosmosLoader';
import { Disposables } from '../utils/disposables';
import { GalaxyCloud } from '../utils/galaxyCloud';
import { addHitSphere } from '../utils/realmHelpers';
import type { TrackFn } from '../utils/realmHelpers';
import type { DeepSpace } from './DeepSpace';

interface LazyGalaxyEntry {
  def: ExtraGalaxyDef;
  sector: THREE.Group;
  radius: number;
  cloud: GalaxyCloud | null;
  seed: number;
}

function hashSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return Math.abs(h) % 90000 + 1000;
}

/**
 * Hydrates 60+ Messier, NGC, IC, and quasar galaxies at true `(RA, Dec, Mly)`
 * coordinates as far-field DeepSpace proxies, building 3D GalaxyCloud disks
 * lazily only when approached.
 */
export class ExtraGalaxiesHydrator {
  private readonly root = new THREE.Group();
  private readonly disposables = new Disposables();
  private readonly track: TrackFn = <T extends { dispose: () => void }>(res: T): T => this.disposables.track(res);
  private readonly entries: LazyGalaxyEntry[] = [];
  private readonly floatingOrigin: FloatingOrigin;
  private readonly deepSpace: DeepSpace;
  private quality: QualityProfile | null = null;

  constructor(scene: THREE.Scene, floatingOrigin: FloatingOrigin, deepSpace: DeepSpace) {
    this.floatingOrigin = floatingOrigin;
    this.deepSpace = deepSpace;
    this.root.name = 'extra-galaxies-hydrator';
    scene.add(this.root);
  }

  hydrate(galaxies: ExtraGalaxyDef[], quality: QualityProfile, onDone?: () => void): void {
    this.quality = quality;
    for (const g of galaxies) {
      const canon = raDecDistToCanonical(g.raDeg, g.decDeg, galaxyDistMlyToUnits(g.distMly));
      const radius = THREE.MathUtils.clamp(g.diameterLy * 0.34, 14000, 56000);
      const sec = new THREE.Group();
      sec.name = `extra-gal-${g.id}`;
      sec.userData.sectorLabel = g.name;
      sec.userData.layerGroup = 'real';
      this.root.add(sec);
      this.floatingOrigin.attachSector(sec, canon[0], canon[1], canon[2], {
        maxRenderDist: 220000,
        layer: 'real',
        label: g.name,
      });

      const isEllip = g.morphology === 'elliptical';
      const isIrr = g.morphology === 'irregular';
      const coreColor = isEllip ? 0xffe8b8 : 0xffdf9e;
      const armColor = isEllip ? 0xe8b97a : isIrr ? 0x7dd3fc : 0x8cc2ff;

      this.deepSpace.registerGalaxyProxy({
        canonical: canon,
        layer: 'real',
        radius,
        coreColor,
        armColor,
        kind: g.morphology === 'barred-spiral' ? 'spiral' : g.morphology,
        aspect: isEllip ? 0.85 : 0.55,
        tilt: ((hashSeed(g.id) % 100) / 100) * 1.2 - 0.6,
        handoffNear: 110000,
        handoffFar: 195000,
      });

      addHitSphere(sec, Math.max(40, radius * 0.45), quality, {
        id: `gal-${g.id}`,
        name: g.name,
        type: g.type,
        category: 'Galaxies',
        system: 'Extragalactic Catalog',
        galaxy: g.name,
        credibility: 'Observed (Messier / NGC / IC)',
        description: `${g.type} located ~${g.distMly.toFixed(1)} Mly away (~${g.diameterLy.toLocaleString()} ly across).`,
        facts: [`~${g.distMly.toFixed(1)} Mly away · ~${g.diameterLy.toLocaleString()} ly dia`],
        canonical: canon,
        viewDistance: radius * 1.65,
        viewOffset: [0.3, 0.48, 0.82],
        physical: { distanceMly: g.distMly, diameterLy: g.diameterLy },
        layer: 'real',
      }, this.track);

      this.entries.push({ def: g, sector: sec, radius, cloud: null, seed: hashSeed(g.id) });
    }
    this.floatingOrigin.syncAllSectors();
    onDone?.();
  }

  update(camera: THREE.Camera): void {
    if (!this.quality) return;
    let builtThisFrame = false;
    for (const e of this.entries) {
      if (!e.sector.visible) continue;
      if (!e.cloud) {
        if (builtThisFrame) continue;
        builtThisFrame = true;
        const isEllip = e.def.morphology === 'elliptical';
        const isBarred = e.def.morphology === 'barred-spiral';
        e.cloud = new GalaxyCloud(
          {
            count: 6800,
            radius: e.radius,
            thickness: isEllip ? e.radius * 0.65 : e.radius * 0.08,
            morphology: e.def.morphology,
            arms: isBarred ? 2 : 3,
            barFrac: isBarred ? 0.28 : 0.08,
            coreColor: isEllip ? 0xffe8b8 : 0xffdf9e,
            armColor: isEllip ? 0xe8b97a : 0x8cc2ff,
            dustCount: isEllip ? 0 : 700,
            seed: e.seed,
          },
          this.quality,
          this.track,
        );
        e.sector.add(e.cloud.group);
      }
      e.cloud.update(camera);
    }
  }

  dispose(): void {
    this.entries.length = 0;
    this.disposables.disposeAll();
    this.root.removeFromParent();
    this.root.clear();
  }
}
