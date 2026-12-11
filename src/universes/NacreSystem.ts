import * as THREE from 'three';
import type { FloatingOrigin } from '../core/FloatingOrigin';
import type { Navigation } from '../core/Navigation';
import type { QualityProfile } from '../core/QualityProfile';
import { Disposables } from '../utils/disposables';
import { computeOrbitalPosition } from '../utils/orbitalMechanics';
import type { KeplerOrbit } from '../utils/orbitalMechanics';
import { createSolarPlanet } from './solarPlanetFactory';
import type { BuiltSolarPlanet } from './solarPlanetFactory';
import {
  addHitSphere,
  createOrbitLineHelper,
  createStarObject,
  updateStarObject,
} from '../utils/realmHelpers';
import type { StarObject, TrackFn } from '../utils/realmHelpers';
import type { IUniverse, NavMode, UniverseLayer } from './types';

/**
 * Nacre System + imaginary preserved systems (legacy lines 25727–25772):
 * the Nacre star with garden world Myr and ringed Orison, Vesper's Lantern,
 * and the Twinwake binary. Orbits/radii/colours are the legacy specs.
 */

interface Orbiter {
  obj: THREE.Object3D;
  orbit: KeplerOrbit;
  built: BuiltSolarPlanet | null;
}

export class NacreSystem implements IUniverse {
  readonly id = 'nacre-system';
  readonly name = 'Nacre System (Imaginary)';
  readonly defaultNavMode: NavMode = 'orbit';
  readonly layers: UniverseLayer[] = ['imaginary'];
  readonly defaultCameraDistance = 420;
  readonly root = new THREE.Group();

  get focusAnchor(): THREE.Object3D {
    return this.root;
  }

  private readonly disposables = new Disposables();
  private readonly track: TrackFn = (item) => this.disposables.track(item);
  private readonly stars: StarObject[] = [];
  private readonly orbiters: Orbiter[] = [];
  private readonly binaries: Array<{ a: THREE.Object3D; b: THREE.Object3D; period: number; sepA: number; sepB: number }> = [];
  private readonly tmp = new THREE.Vector3();
  private camera: THREE.Camera | null = null;
  private simDays = 0;

