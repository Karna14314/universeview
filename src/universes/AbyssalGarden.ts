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
import { addHitSphere, glowSprite, pointsCloud } from '../utils/realmHelpers';
import type { TrackFn } from '../utils/realmHelpers';
import type { IUniverse, NavMode, UniverseLayer } from './types';

/**
 * Abyssal Garden — the bioluminescent garden-world realm built from the
 * legacy Nacre garden world Myr (line 25744: radius 2.6, seed 404, axial
 * tilt 0.35, orbited by Sallow) and the Lantern Reef's glowing-orb field
 * (cosmic-expansion sector, banner line 26776). The monolith has no sector
 * literally named “Abyssal Garden” (audit §1.0); this realm consolidates
 * those two legacy motifs into one playable imaginary universe using the
 * legacy planet factory, fresnel atmospheres, and glow-dot points.
 */
export class AbyssalGarden implements IUniverse {
  readonly id = 'abyssal-garden';
  readonly name = 'Abyssal Garden';
  readonly defaultNavMode: NavMode = 'orbit';
  readonly layers: UniverseLayer[] = ['imaginary'];
  readonly defaultCameraDistance = 110;
  readonly root = new THREE.Group();

  get focusAnchor(): THREE.Object3D {
    return this.root;
  }

  private readonly disposables = new Disposables();
  private readonly track: TrackFn = (item) => this.disposables.track(item);
  private readonly builtPlanets: BuiltSolarPlanet[] = [];
  private readonly orbiters: Array<{ obj: THREE.Object3D; orbit: KeplerOrbit; built: BuiltSolarPlanet }> = [];
  private readonly tmp = new THREE.Vector3();
  private gardenBuilt: BuiltSolarPlanet | null = null;
  private sporePoints: THREE.Points | null = null;
  private lanternGroup: THREE.Group | null = null;
  private simDays = 0;

  init(scene: THREE.Scene, quality: QualityProfile, _nav: Navigation, floatingOrigin?: FloatingOrigin): void {
    void _nav;
    this.root.name = 'abyssal-garden';
    this.root.userData.sectorLabel = 'Abyssal Garden';
    this.root.userData.layerGroup = 'imaginary';
    scene.add(this.root);
    floatingOrigin?.attachSector(this.root, -36250, -2400, -28000, {
      maxRenderDist: 18000,
      layer: 'imaginary',
      label: 'Abyssal Garden',
    });
    this.root.add(new THREE.AmbientLight(0x182b42, 0.58));
    const sunLight = new THREE.PointLight(0xbaf7ff, 2.6, 0, 0.35);
    sunLight.position.set(30, 18, 24);
    this.root.add(sunLight);

    // Garden world (Myr technique, enlarged for realm framing).
    const garden = createSolarPlanet({
      id: 'abyssal-garden-world',
      preset: 'earth',
      radius: 9,
      seed: 404,
      axialTiltRad: 0.35,
      rotationSpeed: 0.32,
      quality,
      clouds: true,
      atmosphere: { color: 0x3be8b0, intensity: 1.0 },
    });
    this.root.add(garden.group);
    this.gardenBuilt = garden;
    this.builtPlanets.push(garden);
    addHitSphere(
      garden.group,
      9,
      quality,
      {
        name: 'Abyssal Garden World',
        type: 'Living Terrestrial Planet',
        description: 'Bioluminescent emerald garden world (legacy Myr technique) ringed by lantern spores.',
        facts: ['Axial tilt 0.35 rad · Orbited by Sallow', 'Bioluminescent surface flora'],
        viewDistance: 42,
      },
      this.track,
    );

    // Bioluminescent flora: instanced cones oriented along surface normals.
    const floraCount = quality.scaledCount(420);
    const flora = new THREE.InstancedMesh(
      this.track(new THREE.ConeGeometry(0.16, 0.9, 6)),
      this.track(
        new THREE.MeshStandardMaterial({
          color: 0x0a3d2c,
          emissive: 0x2affd5,
          emissiveIntensity: 1.1,
          roughness: 0.7,
        }),
      ),
      floraCount,
    );
    const rng = createRng(404);
    const m4 = new THREE.Matrix4();
    const quat = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < floraCount; i++) {
      const th = rng() * Math.PI * 2;
      const ph = Math.acos(2 * rng() - 1);
      const dir = new THREE.Vector3(
        Math.sin(ph) * Math.cos(th),
        Math.cos(ph),
        Math.sin(ph) * Math.sin(th),
      );
      quat.setFromUnitVectors(up, dir);
      const pos = dir.clone().multiplyScalar(9.15);
      const scale = 0.7 + rng() * 1.3;
      m4.compose(pos, quat, new THREE.Vector3(scale, scale, scale));
      flora.setMatrixAt(i, m4);
    }
    flora.instanceMatrix.needsUpdate = true;
    garden.group.add(flora);

