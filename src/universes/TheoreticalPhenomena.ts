import * as THREE from 'three';
import type { FloatingOrigin } from '../core/FloatingOrigin';
import type { Navigation } from '../core/Navigation';
import type { QualityProfile } from '../core/QualityProfile';
import { Disposables } from '../utils/disposables';
import { computeOrbitalPosition } from '../utils/orbitalMechanics';
import type { KeplerOrbit } from '../utils/orbitalMechanics';
import { BlackHoleRig } from '../utils/blackHoleRig';
import { createSolarPlanet } from './solarPlanetFactory';
import type { BuiltSolarPlanet } from './solarPlanetFactory';
import {
  addHitSphere,
  createOrbitLineHelper,
  createStarObject,
  pointsCloud,
  updateStarObject,
} from '../utils/realmHelpers';
import type { StarObject, TrackFn } from '../utils/realmHelpers';
import {
  MT_WORMHOLE_FRAGMENT_SHADER,
  MT_WORMHOLE_VERTEX_SHADER,
  EXOTIC_TUNNEL_FRAGMENT_SHADER,
  EXOTIC_TUNNEL_VERTEX_SHADER,
} from '../shaders/exotic/theoreticalWormhole';
import { VM_FRAGMENT_SHADER, VM_VERTEX_SHADER } from '../shaders/exotic/phenomena';
import type { IUniverse, NavMode, UniverseLayer } from './types';

/**
 * Theoretical relativistic phenomena (legacy exotic-objects §B,
 * lines 26227–26413): Morris-Thorne wormhole (refractive sphere shader),
 * Gargantua Kerr SMBH + ISCO blanets (26297–26304), The Seam tunnel,
 * Counter-Sink white hole, Cold Threshold TDE debris, Borrowed-Star lens.
 */
export class TheoreticalPhenomena implements IUniverse {
  readonly id = 'theoretical-phenomena';
  readonly name = 'Theoretical Phenomena';
  readonly defaultNavMode: NavMode = 'orbit';
  readonly layers: UniverseLayer[] = ['theoretical'];
  readonly defaultCameraDistance = 400;
  readonly root = new THREE.Group();

  get focusAnchor(): THREE.Object3D {
    return this.root;
  }

  private readonly disposables = new Disposables();
  private readonly track: TrackFn = (item) => this.disposables.track(item);
  private readonly rigs: BlackHoleRig[] = [];
  private readonly shaderMats: THREE.ShaderMaterial[] = [];
  private readonly stars: StarObject[] = [];
  private readonly orbiters: Array<{ obj: THREE.Object3D; orbit: KeplerOrbit; built: BuiltSolarPlanet }> = [];
  private readonly spinners: THREE.Object3D[] = [];
  private readonly tmp = new THREE.Vector3();
  private camera: THREE.Camera | null = null;
  private simDays = 0;

  private floatingOrigin: FloatingOrigin | null = null;

  init(scene: THREE.Scene, quality: QualityProfile, nav: Navigation, floatingOrigin?: FloatingOrigin): void {
    this.camera = nav.camera;
    this.floatingOrigin = floatingOrigin ?? null;
    this.root.name = 'theoretical-phenomena';
    scene.add(this.root);
    this.root.add(new THREE.AmbientLight(0x182b42, 0.58));
    this.buildMorrisThorne(quality);
    this.buildGargantua(quality);
    this.buildSeam(quality);
    this.buildCounterSink(quality);
    this.buildColdThreshold(quality);
    this.buildBorrowedStar(quality);
  }

  private attach(group: THREE.Group, label: string, cx: number, cy: number, cz: number, maxDist = 28000): void {
    group.userData.sectorLabel = label;
    group.userData.layerGroup = 'theoretical';
    this.root.add(group);
    this.floatingOrigin?.attachSector(group, cx, cy, cz, { maxRenderDist: maxDist, layer: 'theoretical', label });
  }

