import * as THREE from 'three';
import type { UniverseLayer } from '../universes/types';

export interface CanonicalVec3 {
  x: number;
  y: number;
  z: number;
}

export interface SectorOptions {
  maxRenderDist?: number;
  minRenderDist?: number;
  layer?: UniverseLayer;
  label?: string;
  onVisibilityChange?: (visible: boolean, dist: number) => void;
  onFirstVisible?: () => void;
}

export interface SectorRecord {
  group: THREE.Object3D;
  canonical: CanonicalVec3;
  maxRenderDist: number;
  minRenderDist: number;
  layer: UniverseLayer;
  label: string;
  onVisibilityChange: ((visible: boolean, dist: number) => void) | null;
  onFirstVisible: (() => void) | null;
  hydrated: boolean;
}

/**
 * Double-precision floating origin & sector coordinator
 * (exact port of legacy `universe` at lines 22822–22974).
 *
 * Keeps all sectors in one continuous 3D coordinate space while rebasing the
 * local render origin near the camera so WebGL float32 precision stays sharp
 * across millions of units.
 */
export class FloatingOrigin {
  readonly origin: CanonicalVec3 = { x: 4200, y: 120, z: 2600 };
  readonly layers: Record<UniverseLayer, boolean> = {
    real: true,
    theoretical: false,
    imaginary: false,
  };
  readonly sectors: SectorRecord[] = [];
  private readonly hydrationQueue: Array<() => void> = [];
  private readonly tmpWorldPos = new THREE.Vector3();
  private readonly camera: THREE.Camera;

  onRebase: ((dx: number, dy: number, dz: number) => void) | null = null;
  onLayersChange: ((layers: Record<UniverseLayer, boolean>) => void) | null = null;

  constructor(camera: THREE.Camera) {
    this.camera = camera;
  }

  isLayerActive(layer?: UniverseLayer): boolean {
    return Boolean(this.layers[layer ?? 'real']);
  }

  setLayer(layer: UniverseLayer, enabled: boolean): void {
    this.layers[layer] = Boolean(enabled);
    if (!this.layers.real && !this.layers.theoretical && !this.layers.imaginary) {
      this.layers.real = true;
    }
    this.syncAllSectors();
    this.onLayersChange?.({ ...this.layers });
  }

  setAllLayers(enabled: boolean): void {
    this.layers.real = enabled;
    this.layers.theoretical = enabled;
    this.layers.imaginary = enabled;
    if (!enabled) this.layers.real = true;
    this.syncAllSectors();
    this.onLayersChange?.({ ...this.layers });
  }

  queueHydration(fn: () => void): void {
    this.hydrationQueue.push(fn);
  }

  /** Run at most 1 deferred hydration job per frame (legacy 23732–23735). */
  stepHydration(): void {
    if (this.hydrationQueue.length === 0) return;
    const job = this.hydrationQueue.shift();
    if (job) {
      try {
        job();
      } catch (err) {
        console.error('Hydration job failed:', err);
      }
    }
  }

  attachSector(
    group: THREE.Object3D,
    cx: number,
    cy: number,
    cz: number,
    opts: SectorOptions = {},
  ): SectorRecord {
    const rec: SectorRecord = {
      group,
      canonical: { x: Number(cx) || 0, y: Number(cy) || 0, z: Number(cz) || 0 },
      maxRenderDist: opts.maxRenderDist ?? 210000,
      minRenderDist: opts.minRenderDist ?? 0,
      layer: opts.layer ?? 'real',
      label: opts.label ?? ((group.userData.sectorLabel as string) || group.name || 'Deep Space'),
      onVisibilityChange: opts.onVisibilityChange ?? null,
      onFirstVisible: opts.onFirstVisible ?? null,
      hydrated: false,
    };
    group.userData.__abyssalSector = rec;
    this.sectors.push(rec);
    this.syncSector(rec);
    return rec;
  }

