import * as THREE from 'three';
import type { FloatingOrigin } from '../core/FloatingOrigin';
import type { Navigation } from '../core/Navigation';
import type { QualityProfile } from '../core/QualityProfile';
import { Disposables } from '../utils/disposables';
import { createRng } from '../utils/noise';
import { BlackHoleRig } from '../utils/blackHoleRig';
import { GalaxyCloud } from '../utils/galaxyCloud';
import {
  addHitSphere,
  createStarObject,
  pointsCloud,
  updateStarObject,
} from '../utils/realmHelpers';
import type { StarObject, TrackFn } from '../utils/realmHelpers';
import {
  SOFT_JET_FRAGMENT_SHADER,
  SOFT_JET_VERTEX_SHADER,
} from '../shaders/multiverse/softJet';
import { TON_DISK_FRAGMENT_SHADER, TON_DISK_VERTEX_SHADER } from '../shaders/multiverse/tonDisk';
import {
  FRESNEL_SHELL_FRAGMENT_SHADER,
  FRESNEL_SHELL_VERTEX_SHADER,
} from '../shaders/multiverse/fresnelShell';
import {
  MIRROR_LENS_FRAGMENT_SHADER,
  MIRROR_LENS_VERTEX_SHADER,
} from '../shaders/multiverse/mirrorLens';
import { NEXUS_FRAGMENT_SHADER, NEXUS_VERTEX_SHADER } from '../shaders/multiverse/nexus';
import type { IUniverse, NavMode, UniverseLayer } from './types';

/**
 * Multiverse pack (legacy lines 27061–27280): Laniakea, Boötes Void,
 * TON 618, GN-z11, Bullet Cluster, Vela Pulsar, Mirror Cosmos aperture,
 * Emerald Brane Bubble, Chronos Lattice, Amber Singularity Vault,
 * Harmonic Void Ocean, Multiverse Nexus Arch. Helpers ported from
 * `makePointsCloud` (27080–27102), `makeSoftJetMaterial` (27104–27111),
 * `makeFresnelShell` (27189–27199); all shaders extracted verbatim.
 */
export class MultiversePack implements IUniverse {
  readonly id = 'multiverse-pack';
  readonly name = 'Multiverse Pack';
  readonly defaultNavMode: NavMode = 'orbit';
  readonly layers: UniverseLayer[] = ['real', 'imaginary'];
  readonly defaultCameraDistance = 520;
  readonly root = new THREE.Group();

  get focusAnchor(): THREE.Object3D {
    return this.root;
  }

  private readonly disposables = new Disposables();
  private readonly track: TrackFn = (item) => this.disposables.track(item);
  private readonly rigs: BlackHoleRig[] = [];
  private readonly stars: StarObject[] = [];
  private readonly shaderMats: THREE.ShaderMaterial[] = [];
  private readonly clouds: GalaxyCloud[] = [];
  private readonly spinners: Array<{ obj: THREE.Object3D; speed: number }> = [];
  private readonly billboards: THREE.Object3D[] = [];
  private camera: THREE.Camera | null = null;

  private floatingOrigin: FloatingOrigin | null = null;

  init(scene: THREE.Scene, quality: QualityProfile, nav: Navigation, floatingOrigin?: FloatingOrigin): void {
    this.camera = nav.camera;
    this.floatingOrigin = floatingOrigin ?? null;
    this.root.name = 'multiverse-pack';
    scene.add(this.root);
    this.root.add(new THREE.AmbientLight(0x182b42, 0.58));
    this.buildLaniakea(quality);
    this.buildBootes(quality);
    this.buildTon618(quality);
    this.buildGnZ11(quality);
    this.buildBullet(quality);
    this.buildVela(quality);
    this.buildMirror(quality);
    this.buildEmerald(quality);
    this.buildChronos(quality);
    this.buildAmber(quality);
    this.buildHarmonic(quality);
    this.buildNexus(quality);
  }

  private hit(
    parent: THREE.Object3D,
    radius: number,
    quality: QualityProfile,
    name: string,
    type: string,
    description: string,
    facts: string[],
    viewDistance: number,
  ): void {
    addHitSphere(parent, radius, quality, { name, type, description, facts, viewDistance }, this.track);
  }

  private sector(x: number, y: number, z: number, layer: UniverseLayer = 'real', maxDist = 180000, label = ''): THREE.Group {
    const g = new THREE.Group();
    g.userData.layerGroup = layer;
    if (label) g.userData.sectorLabel = label;
    this.root.add(g);
    if (this.floatingOrigin) {
      this.floatingOrigin.attachSector(g, x, y, z, { maxRenderDist: maxDist, layer, label });
    } else {
      g.position.set(x, y, z);
    }
    return g;
  }

