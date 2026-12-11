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
  keplerFromAU,
  pointsCloud,
  updateStarObject,
} from '../utils/realmHelpers';
import type { StarObject, TrackFn } from '../utils/realmHelpers';
import { HL_DISK_FRAGMENT_SHADER, HL_DISK_VERTEX_SHADER } from '../shaders/starsystems/hlDisk';
import type { IUniverse, NavMode, UniverseLayer } from './types';

/** Nearby real star systems (legacy §2, 25521–25726): Alpha Cen, Sirius,
 * Albireo, TRAPPIST-1, 55 Cnc, HD 189733, 51 Peg, HR 8799, Kepler-16/47/186,
 * Earth twins, HL Tau, Betelgeuse, Rigel, WR 124 — legacy specs throughout. */

interface StarDef {
  name: string;
  radius: number;
  colorCore: number;
  colorEdge: number;
  colorCorona: number;
  intensity: number;
  distance: number;
  pos?: [number, number, number];
  desc: string;
  facts: string[];
}

interface PlanetDef {
  name: string;
  preset: string;
  radius: number;
  au: number;
  period: number;
  star?: number;
  desc: string;
}

interface SystemDef {
  name: string;
  offset: [number, number];
  stars: StarDef[];
  binary?: { period: number; sepA: number; sepB: number };
  planets: PlanetDef[];
  hlDisk?: boolean;
  dustShell?: number;
}

const S = (name: string, radius: number, colorCore: number, colorEdge: number, colorCorona: number, intensity: number, distance: number, desc: string, facts: string[], pos?: [number, number, number]): StarDef => ({ name, radius, colorCore, colorEdge, colorCorona, intensity, distance, desc, facts, pos });
const P = (name: string, preset: string, radius: number, au: number, period: number, desc: string, star?: number): PlanetDef => ({ name, preset, radius, au, period, desc, star });

