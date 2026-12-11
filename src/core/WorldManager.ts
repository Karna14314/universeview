import * as THREE from 'three';
import { DeepSpace } from '../universes/DeepSpace';
import { CosmosHydrator } from './CosmosHydrator';
import type { IUniverse, SelectableInfo, UniverseLayer } from '../universes/types';
import { inferCategory } from '../utils/realmHelpers';
import { FloatingOrigin } from './FloatingOrigin';
import type { Navigation } from './Navigation';
import type { QualityProfile } from './QualityProfile';

/**
 * Owns the continuous 3D universe lifecycle, floating origin, global deep-space
 * skybox, simulation clock, and raycast object selection.
 */
export class WorldManager {
  onActiveChange: ((id: string) => void) | null = null;
  onSelection: ((info: SelectableInfo | null) => void) | null = null;
  onTimeChange: ((paused: boolean, timeScale: number) => void) | null = null;
  onSectorLabelChange: ((label: string) => void) | null = null;
  onLayersChange: ((layers: Record<UniverseLayer, boolean>) => void) | null = null;

  readonly floatingOrigin: FloatingOrigin;
  readonly deepSpace: DeepSpace;

  private readonly scene: THREE.Scene;
  private readonly quality: QualityProfile;
  private readonly nav: Navigation;
  private readonly canvas: HTMLCanvasElement;
  private readonly universes = new Map<string, IUniverse>();
  private readonly initialized = new Set<string>();
  private readonly raycaster = new THREE.Raycaster();
  private readonly hitMeshes: THREE.Object3D[] = [];
  private selectablesCache: SelectableInfo[] | null = null;
  private hitRefreshTimer: number | null = null;

  private active: IUniverse | null = null;
  private selected: SelectableInfo | null = null;
  private readonly cosmosHydrator = new CosmosHydrator();
  private paused = false;
  private layerFilter: UniverseLayer | 'all' = 'real';
  private timeScale = 1;
  private orbitLinesVisible = false;
  private xrayMode = false;
  private elapsed = 0;
  private simDays = 0;
  private frustumTimer = 0;
  private lastSectorLabel = '';
  private downX = 0;
  private downY = 0;
  private downTime = 0;

  constructor(scene: THREE.Scene, quality: QualityProfile, nav: Navigation, canvas: HTMLCanvasElement) {
    this.scene = scene;
    this.quality = quality;
    this.nav = nav;
    this.canvas = canvas;
    this.floatingOrigin = new FloatingOrigin(nav.camera);
    this.deepSpace = new DeepSpace(scene, quality);
    this.floatingOrigin.onLayersChange = (layers) => this.onLayersChange?.(layers);
    this.floatingOrigin.onRebase = (dx, dy, dz) => this.nav.onOriginRebase(dx, dy, dz);
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointerup', this.onPointerUp);
  }

  register(universe: IUniverse): void {
    this.universes.set(universe.id, universe);
    const maybeGal = universe as { setDeepSpace?: (ds: DeepSpace) => void };
    maybeGal.setDeepSpace?.(this.deepSpace);
  }

  /** Initialize all registered realms into the continuous 3D world. */
  initAll(): void {
    for (const u of this.universes.values()) {
      if (this.initialized.has(u.id)) continue;
      this.initialized.add(u.id);
      try {
        u.init(this.scene, this.quality, this.nav, this.floatingOrigin);
      } catch (err) {
        console.error(`universe ${u.id} init failed`, err);
      }
    }
    this.floatingOrigin.syncAllSectors();
    this.collectHitMeshes();
    this.applyOrbitLineVisibility();
  }

  async hydrateBackgroundData(): Promise<void> {
    await this.cosmosHydrator.hydrate(
      this.scene,
      this.floatingOrigin,
      this.deepSpace,
      this.quality,
      this.orbitLinesVisible,
      () => this.scheduleHitRefresh(),
    );
  }

  private scheduleHitRefresh(): void {
    if (this.hitRefreshTimer !== null) window.clearTimeout(this.hitRefreshTimer);
    this.hitRefreshTimer = window.setTimeout(() => {
      this.hitRefreshTimer = null;
      this.collectHitMeshes();
      this.onLayersChange?.({ ...this.floatingOrigin.layers });
    }, 120);
  }

