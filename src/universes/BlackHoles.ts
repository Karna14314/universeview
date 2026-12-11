import * as THREE from 'three';
import type { FloatingOrigin } from '../core/FloatingOrigin';
import type { Navigation } from '../core/Navigation';
import type { QualityProfile } from '../core/QualityProfile';
import { Disposables } from '../utils/disposables';
import { createRng } from '../utils/noise';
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
import { MILKY_WAY_CORE_CANON } from '../core/CosmicScale';
import type { IUniverse, NavMode, UniverseLayer } from './types';

/**
 * Real compact remnants (legacy exotic-objects §A, lines 26106–26226):
 * Sagittarius A* with S-stars and nuclear cluster (26109–26133), Cygnus X-1
 * binary with accretion stream (26134–26166), Lich pulsar + planets
 * (26168–26186), Crab pulsar nebula (26188–26206), SGR 1806-20 magnetar.
 * Rig parameters, orbits and stream animation follow the legacy specs.
 */
export class BlackHoles implements IUniverse {
  readonly id = 'black-holes';
  readonly name = 'Black Holes & Pulsars (Real)';
  readonly defaultNavMode: NavMode = 'orbit';
  readonly layers: UniverseLayer[] = ['real'];
  readonly defaultCameraDistance = 420;
  readonly root = new THREE.Group();

  get focusAnchor(): THREE.Object3D {
    return this.root;
  }

  private readonly disposables = new Disposables();
  private readonly track: TrackFn = (item) => this.disposables.track(item);
  private readonly rigs: BlackHoleRig[] = [];
  private readonly stars: StarObject[] = [];
  private readonly orbiters: Array<{ obj: THREE.Object3D; orbit: KeplerOrbit; built: BuiltSolarPlanet | null }> = [];
  private readonly pivots: Array<{ pivot: THREE.Object3D; speed: number }> = [];
  private readonly tmp = new THREE.Vector3();
  private camera: THREE.Camera | null = null;
  private simDays = 0;
  private streamPts: THREE.Points | null = null;
  private streamPhase: Float32Array | null = null;
  private streamSpread: Float32Array | null = null;
  private cygStarPos = new THREE.Vector3();
  private cygBHPos = new THREE.Vector3();
  private readonly cygStarOrbit: KeplerOrbit = { a: 30 * (21.2 / 61.2), e: 0.02, i: 0.06, omega: 0, lan: 0, period: 5.6, m0: 0 };
  private readonly cygBHOrbit: KeplerOrbit = { a: 30 * (40.0 / 61.2), e: 0.02, i: 0.06, omega: Math.PI, lan: 0, period: 5.6, m0: 0 };
  private hdeStar: StarObject | null = null;
  private cygRig: BlackHoleRig | null = null;
  private cygGroup: THREE.Group | null = null;

  private floatingOrigin: FloatingOrigin | null = null;

  init(scene: THREE.Scene, quality: QualityProfile, nav: Navigation, floatingOrigin?: FloatingOrigin): void {
    this.camera = nav.camera;
    this.floatingOrigin = floatingOrigin ?? null;
    this.root.name = 'black-holes';
    scene.add(this.root);
    this.root.add(new THREE.AmbientLight(0x182b42, 0.58));
    this.buildSgrA(quality);
    this.buildCygnus(quality);
    this.buildLich(quality);
    this.buildCrab(quality);
    this.buildMagnetar(quality);
  }

  private attach(label: string, cx: number, cy: number, cz: number, maxDist: number): THREE.Group {
    const g = new THREE.Group();
    this.root.add(g);
    this.floatingOrigin?.attachSector(g, cx, cy, cz, { maxRenderDist: maxDist, layer: 'real', label });
    return g;
  }

