import * as THREE from 'three';
import type { FloatingOrigin } from '../core/FloatingOrigin';
import type { Navigation } from '../core/Navigation';
import type { QualityProfile } from '../core/QualityProfile';
import {
  GALAXY_JET_FRAGMENT_SHADER,
  GALAXY_JET_VERTEX_SHADER,
} from '../shaders/galaxies/jet';
import { BlackHoleRig } from '../utils/blackHoleRig';
import { Disposables } from '../utils/disposables';
import { GalaxyCloud } from '../utils/galaxyCloud';
import { createRng } from '../utils/noise';
import { addHitSphere, getGlowTexture } from '../utils/realmHelpers';
import type { TrackFn } from '../utils/realmHelpers';
import type { DeepSpace } from './DeepSpace';
import { galaxyDistMlyToUnits, raDecDistToCanonical } from '../core/CosmicScale';
import { GALAXIES } from './galaxiesData';
import type { GalaxyDef } from './galaxiesData';
import type { IUniverse, NavMode, UniverseLayer } from './types';

export class Galaxies implements IUniverse {
  readonly id = 'galaxies';
  readonly name = 'Galaxies (Deep Dive)';
  readonly defaultNavMode: NavMode = 'orbit';
  readonly layers: UniverseLayer[] = ['real', 'imaginary'];
  readonly defaultCameraDistance = 62000;
  readonly root = new THREE.Group();

  private mwSector: THREE.Group | null = null;
  get focusAnchor(): THREE.Object3D {
    return this.mwSector ?? this.root;
  }

  private readonly disposables = new Disposables();
  private readonly track: TrackFn = (item) => this.disposables.track(item);
  private readonly clouds: GalaxyCloud[] = [];
  private readonly sectorClouds: Array<{ id: string; radius: number; sector: THREE.Group; cloud: GalaxyCloud }> = [];
  private readonly tmpWorld = new THREE.Vector3();
  private readonly rigs: BlackHoleRig[] = [];
  private readonly jetMats: THREE.ShaderMaterial[] = [];
  private m87Sector: THREE.Group | null = null;
  private camera: THREE.Camera | null = null;
  private deepSpace: DeepSpace | null = null;
  private galaxyImaginaryMode = false;

  setDeepSpace(ds: DeepSpace): void {
    this.deepSpace = ds;
  }

  setGalaxyImaginaryMode(on: boolean): void {
    this.galaxyImaginaryMode = on;
  }

  init(scene: THREE.Scene, quality: QualityProfile, nav: Navigation, floatingOrigin?: FloatingOrigin): void {
    this.camera = nav.camera;
    this.root.name = 'galaxies-root';
    scene.add(this.root);
    const rng = createRng(2026);

    for (const def of GALAXIES) {
      const sec = new THREE.Group();
      sec.name = def.id;
      sec.userData.sectorLabel = def.name;
      sec.userData.layerGroup = def.layer ?? 'real';
      if (def.rot) sec.rotation.set(def.rot[0], def.rot[1], def.rot[2]);
      this.root.add(sec);
      floatingOrigin?.attachSector(sec, def.canon[0], def.canon[1], def.canon[2], {
        maxRenderDist: def.maxRenderDist,
        layer: def.layer ?? 'real',
        label: def.name,
      });

      const cloud = new GalaxyCloud(
        {
          count: def.count, radius: def.radius, thickness: def.thickness, morphology: def.morphology,
          arms: def.arms, barFrac: def.barFrac, coreColor: def.coreColor, armColor: def.armColor,
          dustCount: def.dustCount ?? 0, coreScale: def.coreScale, seed: def.seed,
        },
        quality,
        this.track,
      );
      sec.add(cloud.group);
      this.clouds.push(cloud);
      this.sectorClouds.push({ id: def.id, radius: def.radius, sector: sec, cloud });

      if (def.id === 'milky-way') this.mwSector = sec;
      if (def.id === 'messier-87') this.m87Sector = sec;

      addHitSphere(
        sec, Math.max(40, def.radius * 0.45), quality,
        {
          id: def.id, name: def.name, type: def.type, category: def.category ?? 'Galaxies',
          system: def.system, galaxy: def.galaxy, description: def.desc, facts: def.facts,
          viewDistance: def.viewDistance, viewOffset: def.viewOffset, views: def.views,
          canonical: def.canon, physical: def.physical, layer: def.layer ?? 'real',
        },
        this.track,
      );

      if (def.proxy && this.deepSpace) {
        this.deepSpace.registerGalaxyProxy({
          canonical: def.canon, layer: def.layer ?? 'real', radius: def.radius,
          coreColor: def.coreColor, armColor: def.armColor, ...def.proxy,
        });
      }

      this.addGalaxyExtras(def, sec, quality, rng, floatingOrigin);
    }

    this.buildScientificPack(quality, rng, floatingOrigin);
  }

