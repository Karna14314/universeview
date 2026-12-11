import * as THREE from 'three';
import type { Navigation } from '../core/Navigation';
import type { FloatingOrigin } from '../core/FloatingOrigin';
import type { QualityProfile } from '../core/QualityProfile';
import {
  SUN_CORE_FRAGMENT_SHADER,
  SUN_CORE_VERTEX_SHADER,
  SUN_CORONA_FRAGMENT_SHADER,
  SUN_CORONA_VERTEX_SHADER,
} from '../shaders/solar/sun';
import astronomyFacts from '../data/astronomy-facts.json';
import { Disposables } from '../utils/disposables';
import {
  DEG_TO_RAD,
  computeOrbitalPosition,
  solarAUtoRender,
} from '../utils/orbitalMechanics';
import type { KeplerOrbit } from '../utils/orbitalMechanics';
import { TrailBuffer } from '../utils/trailBuffer';
import { addHitSphere } from '../utils/realmHelpers';
import { createSolarPlanet } from './solarPlanetFactory';
import type { BuiltSolarPlanet } from './solarPlanetFactory';
import { SolarBackdrop } from './solarBackdrop';
import { LEGACY_MOONS, LEGACY_SUN_SPEC, LEGACY_SOLAR_PLANETS, PLANET_INFO } from './solarSystemData';
import type { LegacyMoonSpec, LegacyPlanetSpec } from './solarSystemData';
import type { IUniverse, NavMode, UniverseLayer } from './types';

/**
 * Solar System — 1:1 legacy recreation (specs in `solarSystemData.ts`, audit §2–3).
 * Time at legacy `DAYS_PER_REAL_SECOND = 1.0` (22704). `heliocentric`: legacy look.
 * `galactic`: Sun travels a 60.2° vector; camera follows via `Navigation.followByDelta`.
 */

export type ReferenceFrame = 'heliocentric' | 'galactic';

const DAYS_PER_SECOND = 1.0;
const GALACTIC_SPEED_UNITS = 16;
const GALACTIC_TRAIL_INTERVAL = 0.06;
const HOME = new THREE.Vector3(0, 0, 0);

interface MoonRecord {
  spec: LegacyMoonSpec;
  built: BuiltSolarPlanet;
}

interface PlanetRecord {
  spec: LegacyPlanetSpec;
  orbit: KeplerOrbit;
  built: BuiltSolarPlanet;
  moons: MoonRecord[];
  trail: TrailBuffer;
}

export class SolarSystem implements IUniverse {
  readonly id = 'solar-system';
  readonly name = 'Solar System';
  readonly defaultNavMode: NavMode = 'orbit';
  readonly layers: UniverseLayer[] = ['real'];
  /** Legacy initial camera distance |(14,13,46)| ≈ 49. */
  readonly defaultCameraDistance = 49;
  /** Moving-frame anchor: the Sun (and whole system) lives under this group. */
  readonly sunGroup = new THREE.Group();

  get focusAnchor(): THREE.Object3D {
    return this.sunGroup;
  }

  private readonly root = new THREE.Group();
  private readonly disposables = new Disposables();
  private readonly galacticDir = new THREE.Vector3(1, 0, 0);
  private readonly prevSunPos = new THREE.Vector3();
  private readonly tmpDelta = new THREE.Vector3();
  private readonly tmpWorld = new THREE.Vector3();
  private readonly tmpSun = new THREE.Vector3();
  private readonly tmpOrbitPos = new THREE.Vector3();

  private nav: Navigation | null = null;
  private backdrop: SolarBackdrop | null = null;
  private planets: PlanetRecord[] = [];
  private sunTrail: TrailBuffer | null = null;
  private sunCoreMaterial: THREE.ShaderMaterial | null = null;
  private sunCoronaMaterial: THREE.ShaderMaterial | null = null;
  private coronaMesh: THREE.Mesh | null = null;
  private frameMode: ReferenceFrame = 'heliocentric';
  private returning = false;
  private trailTimer = 0;
  private simDays = 0;