  private buildSgrA(quality: QualityProfile): void {
    const group = this.attach(
      'Galactic Center (Sagittarius A*)',
      MILKY_WAY_CORE_CANON[0],
      MILKY_WAY_CORE_CANON[1],
      MILKY_WAY_CORE_CANON[2],
      48000,
    );
    const rig = new BlackHoleRig(
      {
        ehRadius: 14, diskInner: 18.5, diskOuter: 58,
        innerCol: [1.0, 0.92, 0.72], midCol: [1.0, 0.56, 0.16], outerCol: [0.72, 0.24, 0.08],
        lensColA: [1.0, 0.55, 0.15], lensColB: [1.0, 0.88, 0.58],
        doppler: 0.38, tiltX: Math.PI * 0.36, tiltY: 0.4,
      },
      quality,
      this.track,
    );
    group.add(rig.group);
    this.rigs.push(rig);
    addHitSphere(rig.group, 14, quality, {
      id: 'sagittarius-a-star',
      name: 'Sagittarius A*', type: 'Supermassive Black Hole (4.3M M☉)',
      category: 'Black holes',
      description: '4.3-million-solar-mass SMBH at the Milky Way center, orbited by relativistic S-stars.',
      facts: ['~27,000 ly · 4.3M M☉ (EHT 2022)', 'S2 and S62 fast-orbiting stars'], viewDistance: 110,
      canonical: [24000, -300, -18000],
    }, this.track);

    const sStars: Array<{ orbit: KeplerOrbit; col: number; r: number }> = [
      { orbit: { a: 48, e: 0.82, i: 0.72, omega: 0.5, lan: 1.1, period: 95, m0: 0.4 }, col: 0xa5e8ff, r: 1.45 },
      { orbit: { a: 36, e: 0.88, i: -0.54, omega: 2.1, lan: 0.2, period: 62, m0: 3.1 }, col: 0xffe4a0, r: 1.1 },
    ];
    for (const s of sStars) {
      group.add(createOrbitLineHelper(s.orbit, s.col, 0.24, this.track));
      const mesh = new THREE.Mesh(
        this.track(new THREE.SphereGeometry(s.r, 16, 12)),
        this.track(new THREE.MeshBasicMaterial({ color: s.col })),
      );
      group.add(mesh);
      this.orbiters.push({ obj: mesh, orbit: s.orbit, built: null });
    }

    const cluster = pointsCloud(quality.scaledCount(900), 362, 0xffffff, 0xd8b98a, 2.2, 26119, this.track, 0.72);
    cluster.scale.setScalar(0.45);
    group.add(cluster);
  }

