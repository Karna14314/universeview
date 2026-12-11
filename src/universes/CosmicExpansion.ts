import * as THREE from 'three';
import type { FloatingOrigin } from '../core/FloatingOrigin';
import type { Navigation } from '../core/Navigation';
import type { QualityProfile } from '../core/QualityProfile';
import {
  EXPANSION_EINSTEIN_FRAGMENT_SHADER,
  EXPANSION_EINSTEIN_VERTEX_SHADER,
} from '../shaders/expansion/einsteinRing';
import { Disposables } from '../utils/disposables';
import { createRng } from '../utils/noise';
import { computeOrbitalPosition } from '../utils/orbitalMechanics';
import type { KeplerOrbit } from '../utils/orbitalMechanics';
import { addHitSphere, createStarObject, getGlowTexture, updateStarObject } from '../utils/realmHelpers';
import type { StarObject, TrackFn } from '../utils/realmHelpers';
import { createSolarPlanet } from './solarPlanetFactory';
import type { BuiltSolarPlanet } from './solarPlanetFactory';
import type { IUniverse, NavMode, UniverseLayer } from './types';

const TAU = Math.PI * 2;

/**
 * Cosmic expansion imaginary sectors (exact port of legacy lines 26747–27059):
 * - The Lantern Reef [30400, 2600, -24200]
 * - The Pendulum Court [-31600, 2800, 16400]
 * - The Last Aperture [29500, 3600, -21200]
 * - The Borrowed Star [-26400, 2400, 20600]
 */
export class CosmicExpansion implements IUniverse {
  readonly id = 'cosmic-expansion';
  readonly name = 'Cosmic Expansion (Imaginary)';
  readonly defaultNavMode: NavMode = 'orbit';
  readonly layers: UniverseLayer[] = ['imaginary'];
  readonly defaultCameraDistance = 340;
  readonly root = new THREE.Group();

  private lanternSector: THREE.Group | null = null;
  get focusAnchor(): THREE.Object3D {
    return this.lanternSector ?? this.root;
  }

  private readonly disposables = new Disposables();
  private readonly track: TrackFn = (item) => this.disposables.track(item);
  private readonly stars: StarObject[] = [];
  private readonly shaderMats: THREE.ShaderMaterial[] = [];
  private readonly billboards: THREE.Object3D[] = [];
  private readonly updatables: Array<(simDays: number, dt: number, elapsed: number) => void> = [];
  private readonly tmp = new THREE.Vector3();
  private camera: THREE.Camera | null = null;
  private simDays = 0;

  init(scene: THREE.Scene, quality: QualityProfile, nav: Navigation, floatingOrigin?: FloatingOrigin): void {
    this.camera = nav.camera;
    this.root.name = 'cosmic-expansion-root';
    scene.add(this.root);
    this.buildLanternReef(quality, floatingOrigin);
    this.buildPendulumCourt(quality, floatingOrigin);
    this.buildLastAperture(quality, floatingOrigin);
    this.buildBorrowedStar(quality, floatingOrigin);
  }

  private makeSector(
    id: string,
    label: string,
    canon: [number, number, number],
    floatingOrigin?: FloatingOrigin,
  ): THREE.Group {
    const g = new THREE.Group();
    g.name = id;
    g.userData.sectorLabel = label;
    g.userData.layerGroup = 'imaginary';
    this.root.add(g);
    floatingOrigin?.attachSector(g, canon[0], canon[1], canon[2], {
      maxRenderDist: 18000,
      layer: 'imaginary',
      label,
    });
    return g;
  }