  list(): IUniverse[] { return [...this.universes.values()]; }
  getActive(): IUniverse | null { return this.active; }
  getActiveId(): string | null { return this.active?.id ?? null; }
  getSelected(): SelectableInfo | null { return this.selected; }
  getSimDays(): number { return this.simDays; }
  isPaused(): boolean { return this.paused; }
  getTimeScale(): number { return this.timeScale; }
  setPaused(paused: boolean): void { this.paused = paused; this.onTimeChange?.(this.paused, this.timeScale); }
  setTimeScale(value: number): void { if (Number.isFinite(value) && value >= 0) { this.timeScale = value; this.onTimeChange?.(this.paused, this.timeScale); } }
  setOrbitLinesVisible(v: boolean): void { this.orbitLinesVisible = v; this.cosmosHydrator.setOrbitLinesVisible(v); this.applyOrbitLineVisibility(); }

  private applyOrbitLineVisibility(): void {
    this.scene.traverse((obj) => {
      if (obj.userData.isOrbitLine) obj.visible = this.orbitLinesVisible;
    });
  }

  getLayerFilter(): UniverseLayer | 'all' {
    return this.layerFilter;
  }

  setLayer(layer: UniverseLayer, enabled: boolean): void {
    this.selectablesCache = null;
    this.floatingOrigin.setLayer(layer, enabled);
    const { real, theoretical, imaginary } = this.floatingOrigin.layers;
    this.layerFilter = real && theoretical && imaginary ? 'all' : layer;
  }

  setLayerFilter(mode: UniverseLayer | 'all'): void {
    this.selectablesCache = null;
    this.layerFilter = mode;
    if (mode === 'all') {
      this.floatingOrigin.setAllLayers(true);
    } else {
      this.floatingOrigin.layers.real = mode === 'real';
      this.floatingOrigin.layers.theoretical = mode === 'theoretical';
      this.floatingOrigin.layers.imaginary = mode === 'imaginary';
      this.floatingOrigin.syncAllSectors();
      this.onLayersChange?.({ ...this.floatingOrigin.layers });
    }
  }

  isXrayMode(): boolean {
    return this.xrayMode;
  }

  setXrayMode(enabled: boolean): void {
    this.xrayMode = enabled;
    const factor = enabled ? 0.35 : 1.0;
    this.scene.traverse((obj) => {
      if (obj.userData.isHitProxy) return;
      const mats = Array.isArray((obj as THREE.Mesh).material)
        ? ((obj as THREE.Mesh).material as THREE.Material[])
        : (obj as THREE.Mesh).material
          ? [(obj as THREE.Mesh).material as THREE.Material]
          : [];
      for (const m of mats) {
        if (!m) continue;
        if (m.userData.__xrayStored !== true) {
          m.userData.__xrayStored = true;
          m.userData.__xrayBaseOpacity = typeof m.opacity === 'number' ? m.opacity : 1;
          m.userData.__xrayBaseTransparent = Boolean(m.transparent);
          m.userData.__xrayBaseDepthWrite = m.depthWrite;
        }
        if (enabled) { m.transparent = true; m.opacity = (m.userData.__xrayBaseOpacity as number) * factor; m.depthWrite = false; }
        else { m.opacity = m.userData.__xrayBaseOpacity as number; m.transparent = m.userData.__xrayBaseTransparent as boolean; m.depthWrite = m.userData.__xrayBaseDepthWrite as boolean; }
      }
    });
  }

  setGalaxyImaginaryMode(enabled: boolean): void {
    this.deepSpace.galaxyImaginaryMode = enabled;
    const gal = this.universes.get('galaxies') as { setGalaxyImaginaryMode?: (v: boolean) => void } | undefined;
    gal?.setGalaxyImaginaryMode?.(enabled);
  }