  private buildCygnus(quality: QualityProfile): void {
    const group = this.attach('Cygnus X-1 X-Ray Binary', 15800, 820, -4500, 24000);
    this.cygGroup = group;
    group.add(createOrbitLineHelper(this.cygStarOrbit, 0x60a5fa, 0.22, this.track));
    group.add(createOrbitLineHelper(this.cygBHOrbit, 0xa78bfa, 0.22, this.track));

    this.hdeStar = createStarObject(
      { radius: 9.8, colorCore: 0xe6f8ff, colorEdge: 0x3b82f6, colorCorona: 0x60a5fa, lightIntensity: 3.6, lightDistance: 200 },
      quality,
      this.track,
    );
    group.add(this.hdeStar.group);
    this.stars.push(this.hdeStar);
    addHitSphere(this.hdeStar.group, 9.8, quality, {
      name: 'HDE 226868', type: 'O9.7Iab Blue Supergiant',
      description: 'Blue supergiant feeding plasma across a Roche-lobe stream into Cygnus X-1.',
      facts: ['~40 M☉ companion · 5.6 d binary'], viewDistance: 58,
    }, this.track);

    this.cygRig = new BlackHoleRig(
      {
        ehRadius: 2.6, diskInner: 3.5, diskOuter: 12.5,
        innerCol: [0.92, 0.98, 1.0], midCol: [0.38, 0.85, 1.0], outerCol: [0.58, 0.36, 1.0],
        lensColA: [0.35, 0.85, 1.0], lensColB: [0.75, 0.52, 1.0],
        doppler: 0.32, tiltX: Math.PI * 0.47, tiltY: 0.1,
      },
      quality,
      this.track,
    );
    const jetGeo = this.track(new THREE.ConeGeometry(1.4, 24, 16, 1, true));
    jetGeo.translate(0, 12, 0);
    const jetMat = this.track(
      new THREE.MeshBasicMaterial({ color: 0x7ef9ff, transparent: true, opacity: 0.28, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    const jetN = new THREE.Mesh(jetGeo, jetMat);
    const jetS = new THREE.Mesh(jetGeo, jetMat);
    jetS.rotation.x = Math.PI;
    jetN.raycast = () => {};
    jetS.raycast = () => {};
    this.cygRig.group.add(jetN, jetS);
    group.add(this.cygRig.group);
    this.rigs.push(this.cygRig);
    addHitSphere(this.cygRig.group, 8, quality, {
      name: 'Cygnus X-1', type: 'Stellar-Mass Black Hole Binary (21.2 M☉)',
      description: 'Famous galactic X-ray binary pulling plasma wind into a hot accretion disk.',
      facts: ['~7,200 ly · 21.2 M☉ BH + 40 M☉ companion · 5.6 d'], viewDistance: 58,
    }, this.track);

    // Accretion stream particles arcing from star to black hole (26148–26166).
    const streamCount = quality.scaledCount(220);
    const streamPos = new Float32Array(streamCount * 3);
    const streamCol = new Float32Array(streamCount * 3);
    this.streamPhase = new Float32Array(streamCount);
    this.streamSpread = new Float32Array(streamCount * 2);
    const rng = createRng(26148);
    for (let i = 0; i < streamCount; i++) {
      this.streamPhase[i] = rng();
      this.streamSpread[i * 2] = (rng() - 0.5) * 1.8;
      this.streamSpread[i * 2 + 1] = (rng() - 0.5) * 1.4;
    }
    const streamGeo = this.track(new THREE.BufferGeometry());
    streamGeo.setAttribute('position', new THREE.BufferAttribute(streamPos, 3));
    streamGeo.setAttribute('color', new THREE.BufferAttribute(streamCol, 3));
    this.streamPts = new THREE.Points(
      streamGeo,
      this.track(
        new THREE.PointsMaterial({
          size: 1.15,
          vertexColors: true,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      ),
    );
    this.streamPts.raycast = () => {};
    group.add(this.streamPts);
  }

  private buildLich(quality: QualityProfile): void {
    const group = this.attach('PSR B1257+12 (Lich Pulsar)', 13200, 1450, 3200, 22000);
    const core = new THREE.Mesh(
      this.track(new THREE.SphereGeometry(2.2, 24, 18)),
      this.track(new THREE.MeshBasicMaterial({ color: 0xe6ffff })),
    );
    group.add(core);
    const light = new THREE.PointLight(0x7dd3fc, 3.2, 180);
    group.add(light);
    const pivot = new THREE.Group();
    pivot.rotation.z = 0.52;
    group.add(pivot);
    const beamGeo = this.track(new THREE.ConeGeometry(7, 72, 20, 1, true));
    beamGeo.translate(0, 36, 0);
    const beamMat = this.track(
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.36, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    const bN = new THREE.Mesh(beamGeo, beamMat);
    const bS = new THREE.Mesh(beamGeo, beamMat);
    bS.rotation.x = Math.PI;
    bN.raycast = () => {};
    bS.raycast = () => {};
    pivot.add(bN, bS);
    this.pivots.push({ pivot, speed: 9.0 });
    addHitSphere(group, 4, quality, {
      name: 'PSR B1257+12 (Lich)', type: 'Millisecond Pulsar + Planetary System',
      description: '6.22-ms millisecond pulsar hosting the first confirmed exoplanets ever discovered.',
      facts: ['~2,300 ly · 1992 pulsar-timing discovery', 'Planets Draugr, Poltergeist, Phobetor'], viewDistance: 64,
    }, this.track);

    const planets: Array<{ id: string; name: string; preset: string; au: number; period: number; a: number; r: number; col: number }> = [
      { id: 'draugr', name: 'Draugr', preset: 'enceladus', au: 0.19, period: 25.26, a: 13.5, r: 0.65, col: 0x67e8f9 },
      { id: 'poltergeist', name: 'Poltergeist', preset: 'neptune', au: 0.36, period: 66.54, a: 22.0, r: 1.45, col: 0x38bdf8 },
      { id: 'phobetor', name: 'Phobetor', preset: 'neptune', au: 0.46, period: 98.2, a: 30.5, r: 1.4, col: 0xa78bfa },
    ];
    for (const pp of planets) {
      const orbit: KeplerOrbit = { a: pp.a, e: 0.02, i: 0.04, omega: 0.3, lan: 0.2, period: pp.period, m0: pp.a * 0.25 };
      const built = createSolarPlanet({
        id: pp.id,
        preset: pp.preset,
        radius: pp.r,
        seed: Math.round(pp.au * 10000),
        axialTiltRad: 0.18,
        rotationSpeed: 0.3,
        quality,
        atmosphere: { color: 0x67e8f9, intensity: 0.9 },
      });
      group.add(built.group);
      group.add(createOrbitLineHelper(orbit, pp.col, 0.28, this.track));
      this.orbiters.push({ obj: built.group, orbit, built });
      addHitSphere(built.group, pp.r, quality, {
        name: pp.name, type: 'Pulsar Planet',
        description: 'Confirmed exoplanet orbiting a millisecond pulsar under intense radiation.',
        facts: [`${pp.au} AU · ${pp.period} d`], viewDistance: 14,
      }, this.track);
    }
  }

  private buildCrab(quality: QualityProfile): void {
    const group = this.attach('Crab Nebula & Pulsar', 14500, 1200, 6800, 24000);
    const core = new THREE.Mesh(
      this.track(new THREE.SphereGeometry(2.8, 24, 18)),
      this.track(new THREE.MeshBasicMaterial({ color: 0xf0ffff })),
    );
    group.add(core);
    const pivot = new THREE.Group();
    pivot.rotation.z = 0.48;
    group.add(pivot);
    const beamGeo = this.track(new THREE.ConeGeometry(10, 95, 20, 1, true));
    beamGeo.translate(0, 47.5, 0);
    const beamMat = this.track(
      new THREE.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.36, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    const bN = new THREE.Mesh(beamGeo, beamMat);
    const bS = new THREE.Mesh(beamGeo, beamMat);
    bS.rotation.x = Math.PI;
    bN.raycast = () => {};
    bS.raycast = () => {};
    pivot.add(bN, bS);
    this.pivots.push({ pivot, speed: 7.5 });
    const nebula = pointsCloud(quality.scaledCount(1800), 62, 0x38bdf8, 0xf472b6, 2.3, 26196, this.track, 0.78);
    group.add(nebula);
    addHitSphere(group, 6, quality, {
      name: 'Crab Pulsar (M1)', type: 'Supernova Remnant Pulsar (33 ms)',
      description: '33-ms pulsar energizing the filamentary 1054 AD Crab Nebula.',
      facts: ['~6,500 ly · 33 ms spin'], viewDistance: 84,
    }, this.track);
  }

  private buildMagnetar(quality: QualityProfile): void {
    const group = this.attach('SGR 1806-20 Magnetar', 28500, -520, -21400, 24000);
    const core = new THREE.Mesh(
      this.track(new THREE.SphereGeometry(3, 24, 18)),
      this.track(new THREE.MeshBasicMaterial({ color: 0xffe4a0 })),
    );
    group.add(core);
    const light = new THREE.PointLight(0xffc46b, 3, 200);
    group.add(light);
    const pivot = new THREE.Group();
    group.add(pivot);
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(
        this.track(new THREE.TorusGeometry(10 + i * 5, 0.22, 8, 64)),
        this.track(
          new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }),
        ),
      );
      ring.rotation.set(i * 0.9, i * 0.6, i * 0.4);
      ring.raycast = () => {};
      pivot.add(ring);
    }
    this.pivots.push({ pivot, speed: 1.2 });
    addHitSphere(group, 6, quality, {
      name: 'SGR 1806-20', type: 'Magnetar',
      description: 'Active magnetar with the strongest known magnetic field.',
      facts: ['~15,000 ly · Soft gamma repeater'], viewDistance: 70,
    }, this.track);
  }

  update(dt: number, elapsed: number): void {
    this.simDays += dt;
    if (this.camera) {
      for (const rig of this.rigs) rig.update(dt, this.camera);
      for (const star of this.stars) updateStarObject(star, elapsed, this.camera);
    }
    for (const pivot of this.pivots) pivot.pivot.rotation.y += dt * pivot.speed;

    for (const orbiter of this.orbiters) {
      computeOrbitalPosition(orbiter.orbit, this.simDays, this.tmp);
      orbiter.obj.position.copy(this.tmp);
      orbiter.built?.updateSpin(dt);
    }

    // Cygnus binary + accretion stream.
    if (this.hdeStar && this.cygRig && this.cygGroup) {
      computeOrbitalPosition(this.cygStarOrbit, this.simDays, this.cygStarPos);
      computeOrbitalPosition(this.cygBHOrbit, this.simDays, this.cygBHPos);
      this.hdeStar.group.position.copy(this.cygStarPos);
      this.cygRig.group.position.copy(this.cygBHPos);
      if (this.streamPts && this.streamPhase && this.streamSpread && dt > 0) {
        const geo = this.streamPts.geometry;
        const pa = geo.attributes.position as THREE.BufferAttribute;
        const ca = geo.attributes.color as THREE.BufferAttribute;
        const perp = new THREE.Vector3().subVectors(this.cygBHPos, this.cygStarPos).normalize();
        const perpX = -perp.z;
        const perpZ = perp.x;
        const count = this.streamPhase.length;
        for (let i = 0; i < count; i++) {
          this.streamPhase[i] = (this.streamPhase[i] + dt * 0.35) % 1.0;
          const t = this.streamPhase[i];
          const arc = Math.sin(t * Math.PI) * 5.2;
          pa.setXYZ(
            i,
            THREE.MathUtils.lerp(this.cygStarPos.x, this.cygBHPos.x, t) + perpX * (arc + this.streamSpread[i * 2] * (1 - t * 0.6)),
            THREE.MathUtils.lerp(this.cygStarPos.y, this.cygBHPos.y, t) + this.streamSpread[i * 2 + 1] * (1 - t * 0.5),
            THREE.MathUtils.lerp(this.cygStarPos.z, this.cygBHPos.z, t) + perpZ * (arc + this.streamSpread[i * 2] * (1 - t * 0.6)),
          );
          ca.setXYZ(i, 0.35 + t * 0.65, 0.72 + t * 0.25, 1.0);
        }
        pa.needsUpdate = true;
        ca.needsUpdate = true;
      }
    }
  }

  dispose(): void {
    for (const orbiter of this.orbiters) orbiter.built?.dispose();
    this.orbiters.length = 0;
    this.rigs.length = 0;
    this.stars.length = 0;
    this.pivots.length = 0;
    this.disposables.disposeAll();
    this.root.removeFromParent();
    this.root.clear();
    this.camera = null;
    this.streamPts = null;
    this.hdeStar = null;
    this.cygRig = null;
    this.cygGroup = null;
    this.simDays = 0;
  }
}
