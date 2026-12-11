import * as THREE from 'three';
import type { FloatingOrigin } from '../core/FloatingOrigin';
import type { Navigation } from '../core/Navigation';
import type { QualityProfile } from '../core/QualityProfile';
import { Disposables } from '../utils/disposables';
import { createRng } from '../utils/noise';
import { computeOrbitalPosition, solarAUtoRender } from '../utils/orbitalMechanics';
import type { KeplerOrbit } from '../utils/orbitalMechanics';
import { createSolarPlanet } from './solarPlanetFactory';
import type { BuiltSolarPlanet } from './solarPlanetFactory';
import {
  addHitSphere,
  createOrbitLineHelper,
  createStarObject,
  keplerFromAU,
  updateStarObject,
} from '../utils/realmHelpers';
import type { StarObject, TrackFn } from '../utils/realmHelpers';
import type { IUniverse, NavMode, UniverseLayer } from './types';

/**
 * Minor bodies (legacy `installMinorBodies`, lines 25784–25991): main
 * asteroid belt (buildAsteroidBelt 25812–25832, updateAsteroidBelt
 * 25833–25844), Jupiter Trojans (updateTrojans 25897–25906), and a comet on
 * an eccentric orbit, anchored by Mars/Jupiter analogues in the solar
 * sector layout. Rock counts scale by `QualityProfile.particleMultiplier`.
 */
export class MinorBodies implements IUniverse {
  readonly id = 'minor-bodies';
  readonly name = 'Asteroid Belt & Trojans';
  readonly defaultNavMode: NavMode = 'orbit';
  readonly layers: UniverseLayer[] = ['real'];
  readonly defaultCameraDistance = 240;
  readonly root = new THREE.Group();

  get focusAnchor(): THREE.Object3D {
    return this.root;
  }

  private readonly disposables = new Disposables();
  private readonly track: TrackFn = (item) => this.disposables.track(item);
  private star: StarObject | null = null;
  private camera: THREE.Camera | null = null;
  private belt: THREE.InstancedMesh | null = null;
  private beltData: Array<{ a: number; angle: number; y: number; scale: number; spin: number; phase: number }> = [];
  private trojans: THREE.InstancedMesh | null = null;
  private trojanData: Array<{ cluster: number; dAngle: number; radius: number; y: number; scale: number }> = [];
  private jupiter: BuiltSolarPlanet | null = null;
  private mars: BuiltSolarPlanet | null = null;
  private jupiterOrbit: KeplerOrbit | null = null;
  private marsOrbit: KeplerOrbit | null = null;
  private cometGroup: THREE.Group | null = null;
  private cometTail: THREE.Mesh | null = null;
  private cometOrbit: KeplerOrbit = { a: 130, e: 0.82, i: 0.42, omega: 0.8, lan: 0.4, period: 27000, m0: 2.0 };
  private readonly tmp = new THREE.Vector3();
  private readonly tmpPrev = new THREE.Vector3();
  private readonly m4 = new THREE.Matrix4();
  private readonly quat = new THREE.Quaternion();
  private readonly euler = new THREE.Euler();
  private simDays = 0;