  init(
    scene: THREE.Scene,
    quality: QualityProfile,
    nav: Navigation,
    floatingOrigin?: FloatingOrigin,
  ): void {
    this.nav = nav;
    this.root.name = 'solar-system';
    this.root.userData.sectorLabel = 'Solar System (Orion Spur)';
    // sunGroup is a persistent field: never accumulate children across inits.
    this.sunGroup.clear();
    scene.add(this.root);

    const tiltRad = astronomyFacts.galacticFrame.eclipticToGalacticPlaneTiltDeg * DEG_TO_RAD;
    this.galacticDir.set(Math.cos(tiltRad), Math.sin(tiltRad), 0).normalize();

    if (floatingOrigin) floatingOrigin.attachSector(this.root, 4200, 120, 2600, { maxRenderDist: 38000, layer: 'real', label: 'Solar System (Orion Spur)' });
    else { this.backdrop = new SolarBackdrop(quality); this.root.add(this.backdrop.group); }
    // Legacy solar ambient (line 25110): AmbientLight(0x182b42, 0.58).
    this.root.add(new THREE.AmbientLight(0x182b42, 0.58));

    this.buildSun(quality);
    this.root.add(this.sunGroup);
    this.buildBodies(quality);

    this.sunTrail = new TrailBuffer(quality.scaledCount(600), 0xffc46b, 0.9);
    this.sunTrail.setVisible(false);
    this.root.add(this.sunTrail.line);
    this.prevSunPos.copy(this.sunGroup.position);
  }

