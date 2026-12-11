import * as THREE from 'three';
import type { FloatingOrigin } from '../core/FloatingOrigin';
import type { QualityProfile } from '../core/QualityProfile';
import type { ConstellationsData } from '../data/cosmosLoader';
import {
  GALAXY_PROXY_FRAGMENT_SHADER,
  GALAXY_PROXY_VERTEX_SHADER,
} from '../shaders/deepspace/galaxyProxy';
import {
  NAMED_STAR_FRAGMENT_SHADER,
  NAMED_STAR_VERTEX_SHADER,
} from '../shaders/deepspace/namedStars';
import { Disposables } from '../utils/disposables';
import { createRng } from '../utils/noise';
import { getGlowTexture } from '../utils/realmHelpers';
import { SolarBackdrop } from './solarBackdrop';
import type { UniverseLayer } from './types';

export interface GalaxyProxySpec {
  canonical: [number, number, number];
  layer?: UniverseLayer;
  radius?: number;
  handoffNear?: number;
  handoffFar?: number;
  coreColor: number;
  armColor: number;
  kind?: 'spiral' | 'elliptical' | 'irregular' | 'interacting' | 'ring';
  aspect?: number;
  tilt?: number;
}

export type SkyToggleKey = 'grid' | 'ecliptic' | 'constellations' | 'borders' | 'namedStars';

/**
 * Global deep-space backdrop (`installDeepSpace`, legacy lines 23776–24537):
 * - Sky dome (95,000), blackbody starfield (56k–84k), 5-octave FBM nebulae
 * - Stardroid RA/Dec celestial grid & 23.44° ecliptic ring (gridR = 54,000)
 * - Far-field extragalactic sky proxies on proxyShellRadius = 62,000
 * - Near-camera interstellar dust box (240 units, visible when closest < 7,500)
 */
export class DeepSpace {
  readonly skyGroup = new THREE.Group();
  readonly worldGroup = new THREE.Group();
  readonly toggles: Record<SkyToggleKey, boolean> = {
    grid: false, ecliptic: false, constellations: false, borders: false, namedStars: false,
  };

  private readonly disposables = new Disposables();
  private readonly backdrop: SolarBackdrop;
  private readonly gridGroup = new THREE.Group();
  private readonly eclipticGroup = new THREE.Group();
  private readonly constellationsGroup = new THREE.Group();
  private readonly bordersGroup = new THREE.Group();
  private readonly namedStarsGroup = new THREE.Group();
  private readonly planeGeo = new THREE.PlaneGeometry(1, 1);
  private readonly proxies: Array<{
    canonical: [number, number, number];
    layer: UniverseLayer;
    radius: number;
    handoffNear: number;
    handoffFar: number;
    mesh: THREE.Mesh;
    mat: THREE.ShaderMaterial;
  }> = [];
  private readonly dustGeo: THREE.BufferGeometry;
  private readonly dustPoints: THREE.Points;
  private readonly dustCount: number;
  private readonly dustBox = 240;
  private readonly proxyShellRadius = 62000;
  private readonly camCanon = { x: 0, y: 0, z: 0 };
  private lodTimer = 0;
  private closestDistance = Infinity;
  private lodInitialized = false;
  galaxyImaginaryMode = false;