  init(scene: THREE.Scene, quality: QualityProfile, nav: Navigation, floatingOrigin?: FloatingOrigin): void {
    this.camera = nav.camera;
    this.root.name = 'minor-bodies';
    this.root.userData.sectorLabel = 'Solar System (Asteroid Belt & Trojans)';
    scene.add(this.root);
    floatingOrigin?.attachSector(this.root, 4200, 120, 2600, {
      maxRenderDist: 32000,
      layer: 'real',
      label: 'Solar System (Asteroid Belt & Trojans)',
    });
    this.root.add(new THREE.AmbientLight(0x182b42, 0.58));

    this.star = createStarObject(
      { radius: 5, colorCore: 0xfff8df, colorEdge: 0xff8c28, colorCorona: 0xffc864, lightIntensity: 4.5, lightDistance: 650 },
      quality,
      this.track,
    );
    this.root.add(this.star.group);
    addHitSphere(
      this.star.group,
      5,
      quality,
      {
        name: 'Solar Anchor Star',
        type: 'G2V Yellow Main-Sequence Star',
        description: 'Anchor star for the asteroid belt and Trojan swarms (solar sector layout).',
        facts: ['Belt spans 2.2–3.2 AU in the legacy catalog'],
        viewDistance: 60,
      },
      this.track,
    );

    // Mars analogue (inner belt reference).
    this.marsOrbit = keplerFromAU(1.524, 0.094, 1.85, 687, 4.5);
    this.mars = createSolarPlanet({
      id: 'mars-anchor', preset: 'mars', radius: 1.05, seed: 1541, axialTiltRad: 0.44, rotationSpeed: 0.4, quality,
    });
    this.root.add(this.mars.group);
    this.root.add(createOrbitLineHelper(this.marsOrbit, 0xe87948, 0.22, this.track));

    // Jupiter analogue with Trojans at L4/L5.
    this.jupiterOrbit = keplerFromAU(5.2, 0.049, 1.31, 4331, 0.8);
    this.jupiter = createSolarPlanet({
      id: 'jupiter-anchor', preset: 'jupiter', radius: 5.2, seed: 5217, axialTiltRad: 0.055, rotationSpeed: 0.85, quality,
      atmosphere: { color: 0xe8c48e, intensity: 0.72 },
    });
    this.root.add(this.jupiter.group);
    this.root.add(createOrbitLineHelper(this.jupiterOrbit, 0xe8b95a, 0.22, this.track));
    addHitSphere(
      this.jupiter.group,
      5.2,
      quality,
      {
        name: 'Jupiter (Trojan Anchor)',
        type: 'Gas Giant',
        description: 'Jupiter analogue whose L4/L5 points shepherd the Trojan swarms.',
        facts: ['5.20 AU · 4331 d period (legacy spec)'],
        viewDistance: 30,
      },
      this.track,
    );

    this.buildBelt(quality);
    this.buildTrojans(quality);
    this.buildComet(quality);
  }

