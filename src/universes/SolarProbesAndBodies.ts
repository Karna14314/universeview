import * as THREE from 'three';
import type { FloatingOrigin } from '../core/FloatingOrigin';
import type { QualityProfile } from '../core/QualityProfile';
import type { ProbeDef, SbdbBody } from '../data/cosmosLoader';
import { Disposables } from '../utils/disposables';
import { createRng } from '../utils/noise';
import { DEG_TO_RAD, computeOrbitalPosition, solarAUtoRender } from '../utils/orbitalMechanics';
import type { KeplerOrbit } from '../utils/orbitalMechanics';
import { addHitSphere, createOrbitLineHelper } from '../utils/realmHelpers';
import type { TrackFn } from '../utils/realmHelpers';

/**
 * Hydrates real JPL SBDB minor bodies (dwarf planets + named asteroids) and
 * 18 NASA / ISRO / ESA human-made spacecraft & probes into the Solar System
 * sector silently after Frame 1 loads.
 */
export class SolarProbesAndBodies {
  readonly root = new THREE.Group();
  private readonly disposables = new Disposables();
  private readonly track: TrackFn = (item) => this.disposables.track(item);
  private readonly orbiters: Array<{ obj: THREE.Object3D; orbit: KeplerOrbit; spinSpeed: number }> = [];
  private readonly tmp = new THREE.Vector3();
  private simDays = 0;
  private orbitLinesVisible = false;

  constructor(scene: THREE.Scene, floatingOrigin: FloatingOrigin, orbitLinesVisible = false) {
    this.orbitLinesVisible = orbitLinesVisible;
    this.root.name = 'solar-sbdb-probes';
    this.root.userData.sectorLabel = 'Solar System (Probes & Minor Bodies)';
    scene.add(this.root);
    floatingOrigin.attachSector(this.root, 4200, 120, 2600, {
      maxRenderDist: 38000,
      layer: 'real',
      label: 'Solar System (Orion Spur)',
    });
  }

  hydrate(
    bodies: SbdbBody[],
    probes: ProbeDef[],
    quality: QualityProfile,
    onAdded: () => void,
  ): void {
    const skipIds = new Set(['pluto', 'ceres', 'haumea']);
    for (const b of bodies) {
      if (skipIds.has(b.id)) continue;
      this.buildSbdbBody(b, quality);
    }
    for (const p of probes) {
      this.buildProbe(p, quality);
    }
    this.update(0, 0);
    onAdded();
  }

  private buildSbdbBody(b: SbdbBody, quality: QualityProfile): void {
    const rng = createRng(b.id.length * 131 + Math.round(b.aAU * 100));
    const baseR = b.kind === 'dwarf' ? 0.52 : THREE.MathUtils.clamp((b.diameterKm ?? 40) / 1400, 0.18, 0.45);
    const geo = this.track(new THREE.IcosahedronGeometry(baseR, b.kind === 'dwarf' ? 2 : 1));
    const pos = geo.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const bump = b.kind === 'dwarf' ? 0.96 + rng() * 0.08 : 0.72 + rng() * 0.56;
      pos.setXYZ(i, v.x * bump, v.y * bump * (b.kind === 'asteroid' ? 0.78 : 0.95), v.z * bump);
    }
    geo.computeVertexNormals();
    const mat = this.track(
      new THREE.MeshStandardMaterial({
        color: b.kind === 'dwarf' ? 0xcbd5e1 : b.kind === 'comet' ? 0xbae6fd : 0x8f8274,
        emissive: b.kind === 'comet' ? 0x38bdf8 : 0x000000,
        emissiveIntensity: b.kind === 'comet' ? 0.35 : 0,
        roughness: 0.9,
        metalness: 0.05,
      }),
    );
    const mesh = new THREE.Mesh(geo, mat);
    this.root.add(mesh);

    const orbit: KeplerOrbit = {
      a: solarAUtoRender(b.aAU),
      e: THREE.MathUtils.clamp(b.e, 0, 0.92),
      i: b.iDeg * DEG_TO_RAD,
      omega: b.wDeg * DEG_TO_RAD,
      lan: b.omDeg * DEG_TO_RAD,
      period: Math.max(10, b.periodDays),
      m0: b.maDeg * DEG_TO_RAD,
    };
    const spinSpeed = b.rotPeriodHr ? (24 / Math.abs(b.rotPeriodHr)) * 0.25 : 0.4;
    this.orbiters.push({ obj: mesh, orbit, spinSpeed });

