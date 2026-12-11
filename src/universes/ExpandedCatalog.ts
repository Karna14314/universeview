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
  glowSprite,
  keplerFromAU,
  pointsCloud,
  updateStarObject,
} from '../utils/realmHelpers';
import type { StarObject, TrackFn } from '../utils/realmHelpers';
import { generateRingTexture } from '../utils/cloudRingTextures';
import {
  ALCUBIERRE_FRAGMENT_SHADER,
  ALCUBIERRE_VERTEX_SHADER,
} from '../shaders/expanded/alcubierre';
import {
  TZYTKOW_FRAGMENT_SHADER,
  TZYTKOW_VERTEX_SHADER,
} from '../shaders/expanded/thorneZytkow';
import {
  FRESNEL_SHELL_FRAGMENT_SHADER,
  FRESNEL_SHELL_VERTEX_SHADER,
} from '../shaders/multiverse/fresnelShell';
import type { IUniverse, NavMode, UniverseLayer } from './types';

/** Expanded catalog (28071–28302): Voyagers, Haumea, WASP-121, PDS 70,
 * Carina, Great Attractor, Alcubierre (28188), Cosmic String, Thorne–Żytkow
 * (28212), Kugelblitz, Matrioshka, PBH, Strange Quark, Gravastar. */
export class ExpandedCatalog implements IUniverse {
  readonly id = 'expanded-catalog';
  readonly name = 'Expanded Catalog';
  readonly defaultNavMode: NavMode = 'orbit';
  readonly layers: UniverseLayer[] = ['real', 'theoretical'];
  readonly defaultCameraDistance = 420;
  readonly root = new THREE.Group();

  get focusAnchor(): THREE.Object3D {
    return this.root;
  }

  private readonly disposables = new Disposables();
  private readonly track: TrackFn = (item) => this.disposables.track(item);
  private readonly rigs: BlackHoleRig[] = [];
  private readonly stars: StarObject[] = [];
  private readonly shaderMats: THREE.ShaderMaterial[] = [];
  private readonly orbiters: Array<{ obj: THREE.Object3D; orbit: KeplerOrbit; built: BuiltSolarPlanet }> = [];
  private readonly spinners: THREE.Object3D[] = [];
  private readonly tmp = new THREE.Vector3();
  private camera: THREE.Camera | null = null;
  private simDays = 0;

  private floatingOrigin: FloatingOrigin | null = null;