  private buildLanternReef(quality: QualityProfile, floatingOrigin?: FloatingOrigin): void {
    const canon: [number, number, number] = [30400, 2600, -24200];
    const g = this.makeSector('lantern-reef', 'The Lantern Reef', canon, floatingOrigin);
    this.lanternSector = g;
    for (let i = 0; i < 5; i++) {
      const m = new THREE.Mesh(
        this.track(new THREE.ConeGeometry(18, 120, 12, 1, true)),
        this.track(new THREE.MeshBasicMaterial({ color: i % 2 ? 0x8b6cff : 0x1fa8b8, transparent: true, opacity: 0.28, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })),
      );
      m.position.set((i - 2) * 45, (i % 2) * 30 - 30, ((i % 3) - 1) * 40);
      m.rotation.z = (i - 2) * 0.2;
      g.add(m);
    }
    for (let i = 0; i < 5; i++) {
      const st = createStarObject({
        radius: 3 + i * 0.4, colorCore: 0xffd28a, colorEdge: 0xff6b57, colorCorona: 0xff6b57, lightIntensity: 0, lightDistance: 0,
      }, quality, this.track);
      st.group.position.set((i - 2) * 42, 20 + (i % 2) * 25, ((i % 3) - 1) * 35);
      g.add(st.group);
      this.stars.push(st);
    }
    const cnt = quality.scaledCount(1200);
    const pos = new Float32Array(cnt * 3);
    const rng = createRng(58);
    for (let i = 0; i < cnt; i++) {
      const r = Math.pow(rng(), 0.65) * 160;
      const ang = rng() * TAU;
      pos[i * 3] = Math.cos(ang) * r;
      pos[i * 3 + 1] = (rng() - 0.5) * 12;
      pos[i * 3 + 2] = Math.sin(ang) * r;
    }
    const pts = new THREE.Points(
      this.track(new THREE.BufferGeometry()).setAttribute('position', new THREE.BufferAttribute(pos, 3)),
      this.track(new THREE.PointsMaterial({ size: 1.8, map: getGlowTexture(), color: 0x4de8e0, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false })),
    );
    pts.raycast = () => {};
    g.add(pts);
    addHitSphere(g, 70, quality, {
      id: 'lantern-reef', name: 'The Lantern Reef', type: 'Star-Forming Nebula', category: 'Nebulae',
      system: 'The Lantern Reef', galaxy: 'Milky Way', credibility: 'Fictional',
      description: 'A star-forming nebula: gas pillars, protostars and a dense young cluster.',
      facts: ['Fictional nursery grounded in real star-formation physics'],
      viewDistance: 340, canonical: canon, layer: 'imaginary',
    }, this.track);
  }

  private buildPendulumCourt(quality: QualityProfile, floatingOrigin?: FloatingOrigin): void {
    const canon: [number, number, number] = [-31600, 2800, 16400];
    const g = this.makeSector('pendulum-court', 'The Pendulum Court', canon, floatingOrigin);
    const inner = new THREE.Group();
    g.add(inner);
    const cA = createStarObject({ radius: 5, colorCore: 0xfff4d6, colorEdge: 0xe8b95a, colorCorona: 0xe8b95a, lightIntensity: 0, lightDistance: 0 }, quality, this.track);
    const cB = createStarObject({ radius: 3.5, colorCore: 0xffd28a, colorEdge: 0xe87a24, colorCorona: 0xe87a24, lightIntensity: 0, lightDistance: 0 }, quality, this.track);
    const cC = createStarObject({ radius: 4, colorCore: 0xb8e8ff, colorEdge: 0x38bdf8, colorCorona: 0x38bdf8, lightIntensity: 0, lightDistance: 0 }, quality, this.track);
    inner.add(cA.group, cB.group);
    g.add(cC.group);
    this.stars.push(cA, cB, cC);

    const lw: BuiltSolarPlanet = createSolarPlanet({ id: 'court-planet', preset: 'gas', radius: 3.2, seed: 590, axialTiltRad: 0, rotationSpeed: 0.25, quality });
    g.add(lw.group);
    const innerOrbit: KeplerOrbit = { a: 18, e: 0.05, i: 0, omega: 0, lan: 0, period: 30, m0: 0 };
    const lwOrbit: KeplerOrbit = { a: 140, e: 0.02, i: 0, omega: 0, lan: 0, period: 620, m0: 2 };
    this.updatables.push((days, dt) => {
      if (!g.visible) return;
      computeOrbitalPosition(innerOrbit, days, this.tmp);
      cA.group.position.copy(this.tmp).multiplyScalar(-0.8 / 2.0);
      cB.group.position.copy(this.tmp).multiplyScalar(1.2 / 2.0);
      const a = (TAU * days) / 220;
      cC.group.position.set(Math.cos(a) * 75, Math.sin(a) * 8, Math.sin(a) * 75);
      inner.position.set(-Math.cos(a) * 75 * 0.25, 0, -Math.sin(a) * 75 * 0.25);
      computeOrbitalPosition(lwOrbit, days, this.tmp);
      lw.group.position.copy(this.tmp);
      lw.updateSpin(dt);
    });
    addHitSphere(g, 50, quality, {
      id: 'pendulum-court', name: 'The Pendulum Court', type: 'Hierarchical Triple Star System', category: 'Stars',
      system: 'The Pendulum Court', galaxy: 'Milky Way', credibility: 'Fictional',
      description: 'A hierarchical triple with a wide circumbinary planet.',
      facts: ['Inner binary + outer tertiary + wide planet', 'Fictional but mass-weighted barycentric motion'],
      viewDistance: 320, canonical: canon, layer: 'imaginary',
    }, this.track);
  }

