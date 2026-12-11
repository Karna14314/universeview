import * as THREE from 'three';
import type { FloatingOrigin } from '../core/FloatingOrigin';
import type { Navigation } from '../core/Navigation';
import type { QualityProfile } from '../core/QualityProfile';
import { Disposables } from '../utils/disposables';
import { createRng } from '../utils/noise';
import { computeOrbitalPosition } from '../utils/orbitalMechanics';
import type { KeplerOrbit } from '../utils/orbitalMechanics';
import { createSolarPlanet } from './solarPlanetFactory';
import type { BuiltSolarPlanet } from './solarPlanetFactory';
import {
  addHitSphere,
  createOrbitLineHelper,
  createStarObject,
  glowSprite,
  pointsCloud,
  updateStarObject,
} from '../utils/realmHelpers';
import type { StarObject, TrackFn } from '../utils/realmHelpers';
import {
  FRESNEL_SHELL_FRAGMENT_SHADER,
  FRESNEL_SHELL_VERTEX_SHADER,
} from '../shaders/multiverse/fresnelShell';
import type { IUniverse, NavMode, UniverseLayer } from './types';

/**
 * Imaginary discoveries II (legacy exotic-objects §C second half, lines
 * 26563–26739): Drowned Sun, Wandering Choir, Pelagic Nursery, Impossible
 * Orbit, Silent Observatory, Pendulum Court + Long Witness (26675–26686),
 * Parallel Earths (26687–26739). See `ImaginaryExotics` for the first half.
 */
export class ImaginaryWorlds implements IUniverse {
  readonly id = 'imaginary-worlds';
  readonly name = 'Imaginary Worlds';
  readonly defaultNavMode: NavMode = 'orbit';
  readonly layers: UniverseLayer[] = ['imaginary'];
  readonly defaultCameraDistance = 460;
  readonly root = new THREE.Group();

  get focusAnchor(): THREE.Object3D {
    return this.root;
  }

  private readonly disposables = new Disposables();
  private readonly track: TrackFn = (item) => this.disposables.track(item);
  private readonly stars: StarObject[] = [];
  private readonly orbiters: Array<{ obj: THREE.Object3D; orbit: KeplerOrbit; built: BuiltSolarPlanet }> = [];
  private readonly spinners: Array<{ obj: THREE.Object3D; speed: number }> = [];
  private readonly pendulumStars: THREE.Object3D[] = [];
  private readonly tmp = new THREE.Vector3();
  private camera: THREE.Camera | null = null;
  private simDays = 0;

  private floatingOrigin: FloatingOrigin | null = null;

  init(scene: THREE.Scene, quality: QualityProfile, nav: Navigation, floatingOrigin?: FloatingOrigin): void {
    this.camera = nav.camera;
    this.floatingOrigin = floatingOrigin ?? null;
    this.root.name = 'imaginary-worlds';
    scene.add(this.root);
    this.root.add(new THREE.AmbientLight(0x182b42, 0.58));
    this.buildDrownedSun(quality);
    this.buildWanderingChoir(quality);
    this.buildPelagicNursery(quality);
    this.buildImpossibleOrbit(quality);
    this.buildSilentObservatory(quality);
    this.buildPendulumCourt(quality);
    this.buildParallelEarths(quality);
  }

  private attach(group: THREE.Group, label: string, cx: number, cy: number, cz: number, maxDist = 22000): void {
    group.userData.sectorLabel = label;
    group.userData.layerGroup = 'imaginary';
    this.root.add(group);
    this.floatingOrigin?.attachSector(group, cx, cy, cz, { maxRenderDist: maxDist, layer: 'imaginary', label });
  }

  private hit(parent: THREE.Object3D, radius: number, quality: QualityProfile, name: string, type: string, description: string, facts: string[], viewDistance: number): void {
    addHitSphere(parent, radius, quality, { name, type, description, facts, viewDistance }, this.track);
  }

