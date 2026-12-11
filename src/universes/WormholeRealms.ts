import * as THREE from 'three';
import type { FloatingOrigin } from '../core/FloatingOrigin';
import type { Navigation } from '../core/Navigation';
import type { QualityProfile } from '../core/QualityProfile';
import {
  WORMHOLE_TUNNEL_FRAGMENT_SHADER,
  WORMHOLE_TUNNEL_VERTEX_SHADER,
} from '../shaders/wormholes/tunnel';
import { WORMHOLE_FRAGMENT_SHADER, WORMHOLE_VERTEX_SHADER } from '../shaders/wormholes/wormhole';
import { Disposables } from '../utils/disposables';
import { createRng } from '../utils/noise';
import { addHitSphere, getGlowTexture } from '../utils/realmHelpers';
import type { TrackFn } from '../utils/realmHelpers';
import type { IUniverse, NavMode, UniverseLayer } from './types';

interface WormholeEntry {
  id: string;
  name: string;
  canonical: [number, number, number];
  group: THREE.Group;
  mat: THREE.ShaderMaterial;
  ring: THREE.Mesh;
  plane: THREE.Mesh;
  points: THREE.Points;
  count: number;
}

const PAIRS: Record<string, string> = {
  'wormhole-alpha': 'wormhole-beta',
  'wormhole-beta': 'wormhole-alpha',
};

/**
 * Traversable wormhole easter eggs (exact port of legacy lines 27285–27571):
 * - Wormhole Alpha [-29500, 1800, 26000] (0x4de8e0)
 * - Wormhole Beta [38500, -2600, -31000] (0x8b6cff)
 * - 3D Einstein-Rosen throat tunnel + KeyE / prompt traversal (2400ms)
 */
export class WormholeRealms implements IUniverse {
  readonly id = 'wormhole-realms';
  readonly name = 'Wormhole Realms';
  readonly defaultNavMode: NavMode = 'free-flight';
  readonly layers: UniverseLayer[] = ['theoretical'];
  readonly defaultCameraDistance = 120;
  readonly root = new THREE.Group();

  private alphaGroup: THREE.Group | null = null;
  get focusAnchor(): THREE.Object3D {
    return this.alphaGroup ?? this.root;
  }

  private readonly disposables = new Disposables();
  private readonly track: TrackFn = (item) => this.disposables.track(item);
  private readonly entries = new Map<string, WormholeEntry>();
  private readonly fwd = new THREE.Vector3();
  private camera: THREE.PerspectiveCamera | null = null;
  private floatingOrigin: FloatingOrigin | null = null;
  private tunnelMesh: THREE.Mesh | null = null;
  private tunnelMat: THREE.ShaderMaterial | null = null;
  private promptEl: HTMLDivElement | null = null;
  private nearId: string | null = null;
  private traversing = false;
  onNotify: ((msg: string) => void) | null = null;