const SYSTEMS: SystemDef[] = [
  {
    name: 'Alpha Centauri', offset: [-210, -30],
    stars: [
      S('Alpha Centauri A', 5.4, 0xfff8de, 0xf7b955, 0xffd98e, 3.6, 360, 'Sun-like G2V primary of the nearest star system.', ['4.34 ly · 1.10 M☉']),
      S('Alpha Centauri B', 4.2, 0xffd5a0, 0xe66e24, 0xffa654, 2.3, 300, 'K1V orange companion in a 79.9-year binary.', ['4.34 ly · 0.91 M☉']),
      S('Proxima Centauri', 2.5, 0xff8c66, 0xb8241a, 0xff4936, 1.9, 120, 'Closest star to the Sun, hosting habitable-zone Proxima b.', ['4.24 ly · 0.12 M☉'], [62, 12, -44]),
    ],
    binary: { period: 29185, sepA: 26, sepB: 31 },
    planets: [P('Proxima b', 'earth', 0.55, 0.0485, 11.186, 'Nearest habitable-zone exoplanet to Earth (4.24 ly).', 2)],
  },
  {
    name: 'Sirius', offset: [-70, 90],
    stars: [
      S('Sirius A', 6.8, 0xf0faff, 0x60c8ff, 0x93e2ff, 4.4, 380, 'Brightest star in Earth’s night sky.', ['8.6 ly · 2.06 M☉']),
      S('Sirius B', 0.95, 0xffffff, 0x7ef9ff, 0xb8f6ff, 2.1, 240, 'Earth-sized white dwarf of about one solar mass.', ['~1.00 M☉ white dwarf']),
    ],
    binary: { period: 18284, sepA: 21, sepB: 44 },
    planets: [],
  },
  {
    name: 'Albireo', offset: [70, 90],
    stars: [
      S('Albireo A', 8.5, 0xffe4a0, 0xe66e1a, 0xffae42, 3.8, 320, 'Golden-amber bright giant famous for its colour contrast.', ['~430 ly · Cygnus']),
      S('Albireo B', 4.8, 0xebf8ff, 0x3b82f6, 0x60a5fa, 3.0, 280, 'Sapphire-blue companion paired across from amber Albireo A.', ['B8Ve · ~13,200 K']),
    ],
    binary: { period: 80000, sepA: 55, sepB: 70 },
    planets: [],
  },
  {
    name: 'TRAPPIST-1', offset: [190, -10],
    stars: [S('TRAPPIST-1', 2.6, 0xff7050, 0x991b1b, 0xff3b2f, 2.8, 160, 'Ultra-cool red dwarf with seven compact Earth-sized worlds.', ['40.7 ly · M8V'])],
    planets: [
      P('TRAPPIST-1b', 'mars', 0.42, 0.0115, 1.511, 'Innermost compact resonant planet.'),
      P('TRAPPIST-1c', 'mars', 0.4, 0.0158, 2.422, 'Second compact resonant planet.'),
      P('TRAPPIST-1d', 'earth', 0.38, 0.0223, 4.05, 'Compact planet near the inner habitable zone.'),
      P('TRAPPIST-1e', 'earth', 0.4, 0.0293, 6.1, 'Probably rocky habitable-zone world.'),
      P('TRAPPIST-1f', 'titan', 0.42, 0.0385, 9.21, 'Outer habitable-zone candidate.'),
      P('TRAPPIST-1g', 'titan', 0.44, 0.0469, 12.35, 'Outer system gas-rich candidate.'),
      P('TRAPPIST-1h', 'enceladus', 0.34, 0.062, 18.77, 'Outermost, likely icy, member of the resonant chain.'),
    ],
  },
  {
    name: '55 Cancri', offset: [-190, -140],
    stars: [S('55 Cancri A', 5.2, 0xfff0cc, 0xee8c32, 0xffb85c, 3.4, 320, 'G8V host of five confirmed planets including lava world 55 Cancri e.', ['41 ly · 0.905 M☉'])],
    planets: [
      P('55 Cancri e', 'io', 0.45, 0.0156, 0.736, 'Ultra-short-period lava world.'),
      P('55 Cancri b (Galileo)', 'saturn', 1.8, 0.115, 14.65, 'Gas giant in a 14.65-day orbit.'),
      P('55 Cancri c (Brahe)', 'jupiter', 1.6, 0.24, 44.4, 'Warm gas giant in a 44.4-day orbit.'),
      P('55 Cancri f (Harriot)', 'earth', 1.5, 0.78, 260, 'Sub-Neptune near the habitable zone.'),
      P('55 Cancri d (Lipperhey)', 'jupiter', 3.8, 5.74, 4825, 'Massive Jupiter analog at 5.74 AU.'),
    ],
  },
  {
    name: 'HD 189733', offset: [-70, -150],
    stars: [S('HD 189733', 4.5, 0xffd5a0, 0xe66824, 0xff9b48, 3.0, 200, 'K-dwarf orbited tightly by deep cobalt-blue HD 189733 b.', ['~64.5 ly · 0.82 M☉'])],
    planets: [P('HD 189733 b', 'neptune', 2.2, 0.031, 2.219, 'Cobalt-blue hot Jupiter silhouetted against its orange star.')],
  },
  {
    name: '51 Pegasi', offset: [70, -150],
    stars: [S('51 Pegasi', 5.8, 0xfff6dc, 0xf4a842, 0xffcc70, 3.4, 220, 'First Sun-like star found to host an exoplanet.', ['~50.6 ly · 1.12 M☉'])],
    planets: [P('51 Pegasi b (Dimidium)', 'jupiter', 2.6, 0.052, 4.23, 'Historic first exoplanet confirmed around a main-sequence star.')],
  },
  {
    name: 'HR 8799', offset: [190, -130],
    stars: [S('HR 8799', 5.5, 0xf8fcff, 0x9be2ff, 0xc2f0ff, 3.6, 360, 'Young F0V star with four directly imaged outer planets.', ['~133 ly'])],
    planets: [
      P('HR 8799 e', 'saturn', 2.2, 5.1, 6935, 'Innermost imaged companion.'),
      P('HR 8799 d', 'jupiter', 2.6, 24, 17885, 'Second imaged giant.'),
      P('HR 8799 c', 'jupiter', 2.8, 38, 36525, 'Third imaged giant.'),
      P('HR 8799 b', 'saturn', 3.0, 68, 69350, 'Outermost imaged giant.'),
    ],
  },
  {
    name: 'Kepler-16', offset: [-320, 70],
    stars: [
      S('Kepler-16A', 3.8, 0xffdca8, 0xe67c2e, 0xffaa52, 2.8, 240, 'Orange dwarf primary of a 41-day circumbinary system.', ['~245 ly']),
      S('Kepler-16B', 1.9, 0xff8060, 0xb83a1e, 0xff4530, 1.6, 160, 'Red dwarf companion in the Kepler-16 binary.', ['41.08 d period']),
    ],
    binary: { period: 41.08, sepA: 8.5, sepB: 10.2 },
    planets: [P('Kepler-16b', 'saturn', 1.6, 0.705, 228, 'First circumbinary planet confirmed around two suns.')],
  },
  {
    name: 'Kepler-47', offset: [-320, -90],
    stars: [
      S('Kepler-47A', 4.2, 0xfff8df, 0xf7b248, 0xffd27a, 3.4, 280, 'G-type primary of a multi-planet circumbinary system.', ['~3,340 ly']),
      S('Kepler-47B', 2.2, 0xff9a6a, 0xc22b1e, 0xff5a3c, 1.8, 160, 'M dwarf companion in a 7.45-day binary.', ['7.45 d period']),
    ],
    binary: { period: 7.45, sepA: 4, sepB: 11.2 },
    planets: [
      P('Kepler-47b', 'earth', 0.8, 0.295, 49.0, 'Innermost circumbinary planet.'),
      P('Kepler-47c', 'jupiter', 1.3, 0.694, 187, 'Habitable-zone circumbinary gas giant.'),
      P('Kepler-47d', 'saturn', 1.2, 1.09, 304, 'Outermost circumbinary planet.'),
    ],
  },
  {
    name: 'Kepler-186', offset: [320, 70],
    stars: [S('Kepler-186', 3.4, 0xff9a76, 0xc22b1e, 0xff5a3c, 2.8, 180, 'M-dwarf hosting the first Earth-sized habitable-zone planet.', ['~492 ly'])],
    planets: [
      P('Kepler-186e', 'mars', 0.9, 0.248, 52, 'Inner super-Earth.'),
      P('Kepler-186f', 'earth', 1.1, 0.356, 129.9, 'First Earth-sized planet in another star’s habitable zone.'),
    ],
  },
  {
    name: 'Earth Twins', offset: [320, -90],
    stars: [
      S('Kepler-442', 4.0, 0xffd4a0, 0xe67c2e, 0xffaa52, 3.0, 220, 'K-dwarf with super-Earth Kepler-442b in the habitable zone.', ['~1,200 ly'], [-46, 0, 0]),
      S('Kepler-452', 4.4, 0xfff0cc, 0xee8c32, 0xffb85c, 3.2, 240, 'Sun-like host of Kepler-452b.', ['~1,400 ly'], [46, 0, 0]),
    ],
    planets: [
      P('Kepler-442b', 'earth', 1.34, 0.409, 112.3, 'Super-Earth in the conservative habitable zone.', 0),
      P('Kepler-452b', 'earth', 1.2, 1.05, 385, 'Earth-size candidate in the habitable zone.', 1),
    ],
  },
  {
    name: 'HL Tauri', offset: [0, 230],
    stars: [S('HL Tauri', 3.2, 0xffe4b8, 0xd96b27, 0xff9248, 3.0, 200, 'Infant T Tauri protostar encircled by concentric ALMA dust rings.', ['~450 ly'])],
    planets: [],
    hlDisk: true,
  },
  {
    name: 'Betelgeuse', offset: [-130, 250],
    stars: [S('Betelgeuse', 16.5, 0xffa65e, 0x991b1b, 0xff3b2f, 4.0, 360, 'Colossal boiling red supergiant with giant convective cells.', ['~550–650 ly'])],
    planets: [],
    dustShell: 42,
  },
  {
    name: 'Rigel', offset: [10, 275],
    stars: [S('Rigel', 13.0, 0xeaf8ff, 0x38bdf8, 0x60a5fa, 4.5, 420, 'Blue supergiant illuminating Orion reflection nebulae.', ['~860 ly'])],
    planets: [],
  },
  {
    name: 'WR 124', offset: [140, 250],
    stars: [S('WR 124', 4.6, 0xe8ffff, 0x4de8e0, 0xa78bfa, 3.4, 240, 'Violent Wolf-Rayet star shedding stellar wind into a clumpy shell.', ['~15,000 ly'])],
    planets: [],
    dustShell: 30,
  },
];