  getSelectables(): SelectableInfo[] {
    if (this.selectablesCache) return this.selectablesCache;
    const seen = new Set<string>();
    const out: SelectableInfo[] = [];
    for (const hit of this.hitMeshes) {
      const info = hit.userData.selectableInfo as SelectableInfo | undefined;
      if (!info) continue;
      const key = info.id ?? info.name;
      if (seen.has(key)) continue;
      const layer = info.layer ?? 'real';
      if (!this.floatingOrigin.isLayerActive(layer)) continue;
      seen.add(key);
      out.push({ ...info, layer, category: inferCategory(info.type, info.category) });
    }
    this.selectablesCache = out;
    return out;
  }

  previewSelection(info: SelectableInfo): void {
    this.selected = info;
    this.onSelection?.(info);
  }

  travelTo(info: SelectableInfo): void {
    this.selected = info;
    this.onSelection?.(info);
    if (info.layer && !this.floatingOrigin.isLayerActive(info.layer)) {
      this.floatingOrigin.setLayer(info.layer, true);
    }
    this.nav.warpTo(info.focusObject, { distance: info.viewDistance, canonical: info.canonical, localOffset: info.localOffset, viewOffset: info.viewOffset, floatingOrigin: this.floatingOrigin });
  }

  /** Focus/warp to a realm in the continuous 3D world without disposing others. */
  switchTo(id: string): boolean {
    if (this.initialized.size === 0) this.initAll();
    const next = this.universes.get(id);
    if (!next) return false;

    const firstSwitch = this.active === null;
    this.active = next;
    const primaryLayer = next.layers?.[0] ?? 'real';
    if (!this.floatingOrigin.isLayerActive(primaryLayer)) {
      this.floatingOrigin.setLayer(primaryLayer, true);
    }
    const anchor = next.focusAnchor ?? this.scene;
    const sec = this.floatingOrigin.findRootSector(anchor);
    if (sec && !firstSwitch) {
      this.floatingOrigin.rebaseTo(sec.canonical.x, sec.canonical.y, sec.canonical.z);
      this.floatingOrigin.syncAllSectors();
      const dist = next.defaultCameraDistance ?? 340;
      const dir = new THREE.Vector3(0.35, 0.45, 0.82).normalize().multiplyScalar(dist);
      this.nav.camera.position.copy(dir);
      this.nav.camera.lookAt(0, 0, 0);
      this.nav.focusedTarget.set(0, 0, 0);
      if (this.nav.getMode() === 'orbit') {
        void this.nav.controls.setLookAt(dir.x, dir.y, dir.z, 0, 0, 0, false);
        this.nav.controls.update(0);
      }
      this.updateAdaptiveFrustum(0.2);
    } else if (firstSwitch) {
      this.floatingOrigin.syncAllSectors();
      this.nav.focusTarget(anchor, {
        distance: next.defaultCameraDistance ?? 49,
        transition: false,
      });
    }
    this.onActiveChange?.(next.id);
    return true;
  }

  resetView(transition = true): void {
    if (!this.active) return;
    const anchor = this.active.focusAnchor ?? this.scene;
    const distance = this.active.defaultCameraDistance ?? 340;
    this.nav.focusTarget(anchor, { distance, transition });
  }

  update(dt: number): void {
    this.elapsed += dt;
    this.floatingOrigin.stepHydration();
    const deltaDays = this.paused ? 0 : dt * this.timeScale;
    this.simDays += deltaDays;

    if (!this.nav.isWarping() && this.nav.camera.position.lengthSq() > 36000000) {
      this.floatingOrigin.rebaseToCamera();
    }
    this.floatingOrigin.syncAllSectors();
    this.deepSpace.update(dt, this.elapsed, this.nav.camera, this.floatingOrigin);
    this.updateAdaptiveFrustum(dt);

    this.cosmosHydrator.update(deltaDays, this.elapsed, this.simDays, this.nav.camera);
    for (const u of this.universes.values()) {
      const layers = u.layers ?? ['real'];
      if (!layers.some((l) => this.floatingOrigin.isLayerActive(l))) continue;
      try {
        u.update(deltaDays, this.elapsed, this.simDays);
      } catch (err) {
        console.error(`universe ${u.id} update failed`, err);
      }
    }
  }