    // Sallow moon.
    const sallowOrbit: KeplerOrbit = { a: 17, e: 0.01, i: 0.05, omega: 0.2, lan: 0.4, period: 28, m0: 1.2 };
    const sallow = createSolarPlanet({
      id: 'sallow',
      preset: 'moon',
      radius: 1.5,
      seed: 405,
      axialTiltRad: 0.18,
      rotationSpeed: 0.22,
      quality,
      atmosphere: false,
    });
    garden.group.add(sallow.group);
    this.builtPlanets.push(sallow);
    this.orbiters.push({ obj: sallow.group, orbit: sallowOrbit, built: sallow });
    addHitSphere(
      sallow.group,
      1.5,
      quality,
      {
        name: 'Sallow',
        type: 'Moon of the Garden World',
        description: 'Cratered moon orbiting the bioluminescent garden world.',
        facts: ['28 d orbit'],
        viewDistance: 12,
      },
      this.track,
    );

    // Outer garden moonlet.
    const outerOrbit: KeplerOrbit = { a: 34, e: 0.04, i: 0.12, omega: 1.1, lan: 0.7, period: 96, m0: 3.0 };
    const outer = createSolarPlanet({
      id: 'garden-outer-moon',
      preset: 'titan',
      radius: 1.1,
      seed: 406,
      axialTiltRad: 0.18,
      rotationSpeed: 0.15,
      quality,
      atmosphere: { color: 0xe8a34c, intensity: 0.7 },
    });
    this.root.add(outer.group);
    this.builtPlanets.push(outer);
    this.orbiters.push({ obj: outer.group, orbit: outerOrbit, built: outer });

    // Lantern spore points + glowing orbs (Lantern Reef technique).
    this.sporePoints = pointsCloud(
      quality.scaledCount(1500),
      90,
      0x2affd5,
      0x0fb8a8,
      0.55,
      777,
      this.track,
      0.9,
    );
    this.root.add(this.sporePoints);

    this.lanternGroup = new THREE.Group();
    this.root.add(this.lanternGroup);
    const orbRng = createRng(1234);
    for (let i = 0; i < 22; i++) {
      const th = orbRng() * Math.PI * 2;
      const r = 45 + orbRng() * 130;
      const orb = glowSprite(i % 3 === 0 ? 0xe8b95a : 0x4de8e0, 3 + orbRng() * 5, 0.55, this.track);
      orb.position.set(Math.cos(th) * r, (orbRng() - 0.5) * 70, Math.sin(th) * r);
      this.lanternGroup.add(orb);
    }
  }

  update(dt: number, _elapsed: number): void {
    void _elapsed;
    this.simDays += dt;
    for (const orbiter of this.orbiters) {
      computeOrbitalPosition(orbiter.orbit, this.simDays, this.tmp);
      orbiter.obj.position.copy(this.tmp);
      orbiter.built.updateSpin(dt);
    }
    if (this.sporePoints) this.sporePoints.rotation.y += dt * 0.02;
    if (this.lanternGroup) this.lanternGroup.rotation.y -= dt * 0.008;
    this.gardenBuilt?.updateSpin(dt);
    for (const planet of this.builtPlanets) {
      if (planet.atmoMaterial) {
        const sunDir = planet.atmoMaterial.uniforms.uSunDir.value as THREE.Vector3;
        sunDir.set(30, 18, 24).normalize();
      }
    }
  }

  dispose(): void {
    for (const planet of this.builtPlanets) planet.dispose();
    this.builtPlanets.length = 0;
    this.orbiters.length = 0;
    this.gardenBuilt = null;
    this.sporePoints = null;
    this.lanternGroup = null;
    this.disposables.disposeAll();
    this.root.removeFromParent();
    this.root.clear();
    this.simDays = 0;
  }
}