  private rockGeometry(seed: number): THREE.BufferGeometry {
    const rng = createRng(seed);
    const geo = new THREE.IcosahedronGeometry(1, 0);
    const pos = geo.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const s = 0.75 + rng() * 0.5;
      pos.setXYZ(i, v.x * s, v.y * (0.7 + rng() * 0.5), v.z * s);
    }
    geo.computeVertexNormals();
    return this.track(geo);
  }

  private buildBelt(quality: QualityProfile): void {
    const count = quality.scaledCount(1400);
    const innerA = solarAUtoRender(2.2);
    const outerA = solarAUtoRender(3.2);
    const rng = createRng(25812);
    this.beltData = [];
    for (let i = 0; i < count; i++) {
      const a = innerA + rng() * (outerA - innerA);
      const au = Math.pow(Math.max(0.05, (a - 10) / 26), 1 / 0.62);
      this.beltData.push({
        a,
        angle: rng() * Math.PI * 2,
        y: (rng() - 0.5) * 4.5,
        scale: 0.14 + Math.pow(rng(), 2) * 0.55,
        spin: rng() * Math.PI * 2,
        phase: rng() * Math.PI * 2,
      });
      void au;
    }
    this.belt = new THREE.InstancedMesh(
      this.rockGeometry(25812),
      this.track(new THREE.MeshStandardMaterial({ color: 0x8a7a68, roughness: 0.95, metalness: 0.02 })),
      count,
    );
    this.belt.raycast = () => {};
    this.root.add(this.belt);
  }

  private buildTrojans(quality: QualityProfile): void {
    const countPer = quality.scaledCount(260);
    const rng = createRng(25897);
    this.trojanData = [];
    for (let c = 0; c < 2; c++) {
      for (let i = 0; i < countPer; i++) {
        this.trojanData.push({
          cluster: c,
          dAngle: (rng() - 0.5) * 0.42,
          radius: 78 + rng() * 8,
          y: (rng() - 0.5) * 6,
          scale: 0.14 + Math.pow(rng(), 2) * 0.5,
        });
      }
    }
    this.trojans = new THREE.InstancedMesh(
      this.rockGeometry(25897),
      this.track(new THREE.MeshStandardMaterial({ color: 0x9a8a76, roughness: 0.95, metalness: 0.02 })),
      this.trojanData.length,
    );
    this.trojans.raycast = () => {};
    this.root.add(this.trojans);
  }

  private buildComet(quality: QualityProfile): void {
    const headGroup = new THREE.Group();
    headGroup.name = 'comet';
    const headMesh = new THREE.Mesh(
      this.track(new THREE.SphereGeometry(0.7, 16, 12)),
      this.track(new THREE.MeshBasicMaterial({ color: 0xd8fbff })),
    );
    headGroup.add(headMesh);
    const tailGeo = this.track(new THREE.ConeGeometry(2.2, 34, 16, 1, true));
    tailGeo.translate(0, -17, 0);
    this.cometTail = new THREE.Mesh(
      tailGeo,
      this.track(
        new THREE.MeshBasicMaterial({
          color: 0x7dd3fc,
          transparent: true,
          opacity: 0.3,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      ),
    );
    this.cometTail.raycast = () => {};
    headGroup.add(this.cometTail);
    this.cometGroup = headGroup;
    this.root.add(headGroup);
    this.root.add(createOrbitLineHelper(this.cometOrbit, 0x7dd3fc, 0.3, this.track));
    addHitSphere(
      headGroup,
      0.7,
      quality,
      {
        name: 'Comet (Eccentric Orbit)',
        type: 'Periodic Comet',
        description: 'Comet on a highly eccentric orbit brightening toward perihelion.',
        facts: [`Eccentricity ${this.cometOrbit.e} · Period ${this.cometOrbit.period} d`],
        viewDistance: 18,
      },
      this.track,
    );
    computeOrbitalPosition(this.cometOrbit, 0, this.tmp);
    headGroup.position.copy(this.tmp);
    this.tmpPrev.copy(this.tmp);
  }

  private meanMotion(aRender: number): number {
    const au = Math.pow(Math.max(0.05, (aRender - 10) / 26), 1 / 0.62);
    const periodDays = 365.25 * Math.pow(au, 1.5);
    return (Math.PI * 2) / periodDays;
  }

  update(dt: number, elapsed: number): void {
    this.simDays += dt;
    if (this.star && this.camera) updateStarObject(this.star, elapsed, this.camera);

    if (this.mars && this.marsOrbit) {
      computeOrbitalPosition(this.marsOrbit, this.simDays, this.tmp);
      this.mars.group.position.copy(this.tmp);
      this.mars.updateSpin(dt);
    }

    let jupiterAngle = 0;
    if (this.jupiter && this.jupiterOrbit) {
      computeOrbitalPosition(this.jupiterOrbit, this.simDays, this.tmp);
      this.jupiter.group.position.copy(this.tmp);
      this.jupiter.updateSpin(dt);
      jupiterAngle = Math.atan2(this.tmp.z, this.tmp.x);
    }

    if (this.belt && dt > 0) {
      for (let i = 0; i < this.beltData.length; i++) {
        const rock = this.beltData[i];
        rock.angle += this.meanMotion(rock.a) * dt;
        rock.spin += dt * 0.3;
        this.euler.set(rock.phase, rock.spin, rock.phase * 1.7);
        this.quat.setFromEuler(this.euler);
        this.m4.compose(
          new THREE.Vector3(Math.cos(rock.angle) * rock.a, rock.y, Math.sin(rock.angle) * rock.a),
          this.quat,
          new THREE.Vector3(rock.scale, rock.scale, rock.scale),
        );
        this.belt.setMatrixAt(i, this.m4);
      }
      this.belt.instanceMatrix.needsUpdate = true;
    }

    if (this.trojans && dt > 0) {
      const follow = dt > 0;
      if (follow) {
        for (let i = 0; i < this.trojanData.length; i++) {
          const rock = this.trojanData[i];
          const centre = jupiterAngle + (rock.cluster === 0 ? Math.PI / 3 : -Math.PI / 3);
          const ang = centre + rock.dAngle;
          this.m4.compose(
            new THREE.Vector3(Math.cos(ang) * rock.radius, rock.y, Math.sin(ang) * rock.radius),
            this.quat.identity(),
            new THREE.Vector3(rock.scale, rock.scale, rock.scale),
          );
          this.trojans.setMatrixAt(i, this.m4);
        }
        this.trojans.instanceMatrix.needsUpdate = true;
      }
    }

    if (this.cometGroup) {
      computeOrbitalPosition(this.cometOrbit, this.simDays, this.tmp);
      this.cometGroup.position.copy(this.tmp);
      const vel = this.tmp.clone().sub(this.tmpPrev);
      if (vel.lengthSq() > 1e-9 && this.cometTail) {
        vel.normalize();
        this.cometTail.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), vel.negate());
      }
      this.tmpPrev.copy(this.tmp);
    }
  }

  dispose(): void {
    this.jupiter?.dispose();
    this.mars?.dispose();
    this.jupiter = null;
    this.mars = null;
    this.star = null;
    this.beltData = [];
    this.trojanData = [];
    this.belt = null;
    this.trojans = null;
    this.cometGroup = null;
    this.cometTail = null;
    this.disposables.disposeAll();
    this.root.removeFromParent();
    this.root.clear();
    this.camera = null;
    this.simDays = 0;
  }
}