  init(scene: THREE.Scene, quality: QualityProfile, nav: Navigation, floatingOrigin?: FloatingOrigin): void {
    this.camera = nav.camera;
    this.floatingOrigin = floatingOrigin ?? null;
    this.root.name = 'expanded-catalog';
    scene.add(this.root);
    this.root.add(new THREE.AmbientLight(0x182b42, 0.58));
    this.buildVoyagers(quality);
    this.buildHaumea(quality);
    this.buildWasp121(quality);
    this.buildPds70(quality);
    this.buildCarina(quality);
    this.buildGreatAttractor(quality);
    this.buildAlcubierre(quality);
    this.buildCosmicString(quality);
    this.buildThorneZytkow(quality);
    this.buildKugelblitz(quality);
    this.buildMatrioshka(quality);
    this.buildPrimordial(quality);
    this.buildQuarkStar(quality);
    this.buildGravastar(quality);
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

  private sector(x: number, y: number, z: number, layer: UniverseLayer = 'real', maxDist = 32000, label = ''): THREE.Group {
    const g = new THREE.Group();
    g.userData.layerGroup = layer;
    if (label) g.userData.sectorLabel = label;
    this.root.add(g);
    if (this.floatingOrigin) this.floatingOrigin.attachSector(g, x, y, z, { maxRenderDist: maxDist, layer, label });
    else g.position.set(x, y, z);
    return g;
  }

  private voyager(scale = 1): THREE.Group {
    const group = new THREE.Group();
    const metal = (color: number) => this.track(new THREE.MeshStandardMaterial({ color, metalness: 0.7, roughness: 0.4 }));
    const bus = new THREE.Mesh(this.track(new THREE.CylinderGeometry(1.1 * scale, 1.1 * scale, 1.6 * scale, 12)), metal(0xc9a24d));
    group.add(bus);
    const dish = new THREE.Mesh(this.track(new THREE.ConeGeometry(1.9 * scale, 1 * scale, 24, 1, true)), metal(0xe8e2d0));
    dish.position.y = 1.4 * scale;
    dish.rotation.x = Math.PI;
    group.add(dish);
    const boom = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.09 * scale, 0.09 * scale, 7 * scale, 6)), metal(0x9a938a));
    boom.rotation.z = Math.PI / 2;
    boom.position.x = 4.4 * scale;
    group.add(boom);
    const rtg = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.5 * scale, 0.5 * scale, 2.4 * scale, 10)), metal(0x6b5a44));
    rtg.rotation.z = Math.PI / 2;
    rtg.position.x = -2.4 * scale;
    group.add(rtg);
    return group;
  }

  private buildVoyagers(quality: QualityProfile): void {
    const group = this.sector(4200, 120, 2600, 'real', 38000, 'Solar System Missions & TNOs');
    const v1 = this.voyager(1.1);
    v1.position.set(-390, 85, -180);
    v1.rotation.set(0.4, 0.8, 0.2);
    group.add(v1);
    const v2 = this.voyager(1.1);
    v2.position.set(340, -110, 220);
    v2.rotation.set(-0.3, -1.2, 0.5);
    group.add(v2);
    this.hit(v1, 6, quality, 'Voyager 1', 'Interstellar Space Probe', 'Farthest human-made object, beyond the heliopause.', ['~15 billion miles · Interstellar space'], 60);
    this.hit(v2, 6, quality, 'Voyager 2', 'Interstellar Space Probe', 'Only probe to visit all four giant planets.', ['Interstellar space · 1977 launch'], 60);
  }

  private buildHaumea(quality: QualityProfile): void {
    const group = this.sector(4200, 120, 2600, 'real', 38000, 'Solar System Missions & TNOs');
    const haumea = createSolarPlanet({
      id: 'haumea', preset: 'enceladus', radius: 0.72, seed: 136108, axialTiltRad: 0.35, rotationSpeed: 2.2, quality,
      atmosphere: false,
      rings: { inner: 1.2, outer: 1.7, color: 0xdbeafe, opacity: 0.45 },
    });
    haumea.surfaceMesh.scale.set(1.6, 0.78, 0.92);
    group.add(haumea.group);
    const rHaumea = 10.0 + 26.0 * Math.pow(43.13, 0.62);
    this.orbiters.push({ obj: haumea.group, orbit: { a: rHaumea, e: 0.19, i: 0.49, omega: 0.4, lan: 1.2, period: 103774, m0: 1.4 }, built: haumea });
    this.hit(haumea.group, 1.5, quality, 'Haumea', 'Kuiper Belt Dwarf Planet', 'Fast-spinning egg-shaped dwarf planet with its own ring.', ['43.1 AU · 4 h rotation · Ring detected'], 8);
  }

  private buildWasp121(quality: QualityProfile): void {
    const group = this.sector(9800, -1150, 7900, 'real', 28000, 'WASP-121 System');
    const star = createStarObject({ radius: 5, colorCore: 0xfff0d8, colorEdge: 0xf4a842, colorCorona: 0xffc46b, lightIntensity: 3.6, lightDistance: 240 }, quality, this.track);
    group.add(star.group);
    this.stars.push(star);
    const orbit = keplerFromAU(0.0254, 0, 0.5, 1.27, 1.0);
    const planet = createSolarPlanet({
      id: 'wasp-121b', preset: 'jupiter', radius: 2.4, seed: 121, axialTiltRad: 0.18, rotationSpeed: 0.6, quality,
      atmosphere: { color: 0xff9a4c, intensity: 1.1 },
    });
    group.add(planet.group);
    group.add(createOrbitLineHelper(orbit, 0xf59e0b, 0.3, this.track));
    this.orbiters.push({ obj: planet.group, orbit, built: planet });
    this.hit(planet.group, 2.4, quality, 'WASP-121 b', 'Ultra-Hot Jupiter', 'Football-shaped hot Jupiter being torn apart by its star.', ['880 ly · 1.27 d period'], 40);
    this.hit(star.group, 5, quality, 'WASP-121', 'F6V Star', 'Host of the ultra-hot Jupiter WASP-121 b.', ['~880 ly'], 70);
  }

  private buildPds70(quality: QualityProfile): void {
    const group = this.sector(10800, 1280, -6400, 'real', 28000, 'PDS 70 Protoplanetary System');
    const star = createStarObject(
      { radius: 4.4, colorCore: 0xffe8c2, colorEdge: 0xe69c5c, colorCorona: 0xffb85c, lightIntensity: 3.0, lightDistance: 240 },
      quality,
      this.track,
    );
    group.add(star.group);
    this.stars.push(star);
    const ringTex = this.track(generateRingTexture(28152, 0xd8c49a, false, quality.scaledDimension(512)));
    const diskGeo = this.track(new THREE.RingGeometry(14, 58, 128, 1));
    const posAttr = diskGeo.attributes.position;
    const uvAttr = diskGeo.attributes.uv;
    const v3 = new THREE.Vector3();
    for (let i = 0; i < posAttr.count; i++) {
      v3.fromBufferAttribute(posAttr, i);
      uvAttr.setXY(i, (v3.length() - 14) / 44, 0.5);
    }
    const disk = new THREE.Mesh(
      diskGeo,
      this.track(new THREE.MeshStandardMaterial({ map: ringTex, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false, roughness: 0.8 })),
    );
    disk.rotation.x = -Math.PI / 2 + 0.28;
    group.add(disk);
    this.spinners.push(disk);
    const planetDefs: Array<{ name: string; a: number; period: number; r: number; preset: string }> = [
      { name: 'PDS 70 b', a: 22, period: 3285, r: 1.5, preset: 'jupiter' },
      { name: 'PDS 70 c', a: 34, period: 6320, r: 1.3, preset: 'saturn' },
    ];
    for (const pd of planetDefs) {
      const orbit: KeplerOrbit = { a: pd.a, e: 0.01, i: 0.05, omega: 0.3, lan: 0.2, period: pd.period, m0: pd.a };
      const built = createSolarPlanet({
        id: pd.name, preset: pd.preset, radius: pd.r, seed: Math.round(pd.a * 10), axialTiltRad: 0.2, rotationSpeed: 0.4, quality,
      });
      group.add(built.group);
      this.orbiters.push({ obj: built.group, orbit, built });
      this.hit(built.group, pd.r, quality, pd.name, 'Protoplanet', 'Forming giant planet still accreting inside the disk gap.', [`${pd.a} render units · ${pd.period} d`], 50);
    }
    this.hit(star.group, 5, quality, 'PDS 70', 'T Tauri Star', 'Young star with two confirmed forming protoplanets.', ['~370 ly'], 80);
  }

  private buildCarina(quality: QualityProfile): void {
    const group = this.sector(21500, -1800, 14200, 'real', 56000, 'Carina Nebula (NGC 3372)');
    const neb = pointsCloud(quality.scaledCount(2200), 62, 0xff9a5c, 0x2dd4bf, 0.9, 28160, this.track, 0.6);
    group.add(neb);
    this.spinners.push(neb);
    const glow = glowSprite(0xff8a65, 90, 0.22, this.track);
    group.add(glow);
    this.hit(group, 36, quality, 'Carina Nebula (NGC 3372)', 'Emission Nebula', 'One of the largest diffuse nebulae in the Milky Way.', ['~8,500 ly away'], 170);
  }

  private buildGreatAttractor(quality: QualityProfile): void {
    const group = this.sector(46000, 14500, -64000, 'real', 120000, 'The Great Attractor (Norma Basin)');
    const cluster = pointsCloud(quality.scaledCount(2400), 80, 0xffe4a8, 0xe8b95a, 1.2, 28173, this.track, 0.75);
    group.add(cluster);
    this.spinners.push(cluster);
    this.hit(group, 48, quality, 'The Great Attractor', 'Galactic Supercluster Anomaly', 'Mass concentration pulling the Local Group at 600 km/s.', ['Norma Basin · ~250 Mly'], 210);
  }

  private buildAlcubierre(quality: QualityProfile): void {
    const group = this.sector(-36500, 5200, 29000, 'theoretical', 28000, 'Alcubierre Warp Bubble');
    const mat = this.track(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { uTime: { value: 0 } },
        vertexShader: ALCUBIERRE_VERTEX_SHADER,
        fragmentShader: ALCUBIERRE_FRAGMENT_SHADER,
      }),
    );
    this.shaderMats.push(mat);
    const bubble = new THREE.Mesh(this.track(new THREE.SphereGeometry(28, 36, 26)), mat);
    bubble.scale.setScalar(0.85);
    group.add(bubble);
    const ship = this.voyager(1.6);
    group.add(ship);
    this.hit(
      group,
      20,
      quality,
      'Alcubierre Warp Bubble',
      'Warp Drive (Theoretical)',
      'Metric warp bubble contracting space ahead and expanding it behind.',
      ['Theoretical · Warp metric'],
      110,
    );
  }

  private buildCosmicString(quality: QualityProfile): void {
    const group = this.sector(42000, -7800, 31000, 'theoretical', 34000, 'Cosmic String Filament');
    const stringMat = this.track(
      new THREE.MeshBasicMaterial({ color: 0xbaf7ff, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    const stringMesh = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.14, 0.14, 520, 8)), stringMat);
    stringMesh.rotation.set(0.4, 0, 1.05);
    group.add(stringMesh);
    this.spinners.push(stringMesh);
    this.hit(group, 26, quality, 'Cosmic String Filament', 'Topological Defect (Theoretical)', 'Filament of trapped energy from the early universe.', ['Theoretical · Cosmic string'], 220);
  }

  private buildThorneZytkow(quality: QualityProfile): void {
    const group = this.sector(34500, 2900, 24500, 'theoretical', 60000, 'Thorne–Żytkow Object');
    const star = createStarObject(
      { radius: 7, colorCore: 0xffc4a0, colorEdge: 0xd94f16, colorCorona: 0xff8a5c, lightIntensity: 3.4, lightDistance: 280 },
      quality,
      this.track,
    );
    group.add(star.group);
    this.stars.push(star);
    const mat = this.track(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { uTime: { value: 0 } },
        vertexShader: TZYTKOW_VERTEX_SHADER,
        fragmentShader: TZYTKOW_FRAGMENT_SHADER,
      }),
    );
    this.shaderMats.push(mat);
    const shell = new THREE.Mesh(this.track(new THREE.SphereGeometry(7.8, 36, 26)), mat);
    group.add(shell);
    this.hit(star.group, 7, quality, 'Thorne–Żytkow Object', 'Red Supergiant + Neutron Star', 'A red supergiant envelope wrapped around a neutron-star core.', ['Theoretical · Hybrid star'], 100);
  }

  private buildKugelblitz(quality: QualityProfile): void {
    const group = this.sector(-41000, -4200, 34000, 'theoretical', 60000, 'Kugelblitz');
    const rig = new BlackHoleRig({ ehRadius: 6, diskInner: 8, diskOuter: 26, doppler: 0.3 }, quality, this.track);
    group.add(rig.group);
    this.rigs.push(rig);
    this.hit(rig.group, 8, quality, 'Kugelblitz', 'Black Hole (Theoretical)', 'A black hole formed purely by concentrated light.', ['Theoretical · Kugelblitz'], 90);
  }

  private buildMatrioshka(quality: QualityProfile): void {
    const group = this.sector(46500, 6100, -29500, 'theoretical', 65000, 'Matrioshka Brain');
    const star = createStarObject(
      { radius: 3.4, colorCore: 0xfff0d8, colorEdge: 0xf4a842, colorCorona: 0xffc46b, lightIntensity: 3.0, lightDistance: 240 },
      quality,
      this.track,
    );
    group.add(star.group);
    this.stars.push(star);
    const radii = [11, 17, 23];
    radii.forEach((r, i) => {
      const shell = new THREE.Mesh(
        this.track(new THREE.SphereGeometry(r, 36, 24)),
        this.track(new THREE.MeshStandardMaterial({ color: 0xcbb59f, metalness: 0.7, roughness: 0.4, transparent: true, opacity: 0.32 - i * 0.07, side: THREE.DoubleSide })),
      );
      shell.rotation.y = i * 0.7;
      group.add(shell);
      this.spinners.push(shell);
    });
    this.hit(group, 18, quality, 'Matrioshka Brain', 'Stellar Engine (Theoretical)', 'Nested computer shells harvesting a star’s full output.', ['Theoretical · Dyson sphere'], 150);
  }

  private buildPrimordial(quality: QualityProfile): void {
    const group = this.sector(-33500, -5600, -39000, 'theoretical', 60000, 'Primordial Black Hole');
    const rig = new BlackHoleRig(
      { ehRadius: 3, diskInner: 4, diskOuter: 14, doppler: 0.2 },
      quality,
      this.track,
    );
    group.add(rig.group);
    this.rigs.push(rig);
    this.hit(rig.group, 6, quality, 'Primordial Black Hole', 'Black Hole (Theoretical)', 'Hypothetical black hole formed in the first second of the universe.', ['Theoretical · PBH'], 80);
  }

  private buildQuarkStar(quality: QualityProfile): void {
    const group = this.sector(39000, -3400, -42000, 'theoretical', 60000, 'Strange Quark Star');
    const star = createStarObject({ radius: 3.2, colorCore: 0xeaf8ff, colorEdge: 0x60a5fa, colorCorona: 0x93c5fd, lightIntensity: 3.2, lightDistance: 220 }, quality, this.track);
    group.add(star.group);
    this.stars.push(star);
    const sparkle = pointsCloud(quality.scaledCount(500), 22, 0x93c5fd, 0xeaf8ff, 0.6, 28255, this.track, 0.8);
    group.add(sparkle);
    this.hit(star.group, 4, quality, 'Strange Quark Star', 'Quark Star (Theoretical)', 'Hypothetical star of deconfined strange quark matter.', ['Theoretical · Quark star'], 80);
  }

  private buildGravastar(quality: QualityProfile): void {
    const group = this.sector(-47000, 4800, -35000, 'theoretical', 60000, 'Gravastar');
    const star = createStarObject({ radius: 4.6, colorCore: 0xffe4a0, colorEdge: 0xe8a34c, colorCorona: 0xffc46b, lightIntensity: 3.0, lightDistance: 240 }, quality, this.track);
    group.add(star.group);
    this.stars.push(star);
    const mat = this.track(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { uColor: { value: new THREE.Color(0x9be9ff) }, uOpacity: { value: 0.45 } },
      vertexShader: FRESNEL_SHELL_VERTEX_SHADER, fragmentShader: FRESNEL_SHELL_FRAGMENT_SHADER,
    }));
    const shell = new THREE.Mesh(this.track(new THREE.SphereGeometry(8.5, 36, 26)), mat);
    group.add(shell);
    this.spinners.push(shell);
    this.hit(star.group, 6, quality, 'Gravastar', 'Gravitational Vacuum Star (Theoretical)', 'Vacuum-energy condensate mimicking a black hole horizon.', ['Theoretical · Gravastar'], 90);
  }

  update(dt: number, elapsed: number): void {
    this.simDays += dt;
    if (this.camera) {
      for (const rig of this.rigs) rig.update(dt, this.camera);
      for (const star of this.stars) updateStarObject(star, elapsed, this.camera);
    }
    for (const mat of this.shaderMats) mat.uniforms.uTime.value = elapsed;
    for (const spinner of this.spinners) spinner.rotation.y += dt * 0.05;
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
    this.stars.length = 0;
    this.shaderMats.length = 0;
    this.spinners.length = 0;
    this.disposables.disposeAll();
    this.root.removeFromParent();
    this.root.clear();
    this.camera = null;
    this.simDays = 0;
  }
}