  init(scene: THREE.Scene, quality: QualityProfile, nav: Navigation, floatingOrigin?: FloatingOrigin): void {
    this.camera = nav.camera;
    this.root.name = 'nacre-system';
    scene.add(this.root);
    this.root.add(new THREE.AmbientLight(0x182b42, 0.58));

    const nacreSystem = new THREE.Group();
    nacreSystem.name = 'nacre-sector';
    nacreSystem.userData.sectorLabel = 'Nacre System (Imaginary)';
    this.root.add(nacreSystem);
    floatingOrigin?.attachSector(nacreSystem, -36000, -2400, -28000, {
      maxRenderDist: 26000,
      layer: 'imaginary',
      label: 'Nacre System (Imaginary)',
    });

    // Nacre star (spec lines 25731–25739; colours/light from 25734).
    const nacre = createStarObject(
      { radius: 6, colorCore: 0xfff6d8, colorEdge: 0xf48c28, colorCorona: 0xffc864, lightIntensity: 4.2, lightDistance: 460 },
      quality,
      this.track,
    );
    nacreSystem.add(nacre.group);
    this.stars.push(nacre);
    addHitSphere(
      nacre.group,
      6,
      quality,
      {
        id: 'asterion',
        name: 'Asterion (Nacre)',
        type: 'Imaginary Preserved Star',
        category: 'Stars',
        system: 'Nacre System',
        description: 'Anchor star of the fictional Nacre System (layer: imaginary).',
        facts: ['Fictional · layer: imaginary'],
        viewDistance: 72,
        canonical: [-36000, -2400, -28000],
      },
      this.track,
    );

    // Myr — bioluminescent emerald garden world (line 25744).
    const myrOrbit: KeplerOrbit = { a: 55, e: 0.02, i: 0.02, omega: 0.6, lan: 2.4, period: 155, m0: 0.9 };
    const myr = createSolarPlanet({
      id: 'myr',
      preset: 'earth',
      radius: 2.6,
      seed: 404,
      axialTiltRad: 0.35,
      rotationSpeed: 0.32,
      quality,
      clouds: true,
    });
    nacreSystem.add(myr.group);
    nacreSystem.add(createOrbitLineHelper(myrOrbit, 0x3be8b0, 0.24, this.track));
    this.orbiters.push({ obj: myr.group, orbit: myrOrbit, built: myr });
    addHitSphere(
      myr.group,
      2.6,
      quality,
      {
        name: 'Myr',
        type: 'Living Terrestrial Planet',
        description: 'Bioluminescent emerald garden world orbited by Sallow.',
        facts: ['55 u · Orbited by Sallow'],
        viewDistance: 16,
      },
      this.track,
    );

    // Sallow — Myr's moon (named in Myr's facts).
    const sallowOrbit: KeplerOrbit = { a: 7.5, e: 0.01, i: 0.05, omega: 0.2, lan: 0.4, period: 28, m0: 1.2 };
    const sallow = createSolarPlanet({
      id: 'sallow',
      preset: 'moon',
      radius: 0.55,
      seed: 405,
      axialTiltRad: 0.18,
      rotationSpeed: 0.22,
      quality,
      atmosphere: false,
    });
    myr.group.add(sallow.group);
    myr.group.add(createOrbitLineHelper(sallowOrbit, 0xa7f3d0, 0.2, this.track));
    this.orbiters.push({ obj: sallow.group, orbit: sallowOrbit, built: sallow });

    // Orison — ringed giant (line 25747).
    const orisonOrbit: KeplerOrbit = { a: 135, e: 0.03, i: 0.04, omega: 2.8, lan: 1.9, period: 540, m0: 5.1 };
    const orison = createSolarPlanet({
      id: 'orison',
      preset: 'saturn',
      radius: 5.4,
      seed: 606,
      axialTiltRad: 0.26,
      rotationSpeed: 0.52,
      quality,
      rings: { inner: 7.4, outer: 12.2, color: 0x98e6f0, opacity: 0.9 },
    });
    nacreSystem.add(orison.group);
    nacreSystem.add(createOrbitLineHelper(orisonOrbit, 0x8b6cff, 0.22, this.track));
    this.orbiters.push({ obj: orison.group, orbit: orisonOrbit, built: orison });
    addHitSphere(
      orison.group,
      5.4,
      quality,
      {
        name: 'Orison',
        type: 'Ringed Gas Giant',
        description: 'Cyan-and-indigo ringed gas giant of the Nacre System.',
        facts: ['135 u · 3 moons'],
        viewDistance: 34,
      },
      this.track,
    );

    // Vesper's Lantern (line 25754).
    const vesper = createStarObject(
      { radius: 4.2, colorCore: 0xff8a65, colorEdge: 0xb8291e, colorCorona: 0xff3b2f, lightIntensity: 2.8, lightDistance: 160 },
      quality,
      this.track,
    );
    this.root.add(vesper.group);
    floatingOrigin?.attachSector(vesper.group, -25800, -1800, -19600, {
      maxRenderDist: 20000,
      layer: 'imaginary',
      label: "Vesper's Lantern (Imaginary)",
    });
    this.stars.push(vesper);
    addHitSphere(
      vesper.group,
      4.2,
      quality,
      {
        name: "Vesper's Lantern",
        type: 'M3V Red Dwarf',
        description: 'Dim frontier red dwarf of the preserved imaginary systems.',
        facts: ['Fictional · layer: imaginary'],
        viewDistance: 42,
      },
      this.track,
    );

    // Twinwake binary (lines 25762–25763).
    const twinA = createStarObject(
      { radius: 4.5, colorCore: 0xd8f8ff, colorEdge: 0x38bdf8, colorCorona: 0x4de8e0, lightIntensity: 2.8, lightDistance: 240 },
      quality,
      this.track,
    );
    const twinB = createStarObject(
      { radius: 4.5, colorCore: 0xfff0cc, colorEdge: 0xe8b95a, colorCorona: 0xffc864, lightIntensity: 2.2, lightDistance: 240 },
      quality,
      this.track,
    );
    const twinGroup = new THREE.Group();
    twinGroup.add(twinA.group, twinB.group);
    this.root.add(twinGroup);
    floatingOrigin?.attachSector(twinGroup, -28200, 1600, -21400, {
      maxRenderDist: 20000,
      layer: 'imaginary',
      label: 'Twinwake (Imaginary)',
    });
    this.stars.push(twinA, twinB);
    this.binaries.push({ a: twinA.group, b: twinB.group, period: 24, sepA: 9, sepB: 10 });
    addHitSphere(
      twinA.group,
      4.5,
      quality,
      { name: 'Twinwake Alpha', type: 'B9V Cyan-Blue Star', description: 'Primary of the fictional Twinwake binary.', facts: ['1.45 M☉ · 24 d'], viewDistance: 42 },
      this.track,
    );
    addHitSphere(
      twinB.group,
      4.5,
      quality,
      { name: 'Twinwake Beta', type: 'G8V Amber Companion', description: 'Amber companion of the fictional Twinwake binary.', facts: ['1 M☉ · 24 d'], viewDistance: 42 },
      this.track,
    );
  }

  update(dt: number, elapsed: number): void {
    this.simDays += dt;
    if (this.camera) {
      for (const star of this.stars) updateStarObject(star, elapsed, this.camera);
    }
    for (const bin of this.binaries) {
      const ang = (Math.PI * 2 * this.simDays) / bin.period;
      bin.a.position.set(Math.cos(ang) * bin.sepA, Math.sin(ang * 0.7) * 1.5, Math.sin(ang) * bin.sepA);
      bin.b.position.set(Math.cos(ang + Math.PI) * bin.sepB, Math.sin(ang * 0.7 + 1) * 1.5, Math.sin(ang + Math.PI) * bin.sepB);
    }
    for (const orbiter of this.orbiters) {
      computeOrbitalPosition(orbiter.orbit, this.simDays, this.tmp);
      orbiter.obj.position.copy(this.tmp);
      orbiter.built?.updateSpin(dt);
    }
  }

  dispose(): void {
    for (const orbiter of this.orbiters) orbiter.built?.dispose();
    this.orbiters.length = 0;
    this.binaries.length = 0;
    this.stars.length = 0;
    this.disposables.disposeAll();
    this.root.removeFromParent();
    this.root.clear();
    this.camera = null;
    this.simDays = 0;
  }
}