  private buildLastAperture(quality: QualityProfile, floatingOrigin?: FloatingOrigin): void {
    const canon: [number, number, number] = [29500, 3600, -21200];
    const g = this.makeSector('last-aperture', 'The Last Aperture', canon, floatingOrigin);
    const obsMat = this.track(new THREE.MeshStandardMaterial({ color: 0x162b3d, emissive: 0x1fa8b8, emissiveIntensity: 0.6, metalness: 0.9, roughness: 0.25 }));
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(this.track(new THREE.TorusGeometry(70 - i * 16, 1.6, 10, 96)), obsMat);
      ring.rotation.set(i * 0.5, i * 0.3, 0);
      g.add(ring);
    }
    const spokes = new THREE.InstancedMesh(this.track(new THREE.BoxGeometry(1, 1, 6)), obsMat, 240);
    g.add(spokes);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 240; i++) {
      const a = (i / 240) * TAU;
      const r = 54 + (i % 3) * 8;
      dummy.position.set(Math.cos(a) * r, Math.sin(a) * r, ((i % 5) - 2) * 4);
      dummy.lookAt(0, 0, 0);
      dummy.updateMatrix();
      spokes.setMatrixAt(i, dummy.matrix);
    }
    spokes.instanceMatrix.needsUpdate = true;
    g.add(new THREE.Mesh(this.track(new THREE.SphereGeometry(12, 32, 24)), this.track(new THREE.MeshBasicMaterial({ color: 0x000000 }))));
    addHitSphere(g, 72, quality, {
      id: 'last-aperture', name: 'The Last Aperture', type: 'Megastructure', category: 'Megastructures',
      system: 'The Last Aperture', galaxy: 'Milky Way', credibility: 'Fictional',
      description: 'A colossal abandoned artificial aperture in intergalactic space.',
      facts: ['Fictional megastructure', 'Three rings and 240 instanced spokes'],
      viewDistance: 320, canonical: canon, layer: 'imaginary',
    }, this.track);
  }

  private buildBorrowedStar(quality: QualityProfile, floatingOrigin?: FloatingOrigin): void {
    const canon: [number, number, number] = [-26400, 2400, 20600];
    const g = this.makeSector('borrowed-star', 'The Borrowed Star', canon, floatingOrigin);
    const st = createStarObject({ radius: 3, colorCore: 0xffd28a, colorEdge: 0xe8b95a, colorCorona: 0xe8b95a, lightIntensity: 0, lightDistance: 0 }, quality, this.track);
    g.add(st.group);
    this.stars.push(st);
    const einMat = this.track(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 } },
      vertexShader: EXPANSION_EINSTEIN_VERTEX_SHADER, fragmentShader: EXPANSION_EINSTEIN_FRAGMENT_SHADER,
    }));
    this.shaderMats.push(einMat);
    const ein = new THREE.Mesh(this.track(new THREE.PlaneGeometry(90, 90)), einMat);
    ein.position.z = -30;
    g.add(ein);
    this.billboards.push(ein);
    addHitSphere(g, 36, quality, {
      id: 'borrowed-star', name: 'The Borrowed Star', type: 'Microlensing Demonstration', category: 'Theoretical objects',
      system: 'The Borrowed Star', galaxy: 'Milky Way', credibility: 'Theoretical',
      description: 'A microlensing demonstration: a foreground mass brightens and distorts a background source into an Einstein-ring-like arc.',
      facts: ['Theoretical visualization, not a specific observed event'],
      viewDistance: 180, canonical: canon, layer: 'imaginary',
    }, this.track);
  }

  update(dt: number, elapsed: number): void {
    this.simDays += dt;
    for (const m of this.shaderMats) m.uniforms.uTime.value = this.simDays * 0.1;
    if (this.camera) {
      for (const s of this.stars) updateStarObject(s, elapsed, this.camera);
      for (const bb of this.billboards) bb.lookAt(this.camera.position);
    }
    for (const fn of this.updatables) fn(this.simDays, dt, elapsed);
  }

  dispose(): void {
    this.stars.length = 0;
    this.shaderMats.length = 0;
    this.billboards.length = 0;
    this.updatables.length = 0;
    this.disposables.disposeAll();
    this.root.removeFromParent();
    this.root.clear();
    this.camera = null;
  }
}