  private buildLaniakea(quality: QualityProfile): void {
    const g = this.sector(32000, 12000, -52000, 'real', 180000, 'Laniakea Supercluster');
    const cloud = pointsCloud(quality.scaledCount(2600), 95, 0xffe4a8, 0x4de8e0, 1.3, 27123, this.track, 0.4);
    g.add(cloud);
    this.spinners.push({ obj: cloud, speed: 0.01 });
    this.hit(g, 60, quality, 'Laniakea Supercluster', 'Supercluster', 'Our home supercluster of 100,000 galaxies.', ['Real sky · Laniakea'], 220);
  }

  private buildBootes(quality: QualityProfile): void {
    const group = this.sector(-48000, -8000, -76000, 'real', 180000, 'Boötes Void');
    const shell = pointsCloud(quality.scaledCount(320), 80, 0x8899bb, 0x445577, 1.0, 27129, this.track, 0.9);
    group.add(shell);
    this.hit(group, 50, quality, 'Boötes Void', 'Cosmic Void', 'A near-empty void 330 million light-years across.', ['Real sky · Boötes Void'], 200);
  }

  private buildTon618(quality: QualityProfile): void {
    const group = this.sector(58000, 16000, 62000, 'real', 160000, 'TON 618');
    const rig = new BlackHoleRig(
      { ehRadius: 8, diskInner: 11, diskOuter: 34, doppler: 0.4, tiltX: Math.PI * 0.46, tiltY: 0.3 },
      quality,
      this.track,
    );
    group.add(rig.group);
    this.rigs.push(rig);
    const diskMat = this.track(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { uTime: { value: 0 } },
        vertexShader: TON_DISK_VERTEX_SHADER,
        fragmentShader: TON_DISK_FRAGMENT_SHADER,
      }),
    );
    this.shaderMats.push(diskMat);
    const disk = new THREE.Mesh(this.track(new THREE.RingGeometry(44, 184, 96, 1)), diskMat);
    disk.scale.setScalar(0.22);
    disk.rotation.x = -Math.PI / 2 + 0.35;
    group.add(disk);
    this.spinners.push({ obj: disk, speed: 0.02 });
    this.hit(rig.group, 10, quality, 'TON 618', 'Quasar / Supermassive Black Hole', 'One of the most massive known quasars, shining across 10+ billion light-years.', ['66 billion M☉ class quasar'], 130);
  }

  private buildGnZ11(quality: QualityProfile): void {
    const group = this.sector(-82000, 22000, -68000, 'real', 180000, 'GN-z11');
    const cloud = new GalaxyCloud(
      {
        count: 2600, radius: 42, thickness: 9, morphology: 'irregular',
        coreColor: 0xfca5a5, armColor: 0xf87171, coreScale: 0.14, seed: 27156,
      },
      quality,
      this.track,
    );
    group.add(cloud.group);
    this.clouds.push(cloud);
    this.hit(group, 34, quality, 'GN-z11', 'High-Redshift Galaxy', 'One of the most distant galaxies ever observed.', ['z ≈ 10.6 · ~13.4 Gly lookback'], 160);
  }

  private buildBullet(quality: QualityProfile): void {
    const group = this.sector(68000, -14000, 42000, 'real', 180000, 'Bullet Cluster (1E 0657-56)');
    const a = pointsCloud(quality.scaledCount(1100), 55, 0x7dd3fc, 0x38bdf8, 1.1, 27163, this.track, 0.7);
    a.position.x = -34;
    const b = pointsCloud(quality.scaledCount(1100), 55, 0xfbbf24, 0xf59e0b, 1.1, 27164, this.track, 0.7);
    b.position.x = 34;
    group.add(a, b);
    this.spinners.push({ obj: a, speed: 0.02 }, { obj: b, speed: -0.02 });
    this.hit(group, 45, quality, 'Bullet Cluster', 'Galaxy Cluster Collision', 'Two galaxy clusters collided; dark matter passed through.', ['1E 0657-56 · Dark matter evidence'], 200);
  }

  private softJet(color: number, opacity: number, bipolar: number): THREE.ShaderMaterial {
    const mat = this.track(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uColor: { value: new THREE.Color(color) },
          uOpacity: { value: opacity },
          uBipolar: { value: bipolar },
        },
        vertexShader: SOFT_JET_VERTEX_SHADER,
        fragmentShader: SOFT_JET_FRAGMENT_SHADER,
      }),
    );
    this.shaderMats.push(mat);
    return mat;
  }

  private buildVela(quality: QualityProfile): void {
    const group = this.sector(-1400, -320, 2100, 'real', 12000, 'Vela Pulsar (PSR B0833-45)');
    const core = new THREE.Mesh(
      this.track(new THREE.SphereGeometry(2.6, 24, 18)),
      this.track(new THREE.MeshBasicMaterial({ color: 0xd8fbff })),
    );
    group.add(core);
    const pivot = new THREE.Group();
    pivot.rotation.z = 0.5;
    group.add(pivot);
    this.spinners.push({ obj: pivot, speed: 6.0 });
    const jetMat = this.softJet(0x7dd3fc, 0.45, 1);
    const jetGeo = this.track(new THREE.ConeGeometry(9, 85, 20, 1, true));
    jetGeo.translate(0, 42.5, 0);
    const n = new THREE.Mesh(jetGeo, jetMat);
    const s = new THREE.Mesh(jetGeo, jetMat);
    s.rotation.x = Math.PI;
    n.raycast = () => {};
    s.raycast = () => {};
    pivot.add(n, s);
    this.hit(group, 6, quality, 'Vela Pulsar', 'Pulsar (PSR B0833-45)', 'The nearest bright pulsar, spinning every 89 milliseconds.', ['~290 pc · 89 ms spin'], 110);
  }

  private fresnelShell(color: number, opacity: number, radius: number): THREE.Mesh {
    const mat = this.track(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity } },
        vertexShader: FRESNEL_SHELL_VERTEX_SHADER,
        fragmentShader: FRESNEL_SHELL_FRAGMENT_SHADER,
      }),
    );
    return new THREE.Mesh(this.track(new THREE.SphereGeometry(radius, 36, 26)), mat);
  }

  private buildMirror(quality: QualityProfile): void {
    const group = this.sector(26000, 5200, -26000, 'imaginary', 16000, 'Mirror Cosmos Aperture (Universe-B)');
    const mat = this.track(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { uTime: { value: 0 } },
        vertexShader: MIRROR_LENS_VERTEX_SHADER,
        fragmentShader: MIRROR_LENS_FRAGMENT_SHADER,
      }),
    );
    this.shaderMats.push(mat);
    const plane = new THREE.Mesh(this.track(new THREE.PlaneGeometry(110, 110)), mat);
    plane.raycast = () => {};
    group.add(plane);
    this.billboards.push(plane);
    const ring = new THREE.Mesh(
      this.track(new THREE.TorusGeometry(52, 1.4, 12, 96)),
      this.track(new THREE.MeshBasicMaterial({ color: 0xb8f6ff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false })),
    );
    group.add(ring);
    this.spinners.push({ obj: ring, speed: 0.1 });
    this.hit(group, 40, quality, 'Mirror Cosmos Aperture', 'Universe-B Portal (Imaginary)', 'A swirling aperture window into a mirror universe.', ['Imaginary · Universe-B'], 190);
  }

  private buildEmerald(quality: QualityProfile): void {
    const group = this.sector(-34000, 9500, 38000, 'imaginary', 140000, 'Emerald Brane Bubble (Universe-C)');
    const shell = this.fresnelShell(0x2affd5, 0.5, 48);
    group.add(shell);
    const star = createStarObject(
      { radius: 5, colorCore: 0xd8fff4, colorEdge: 0x2affd5, colorCorona: 0x0fb8a8, lightIntensity: 3.2, lightDistance: 260 },
      quality,
      this.track,
    );
    group.add(star.group);
    this.stars.push(star);
    this.hit(group, 36, quality, 'Emerald Brane Bubble', 'Universe-C (Imaginary)', 'A shimmering brane bubble universe with emerald rim light.', ['Imaginary · Universe-C'], 170);
  }

  private buildChronos(quality: QualityProfile): void {
    const group = this.sector(44000, -11000, -36000, 'imaginary', 140000, 'Chronos Lattice (Universe-D)');
    const lattice = new THREE.Group();
    group.add(lattice);
    this.spinners.push({ obj: lattice, speed: 0.07 });
    const geo = this.track(new THREE.TorusGeometry(4.5, 0.55, 10, 28));
    const mat = this.track(new THREE.MeshStandardMaterial({ color: 0xe8b95a, metalness: 0.75, roughness: 0.3, emissive: 0x6a4a12, emissiveIntensity: 0.5 }));
    const count = quality.scaledCount(64);
    const inst = new THREE.InstancedMesh(geo, mat, count);
    const rng = createRng(27225);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    for (let i = 0; i < count; i++) {
      e.set(rng() * Math.PI, rng() * Math.PI, rng() * Math.PI);
      q.setFromEuler(e);
      m4.compose(
        new THREE.Vector3((rng() - 0.5) * 90, (rng() - 0.5) * 60, (rng() - 0.5) * 90),
        q,
        new THREE.Vector3(1, 1, 1),
      );
      inst.setMatrixAt(i, m4);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.raycast = () => {};
    lattice.add(inst);
    this.hit(group, 40, quality, 'Chronos Lattice', 'Universe-D (Imaginary)', 'A lattice of golden rings ticking outside of time.', ['Imaginary · Universe-D'], 190);
  }

  private buildAmber(quality: QualityProfile): void {
    const group = this.sector(-22000, -6400, -28000, 'imaginary', 18000, 'Amber Singularity Vault');
    const rig = new BlackHoleRig(
      {
        ehRadius: 11, diskInner: 15, diskOuter: 50,
        innerCol: [1.0, 0.9, 0.6], midCol: [1.0, 0.62, 0.2], outerCol: [0.85, 0.4, 0.1],
        lensColA: [1.0, 0.7, 0.3], lensColB: [1.0, 0.95, 0.75],
        doppler: 0.35, tiltX: Math.PI * 0.45, tiltY: 0.2,
      },
      quality,
      this.track,
    );
    group.add(rig.group);
    this.rigs.push(rig);
    this.hit(rig.group, 12, quality, 'Amber Singularity Vault', 'Singularity Vault (Imaginary)', 'An amber-lit vault sealing a dormant singularity.', ['Imaginary · Fictional'], 140);
  }

  private buildHarmonic(quality: QualityProfile): void {
    const group = this.sector(26000, 14000, 48000, 'imaginary', 22000, 'The Harmonic Ocean (Universe-E)');
    const ocean = pointsCloud(quality.scaledCount(1400), 85, 0xa78bfa, 0x38bdf8, 0.9, 27246, this.track, 0.08);
    group.add(ocean);
    this.spinners.push({ obj: ocean, speed: 0.015 });
    this.hit(group, 50, quality, 'The Harmonic Ocean', 'Universe-E (Imaginary)', 'A resonant ocean of star-points humming in standing waves.', ['Imaginary · Universe-E'], 200);
  }

  private buildNexus(quality: QualityProfile): void {
    const group = this.sector(-16200, 2200, -12800, 'imaginary', 14000, 'Multiverse Nexus Arch');
    const arch = new THREE.Mesh(
      this.track(new THREE.TorusGeometry(52, 2.4, 14, 72, Math.PI)),
      this.track(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.85, roughness: 0.25 })),
    );
    arch.rotation.z = 0;
    group.add(arch);
    this.spinners.push({ obj: arch, speed: 0.03 });
    const mat = this.track(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { uTime: { value: 0 } },
        vertexShader: NEXUS_VERTEX_SHADER,
        fragmentShader: NEXUS_FRAGMENT_SHADER,
      }),
    );
    this.shaderMats.push(mat);
    const plane = new THREE.Mesh(this.track(new THREE.PlaneGeometry(95, 95)), mat);
    plane.raycast = () => {};
    group.add(plane);
    this.billboards.push(plane);
    this.hit(group, 40, quality, 'Multiverse Nexus Arch', 'Nexus (Imaginary)', 'An archway nexus where the brane bubbles converge.', ['Imaginary · Multiverse nexus'], 190);
  }

  update(dt: number, elapsed: number): void {
    if (this.camera) {
      for (const rig of this.rigs) rig.update(dt, this.camera);
      for (const star of this.stars) updateStarObject(star, elapsed, this.camera);
      for (const cloud of this.clouds) cloud.update(this.camera);
      for (const bb of this.billboards) bb.lookAt(this.camera.position);
    }
    for (const mat of this.shaderMats) {
      if (mat.uniforms.uTime) mat.uniforms.uTime.value = elapsed;
    }
    for (const spinner of this.spinners) spinner.obj.rotation.y += dt * spinner.speed;
  }

  dispose(): void {
    this.rigs.length = 0;
    this.stars.length = 0;
    this.shaderMats.length = 0;
    this.clouds.length = 0;
    this.spinners.length = 0;
    this.billboards.length = 0;
    this.disposables.disposeAll();
    this.root.removeFromParent();
    this.root.clear();
    this.camera = null;
  }
}