  constructor(scene: THREE.Scene, quality: QualityProfile) {
    this.skyGroup.name = 'deep-space-sky';
    this.worldGroup.name = 'deep-space-world';
    scene.add(this.skyGroup);
    scene.add(this.worldGroup);

    this.backdrop = new SolarBackdrop(quality);
    this.skyGroup.add(this.backdrop.group);
    this.disposables.track(this.planeGeo);

    // Stardroid Celestial Grid & Ecliptic (legacy lines 24049–24099)
    const gridR = 54000;
    this.gridGroup.name = 'sky-grid-meridians';
    this.eclipticGroup.name = 'sky-ecliptic';
    this.constellationsGroup.name = 'sky-constellations';
    this.bordersGroup.name = 'sky-constellation-borders';
    this.namedStarsGroup.name = 'sky-named-stars';
    this.skyGroup.add(this.gridGroup, this.eclipticGroup, this.constellationsGroup, this.bordersGroup, this.namedStarsGroup);

    const gridSegs: number[] = [];
    for (let ra = 0; ra < 12; ra++) {
      const phi = (ra / 12) * Math.PI * 2;
      for (let s = 0; s < 36; s++) {
        const t0 = (s / 36 - 0.5) * Math.PI * 0.92;
        const t1 = ((s + 1) / 36 - 0.5) * Math.PI * 0.92;
        gridSegs.push(
          Math.cos(t0) * Math.cos(phi) * gridR,
          Math.sin(t0) * gridR,
          Math.cos(t0) * Math.sin(phi) * gridR,
          Math.cos(t1) * Math.cos(phi) * gridR,
          Math.sin(t1) * gridR,
          Math.cos(t1) * Math.sin(phi) * gridR,
        );
      }
    }
    for (const decDeg of [-60, -30, 0, 30, 60]) {
      const dec = THREE.MathUtils.degToRad(decDeg);
      const y = Math.sin(dec) * gridR;
      const rc = Math.cos(dec) * gridR;
      for (let s = 0; s < 64; s++) {
        const a0 = (s / 64) * Math.PI * 2;
        const a1 = ((s + 1) / 64) * Math.PI * 2;
        gridSegs.push(Math.cos(a0) * rc, y, Math.sin(a0) * rc, Math.cos(a1) * rc, y, Math.sin(a1) * rc);
      }
    }
    const gridGeo = this.disposables.track(
      new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(gridSegs, 3)),
    );
    const gridMat = this.disposables.track(
      new THREE.LineBasicMaterial({ color: 0x1fa8b8, transparent: true, opacity: 0.05, depthWrite: false, fog: false }),
    );
    const gridLines = new THREE.LineSegments(gridGeo, gridMat);
    gridLines.raycast = () => {};
    this.gridGroup.add(gridLines);

    const eclPts: THREE.Vector3[] = [];
    for (let s = 0; s < 96; s++) {
      const a = (s / 96) * Math.PI * 2;
      eclPts.push(new THREE.Vector3(Math.cos(a) * gridR, 0, Math.sin(a) * gridR));
    }
    const eclGeo = this.disposables.track(new THREE.BufferGeometry().setFromPoints(eclPts));
    const eclMat = this.disposables.track(
      new THREE.LineBasicMaterial({ color: 0xe8b95a, transparent: true, opacity: 0.12, depthWrite: false, fog: false }),
    );
    const eclLine = new THREE.LineLoop(eclGeo, eclMat);
    eclLine.rotation.z = THREE.MathUtils.degToRad(23.44);
    eclLine.raycast = () => {};
    this.eclipticGroup.add(eclLine);
    this.applyToggles();