interface Orbiter {
  obj: THREE.Object3D;
  orbit: KeplerOrbit;
  center: THREE.Object3D | null;
  built: BuiltSolarPlanet | null;
}

import { CANON_BY_NAME } from './nearbySystemsCanon';

export class NearbyStarSystems implements IUniverse {
  readonly id = 'nearby-star-systems';
  readonly name = 'Nearby Star Systems';
  readonly defaultNavMode: NavMode = 'orbit';
  readonly layers: UniverseLayer[] = ['real'];
  readonly defaultCameraDistance = 640;
  readonly root = new THREE.Group();

  get focusAnchor(): THREE.Object3D {
    return this.root;
  }

  private readonly disposables = new Disposables();
  private readonly track: TrackFn = (item) => this.disposables.track(item);
  private readonly stars: StarObject[] = [];
  private readonly binaries: Array<{ a: THREE.Object3D; b: THREE.Object3D; period: number; sepA: number; sepB: number; phase: number }> = [];
  private readonly orbiters: Orbiter[] = [];
  private readonly shaderMats: THREE.ShaderMaterial[] = [];
  private readonly tmp = new THREE.Vector3();
  private simDays = 0;

  private floatingOrigin: FloatingOrigin | null = null;

  init(scene: THREE.Scene, quality: QualityProfile, nav: Navigation, floatingOrigin?: FloatingOrigin): void {
    this.cameraForUpdate = nav.camera;
    this.floatingOrigin = floatingOrigin ?? null;
    this.root.name = 'nearby-star-systems';
    scene.add(this.root);
    this.root.add(new THREE.AmbientLight(0x182b42, 0.58));

    for (const sys of SYSTEMS) {
      this.buildSystem(sys, quality);
    }
  }