  private updateAdaptiveFrustum(dt: number): void {
    this.frustumTimer += dt;
    if (this.frustumTimer < 0.12) return;
    this.frustumTimer = 0;

    const { dist, label } = this.floatingOrigin.getClosestSectorDistance();
    const targetNear = dist > 5000 ? THREE.MathUtils.clamp(dist * 0.0012, 0.25, 18.0) : 0.1;
    const targetFar = dist > 40000 ? 650000 : dist > 3000 ? 320000 : 180000;
    const cam = this.nav.camera;
    if (Math.abs(cam.near - targetNear) > targetNear * 0.08 || Math.abs(cam.far - targetFar) > 1000) {
      cam.near = targetNear;
      cam.far = targetFar;
      cam.updateProjectionMatrix();
    }

    const isGal = /Galaxy|Cloud|Messier|Object|Centaurus/i.test(label);
    const regionText =
      dist < 4500 ? label : isGal && dist < 90000 ? label : dist < 48000 ? 'Milky Way Sector' : 'Intergalactic Deep Space';
    const nextLabel = `Deep-Space Observatory · ${regionText}`;
    if (nextLabel !== this.lastSectorLabel) {
      this.lastSectorLabel = nextLabel;
      this.onSectorLabelChange?.(nextLabel);
    }
  }

  private isChainVisible(obj: THREE.Object3D): boolean {
    let c: THREE.Object3D | null = obj;
    let last: THREE.Object3D | null = null;
    while (c) {
      if (!c.visible) return false;
      last = c;
      c = c.parent;
    }
    return last === this.scene;
  }

  raycastNdc(ndcX: number, ndcY: number): SelectableInfo | null {
    this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.nav.camera);
    const visibleHits: THREE.Object3D[] = [];
    for (let i = 0; i < this.hitMeshes.length; i++) {
      const m = this.hitMeshes[i];
      if (m.visible && this.isChainVisible(m)) visibleHits.push(m);
    }
    const hits = this.raycaster.intersectObjects(visibleHits, false);
    if (!hits.length) return null;
    let obj: THREE.Object3D | null = hits[0].object;
    while (obj) {
      if (obj.userData.selectableInfo) return obj.userData.selectableInfo as SelectableInfo;
      obj = obj.parent;
    }
    return null;
  }

  selectAt(clientX: number, clientY: number): SelectableInfo | null {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;
    const info = this.raycastNdc(ndcX, ndcY) ?? (this.nav.getMode() === 'free-flight' ? this.raycastNdc(0, 0) : null);
    this.selected = info;
    this.onSelection?.(info);
    if (info && this.nav.getMode() === 'orbit') {
      this.nav.focusTarget(info.focusObject, { distance: info.viewDistance });
    }
    return info;
  }

  focusSelected(): void {
    if (this.selected) {
      this.nav.focusTarget(this.selected.focusObject, { distance: this.selected.viewDistance });
    }
  }

  clearSelection(): void {
    this.selected = null;
    this.onSelection?.(null);
  }

  private collectHitMeshes(): void {
    this.hitMeshes.length = 0;
    this.scene.traverse((obj) => {
      if (obj.userData.selectableInfo) this.hitMeshes.push(obj);
    });
  }

  private onPointerDown = (e: PointerEvent): void => {
    this.downX = e.clientX;
    this.downY = e.clientY;
    this.downTime = performance.now();
  };

  private onPointerUp = (e: PointerEvent): void => {
    const moved = Math.hypot(e.clientX - this.downX, e.clientY - this.downY);
    const heldMs = performance.now() - this.downTime;
    if (moved < 7 && heldMs < 500) this.selectAt(e.clientX, e.clientY);
  };

  dispose(): void {
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointerup', this.onPointerUp);
    this.cosmosHydrator.dispose();
    this.deepSpace.dispose();
    for (const u of this.universes.values()) {
      try {
        u.dispose();
      } catch (err) {
        console.error(`dispose failed for universe ${u.id}`, err);
      }
    }
    this.universes.clear();
    this.initialized.clear();
    this.hitMeshes.length = 0;
  }
}