  init(scene: THREE.Scene, quality: QualityProfile, nav: Navigation, floatingOrigin?: FloatingOrigin): void {
    this.camera = nav.camera;
    this.floatingOrigin = floatingOrigin ?? null;
    this.root.name = 'wormhole-easter-eggs-root';
    scene.add(this.root);

    const a = this.createWormhole('wormhole-alpha', 'Wormhole Alpha', [-29500, 1800, 26000], 0x4de8e0, quality);
    const b = this.createWormhole('wormhole-beta', 'Wormhole Beta', [38500, -2600, -31000], 0x8b6cff, quality);
    this.alphaGroup = a.group;
    this.entries.set(a.id, a);
    this.entries.set(b.id, b);

    const tunnelGeo = this.track(new THREE.CylinderGeometry(18, 18, 220, 48, 24, true));
    tunnelGeo.rotateX(Math.PI * 0.5);
    const tunnelMat = this.track(new THREE.ShaderMaterial({
      transparent: true, side: THREE.BackSide, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 }, uProgress: { value: 0 }, uOpacity: { value: 0 },
        uColorA: { value: new THREE.Color(0x4de8e0) }, uColorB: { value: new THREE.Color(0x8b6cff) },
      },
      vertexShader: WORMHOLE_TUNNEL_VERTEX_SHADER, fragmentShader: WORMHOLE_TUNNEL_FRAGMENT_SHADER,
    }));
    this.tunnelMat = tunnelMat;
    this.tunnelMesh = new THREE.Mesh(tunnelGeo, tunnelMat);
    this.tunnelMesh.visible = false;
    this.tunnelMesh.frustumCulled = false;
    this.tunnelMesh.raycast = () => {};
    scene.add(this.tunnelMesh);

    this.promptEl = document.createElement('div');
    this.promptEl.id = 'uv-wormhole-prompt';
    this.promptEl.style.cssText = 'position:fixed;left:50%;bottom:84px;transform:translateX(-50%);z-index:35;display:none;padding:8px 16px;border-radius:999px;background:rgba(6,13,24,.88);border:1px solid #4de8e0;color:#4de8e0;font:600 12px Consolas,monospace;cursor:pointer;box-shadow:0 0 20px rgba(77,232,224,.28)';
    this.promptEl.textContent = 'Press E or Tap to enter wormhole';
    this.promptEl.addEventListener('click', () => {
      if (!this.traversing && this.nearId) this.startTraversal(this.nearId);
    });
    document.body.appendChild(this.promptEl);
    window.addEventListener('keydown', this.onKeyDown);
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (e.code !== 'KeyE' || this.traversing || !this.nearId) return;
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return;
    e.preventDefault();
    this.startTraversal(this.nearId);
  };

  private createWormhole(
    id: string, name: string, pos: [number, number, number], colorHex: number, quality: QualityProfile,
  ): WormholeEntry {
    const group = new THREE.Group();
    group.name = `${id}-sector`;
    group.userData.sectorLabel = name;
    group.userData.layerGroup = 'theoretical';
    this.root.add(group);
    this.floatingOrigin?.attachSector(group, pos[0], pos[1], pos[2], { maxRenderDist: 28000, layer: 'theoretical', label: name });

    const mat = this.track(new THREE.ShaderMaterial({
      transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(colorHex) } },
      vertexShader: WORMHOLE_VERTEX_SHADER, fragmentShader: WORMHOLE_FRAGMENT_SHADER,
    }));
    const plane = new THREE.Mesh(this.track(new THREE.PlaneGeometry(70, 70)), mat);
    group.add(plane);
    const ring = new THREE.Mesh(
      this.track(new THREE.TorusGeometry(34, 1.6, 12, 96)),
      this.track(new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false })),
    );
    group.add(ring);

    const count = quality.scaledCount(180);
    const posArr = new Float32Array(count * 3);
    const rng = createRng(colorHex);
    for (let i = 0; i < count; i++) {
      const a = rng() * Math.PI * 2;
      const r = 12 + rng() * 26;
      posArr[i * 3] = Math.cos(a) * r;
      posArr[i * 3 + 1] = (rng() - 0.5) * 8;
      posArr[i * 3 + 2] = Math.sin(a) * r;
    }
    const geo = this.track(new THREE.BufferGeometry()).setAttribute('position', new THREE.BufferAttribute(posArr, 3));
    const points = new THREE.Points(geo, this.track(new THREE.PointsMaterial({
      color: colorHex, size: 1.6, map: getGlowTexture(), transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false,
    })));
    points.raycast = () => {};
    group.add(points);

    addHitSphere(group, 36, quality, {
      id, name, type: 'Paired Traversable Wormhole', category: 'Wormholes', system: name, galaxy: 'Milky Way',
      credibility: 'Theoretical', description: 'A paired traversable wormhole easter egg. Approach and press E to teleport to its twin.',
      facts: ['Paired wormhole easter egg', 'Trigger radius ~42 units'],
      viewDistance: 120, viewOffset: [0, 0, 1], canonical: pos, layer: 'theoretical',
    }, this.track);

    return { id, name, canonical: pos, group, mat, ring, plane, points, count };
  }

  private startTraversal(fromId: string): void {
    const fromW = this.entries.get(fromId);
    const toW = this.entries.get(PAIRS[fromId]);
    if (!fromW || !toW || !this.camera || !this.tunnelMesh || !this.tunnelMat) return;
    this.traversing = true;
    this.setNear(null);
    const startFov = this.camera.fov;
    this.onNotify?.(`Entering ${fromW.name} → ${toW.name}...`);
    this.tunnelMat.uniforms.uColorA.value.copy(fromW.mat.uniforms.uColor.value);
    this.tunnelMat.uniforms.uColorB.value.copy(toW.mat.uniforms.uColor.value);
    this.tunnelMesh.visible = true;

    const startPos = this.camera.position.clone();
    const entryTarget = fromW.group.position.clone();
    let rebased = false;
    const t0 = performance.now();
    const dur = 2400;

    const step = (now: number): void => {
      if (!this.traversing || !this.camera || !this.tunnelMesh || !this.tunnelMat) return;
      const t = Math.min(1, (now - t0) / dur);
      this.tunnelMat.uniforms.uTime.value = (now - t0) * 0.001;
      this.tunnelMat.uniforms.uProgress.value = t;
      if (t < 0.34) {
        const p = t / 0.34;
        const ease = p * p;
        this.camera.position.lerpVectors(startPos, entryTarget, ease * 0.85);
        this.camera.lookAt(entryTarget);
        this.camera.fov = startFov + ease * 36;
        this.tunnelMat.uniforms.uOpacity.value = Math.min(0.95, p * 1.4);
      } else {
        if (!rebased) {
          rebased = true;
          this.floatingOrigin?.setLayer('theoretical', true);
          this.floatingOrigin?.rebaseTo(toW.canonical[0], toW.canonical[1], toW.canonical[2]);
          this.camera.position.set(0, 2, -26);
          this.camera.lookAt(0, 14, 42);
        }
        const p = (t - 0.34) / 0.66;
        const ease = 1 - Math.pow(1 - p, 3);
        this.camera.position.set(0, 2 + 12 * ease, -26 + 68 * ease);
        this.camera.lookAt(0, 6 * (1 - ease), 42 + 60 * ease);
        this.camera.fov = startFov + (1 - ease) * 36;
        this.tunnelMat.uniforms.uOpacity.value = p < 0.55 ? 0.95 : Math.max(0, 0.95 * (1 - (p - 0.55) / 0.45));
      }
      this.camera.updateProjectionMatrix();
      this.camera.getWorldDirection(this.fwd);
      this.tunnelMesh.position.copy(this.camera.position).addScaledVector(this.fwd, 30);
      this.tunnelMesh.quaternion.copy(this.camera.quaternion);
      if (t < 1) {
        requestAnimationFrame(step);
      } else {
        this.tunnelMesh.visible = false;
        this.camera.position.set(0, 14, 42);
        this.camera.fov = startFov;
        this.camera.updateProjectionMatrix();
        this.camera.lookAt(0, 0, 0);
        this.traversing = false;
        this.onNotify?.(`Emerged from ${toW.name}`);
      }
    };
    requestAnimationFrame(step);
  }

  private setNear(id: string | null): void {
    if (this.nearId === id) return;
    this.nearId = id;
    if (this.promptEl) this.promptEl.style.display = id ? 'block' : 'none';
  }

  update(dt: number, elapsed: number): void {
    for (const e of this.entries.values()) {
      if (!e.group.visible) continue;
      e.mat.uniforms.uTime.value = elapsed;
      e.ring.rotation.z += dt * 0.9;
      if (this.camera) e.plane.lookAt(this.camera.position);
      const attr = e.points.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < e.count; i++) {
        let z = attr.getZ(i) - dt * 18;
        if (z < -12) z = 30;
        attr.setZ(i, z);
      }
      attr.needsUpdate = true;
    }
    if (this.floatingOrigin && !this.traversing) {
      const cam = this.floatingOrigin.getCameraCanonicalPos();
      let nearest: string | null = null;
      let nearestDist = Infinity;
      for (const w of this.entries.values()) {
        if (!this.floatingOrigin.isLayerActive('theoretical')) continue;
        const d = Math.hypot(cam.x - w.canonical[0], cam.y - w.canonical[1], cam.z - w.canonical[2]);
        if (d < 42 && d < nearestDist) { nearest = w.id; nearestDist = d; }
      }
      this.setNear(nearest);
    }
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    this.promptEl?.remove();
    this.promptEl = null;
    this.tunnelMesh?.removeFromParent();
    this.tunnelMesh = null;
    this.entries.clear();
    this.disposables.disposeAll();
    this.root.removeFromParent();
    this.root.clear();
    this.camera = null;
  }
}
