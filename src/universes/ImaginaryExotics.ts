import * as THREE from 'three';
import type { FloatingOrigin } from '../core/FloatingOrigin';
import type { Navigation } from '../core/Navigation';
import type { QualityProfile } from '../core/QualityProfile';
import { Disposables } from '../utils/disposables';
import { createRng } from '../utils/noise';
import { BlackHoleRig } from '../utils/blackHoleRig';
import { createSolarPlanet } from './solarPlanetFactory';
import type { BuiltSolarPlanet } from './solarPlanetFactory';
import {
  addHitSphere,
  createStarObject,
  pointsCloud,
  updateStarObject,
} from '../utils/realmHelpers';
import type { StarObject, TrackFn } from '../utils/realmHelpers';
import {
  EINSTEIN_RING_FRAGMENT_SHADER,
  EINSTEIN_RING_VERTEX_SHADER,
  OUTER_GLOW_FRAGMENT_SHADER,
  OUTER_GLOW_VERTEX_SHADER,
  PRISM_FRAGMENT_SHADER,
  PRISM_VERTEX_SHADER,
} from '../shaders/exotic/phenomena';
import type { IUniverse, NavMode, UniverseLayer } from './types';

/**
 * Imaginary discoveries I (legacy exotic-objects §C first half, lines
 * 26414–26562): Quiet Engine, Bellwether Pulsar, Choir of Needles Dyson
 * swarm, Hush, Binary Abyss (outer-glow + Einstein-ring shaders), Glass
 * Cathedral (instanced prism shader). Second half: `ImaginaryWorlds`.
 */
export class ImaginaryExotics implements IUniverse {
  readonly id = 'imaginary-exotics';
  readonly name = 'Imaginary Exotics';
  readonly defaultNavMode: NavMode = 'orbit';
  readonly layers: UniverseLayer[] = ['imaginary'];
  readonly defaultCameraDistance = 460;
  readonly root = new THREE.Group();

  get focusAnchor(): THREE.Object3D {
    return this.root;
  }

  private readonly disposables = new Disposables();
  private readonly track: TrackFn = (item) => this.disposables.track(item);
  private readonly rigs: BlackHoleRig[] = [];
  private readonly stars: StarObject[] = [];
  private readonly shaderMats: THREE.ShaderMaterial[] = [];
  private readonly spinners: Array<{ obj: THREE.Object3D; speed: number }> = [];
  private readonly billboards: THREE.Object3D[] = [];
  private readonly builtPlanets: BuiltSolarPlanet[] = [];
  private binaryA: THREE.Object3D | null = null;
  private binaryB: THREE.Object3D | null = null;
  private camera: THREE.Camera | null = null;
  private simDays = 0;

  private floatingOrigin: FloatingOrigin | null = null;

  init(scene: THREE.Scene, quality: QualityProfile, nav: Navigation, floatingOrigin?: FloatingOrigin): void {
    this.camera = nav.camera;
    this.floatingOrigin = floatingOrigin ?? null;
    this.root.name = 'imaginary-exotics';
    scene.add(this.root);
    this.root.add(new THREE.AmbientLight(0x182b42, 0.58));
    this.buildQuietEngine(quality);
    this.buildBellwether(quality);
    this.buildChoir(quality);
    this.buildHush(quality);
    this.buildBinaryAbyss(quality);
    this.buildGlassCathedral(quality);
  }

  private attach(group: THREE.Group, label: string, cx: number, cy: number, cz: number, maxDist = 24000): void {
    group.userData.sectorLabel = label;
    group.userData.layerGroup = 'imaginary';
    this.root.add(group);
    this.floatingOrigin?.attachSector(group, cx, cy, cz, { maxRenderDist: maxDist, layer: 'imaginary', label });
  }

  private hit(parent: THREE.Object3D, radius: number, quality: QualityProfile, name: string, type: string, description: string, facts: string[], viewDistance: number): void {
    addHitSphere(parent, radius, quality, { name, type, description, facts, viewDistance }, this.track);
  }

  private buildQuietEngine(quality: QualityProfile): void {
    const group = new THREE.Group();
    this.attach(group, 'The Quiet Engine', -22500, 2800, -18500, 24000);
    const rig = new BlackHoleRig({ ehRadius: 18, diskInner: 23, diskOuter: 79.2, doppler: 0.22 }, quality, this.track);
    group.add(rig.group);
    this.rigs.push(rig);
    this.hit(rig.group, 18, quality, 'The Quiet Engine', 'Imaginary Black Hole', 'A silent accretion horizon with a dim, slow disk.', ['Imaginary · Fictional'], 150);
  }