  private addGalaxyExtras(
    def: GalaxyDef,
    sec: THREE.Group,
    quality: QualityProfile,
    rng: () => number,
    floatingOrigin?: FloatingOrigin,
  ): void {
    void floatingOrigin;
    if (def.id === 'lmc') {
      const tar = new THREE.Group();
      tar.position.set(3400, 220, -1800);
      tar.add(
        new THREE.Mesh(this.track(new THREE.SphereGeometry(520, 20, 16)), this.track(new THREE.MeshBasicMaterial({ color: 0xf472b6, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false }))),
        new THREE.Mesh(this.track(new THREE.SphereGeometry(180, 16, 12)), this.track(new THREE.MeshBasicMaterial({ color: 0x67e8f9 }))),
      );
      sec.add(tar);
      addHitSphere(tar, 420, quality, { id: 'tarantula-nebula', name: 'Tarantula Nebula (30 Doradus)', type: 'Extragalactic Starburst Region', category: 'Nebulae', system: 'Large Magellanic Cloud', galaxy: 'LMC', localOffset: [3400, 220, -1800], description: 'Most luminous star-forming region in the Local Group.', facts: ['Inside LMC · ~163,000 ly'], viewDistance: 2200, layer: 'real' }, this.track);
    } else if (def.id === 'andromeda-m31') {
      const m32 = new GalaxyCloud({ count: 2200, radius: 3200, thickness: 2200, morphology: 'elliptical', coreColor: 0xfff0c8, armColor: 0xfde68a, seed: 32 }, quality, this.track);
      m32.group.position.set(16000, -8000, 14000);
      sec.add(m32.group);
      this.clouds.push(m32);
      addHitSphere(m32.group, 1800, quality, { id: 'm32-satellite', name: 'Messier 32 (M32)', type: 'Compact Elliptical Satellite', category: 'Galaxies', system: 'Andromeda (M31)', galaxy: 'Andromeda (M31)', localOffset: [16000, -8000, 14000], description: 'Compact elliptical satellite of Andromeda.', facts: ['Satellite of M31 · 2.49 Mly'], viewDistance: 6200, layer: 'real' }, this.track);

      const m110 = new GalaxyCloud({ count: 2600, radius: 4400, thickness: 2400, morphology: 'elliptical', coreColor: 0xffe8c2, armColor: 0xe8b95a, seed: 110 }, quality, this.track);
      m110.group.position.set(-24000, 15000, -18000);
      sec.add(m110.group);
      this.clouds.push(m110);
      addHitSphere(m110.group, 2200, quality, { id: 'm110-satellite', name: 'Messier 110 (M110)', type: 'Dwarf Elliptical Satellite', category: 'Galaxies', system: 'Andromeda (M31)', galaxy: 'Andromeda (M31)', localOffset: [-24000, 15000, -18000], description: 'Dwarf elliptical satellite hovering over Andromeda.', facts: ['Satellite of M31 · 2.69 Mly'], viewDistance: 8000, layer: 'real' }, this.track);
    } else if (def.id === 'triangulum-m33') {
      const n604 = new THREE.Group();
      n604.position.set(7800, 140, -5400);
      n604.add(
        new THREE.Mesh(this.track(new THREE.SphereGeometry(580, 18, 14)), this.track(new THREE.MeshBasicMaterial({ color: 0xf472b6, transparent: true, opacity: 0.44, blending: THREE.AdditiveBlending, depthWrite: false }))),
        new THREE.Mesh(this.track(new THREE.SphereGeometry(220, 16, 12)), this.track(new THREE.MeshBasicMaterial({ color: 0x67e8f9 }))),
      );
      sec.add(n604);
      addHitSphere(n604, 480, quality, { id: 'ngc-604', name: 'NGC 604', type: 'Giant Extragalactic HII Region', category: 'Nebulae', system: 'Triangulum (M33)', galaxy: 'Triangulum (M33)', localOffset: [7800, 140, -5400], description: 'Giant extragalactic stellar nursery inside M33.', facts: ['Inside M33 · >200 hot O/WR stars'], viewDistance: 1600, layer: 'real' }, this.track);
    } else if (def.id === 'centaurus-a') {
      const dCnt = quality.scaledCount(2400);
      const caPos = new Float32Array(dCnt * 3);
      for (let i = 0; i < dCnt; i++) {
        const a = rng() * Math.PI * 2;
        const r = 1200 + rng() * 24000;
        caPos[i * 3] = Math.cos(a) * r;
        caPos[i * 3 + 1] = Math.sin(a * 2) * 1800 + (rng() - 0.5) * 1400;
        caPos[i * 3 + 2] = Math.sin(a) * r;
      }
      const caPts = new THREE.Points(this.track(new THREE.BufferGeometry()).setAttribute('position', new THREE.BufferAttribute(caPos, 3)), this.track(new THREE.PointsMaterial({ color: 0x05070c, size: 1150, map: getGlowTexture(), transparent: true, opacity: 0.85, depthWrite: false, fog: false })));
      caPts.raycast = () => {};
      sec.add(caPts);
      const jetGeo = this.track(new THREE.CylinderGeometry(1200, 36, 26000, 20, 1, true));
      jetGeo.translate(0, 13000, 0);
      const jetMat = this.track(new THREE.MeshBasicMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.36, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      const jAxis = new THREE.Group();
      jAxis.rotation.set(0.18, 0, -0.22);
      const jN = new THREE.Mesh(jetGeo, jetMat);
      const jS = new THREE.Mesh(jetGeo, jetMat);
      jS.rotation.x = Math.PI;
      jN.raycast = () => {};
      jS.raycast = () => {};
      jAxis.add(jN, jS);
      sec.add(jAxis);
    } else if (def.id === 'sombrero-m104') {
      const sCnt = quality.scaledCount(3200);
      const sPos = new Float32Array(sCnt * 3);
      for (let i = 0; i < sCnt; i++) {
        const a = rng() * Math.PI * 2;
        const r = 20500 + rng() * 10200;
        sPos[i * 3] = Math.cos(a) * r;
        sPos[i * 3 + 1] = (rng() - 0.5) * 420;
        sPos[i * 3 + 2] = Math.sin(a) * r;
      }
      const somDust = new THREE.Points(this.track(new THREE.BufferGeometry()).setAttribute('position', new THREE.BufferAttribute(sPos, 3)), this.track(new THREE.PointsMaterial({ color: 0x05070c, size: 960, map: getGlowTexture(), transparent: true, opacity: 0.92, depthWrite: false, fog: false })));
      somDust.raycast = () => {};
      sec.add(somDust);
    } else if (def.id === 'whirlpool-m51') {
      const ngc5195 = new GalaxyCloud({ count: 2800, radius: 7500, thickness: 3500, morphology: 'elliptical', coreColor: 0xffdf9e, armColor: 0xd97706, seed: 5195 }, quality, this.track);
      ngc5195.group.position.set(27500, 1200, -6500);
      sec.add(ngc5195.group);
      this.clouds.push(ngc5195);
    } else if (def.id === 'messier-87') {
      const jAxis = new THREE.Group();
      jAxis.rotation.set(0.45, 0.35, -0.62);
      sec.add(jAxis);
      const innerGeo = this.track(new THREE.CylinderGeometry(28, 3.5, 258, 16, 1, true));
      innerGeo.translate(0, 151, 0);
      const innerMesh = new THREE.Mesh(innerGeo, this.track(new THREE.MeshBasicMaterial({ color: 0x7ef9ff, transparent: true, opacity: 0.42, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })));
      innerMesh.raycast = () => {};
      jAxis.add(innerMesh);
      const coneGeo = this.track(new THREE.CylinderGeometry(1600, 28, 32000, 24, 1, true));
      coneGeo.translate(0, 16280, 0);
      const jetMat = this.track(new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false,
        uniforms: { uTime: { value: 0 }, uOpacity: { value: 0.58 } },
        vertexShader: GALAXY_JET_VERTEX_SHADER, fragmentShader: GALAXY_JET_FRAGMENT_SHADER,
      }));
      this.jetMats.push(jetMat);
      const m87Jet = new THREE.Mesh(coneGeo, jetMat);
      m87Jet.raycast = () => {};
      jAxis.add(m87Jet);
      const m87Rig = new BlackHoleRig({ ehRadius: 22, diskInner: 28, diskOuter: 96, innerCol: [1, 0.92, 0.72], midCol: [1, 0.45, 0.1], outerCol: [0.72, 0.22, 0.05], lensColA: [1, 0.48, 0.12], lensColB: [1, 0.88, 0.52], doppler: 0.48, tiltX: Math.PI * 0.42, tiltY: 0.18 }, quality, this.track);
      sec.add(m87Rig.group);
      this.rigs.push(m87Rig);
      addHitSphere(m87Rig.group, 48, quality, { id: 'm87-star', name: 'M87*', type: 'Supermassive Black Hole (6.5B M☉)', category: 'Black holes', system: 'Messier 87 Core', galaxy: 'Messier 87', localOffset: [0, 0, 0], description: '6.5-billion-M☉ SMBH first imaged by EHT (2019), powering M87’s jet.', facts: ['6.5B M☉ · ~55 Mly · EHT direct shadow'], viewDistance: 150, viewOffset: [0.35, 0.28, 0.89], physical: { distanceMly: 55, massSolar: 6500000000 }, layer: 'real' }, this.track);
    }
  }

  private buildScientificPack(quality: QualityProfile, rng: () => number, floatingOrigin?: FloatingOrigin): void {
    const sci: Array<{ id: string; name: string; type: string; cat: string; canon: [number, number, number]; color: number; kind: 'nebula' | 'cluster' | 'galaxy' }> = [
      { id: 'orion-nebula', name: 'Orion Nebula (M42)', type: 'Emission Nebula', cat: 'Nebulae', canon: [20000, -1500, 12000], color: 0xff8a65, kind: 'nebula' },
      { id: 'eagle-nebula', name: 'Eagle Nebula (M16)', type: 'Star-Forming Nebula', cat: 'Nebulae', canon: [22000, -1000, 15000], color: 0x7dd3fc, kind: 'nebula' },
      { id: 'crab-nebula', name: 'Crab Nebula (M1)', type: 'Supernova Remnant', cat: 'Nebulae', canon: [24000, -2000, 18000], color: 0xa78bfa, kind: 'nebula' },
      { id: 'ring-nebula', name: 'Ring Nebula (M57)', type: 'Planetary Nebula', cat: 'Nebulae', canon: [26000, -500, 21000], color: 0x34d399, kind: 'nebula' },
      { id: 'helix-nebula', name: 'Helix Nebula (NGC 7293)', type: 'Planetary Nebula', cat: 'Nebulae', canon: [28000, -800, 24000], color: 0xf472b6, kind: 'nebula' },
      { id: 'pleiades', name: 'Pleiades (M45)', type: 'Open Star Cluster', cat: 'Stars', canon: [30000, 500, 27000], color: 0x93c5fd, kind: 'cluster' },
      { id: 'omega-centauri', name: 'Omega Centauri (NGC 5139)', type: 'Globular Cluster', cat: 'Stars', canon: [32000, -1200, 30000], color: 0xfde68a, kind: 'cluster' },
      { id: 'm101-pinwheel', name: 'Pinwheel Galaxy (M101)', type: 'Grand-Design Spiral Galaxy', cat: 'Galaxies', canon: raDecDistToCanonical(210.802, 54.349, galaxyDistMlyToUnits(21.0)), color: 0x60a5fa, kind: 'galaxy' },
      { id: 'm81-bodes', name: "Bode's Galaxy (M81)", type: 'Spiral Galaxy', cat: 'Galaxies', canon: raDecDistToCanonical(148.888, 69.065, galaxyDistMlyToUnits(11.8)), color: 0xfbbf24, kind: 'galaxy' },
      { id: 'm82-cigar', name: 'Cigar Galaxy (M82)', type: 'Starburst Galaxy', cat: 'Galaxies', canon: raDecDistToCanonical(148.968, 69.680, galaxyDistMlyToUnits(11.5)), color: 0xfb7185, kind: 'galaxy' },
    ];
    for (const s of sci) {
      const sec = new THREE.Group();
      sec.name = s.id;
      sec.userData.sectorLabel = s.name;
      sec.userData.layerGroup = 'real';
      this.root.add(sec);
      floatingOrigin?.attachSector(sec, s.canon[0], s.canon[1], s.canon[2], { maxRenderDist: s.kind === 'galaxy' ? 245000 : 90000, layer: 'real', label: s.name });
      if (s.kind === 'nebula') {
        const isRing = s.id === 'ring-nebula' || s.id === 'helix-nebula';
        const cnt = quality.scaledCount(2400);
        const pts = new Float32Array(cnt * 3);
        const cols = new Float32Array(cnt * 3);
        const cIn = new THREE.Color(isRing ? 0x34d399 : s.color);
        const cOut = new THREE.Color(isRing ? 0xf472b6 : 0x7dd3fc);
        const tmpC = new THREE.Color();
        for (let i = 0; i < cnt; i++) {
          const a = rng() * Math.PI * 2;
          const r = isRing ? 1800 + (rng() - 0.5) * 900 : Math.pow(rng(), 1.3) * 5400;
          pts[i * 3] = Math.cos(a) * r;
          pts[i * 3 + 1] = isRing ? (rng() - 0.5) * 700 : (rng() - 0.5) * 2200 * (1 - r / 6400);
          pts[i * 3 + 2] = Math.sin(a) * r;
          tmpC.copy(cIn).lerp(cOut, Math.min(1, r / 4800));
          cols[i * 3] = tmpC.r;
          cols[i * 3 + 1] = tmpC.g;
          cols[i * 3 + 2] = tmpC.b;
        }
        const mesh = new THREE.Points(this.track(new THREE.BufferGeometry()).setAttribute('position', new THREE.BufferAttribute(pts, 3)).setAttribute('color', new THREE.BufferAttribute(cols, 3)), this.track(new THREE.PointsMaterial({ size: isRing ? 140 : 185, map: getGlowTexture(), vertexColors: true, transparent: true, opacity: 0.76, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })));
        mesh.raycast = () => {};
        sec.add(mesh);
      } else if (s.kind === 'cluster') {
        const cloud = new GalaxyCloud({ count: 6000, radius: s.id === 'omega-centauri' ? 9000 : 4500, thickness: 3000, morphology: s.id === 'omega-centauri' ? 'elliptical' : 'spiral', coreColor: s.color, armColor: s.color, seed: 27945 }, quality, this.track);
        sec.add(cloud.group);
        this.clouds.push(cloud);
      } else {
        const cloud = new GalaxyCloud({ count: 14000, radius: 28000, thickness: 2000, morphology: 'spiral', arms: 3, coreColor: 0xfff4d6, armColor: s.color, dustCount: 1400, seed: 27949 }, quality, this.track);
        sec.add(cloud.group);
        this.clouds.push(cloud);
        this.deepSpace?.registerGalaxyProxy({ canonical: s.canon, layer: 'real', radius: 28000, handoffNear: 120000, handoffFar: 205000, coreColor: 0xfff4d6, armColor: s.color, kind: 'spiral', aspect: s.id === 'm82-cigar' ? 0.26 : 0.78, tilt: 0.25 });
      }
      addHitSphere(sec, s.kind === 'galaxy' ? 6000 : 1800, quality, { id: s.id, name: s.name, type: s.type, category: s.cat, system: s.name, galaxy: 'Milky Way', description: s.name, facts: [s.canon.join(', ')], viewDistance: s.kind === 'galaxy' ? 24000 : 5200, viewOffset: [0.35, 0.4, 0.85], canonical: s.canon, layer: 'real' }, this.track);
    }
  }

  private syncImagOverlay(sector: THREE.Group, r: number, d: number): void {
    let ov = sector.userData._galImagOverlay as THREE.Group | undefined;
    if (this.galaxyImaginaryMode && sector.visible && d < r * 6.5) {
      if (!ov) {
        ov = new THREE.Group();
        ov.add(
          new THREE.Mesh(this.track(new THREE.SphereGeometry(r * 1.18, 22, 14)), this.track(new THREE.MeshBasicMaterial({ color: 0x8b5cf6, wireframe: true, transparent: true, opacity: 0.14, depthWrite: false }))),
          new THREE.Mesh(this.track(new THREE.SphereGeometry(r * 0.2, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5)), this.track(new THREE.MeshBasicMaterial({ color: 0xfff4d6, transparent: true, opacity: 0.24, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }))),
        );
        const lineMat = this.track(new THREE.LineBasicMaterial({ color: 0x4de8e0, transparent: true, opacity: 0.3, depthWrite: false }));
        for (const frac of [0.25, 0.5, 0.75, 1.0]) {
          const pts: THREE.Vector3[] = [];
          for (let k = 0; k <= 64; k++) { const a = (k / 64) * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * r * frac, 0, Math.sin(a) * r * frac)); }
          ov.add(new THREE.LineLoop(this.track(new THREE.BufferGeometry().setFromPoints(pts)), lineMat));
        }
        const spokePts: THREE.Vector3[] = [];
        for (let s = 0; s < 6; s++) { const a = (s / 6) * Math.PI; spokePts.push(new THREE.Vector3(-Math.cos(a) * r, 0, -Math.sin(a) * r), new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r)); }
        ov.add(new THREE.LineSegments(this.track(new THREE.BufferGeometry().setFromPoints(spokePts)), this.track(new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.18, depthWrite: false }))));
        sector.add(ov);
        sector.userData._galImagOverlay = ov;
      }
      ov.visible = true;
    } else if (ov) {
      ov.visible = false;
    }
  }

  update(dt: number, elapsed: number): void {
    if (this.camera) {
      for (const { id, radius, sector, cloud } of this.sectorClouds) {
        if (!sector.visible) continue;
        sector.getWorldPosition(this.tmpWorld);
        const d = this.tmpWorld.distanceTo(this.camera.position);
        this.syncImagOverlay(sector, radius, d);
        if (id === 'milky-way') {
          const mwFade = THREE.MathUtils.smoothstep(d, 44000, 56000);
          cloud.group.visible = mwFade > 0.01;
          if (!cloud.group.visible) continue;
        } else if (id === 'orion-spur') {
          const orFade = THREE.MathUtils.smoothstep(d, 7500, 14500);
          cloud.group.visible = orFade > 0.01;
          if (!cloud.group.visible) continue;
        }
        cloud.update(this.camera);
      }
    }
    if (this.m87Sector?.visible && this.camera) {
      for (const mat of this.jetMats) mat.uniforms.uTime.value = elapsed;
      for (const rig of this.rigs) rig.update(dt, this.camera);
    }
  }

  dispose(): void {
    this.clouds.length = 0;
    this.sectorClouds.length = 0;
    this.rigs.length = 0;
    this.jetMats.length = 0;
    this.disposables.disposeAll();
    this.root.removeFromParent();
    this.root.clear();
    this.camera = null;
  }
}