    // Near-Camera Interstellar Dust (legacy lines 24448–24465)
    this.dustCount = quality.scaledCount(460);
    const dustPos = new Float32Array(this.dustCount * 3);
    const dustCol = new Float32Array(this.dustCount * 3);
    const rng = createRng(24449);
    for (let i = 0; i < this.dustCount; i++) {
      dustPos[i * 3] = (rng() - 0.5) * this.dustBox;
      dustPos[i * 3 + 1] = (rng() - 0.5) * this.dustBox;
      dustPos[i * 3 + 2] = (rng() - 0.5) * this.dustBox;
      const c = rng() < 0.22 ? new THREE.Color(0xe8b95a) : new THREE.Color(0x4de8e0);
      dustCol[i * 3] = c.r;
      dustCol[i * 3 + 1] = c.g;
      dustCol[i * 3 + 2] = c.b;
    }
    this.dustGeo = this.disposables.track(
      new THREE.BufferGeometry()
        .setAttribute('position', new THREE.BufferAttribute(dustPos, 3))
        .setAttribute('color', new THREE.BufferAttribute(dustCol, 3)),
    );
    const dustMat = this.disposables.track(
      new THREE.PointsMaterial({
        size: 0.95,
        map: getGlowTexture(),
        vertexColors: true,
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
    );
    this.dustPoints = new THREE.Points(this.dustGeo, dustMat);
    this.dustPoints.raycast = () => {};
    this.worldGroup.add(this.dustPoints);
  }

  setToggle(key: SkyToggleKey, value: boolean): void {
    this.toggles[key] = value;
    this.applyToggles();
  }

  private applyToggles(): void {
    this.gridGroup.visible = this.toggles.grid;
    this.eclipticGroup.visible = this.toggles.ecliptic;
    this.constellationsGroup.visible = this.toggles.constellations;
    this.bordersGroup.visible = this.toggles.borders;
    this.namedStarsGroup.visible = this.toggles.namedStars;
  }

  /** Silently hydrate 5,044 Hipparcos stars & 88 IAU constellations after Frame 1. */
  hydrateSkyCatalog(hip: number[], data: ConstellationsData, quality: QualityProfile): void {
    const gridR = 54000;
    const raDec = (raH: number, decD: number, r = gridR * 0.99): [number, number, number] => {
      const ra = (raH / 24) * Math.PI * 2;
      const dec = THREE.MathUtils.degToRad(decD);
      return [Math.cos(dec) * Math.cos(ra) * r, Math.sin(dec) * r, Math.cos(dec) * Math.sin(ra) * r];
    };
    const hipCount = Math.floor(hip.length / 4);
    if (hipCount > 0) {
      const pos = new Float32Array(hipCount * 3);
      const col = new Float32Array(hipCount * 3);
      const size = new Float32Array(hipCount);
      for (let i = 0; i < hipCount; i++) {
        const idx = i * 4;
        const p = raDec(hip[idx], hip[idx + 1], 53200 + (i % 17) * 140);
        pos[i * 3] = p[0]; pos[i * 3 + 1] = p[1]; pos[i * 3 + 2] = p[2];
        const magNorm = THREE.MathUtils.clamp((6.2 - hip[idx + 2]) / 7.7, 0.08, 1.0);
        const bv = THREE.MathUtils.clamp(hip[idx + 3], -0.4, 2.0);
        const warm = THREE.MathUtils.clamp((bv - 0.3) / 1.4, 0, 1);
        col[i * 3] = 0.75 + warm * 0.25; col[i * 3 + 1] = 0.86 - warm * 0.14; col[i * 3 + 2] = 1.0 - warm * 0.45;
        size[i] = 5.0 + Math.pow(magNorm, 2.1) * 24.0;
      }
      const geo = this.disposables.track(new THREE.BufferGeometry())
        .setAttribute('position', new THREE.BufferAttribute(pos, 3))
        .setAttribute('aColor', new THREE.BufferAttribute(col, 3))
        .setAttribute('aSize', new THREE.BufferAttribute(size, 1));
      const pts = new THREE.Points(geo, this.disposables.track(new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
        uniforms: { uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, quality.dprCap) } },
        vertexShader: NAMED_STAR_VERTEX_SHADER, fragmentShader: NAMED_STAR_FRAGMENT_SHADER,
      })));
      pts.raycast = () => {};
      this.skyGroup.add(pts);
    }
    const constPos: number[] = [];
    for (const c of data.asterisms) {
      for (const ep of c.endpoints) {
        const p0 = raDec(ep[0], ep[1]);
        const p1 = raDec(ep[2], ep[3]);
        constPos.push(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2]);
      }
    }
    if (constPos.length) {
      const lines = new THREE.LineSegments(
        this.disposables.track(new THREE.BufferGeometry()).setAttribute('position', new THREE.Float32BufferAttribute(constPos, 3)),
        this.disposables.track(new THREE.LineBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.16, depthWrite: false, fog: false })),
      );
      lines.raycast = () => {};
      this.constellationsGroup.add(lines);
    }
    const bPos: number[] = [];
    for (const poly of data.borders) {
      for (let i = 1; i < poly.length; i++) {
        const p0 = raDec(poly[i - 1][0], poly[i - 1][1], gridR * 0.992);
        const p1 = raDec(poly[i][0], poly[i][1], gridR * 0.992);
        bPos.push(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2]);
      }
    }
    if (bPos.length) {
      const bLines = new THREE.LineSegments(
        this.disposables.track(new THREE.BufferGeometry()).setAttribute('position', new THREE.Float32BufferAttribute(bPos, 3)),
        this.disposables.track(new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.14, depthWrite: false, fog: false })),
      );
      bLines.raycast = () => {};
      this.bordersGroup.add(bLines);
    }
  }

  registerGalaxyProxy(spec: GalaxyProxySpec): void {
    const kind = spec.kind ?? 'spiral';
    const uKind =
      kind === 'elliptical' ? 1.0 : kind === 'irregular' ? 2.0 : kind === 'interacting' ? 3.0 : kind === 'ring' ? 4.0 : 0.0;
    const mat = this.disposables.track(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        fog: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uCore: { value: new THREE.Color(spec.coreColor) },
          uArm: { value: new THREE.Color(spec.armColor) },
          uKind: { value: uKind },
          uAspect: { value: spec.aspect ?? 1.0 },
          uTilt: { value: spec.tilt ?? 0.0 },
          uOpacity: { value: 0.85 },
        },
        vertexShader: GALAXY_PROXY_VERTEX_SHADER,
        fragmentShader: GALAXY_PROXY_FRAGMENT_SHADER,
      }),
    );
    const mesh = new THREE.Mesh(this.planeGeo, mat);
    mesh.raycast = () => {};
    mesh.renderOrder = -4;
    this.skyGroup.add(mesh);
    this.proxies.push({
      canonical: spec.canonical,
      layer: spec.layer ?? 'real',
      radius: spec.radius ?? 28000,
      handoffNear: spec.handoffNear ?? 95000,
      handoffFar: spec.handoffFar ?? 185000,
      mesh,
      mat,
    });
  }

  update(dt: number, elapsed: number, camera: THREE.Camera, floatingOrigin: FloatingOrigin): void {
    this.skyGroup.position.copy(camera.position);
    this.backdrop.update(elapsed, camera.position);

    floatingOrigin.getCameraCanonicalPos(this.camCanon);
    for (let i = 0; i < this.proxies.length; i++) {
      const p = this.proxies[i];
      if (!floatingOrigin.isLayerActive(p.layer)) {
        p.mesh.visible = false;
        continue;
      }
      const dx = p.canonical[0] - this.camCanon.x;
      const dy = p.canonical[1] - this.camCanon.y;
      const dz = p.canonical[2] - this.camCanon.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist < p.handoffNear) {
        p.mesh.visible = false;
        continue;
      }
      p.mesh.visible = true;
      const inv = 1 / Math.max(1, dist);
      p.mesh.position.set(
        dx * inv * this.proxyShellRadius,
        dy * inv * this.proxyShellRadius,
        dz * inv * this.proxyShellRadius,
      );
      p.mesh.lookAt(camera.position);
      const apparentSize = THREE.MathUtils.clamp((p.radius * 2.4 / dist) * this.proxyShellRadius, 90, 22000);
      p.mesh.scale.set(apparentSize, apparentSize, 1);
      p.mat.uniforms.uOpacity.value =
        0.88 *
        THREE.MathUtils.smoothstep(dist, p.handoffNear, p.handoffFar) *
        (this.galaxyImaginaryMode ? 0.72 : 1.0);
    }

    this.lodTimer += dt;
    if (!this.lodInitialized || this.lodTimer >= 0.15) {
      this.closestDistance = floatingOrigin.getClosestSectorDistance().dist;
      this.lodInitialized = true;
      this.lodTimer = 0;
    }
    this.eclipticGroup.visible = this.toggles.ecliptic && this.closestDistance < 180000;
    this.dustPoints.visible = this.closestDistance < 7500;
    if (this.dustPoints.visible) {
      const posAttr = this.dustGeo.getAttribute('position') as THREE.BufferAttribute;
      const half = this.dustBox * 0.5;
      const cx = camera.position.x;
      const cy = camera.position.y;
      const cz = camera.position.z;
      for (let i = 0; i < this.dustCount; i++) {
        let x = posAttr.getX(i);
        let y = posAttr.getY(i);
        let z = posAttr.getZ(i);
        if (x - cx > half) x -= this.dustBox;
        else if (x - cx < -half) x += this.dustBox;
        if (y - cy > half) y -= this.dustBox;
        else if (y - cy < -half) y += this.dustBox;
        if (z - cz > half) z -= this.dustBox;
        else if (z - cz < -half) z += this.dustBox;
        posAttr.setXYZ(i, x, y, z);
      }
      posAttr.needsUpdate = true;
    }
  }

  dispose(): void {
    this.backdrop.dispose();
    this.disposables.disposeAll();
    this.skyGroup.removeFromParent();
    this.worldGroup.removeFromParent();
  }
}