  private buildBellwether(quality: QualityProfile): void {
    const group = new THREE.Group();
    this.attach(group, 'Bellwether Pulsar', 31400, -1800, 22800, 20000);
    const core = new THREE.Mesh(
      this.track(new THREE.SphereGeometry(2.6, 24, 18)),
      this.track(new THREE.MeshBasicMaterial({ color: 0xd8fbff })),
    );
    group.add(core);
    const pivot = new THREE.Group();
    pivot.rotation.z = 0.44;
    group.add(pivot);
    const beamGeo = this.track(new THREE.ConeGeometry(8, 80, 20, 1, true));
    beamGeo.translate(0, 40, 0);
    const beamMat = this.track(
      new THREE.MeshBasicMaterial({ color: 0x93f5f5, transparent: true, opacity: 0.34, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    const n = new THREE.Mesh(beamGeo, beamMat);
    const s = new THREE.Mesh(beamGeo, beamMat);
    s.rotation.x = Math.PI;
    n.raycast = () => {};
    s.raycast = () => {};
    pivot.add(n, s);
    this.spinners.push({ obj: pivot, speed: 8.0 });
    this.hit(group, 5, quality, 'Bellwether Pulsar', 'Imaginary Pulsar', 'A ringing pulsar beacon sweeping twin beams.', ['Imaginary · Fictional'], 90);
  }

  private buildChoir(quality: QualityProfile): void {
    const group = new THREE.Group();
    this.attach(group, 'Choir of Needles', -26800, 2200, 17400, 22000);
    const star = createStarObject(
      { radius: 4.5, colorCore: 0xfff0d8, colorEdge: 0xe8a34c, colorCorona: 0xffc46b, lightIntensity: 3.4, lightDistance: 300 },
      quality,
      this.track,
    );
    group.add(star.group);
    this.stars.push(star);
    const swarm = new THREE.Group();
    group.add(swarm);
    this.spinners.push({ obj: swarm, speed: 0.05 });
    swarm.add(pointsCloud(quality.scaledCount(1600), 62, 0xe8b95a, 0x9a6a3a, 0.7, 26438, this.track, 0.12));
    const needleCount = quality.scaledCount(240);
    const needles = new THREE.InstancedMesh(
      this.track(new THREE.BoxGeometry(0.25, 0.25, 3.2)),
      this.track(new THREE.MeshStandardMaterial({ color: 0xcbb59f, metalness: 0.7, roughness: 0.35 })),
      needleCount,
    );
    const rng = createRng(26438);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    for (let i = 0; i < needleCount; i++) {
      const a = rng() * Math.PI * 2;
      const r = 46 + rng() * 26;
      e.set(rng() * 0.4, a, rng() * 0.4);
      q.setFromEuler(e);
      m4.compose(new THREE.Vector3(Math.cos(a) * r, (rng() - 0.5) * 5, Math.sin(a) * r), q, new THREE.Vector3(1, 1, 1));
      needles.setMatrixAt(i, m4);
    }
    needles.instanceMatrix.needsUpdate = true;
    needles.raycast = () => {};
    swarm.add(needles);
    this.hit(group, 14, quality, 'Choir of Needles', 'Dyson Swarm (Imaginary)', 'A humming swarm of needle habitats ringing their star.', ['Imaginary · Dyson swarm'], 170);
  }

  private buildHush(quality: QualityProfile): void {
    const group = new THREE.Group();
    this.attach(group, 'Hush Rogue World', -17600, -1200, -13800, 28000);
    const planet = createSolarPlanet({
      id: 'hush', preset: 'mercury', radius: 3.2, seed: 777, axialTiltRad: 0.3, rotationSpeed: 0.18, quality,
      atmosphere: { color: 0x4de8e0, intensity: 1.4 },
    });
    group.add(planet.group);
    this.builtPlanets.push(planet);
    const light = new THREE.PointLight(0x4de8e0, 1.4, 65);
    light.position.set(16, 12, 18);
    group.add(light);
    this.hit(planet.group, 3.2, quality, 'Hush', 'Rogue World (Imaginary)', 'A silent rogue world lit only by a teal phantom glow.', ['Imaginary · Rogue planet'], 60);
  }

  private buildBinaryAbyss(quality: QualityProfile): void {
    const group = new THREE.Group();
    this.attach(group, 'The Binary Abyss', -27200, 2100, -24400, 24000);
    const rigA = new BlackHoleRig({ ehRadius: 7, diskInner: 9, diskOuter: 30, doppler: 0.35 }, quality, this.track);
    const rigB = new BlackHoleRig({ ehRadius: 5, diskInner: 6.5, diskOuter: 22, doppler: 0.3 }, quality, this.track);
    group.add(rigA.group, rigB.group);
    this.rigs.push(rigA, rigB);
    this.binaryA = rigA.group;
    this.binaryB = rigB.group;
    const glowMat = this.track(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uTwist: { value: 1.4 } },
      vertexShader: OUTER_GLOW_VERTEX_SHADER, fragmentShader: OUTER_GLOW_FRAGMENT_SHADER,
    }));
    this.shaderMats.push(glowMat);
    const glow = new THREE.Mesh(this.track(new THREE.RingGeometry(48, 98, 128, 1)), glowMat);
    glow.rotation.x = -Math.PI / 2;
    glow.scale.setScalar(0.5);
    group.add(glow);
    const ringMat = this.track(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uAlign: { value: 1 } },
      vertexShader: EINSTEIN_RING_VERTEX_SHADER, fragmentShader: EINSTEIN_RING_FRAGMENT_SHADER,
    }));
    this.shaderMats.push(ringMat);
    const ringPlane = new THREE.Mesh(this.track(new THREE.PlaneGeometry(90, 90)), ringMat);
    ringPlane.raycast = () => {};
    group.add(ringPlane);
    this.billboards.push(ringPlane);
    this.hit(group, 16, quality, 'The Binary Abyss', 'Binary Black Holes (Imaginary)', 'Twin horizons spiralling toward inspiral, ringed by a glowing throat.', ['Imaginary · Binary inspiral'], 160);
  }

  private buildGlassCathedral(quality: QualityProfile): void {
    const group = new THREE.Group();
    this.attach(group, 'The Glass Cathedral', -28400, -1640, 21800, 22000);
    const prismMat = this.track(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 } },
      vertexShader: PRISM_VERTEX_SHADER, fragmentShader: PRISM_FRAGMENT_SHADER,
    }));
    this.shaderMats.push(prismMat);
    const crystalCount = quality.scaledCount(110);
    const crystals = new THREE.InstancedMesh(this.track(new THREE.OctahedronGeometry(2.4, 0)), prismMat, crystalCount);
    const rng = createRng(26511);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    for (let i = 0; i < crystalCount; i++) {
      const a = rng() * Math.PI * 2;
      const r = 6 + rng() * 44;
      const h = 14 + rng() * 46;
      e.set(rng() * 0.5, rng() * Math.PI, rng() * 0.5);
      q.setFromEuler(e);
      const s = 0.6 + rng() * 2.2;
      m4.compose(new THREE.Vector3(Math.cos(a) * r, h * 0.5, Math.sin(a) * r), q, new THREE.Vector3(s, s * (1 + rng() * 2), s));
      crystals.setMatrixAt(i, m4);
    }
    crystals.instanceMatrix.needsUpdate = true;
    crystals.raycast = () => {};
    group.add(crystals);
    this.hit(group, 40, quality, 'The Glass Cathedral', 'Crystal Megastructure (Imaginary)', 'A cathedral of prismatic crystal spires refracting starlight.', ['Imaginary · Crystal megastructure'], 190);
  }

  update(dt: number, elapsed: number): void {
    this.simDays += dt;
    if (this.camera) {
      for (const rig of this.rigs) rig.update(dt, this.camera);
      for (const star of this.stars) updateStarObject(star, elapsed, this.camera);
      for (const bb of this.billboards) bb.lookAt(this.camera.position);
    }
    for (const mat of this.shaderMats) mat.uniforms.uTime.value = elapsed;
    for (const spinner of this.spinners) spinner.obj.rotation.y += dt * spinner.speed;
    for (const planet of this.builtPlanets) planet.updateSpin(dt);
    if (this.binaryA && this.binaryB) {
      const ang = (Math.PI * 2 * this.simDays) / 30;
      this.binaryA.position.set(Math.cos(ang) * 14, Math.sin(ang * 2) * 2, Math.sin(ang) * 14);
      this.binaryB.position.set(Math.cos(ang + Math.PI) * 11, Math.sin(ang * 2 + 1) * 2, Math.sin(ang + Math.PI) * 11);
    }
  }

  dispose(): void {
    for (const planet of this.builtPlanets) planet.dispose();
    this.builtPlanets.length = 0;
    this.rigs.length = 0;
    this.stars.length = 0;
    this.shaderMats.length = 0;
    this.spinners.length = 0;
    this.billboards.length = 0;
    this.binaryA = null;
    this.binaryB = null;
    this.disposables.disposeAll();
    this.root.removeFromParent();
    this.root.clear();
    this.camera = null;
    this.simDays = 0;
  }
}