  private buildSystem(sys: SystemDef, quality: QualityProfile): void {
    const group = new THREE.Group();
    group.name = sys.name;
    group.userData.sectorLabel = `${sys.name} System`;
    const cfg = CANON_BY_NAME[sys.name];
    if (cfg && this.floatingOrigin) this.floatingOrigin.attachSector(group, cfg.canon[0], cfg.canon[1], cfg.canon[2], { maxRenderDist: cfg.maxDist, layer: 'real', label: `${sys.name} System` }); else group.position.set(sys.offset[0], 0, sys.offset[1]);
    this.root.add(group);

    const starObjs: StarObject[] = sys.stars.map((def) => {
      const star = createStarObject(
        { radius: def.radius, colorCore: def.colorCore, colorEdge: def.colorEdge, colorCorona: def.colorCorona, lightIntensity: def.intensity, lightDistance: def.distance },
        quality,
        this.track,
      );
      star.group.position.set(def.pos?.[0] ?? 0, def.pos?.[1] ?? 0, def.pos?.[2] ?? 0);
      group.add(star.group);
      this.stars.push(star);
      addHitSphere(
        star.group,
        def.radius,
        quality,
        { name: def.name, type: 'Star', description: def.desc, facts: def.facts, viewDistance: def.radius * 12 },
        this.track,
      );
      return star;
    });

    if (sys.binary && starObjs.length >= 2) {
      this.binaries.push({
        a: starObjs[0].group,
        b: starObjs[1].group,
        period: sys.binary.period,
        sepA: sys.binary.sepA,
        sepB: sys.binary.sepB,
        phase: sys.offset[0] * 0.01,
      });
    }

    if (sys.hlDisk) {
      const mat = this.track(
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          uniforms: { uTime: { value: 0 } },
          vertexShader: HL_DISK_VERTEX_SHADER,
          fragmentShader: HL_DISK_FRAGMENT_SHADER,
        }),
      );
      this.shaderMats.push(mat);
      const disk = new THREE.Mesh(this.track(new THREE.RingGeometry(6.2, 46, 128, 1)), mat);
      disk.rotation.x = -Math.PI / 2;
      disk.scale.setScalar(0.9);
      group.add(disk);
    }

    if (sys.dustShell) {
      const dust = pointsCloud(
        quality.scaledCount(900),
        sys.dustShell,
        0xff9a5c,
        0x7a3812,
        0.5,
        Math.round(sys.offset[0]) + 99,
        this.track,
        0.8,
      );
      group.add(dust);
    }

    for (const planet of sys.planets) {
      const orbit = keplerFromAU(planet.au, 0.01, 0.4, planet.period, planet.au * 10);
      const built = createSolarPlanet({
        id: planet.name,
        preset: planet.preset,
        radius: planet.radius,
        seed: Math.round(planet.au * 1000) + 17,
        axialTiltRad: 0.2,
        rotationSpeed: 0.4,
        quality,
        clouds: planet.preset === 'earth',
      });
      group.add(built.group);
      group.add(createOrbitLineHelper(orbit, 0x4de8e0, 0.22, this.track));
      const centerStar = starObjs[planet.star ?? 0];
      this.orbiters.push({ obj: built.group, orbit, center: centerStar?.group ?? null, built });
      addHitSphere(
        built.group,
        planet.radius,
        quality,
        {
          name: planet.name,
          type: 'Exoplanet',
          description: planet.desc,
          facts: [`${planet.au} AU · ${planet.period} d orbit`, `Host system: ${sys.name}`],
          viewDistance: Math.max(10, planet.radius * 6),
        },
        this.track,
      );
    }
  }

  update(dt: number, elapsed: number): void {
    this.simDays += dt;
    const camera = this.cameraForUpdate;
    for (const star of this.stars) {
      if (camera) updateStarObject(star, elapsed, camera);
    }
    for (const mat of this.shaderMats) mat.uniforms.uTime.value = elapsed;

    for (const bin of this.binaries) {
      const ang = bin.phase + (Math.PI * 2 * this.simDays) / bin.period;
      bin.a.position.set(Math.cos(ang) * bin.sepA, 0, Math.sin(ang) * bin.sepA);
      bin.b.position.set(Math.cos(ang + Math.PI) * bin.sepB, 0, Math.sin(ang + Math.PI) * bin.sepB);
    }

    for (const orbiter of this.orbiters) {
      computeOrbitalPosition(orbiter.orbit, this.simDays, this.tmp);
      if (orbiter.center) {
        orbiter.obj.position.set(
          orbiter.center.position.x + this.tmp.x,
          orbiter.center.position.y + this.tmp.y,
          orbiter.center.position.z + this.tmp.z,
        );
      } else {
        orbiter.obj.position.copy(this.tmp);
      }
      orbiter.built?.updateSpin(dt);
    }
  }

  private cameraForUpdate: THREE.Camera | null = null;

  dispose(): void {
    for (const orbiter of this.orbiters) orbiter.built?.dispose();
    this.orbiters.length = 0;
    this.binaries.length = 0;
    this.stars.length = 0;
    this.shaderMats.length = 0;
    this.disposables.disposeAll();
    this.root.removeFromParent();
    this.root.clear();
    this.simDays = 0;
    this.cameraForUpdate = null;
  }
}