    const line = createOrbitLineHelper(
      orbit,
      b.kind === 'comet' ? 0x38bdf8 : b.kind === 'dwarf' ? 0xc084fc : 0x94a3b8,
      b.kind === 'comet' ? 0.34 : 0.22,
      this.track,
    );
    line.userData.isOrbitLine = true;
    line.visible = this.orbitLinesVisible;
    this.root.add(line);

    const facts: string[] = [`${b.aAU.toFixed(2)} AU · e = ${b.e.toFixed(3)} · i = ${b.iDeg.toFixed(1)}°`];
    if (b.diameterKm) facts.push(`Diameter: ${b.diameterKm.toFixed(0)} km (JPL SBDB)`);
    if (b.extent) facts.push(`Triaxial extent: ${b.extent} km`);
    if (b.rotPeriodHr) facts.push(`Rotation period: ${b.rotPeriodHr.toFixed(2)} hr`);

    addHitSphere(mesh, Math.max(0.6, baseR * 1.8), quality, {
      id: b.id,
      name: b.shortName,
      type: b.kind === 'dwarf' ? 'Dwarf Planet / TNO (JPL SBDB)' : b.kind === 'comet' ? 'Comet (JPL SBDB)' : 'Minor Planet / Asteroid (JPL SBDB)',
      category: b.kind === 'dwarf' ? 'Planets' : 'Asteroids',
      system: 'Solar System',
      credibility: 'Observed (JPL SBDB)',
      description: `${b.name} — real orbital elements and physical parameters from NASA/JPL Small-Body Database.`,
      facts,
      viewDistance: Math.max(3.5, baseR * 7),
      physical: { semiMajorAxisAU: b.aAU, periodDays: Math.round(b.periodDays) },
      layer: 'real',
    }, this.track);
  }

  private buildProbe(p: ProbeDef, quality: QualityProfile): void {
    const g = new THREE.Group();
    const gold = this.track(new THREE.MeshStandardMaterial({
      color: 0xf0c250,
      emissive: 0x6b5218,
      emissiveIntensity: 0.45,
      metalness: 0.75,
      roughness: 0.3,
    }));
    const foil = this.track(new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.35,
      metalness: 0.65,
      roughness: 0.35,
    }));
    const panel = this.track(new THREE.MeshStandardMaterial({
      color: 0x1e3a8a,
      emissive: 0x0f172a,
      emissiveIntensity: 0.4,
      metalness: 0.4,
      roughness: 0.3,
    }));
    const bus = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.24, 0.24, 0.32)), gold);
    const dish = new THREE.Mesh(this.track(new THREE.ConeGeometry(0.32, 0.14, 16, 1, true)), foil);
    dish.position.y = 0.2;
    dish.rotation.x = Math.PI;
    const wing = new THREE.Mesh(this.track(new THREE.BoxGeometry(1.1, 0.02, 0.22)), panel);
    g.add(bus, dish, wing);
    g.scale.setScalar(0.08);
    this.root.add(g);

    const au = p.au ?? (p.parentId === 'mars' ? 1.524 : p.parentId === 'jupiter' ? 5.2 : 1.0);
    const rOffset = p.parentId === 'earth' ? 0.55 : p.parentId === 'moon' ? 0.75 : p.parentId === 'mars' ? 0.45 : p.parentId === 'jupiter' ? 1.4 : 0;
    const orbit: KeplerOrbit = {
      a: solarAUtoRender(au) + rOffset,
      e: THREE.MathUtils.clamp(p.e ?? 0.02, 0, 0.9),
      i: (p.iDeg ?? 0.5) * DEG_TO_RAD,
      omega: (p.id.length * 0.7) % (Math.PI * 2),
      lan: (p.id.length * 0.4) % (Math.PI * 2),
      period: Math.max(10, p.periodDays),
      m0: (p.id.charCodeAt(0) * 0.17) % (Math.PI * 2),
    };
    this.orbiters.push({ obj: g, orbit, spinSpeed: 0.15 });

    addHitSphere(g, 0.35, quality, {
      id: p.id,
      name: p.name,
      type: `Spacecraft / Probe (${p.agency})`,
      category: 'Other discoveries',
      system: 'Solar System',
      credibility: 'Observed',
      description: `${p.desc} Target: ${p.target}.`,
      facts: p.facts,
      viewDistance: 0.45,
      layer: 'real',
    }, this.track);
  }

  update(dt: number, simDays: number): void {
    this.simDays = simDays;
    for (const o of this.orbiters) {
      computeOrbitalPosition(o.orbit, this.simDays, this.tmp);
      o.obj.position.copy(this.tmp);
      o.obj.rotation.y += dt * o.spinSpeed;
    }
  }

  dispose(): void {
    this.orbiters.length = 0;
    this.disposables.disposeAll();
    this.root.removeFromParent();
    this.root.clear();
  }
}