  private fresnelShell(color: number, opacity: number, radius: number): THREE.Mesh {
    const mat = this.track(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity } },
      vertexShader: FRESNEL_SHELL_VERTEX_SHADER, fragmentShader: FRESNEL_SHELL_FRAGMENT_SHADER,
    }));
    return new THREE.Mesh(this.track(new THREE.SphereGeometry(radius, 32, 24)), mat);
  }

  private buildDrownedSun(quality: QualityProfile): void {
    const group = new THREE.Group();
    this.attach(group, 'The Drowned Sun', 26400, -2200, -25200, 22000);
    const star = createStarObject(
      { radius: 6, colorCore: 0xffd9a0, colorEdge: 0xe67c2e, colorCorona: 0xff9a4c, lightIntensity: 3.2, lightDistance: 300 },
      quality,
      this.track,
    );
    group.add(star.group);
    this.stars.push(star);
    const shell = this.fresnelShell(0x38bdf8, 0.32, 13);
    group.add(shell);
    this.hit(star.group, 6, quality, 'The Drowned Sun', 'Submerged Star (Imaginary)', 'A star drowning beneath a translucent ocean shell.', ['Imaginary · Fictional'], 90);
  }

  private buildWanderingChoir(quality: QualityProfile): void {
    const group = new THREE.Group();
    this.attach(group, 'The Wandering Choir', -27200, 2600, 18600, 22000);
    const choir = pointsCloud(quality.scaledCount(900), 55, 0xa78bfa, 0x4de8e0, 0.8, 26606, this.track, 0.5);
    group.add(choir);
    this.spinners.push({ obj: choir, speed: 0.06 });
    this.hit(group, 20, quality, 'The Wandering Choir', 'Ghostly Swarm (Imaginary)', 'A drifting choir of luminous motes singing through the void.', ['Imaginary · Fictional'], 150);
  }

  private buildPelagicNursery(quality: QualityProfile): void {
    const group = new THREE.Group();
    this.attach(group, 'The Pelagic Nursery', 29800, -1800, 24400, 22000);
    const rng = createRng(26619);
    const palette = [0x38bdf8, 0x4de8e0, 0x67e8f9, 0x2dd4bf, 0xa5f3fc];
    for (let i = 0; i < 6; i++) {
      const r = 1.6 + rng() * 2.4;
      const mesh = new THREE.Mesh(
        this.track(new THREE.SphereGeometry(r, 24, 18)),
        this.track(new THREE.MeshStandardMaterial({ color: palette[i % palette.length], roughness: 0.4, metalness: 0.05, transparent: true, opacity: 0.85 })),
      );
      const a = (i / 6) * Math.PI * 2;
      mesh.position.set(Math.cos(a) * (16 + rng() * 14), (rng() - 0.5) * 16, Math.sin(a) * (16 + rng() * 14));
      group.add(mesh);
    }
    group.add(pointsCloud(quality.scaledCount(700), 55, 0x67e8f9, 0x155e75, 0.6, 26620, this.track, 0.6));
    this.hit(group, 18, quality, 'The Pelagic Nursery', 'Protoplanetary Nursery (Imaginary)', 'A misty nursery of forming ocean worlds.', ['Imaginary · Fictional'], 150);
  }

  private buildImpossibleOrbit(quality: QualityProfile): void {
    const group = new THREE.Group();
    this.attach(group, 'The Impossible Orbit', -24800, -1900, -24200, 22000);
    const orbit: KeplerOrbit = { a: 85, e: 0.55, i: 0.65, omega: 0.9, lan: 0.5, period: 420, m0: 1.0 };
    group.add(createOrbitLineHelper(orbit, 0xf472b6, 0.5, this.track));
    const planet = createSolarPlanet({
      id: 'impossible-orbit-world', preset: 'mars', radius: 2.4, seed: 26632, axialTiltRad: 0.5, rotationSpeed: 0.3, quality,
    });
    group.add(planet.group);
    computeOrbitalPosition(orbit, 0, this.tmp);
    planet.group.position.copy(this.tmp);
    this.orbiters.push({ obj: planet.group, orbit, built: planet });
    this.hit(planet.group, 2.4, quality, 'The Impossible Orbit', 'Anomalous Orbit (Imaginary)', 'A world tracing a geometrically impossible inclined loop.', ['Imaginary · Fictional'], 120);
  }

  private buildSilentObservatory(quality: QualityProfile): void {
    const group = new THREE.Group();
    this.attach(group, 'The Silent Observatory', -48000, 9500, 62000, 120000);
    const station = new THREE.Group();
    group.add(station);
    this.spinners.push({ obj: station, speed: 0.04 });
    const ring = new THREE.Mesh(
      this.track(new THREE.TorusGeometry(26, 1.6, 12, 72)),
      this.track(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.8, roughness: 0.3 })),
    );
    station.add(ring);
    station.add(new THREE.Mesh(
      this.track(new THREE.SphereGeometry(4, 24, 18)),
      this.track(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.6, roughness: 0.4 })),
    ));
    const dish = new THREE.Mesh(
      this.track(new THREE.ConeGeometry(7, 4, 24, 1, true)),
      this.track(new THREE.MeshBasicMaterial({ color: 0x94a3b8, side: THREE.DoubleSide })),
    );
    dish.position.set(0, 10, 0);
    dish.rotation.x = Math.PI;
    station.add(dish);
    station.add(glowSprite(0x4de8e0, 26, 0.25, this.track));
    this.hit(group, 22, quality, 'The Silent Observatory', 'Station (Imaginary)', 'A silent listening station watching the deep field.', ['Imaginary · Fictional'], 170);
  }

  private buildPendulumCourt(quality: QualityProfile): void {
    const group = new THREE.Group();
    this.attach(group, 'The Pendulum Court', -29400, 2900, 14200, 22000);
    const defs = [
      { radius: 4.2, colorCore: 0xfff0cc, colorEdge: 0xf48c28, colorCorona: 0xffc864 },
      { radius: 3.6, colorCore: 0xd8f8ff, colorEdge: 0x38bdf8, colorCorona: 0x4de8e0 },
      { radius: 3.0, colorCore: 0xffd5a0, colorEdge: 0xe66e24, colorCorona: 0xffa654 },
    ];
    for (const def of defs) {
      const star = createStarObject({ ...def, lightIntensity: 3.0, lightDistance: 320 }, quality, this.track);
      group.add(star.group);
      this.stars.push(star);
      this.pendulumStars.push(star.group);
    }
    const witnessOrbit: KeplerOrbit = { a: 125, e: 0.02, i: 0.05, omega: 0.4, lan: 0.3, period: 900, m0: 0.8 };
    const witness = createSolarPlanet({
      id: 'the-long-witness', preset: 'saturn', radius: 2.8, seed: 5901, axialTiltRad: 0.26, rotationSpeed: 0.4, quality,
      rings: { inner: 3.9, outer: 6.2, color: 0x67e8f9, opacity: 0.45 },
    });
    group.add(witness.group);
    group.add(createOrbitLineHelper(witnessOrbit, 0xe8b95a, 0.3, this.track));
    this.orbiters.push({ obj: witness.group, orbit: witnessOrbit, built: witness });
    addHitSphere(witness.group, 2.8, quality, {
      name: 'The Long Witness', type: 'Outer Circumtriple Ringed World',
      description: 'Ringed giant circling outside all three suns of the Pendulum Court.',
      facts: ['Circumtriple orbit outside 3 stars'], viewDistance: 60,
    }, this.track);
  }

  private buildParallelEarths(quality: QualityProfile): void {
    const group = new THREE.Group();
    this.attach(group, 'Parallel Earths', -19500, 2400, -15500, 12000);
    const presets = ['earth', 'mars', 'venus'] as const;
    const names = ['Parallel Earth α', 'Parallel Earth β', 'Parallel Earth γ'];
    presets.forEach((preset, i) => {
      const built = createSolarPlanet({
        id: `parallel-earth-${i}`,
        preset,
        radius: 2.2,
        seed: 9100 + i * 137,
        axialTiltRad: 0.41,
        rotationSpeed: 0.42,
        quality,
        clouds: preset !== 'mars',
      });
      const a = (i / 3) * Math.PI * 2;
      built.group.position.set(Math.cos(a) * 42, (i - 1) * 8, Math.sin(a) * 42);
      group.add(built.group);
      this.orbiters.push({ obj: built.group, orbit: { a: 42, e: 0.01, i: 0.03, omega: a, lan: a, period: 365.25, m0: a }, built });
      addHitSphere(built.group, 2.2, quality, {
        name: names[i],
        type: 'Parallel Earth Variant (Imaginary)',
        description: 'One of three parallel-Earth variants preserved in the imaginary catalog.',
        facts: ['Imaginary · Parallel Earths sector'],
        viewDistance: 30,
      }, this.track);
    });
  }

  update(dt: number, elapsed: number): void {
    this.simDays += dt;
    if (this.camera) {
      for (const star of this.stars) updateStarObject(star, elapsed, this.camera);
    }
    for (const spinner of this.spinners) spinner.obj.rotation.y += dt * spinner.speed;
    this.pendulumStars.forEach((obj, i) => {
      const ang = (i / 3) * Math.PI * 2 + (Math.PI * 2 * this.simDays) / 240;
      obj.position.set(Math.cos(ang) * 26, Math.sin(ang * 1.3) * 4, Math.sin(ang) * 26);
    });
    for (const orbiter of this.orbiters) {
      computeOrbitalPosition(orbiter.orbit, this.simDays, this.tmp);
      orbiter.obj.position.copy(this.tmp);
      orbiter.built.updateSpin(dt);
    }
  }

  dispose(): void {
    for (const orbiter of this.orbiters) orbiter.built.dispose();
    this.orbiters.length = 0;
    this.stars.length = 0;
    this.spinners.length = 0;
    this.pendulumStars.length = 0;
    this.disposables.disposeAll();
    this.root.removeFromParent();
    this.root.clear();
    this.camera = null;
    this.simDays = 0;
  }
}