  syncSector(rec: SectorRecord): number {
    if (!this.isLayerActive(rec.layer)) {
      if (rec.group.visible) {
        rec.group.visible = false;
        rec.onVisibilityChange?.(false, Infinity);
      }
      return Infinity;
    }

    const rx = rec.canonical.x - this.origin.x;
    const ry = rec.canonical.y - this.origin.y;
    const rz = rec.canonical.z - this.origin.z;
    const dx = rx - this.camera.position.x;
    const dy = ry - this.camera.position.y;
    const dz = rz - this.camera.position.z;
    const dist = Math.hypot(dx, dy, dz);
    const vis = dist <= rec.maxRenderDist && dist >= rec.minRenderDist;

    if (vis) {
      if (rec.group.position.x !== rx || rec.group.position.y !== ry || rec.group.position.z !== rz) {
        rec.group.position.set(rx, ry, rz);
      }
    }

    if (rec.group.visible !== vis) {
      rec.group.visible = vis;
      if (vis) rec.group.updateMatrixWorld(true);
      if (vis && !rec.hydrated && rec.onFirstVisible) {
        rec.hydrated = true;
        rec.onFirstVisible();
      }
      rec.onVisibilityChange?.(vis, dist);
    } else if (vis && !rec.hydrated && rec.onFirstVisible) {
      rec.hydrated = true;
      rec.onFirstVisible();
    }
    return dist;
  }

  syncAllSectors(): void {
    for (let i = 0; i < this.sectors.length; i++) {
      this.syncSector(this.sectors[i]);
    }
  }

  getCameraCanonicalPos(out: CanonicalVec3 = { x: 0, y: 0, z: 0 }): CanonicalVec3 {
    out.x = this.origin.x + this.camera.position.x;
    out.y = this.origin.y + this.camera.position.y;
    out.z = this.origin.z + this.camera.position.z;
    return out;
  }

  findRootSector(obj: THREE.Object3D | null): SectorRecord | null {
    let cur: THREE.Object3D | null = obj;
    while (cur) {
      if (cur.userData?.__abyssalSector) {
        return cur.userData.__abyssalSector as SectorRecord;
      }
      cur = cur.parent;
    }
    return null;
  }

  getObjectCanonicalPos(
    obj: THREE.Object3D | null | undefined,
    localOffset?: [number, number, number],
    canonicalFallback?: [number, number, number],
    out: CanonicalVec3 = { x: 0, y: 0, z: 0 },
  ): CanonicalVec3 {
    if (obj) {
      const sec = this.findRootSector(obj);
      if (sec && !sec.group.visible) {
        const off = localOffset ?? [0, 0, 0];
        out.x = sec.canonical.x + off[0];
        out.y = sec.canonical.y + off[1];
        out.z = sec.canonical.z + off[2];
        return out;
      }
      obj.updateWorldMatrix(true, false);
      obj.getWorldPosition(this.tmpWorldPos);
      out.x = this.origin.x + this.tmpWorldPos.x;
      out.y = this.origin.y + this.tmpWorldPos.y;
      out.z = this.origin.z + this.tmpWorldPos.z;
      return out;
    }
    if (canonicalFallback) {
      out.x = canonicalFallback[0];
      out.y = canonicalFallback[1];
      out.z = canonicalFallback[2];
    }
    return out;
  }

  canonicalToRender(cx: number, cy: number, cz: number, out = new THREE.Vector3()): THREE.Vector3 {
    return out.set(cx - this.origin.x, cy - this.origin.y, cz - this.origin.z);
  }

  rebaseTo(nx: number, ny: number, nz: number): void {
    const dx = nx - this.origin.x;
    const dy = ny - this.origin.y;
    const dz = nz - this.origin.z;
    if (Math.abs(dx) < 1e-3 && Math.abs(dy) < 1e-3 && Math.abs(dz) < 1e-3) return;
    this.camera.position.x -= dx;
    this.camera.position.y -= dy;
    this.camera.position.z -= dz;
    this.origin.x = nx;
    this.origin.y = ny;
    this.origin.z = nz;
    this.syncAllSectors();
    this.onRebase?.(dx, dy, dz);
  }

  rebaseToCamera(): void {
    this.rebaseTo(
      this.origin.x + this.camera.position.x,
      this.origin.y + this.camera.position.y,
      this.origin.z + this.camera.position.z,
    );
  }

  getClosestSectorDistance(): { dist: number; label: string } {
    let minD = Infinity;
    let minName = 'Intergalactic Deep Space';
    const cx = this.origin.x + this.camera.position.x;
    const cy = this.origin.y + this.camera.position.y;
    const cz = this.origin.z + this.camera.position.z;
    for (let i = 0; i < this.sectors.length; i++) {
      const s = this.sectors[i];
      if (!this.isLayerActive(s.layer)) continue;
      const d = Math.hypot(s.canonical.x - cx, s.canonical.y - cy, s.canonical.z - cz);
      if (d < minD) {
        minD = d;
        if (s.label) minName = s.label;
      }
    }
    return { dist: minD, label: minName };
  }
}