  private buildSun(quality: QualityProfile): void {
    const track = <T extends { dispose: () => void }>(item: T): T => this.disposables.track(item);
    const spec = LEGACY_SUN_SPEC;
    const radius = spec.radius;
    this.sunGroup.name = 'sun';

    const coreGeo = track(
      new THREE.SphereGeometry(radius, quality.isMobile ? 36 : 52, quality.isMobile ? 24 : 38),
    );
    this.sunCoreMaterial = track(
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uColorCore: { value: new THREE.Color(spec.colorCore) },
          uColorEdge: { value: new THREE.Color(spec.colorEdge) },
          uFreq: { value: 6.5 },
          uSpotAmt: { value: 0.25 },
        },
        vertexShader: SUN_CORE_VERTEX_SHADER,
        fragmentShader: SUN_CORE_FRAGMENT_SHADER,
      }),
    );
    this.sunGroup.add(new THREE.Mesh(coreGeo, this.sunCoreMaterial));

    this.sunCoronaMaterial = track(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
        uniforms: {
          uTime: { value: 0 },
          uColorCore: { value: new THREE.Color(spec.colorCore) },
          uColorCorona: { value: new THREE.Color(spec.colorCorona) },
          uSpikeGain: { value: 0.28 },
        },
        vertexShader: SUN_CORONA_VERTEX_SHADER,
        fragmentShader: SUN_CORONA_FRAGMENT_SHADER,
      }),
    );
    this.coronaMesh = new THREE.Mesh(track(new THREE.PlaneGeometry(1, 1)), this.sunCoronaMaterial);
    this.coronaMesh.scale.setScalar(radius * 6.4);
    this.coronaMesh.frustumCulled = false;
    this.sunGroup.add(this.coronaMesh);

    // Legacy per-star light (lines 25322–25325 + Sun spec 25433).
    const light = new THREE.PointLight(spec.colorCore, spec.lightIntensity, spec.lightDistance, 0.35);
    this.sunGroup.add(light);

    addHitSphere(this.sunGroup, spec.radius, quality, {
      name: 'Sun (Sol)',
      type: 'G2V Yellow Main-Sequence Star',
      description: 'Home G2V yellow dwarf with granulation, quadratic limb darkening, sunspots, and coronal streamers.',
      facts: ['Spectral class: G2V (Surface 5,778 K)', 'Distance baseline: 0.00 ly', 'Planetary render scale: r = 10 + 26 * AU^0.62'],
      viewDistance: spec.viewDistance,
    }, track);
  }

  /** Legacy `createOrbitLine` (lines 25138–25151): 128 Kepler samples, LineLoop. */
  private createOrbitLine(orbit: KeplerOrbit, colorHex: number, opacity: number): THREE.LineLoop {
    const track = <T extends { dispose: () => void }>(item: T): T => this.disposables.track(item);
    const period =
      typeof orbit.period === 'number' && Number.isFinite(orbit.period) && orbit.period > 0
        ? orbit.period
        : 100;
    const pts: THREE.Vector3[] = [];
    const tmp = new THREE.Vector3();
    for (let s = 0; s < 128; s++) {
      computeOrbitalPosition({ ...orbit, period, m0: 0 }, (s / 128) * period, tmp);
      pts.push(tmp.clone());
    }
    const line = new THREE.LineLoop(
      track(new THREE.BufferGeometry().setFromPoints(pts)),
      track(
        new THREE.LineBasicMaterial({
          color: colorHex,
          transparent: true,
          opacity,
          depthWrite: false,
        }),
      ),
    );
    line.userData.isOrbitLine = true;
    return line;
  }

  private buildBodies(quality: QualityProfile): void {
    const track = <T extends { dispose: () => void }>(item: T): T => this.disposables.track(item);
    for (const spec of LEGACY_SOLAR_PLANETS) {
      // Legacy wiring (lines 25456–25469): orbit derivation + spec mapping.
      const orbit: KeplerOrbit = {
        a: solarAUtoRender(spec.au),
        e: spec.e,
        i: spec.iDeg * DEG_TO_RAD,
        omega: (spec.m0 * 0.7) % (Math.PI * 2),
        lan: (spec.m0 * 0.4) % (Math.PI * 2),
        period: spec.period,
        m0: spec.m0,
      };
      const orbitOpacity = spec.id === 'ceres' || spec.id === 'pluto' ? 0.14 : 0.22;
      this.sunGroup.add(this.createOrbitLine(orbit, spec.orbitCol, orbitOpacity));

      const built = createSolarPlanet({
        id: spec.id,
        preset: spec.preset,
        radius: spec.r,
        seed: Math.round(spec.au * 1000) + 17,
        axialTiltRad: spec.tiltDeg * DEG_TO_RAD,
        rotationSpeed: spec.rot,
        quality,
        clouds: spec.clouds,
        atmosphere: spec.atmo,
        rings: spec.rings,
      });
      this.sunGroup.add(built.group);
      computeOrbitalPosition(orbit, 0, this.tmpOrbitPos);
      built.group.position.copy(this.tmpOrbitPos);
      const info = PLANET_INFO[spec.id];
      if (info) {
        addHitSphere(built.group, spec.r, quality, {
          name: info.name,
          type: info.type,
          description: info.description,
          facts: [`Semi-major axis: ${spec.au} AU · Period: ${spec.period} d`, `Inclination: ${spec.iDeg}° · Axial tilt: ${spec.tiltDeg}° · Eccentricity: ${spec.e}`],
          viewDistance: spec.viewDist,
        }, track);
      }

      const moons: MoonRecord[] = LEGACY_MOONS.filter((m) => m.parentId === spec.id).map((moonSpec) => {
        const moonBuilt = createSolarPlanet({
          id: moonSpec.id,
          preset: moonSpec.preset,
          radius: moonSpec.r,
          seed: moonSpec.seed,
          // Legacy factory default: spec.axialTilt ?? 0.18 (moon specs omit it).
          axialTiltRad: 0.18,
          rotationSpeed: moonSpec.rotationSpeed,
          quality,
          atmosphere: moonSpec.atmo,
        });
        built.group.add(moonBuilt.group);
        built.group.add(this.createOrbitLine(moonSpec.orbit, moonSpec.orbitColor, moonSpec.orbitOpacity));
        computeOrbitalPosition(moonSpec.orbit, 0, this.tmpOrbitPos);
        moonBuilt.group.position.copy(this.tmpOrbitPos);
        addHitSphere(moonBuilt.group, moonSpec.r, quality, {
          name: moonSpec.id === 'moon' ? 'Moon (Luna)' : moonSpec.id.charAt(0).toUpperCase() + moonSpec.id.slice(1),
          type: `Satellite of ${PLANET_INFO[spec.id]?.name ?? spec.id}`,
          description: `Moon orbiting ${PLANET_INFO[spec.id]?.name ?? spec.id} with a ${moonSpec.orbit.period}-day period.`,
          facts: [`Orbital period: ${moonSpec.orbit.period} d · Semi-major axis: ${moonSpec.orbit.a} render units`],
          viewDistance: moonSpec.viewDistance,
        }, track);
        return { spec: moonSpec, built: moonBuilt };
      });

      const trail = new TrailBuffer(quality.scaledCount(420), spec.orbitCol, 0.75);
      trail.setVisible(false);
      this.root.add(trail.line);

      this.planets.push({ spec, orbit, built, moons, trail });
    }
  }

  getReferenceFrame(): ReferenceFrame {
    return this.frameMode;
  }

  setReferenceFrame(mode: ReferenceFrame): void {
    if (mode === this.frameMode) return;
    this.frameMode = mode;
    if (mode === 'galactic') {
      this.returning = false;
      this.sunTrail?.clear();
      this.sunTrail?.setVisible(true);
      for (const planet of this.planets) {
        planet.trail.clear();
        planet.trail.setVisible(true);
      }
    } else {
      this.returning = true;
      this.sunTrail?.setVisible(false);
      for (const planet of this.planets) planet.trail.setVisible(false);
    }
  }

  update(dt: number, elapsed: number, simDays?: number): void {
    if (!this.nav) return;
    const deltaDays = dt * DAYS_PER_SECOND;
    if (simDays !== undefined) this.simDays = simDays;
    else this.simDays += deltaDays;
    const step = dt > 0 ? Math.min(dt, 0.05) : 0;

    // Frame motion: Sun travels in galactic mode, glides home otherwise.
    this.prevSunPos.copy(this.sunGroup.position);
    if (this.frameMode === 'galactic') {
      this.sunGroup.position.addScaledVector(this.galacticDir, GALACTIC_SPEED_UNITS * step);
    } else if (this.returning) {
      const k = 1 - Math.exp(-2.4 * step);
      this.sunGroup.position.lerp(HOME, k);
      if (this.sunGroup.position.length() < 0.08) {
        this.sunGroup.position.copy(HOME);
        this.returning = false;
        this.sunTrail?.clear();
        for (const planet of this.planets) planet.trail.clear();
      }
    }
    this.tmpDelta.copy(this.sunGroup.position).sub(this.prevSunPos);
    if ((this.frameMode === 'galactic' || this.returning) && this.tmpDelta.lengthSq() > 0) {
      this.nav.followByDelta(this.tmpDelta);
    }

    for (const planet of this.planets) {
      computeOrbitalPosition(planet.orbit, this.simDays, this.tmpOrbitPos);
      planet.built.group.position.copy(this.tmpOrbitPos);
      planet.built.updateSpin(deltaDays);

      if (planet.built.atmoMaterial) {
        planet.built.group.getWorldPosition(this.tmpWorld);
        this.sunGroup.getWorldPosition(this.tmpSun);
        const sunDir = planet.built.atmoMaterial.uniforms.uSunDir.value as THREE.Vector3;
        sunDir.copy(this.tmpSun).sub(this.tmpWorld);
        if (sunDir.lengthSq() > 1e-6) sunDir.normalize();
      }

      for (const moon of planet.moons) {
        computeOrbitalPosition(moon.spec.orbit, this.simDays, this.tmpOrbitPos);
        moon.built.group.position.copy(this.tmpOrbitPos);
        moon.built.updateSpin(deltaDays);
      }
    }

    if (this.sunCoreMaterial) this.sunCoreMaterial.uniforms.uTime.value = elapsed;
    if (this.sunCoronaMaterial) this.sunCoronaMaterial.uniforms.uTime.value = elapsed;
    if (this.coronaMesh) this.coronaMesh.quaternion.copy(this.nav.camera.quaternion);

    if (this.frameMode === 'galactic') {
      this.trailTimer += step;
      if (this.trailTimer >= GALACTIC_TRAIL_INTERVAL) {
        this.trailTimer = 0;
        this.sunTrail?.push(this.sunGroup.position);
        for (const planet of this.planets) {
          planet.built.group.getWorldPosition(this.tmpWorld);
          planet.trail.push(this.tmpWorld);
        }
      }
    }

    this.backdrop?.update(elapsed, this.nav.camera.position);
  }

  dispose(): void {
    for (const planet of this.planets) {
      planet.built.dispose();
      for (const moon of planet.moons) moon.built.dispose();
      planet.trail.dispose();
    }
    this.planets = [];
    this.sunTrail?.dispose();
    this.sunTrail = null;
    this.backdrop?.dispose();
    this.backdrop = null;
    this.disposables.disposeAll();
    this.sunCoreMaterial = null;
    this.sunCoronaMaterial = null;
    this.coronaMesh = null;
    this.sunGroup.clear();
    this.root.removeFromParent();
    this.root.clear();
    this.nav = null;
    this.returning = false;
    this.sunGroup.position.copy(HOME);
    this.frameMode = 'heliocentric';
    this.simDays = 0;
  }
}