  private shaderMat(
    vertex: string,
    fragment: string,
    uniforms: Record<string, THREE.IUniform>,
    additive = true,
  ): THREE.ShaderMaterial {
    const mat = this.track(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
        uniforms,
        vertexShader: vertex,
        fragmentShader: fragment,
      }),
    );
    this.shaderMats.push(mat);
    return mat;
  }

  private buildMorrisThorne(quality: QualityProfile): void {
    const group = new THREE.Group();
    this.attach(group, 'Morris-Thorne Wormhole', 27600, -1450, -23500, 22000);
    const mat = this.shaderMat(MT_WORMHOLE_VERTEX_SHADER, MT_WORMHOLE_FRAGMENT_SHADER, {
      uTime: { value: 0 },
    });
    const sphere = new THREE.Mesh(this.track(new THREE.SphereGeometry(30, 40, 28)), mat);
    group.add(sphere);
    const ring = new THREE.Mesh(
      this.track(new THREE.TorusGeometry(34, 1.4, 12, 96)),
      this.track(
        new THREE.MeshBasicMaterial({ color: 0x4de8e0, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false }),
      ),
    );
    group.add(ring);
    this.spinners.push(ring);
    addHitSphere(
      group,
      30,
      quality,
      {
        name: 'Morris-Thorne Wormhole',
        type: 'Traversable Wormhole (Theoretical)',
        description: 'Spherical traversable wormhole refracting the far side’s starfield into an Einstein ring.',
        facts: ['Theoretical · Layer: theoretical'],
        viewDistance: 120,
      },
      this.track,
    );
  }

  private buildGargantua(quality: QualityProfile): void {
    const group = new THREE.Group();
    this.attach(group, 'Gargantua Kerr SMBH & Blanets', -18500, 1400, -19800, 24000);
    const rig = new BlackHoleRig(
      {
        ehRadius: 16, diskInner: 21, diskOuter: 68,
        innerCol: [1.0, 0.94, 0.82], midCol: [1.0, 0.62, 0.24], outerCol: [0.85, 0.34, 0.08],
        lensColA: [1.0, 0.65, 0.25], lensColB: [1.0, 0.94, 0.72],
        doppler: 0.45, tiltX: Math.PI * 0.47, tiltY: 0.08, archedLensing: true,
      },
      quality,
      this.track,
    );
    group.add(rig.group);
    this.rigs.push(rig);
    const light = new THREE.PointLight(0xffcf88, 3.8, 220);
    group.add(light);
    addHitSphere(
      rig.group,
      16,
      quality,
      {
        name: 'Gargantua-Class Kerr SMBH',
        type: 'Spinning Kerr SMBH + ISCO Blanets',
        description: 'Rapidly spinning Kerr-inspired SMBH with arched lensing halo and theoretical blanets outside the ISCO.',
        facts: ['Arched upper/lower lensing + Doppler asymmetry'],
        viewDistance: 140,
      },
      this.track,
    );

    const blanets: Array<{
      id: string; preset: string; radius: number; seed: number; rot: number;
      orbit: KeplerOrbit; col: number; opacity: number; desc: string; atmo?: { color: number; intensity: number };
    }> = [
      {
        id: 'acheron-isco', preset: 'neptune', radius: 2.7, seed: 9901, rot: 0.5, col: 0x38bdf8, opacity: 0.42,
        orbit: { a: 76, e: 0.04, i: 0.04, omega: 0.2, lan: 0.1, period: 32, m0: 0.45 },
        desc: 'Oceanic world orbiting outside a spinning SMBH ISCO.', atmo: { color: 0x67e8f9, intensity: 1.0 },
      },
      {
        id: 'torus-shepherd', preset: 'mars', radius: 2.2, seed: 9902, rot: 0.35, col: 0xe8b95a, opacity: 0.34,
        orbit: { a: 98, e: 0.08, i: 0.12, omega: 1.5, lan: 0.4, period: 58, m0: 2.8 },
        desc: 'Outer AGN-torus-formed rocky blanet on an inclined trajectory.',
      },
    ];
    for (const b of blanets) {
      const built = createSolarPlanet({
        id: b.id,
        preset: b.preset,
        radius: b.radius,
        seed: b.seed,
        axialTiltRad: 0.18,
        rotationSpeed: b.rot,
        quality,
        clouds: b.id === 'acheron-isco',
        atmosphere: b.atmo ?? false,
      });
      group.add(built.group);
      group.add(createOrbitLineHelper(b.orbit, b.col, b.opacity, this.track));
      this.orbiters.push({ obj: built.group, orbit: b.orbit, built });
      addHitSphere(
        built.group,
        b.radius,
        quality,
        {
          name: b.id === 'acheron-isco' ? 'Acheron-ISCO' : 'Torus-Shepherd',
          type: 'Relativistic ISCO Blanet',
          description: b.desc,
          facts: [`${b.orbit.a} u · ${b.orbit.period} d period`],
          viewDistance: 40,
        },
        this.track,
      );
    }
  }

  private buildSeam(quality: QualityProfile): void {
    const group = new THREE.Group();
    group.rotation.y = 0.6;
    this.attach(group, 'The Seam Wormhole', -31000, 3200, 22000, 28000);
    const mat = this.shaderMat(EXOTIC_TUNNEL_VERTEX_SHADER, EXOTIC_TUNNEL_FRAGMENT_SHADER, {
      uTime: { value: 0 },
    });
    const tunnel = new THREE.Mesh(this.track(new THREE.CylinderGeometry(26, 26, 150, 48, 1, true)), mat);
    tunnel.rotation.z = Math.PI / 2;
    group.add(tunnel);
    const ring = new THREE.Mesh(
      this.track(new THREE.TorusGeometry(27, 1.2, 12, 72)),
      this.track(new THREE.MeshBasicMaterial({ color: 0x4de8e0, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false })),
    );
    ring.rotation.y = Math.PI / 2;
    group.add(ring);
    this.spinners.push(ring);
    addHitSphere(
      group,
      30,
      quality,
      {
        name: 'The Seam',
        type: 'Wormhole (Theoretical)',
        description: 'Linear wormhole throat seam connecting distant sectors.',
        facts: ['Theoretical · Layer: theoretical'],
        viewDistance: 150,
      },
      this.track,
    );
  }

  private buildCounterSink(quality: QualityProfile): void {
    const group = new THREE.Group();
    this.attach(group, 'Counter-Sink White Hole', 34000, 4100, -24000, 28000);
    const rig = new BlackHoleRig(
      {
        ehRadius: 12, diskInner: 16, diskOuter: 52,
        innerCol: [0.85, 0.98, 1.0], midCol: [0.45, 0.9, 1.0], outerCol: [0.55, 0.42, 1.0],
        lensColA: [0.55, 0.95, 1.0], lensColB: [0.85, 0.98, 1.0],
        doppler: -0.3, tiltX: Math.PI * 0.42, tiltY: 0.3,
      },
      quality,
      this.track,
    );
    group.add(rig.group);
    this.rigs.push(rig);
    const light = new THREE.PointLight(0x9be9ff, 2.4, 200);
    group.add(light);
    addHitSphere(
      rig.group,
      12,
      quality,
      {
        name: 'Counter-Sink White Hole',
        type: 'White Hole (Theoretical)',
        description: 'Time-reversed counterpart of a black hole, expelling matter and light.',
        facts: ['Theoretical · Layer: theoretical'],
        viewDistance: 110,
      },
      this.track,
    );
  }

  private buildColdThreshold(quality: QualityProfile): void {
    const group = new THREE.Group();
    this.attach(group, 'The Cold Threshold (TDE)', 32000, 4200, 16500, 28000);
    const rig = new BlackHoleRig(
      {
        ehRadius: 10, diskInner: 14, diskOuter: 60,
        innerCol: [0.9, 0.95, 1.0], midCol: [0.55, 0.68, 0.95], outerCol: [0.35, 0.3, 0.6],
        doppler: 0.2, tiltX: Math.PI * 0.5, tiltY: 0.15,
      },
      quality,
      this.track,
    );
    group.add(rig.group);
    this.rigs.push(rig);
    const debris = pointsCloud(quality.scaledCount(1400), 95, 0x9db8e8, 0x4a5a8a, 0.8, 26359, this.track, 0.25);
    group.add(debris);
    this.spinners.push(debris);
    addHitSphere(
      rig.group,
      10,
      quality,
      {
        name: 'The Cold Threshold',
        type: 'Tidal Disruption Event (Theoretical)',
        description: 'Cold tidal-disruption debris stream spiralling into a dormant horizon.',
        facts: ['Theoretical · TDE debris disk'],
        viewDistance: 130,
      },
      this.track,
    );
  }

  private buildBorrowedStar(quality: QualityProfile): void {
    const group = new THREE.Group();
    this.attach(group, 'The Borrowed Star (Microlensing)', 28200, 2450, -21600, 22000);
    const star = createStarObject(
      { radius: 5, colorCore: 0xffe4b5, colorEdge: 0xd97706, colorCorona: 0xffb03a, lightIntensity: 3.0, lightDistance: 240 },
      quality,
      this.track,
    );
    group.add(star.group);
    this.stars.push(star);
    const vmMat = this.shaderMat(VM_VERTEX_SHADER, VM_FRAGMENT_SHADER, {
      uTime: { value: 0 },
      uSeed: { value: 7.3 },
    });
    const shell = new THREE.Mesh(this.track(new THREE.SphereGeometry(11, 32, 24)), vmMat);
    group.add(shell);
    this.spinners.push(shell);
    addHitSphere(
      group,
      9,
      quality,
      {
        name: 'The Borrowed Star',
        type: 'Microlensing Foreground Star (Theoretical)',
        description: 'Foreground lensing star whose gravity bends light from a background source.',
        facts: ['Theoretical · Microlensing'],
        viewDistance: 90,
      },
      this.track,
    );
  }

  update(dt: number, elapsed: number): void {
    this.simDays += dt;
    if (this.camera) {
      for (const rig of this.rigs) rig.update(dt, this.camera);
      for (const star of this.stars) updateStarObject(star, elapsed, this.camera);
    }
    for (const mat of this.shaderMats) mat.uniforms.uTime.value = elapsed;
    for (const spinner of this.spinners) {
      spinner.rotation.z += dt * 0.15;
      spinner.rotation.y += dt * 0.03;
    }
    for (const orbiter of this.orbiters) {
      computeOrbitalPosition(orbiter.orbit, this.simDays, this.tmp);
      orbiter.obj.position.copy(this.tmp);
      orbiter.built.updateSpin(dt);
    }
  }

  dispose(): void {
    for (const orbiter of this.orbiters) orbiter.built.dispose();
    this.orbiters.length = 0;
    this.rigs.length = 0;
    this.shaderMats.length = 0;
    this.stars.length = 0;
    this.spinners.length = 0;
    this.disposables.disposeAll();
    this.root.removeFromParent();
    this.root.clear();
    this.camera = null;
    this.simDays = 0;
  }
}
