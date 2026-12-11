import * as THREE from 'three';
import type { QualityProfile } from '../core/QualityProfile';
import {
  GALAXY_CORE_GLOW_FRAGMENT_SHADER,
  GALAXY_CORE_GLOW_VERTEX_SHADER,
} from '../shaders/galaxies/coreGlow';
import { createRng } from './noise';
import { getGlowTexture } from './realmHelpers';
import type { TrackFn } from './realmHelpers';

/**
 * Galaxy star-cloud builder ported from legacy `buildStarCloud`
 * (lines 27591–27703): morphology-specific point distributions
 * (barred/open spiral, elliptical, sombrero, ring, irregular, interacting),
 * HII-region colour sprinkling, optional dust lane points, and a
 * camera-facing core-glow billboard (glow diameter = radius·coreScale·5.2).
 * Star/dust counts scale by `QualityProfile.particleMultiplier`.
 */
export type GalaxyMorphology =
  | 'spiral'
  | 'open-spiral'
  | 'barred-spiral'
  | 'elliptical'
  | 'sombrero'
  | 'ring'
  | 'irregular'
  | 'interacting';

export interface GalaxyCloudOptions {
  count: number;
  radius: number;
  thickness: number;
  morphology: GalaxyMorphology;
  arms?: number;
  barFrac?: number;
  coreColor: THREE.ColorRepresentation;
  armColor: THREE.ColorRepresentation;
  dustCount?: number;
  dustColor?: THREE.ColorRepresentation;
  coreScale?: number;
  seed?: number;
}

export class GalaxyCloud {
  readonly group = new THREE.Group();
  private dustMat: THREE.PointsMaterial | null = null;
  private readonly coreGlowMat: THREE.ShaderMaterial;
  private readonly coreGlow: THREE.Mesh;
  private readonly radius: number;
  private readonly tmpWorld = new THREE.Vector3();

  constructor(options: GalaxyCloudOptions, quality: QualityProfile, track: TrackFn) {
    const {
      radius,
      thickness,
      morphology,
      arms = 4,
      barFrac = 0.0,
      coreColor,
      armColor,
      dustCount = 0,
      dustColor = 0x05080f,
      coreScale = 0.085,
    } = options;
    this.radius = radius;
    const rng = createRng(options.seed ?? 4242);
    const count = quality.scaledCount(options.count);
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const cCore = new THREE.Color(coreColor);
    const cArm = new THREE.Color(armColor);
    const cHII = new THREE.Color(0xf472b6);

    for (let i = 0; i < count; i++) {
      let x = 0;
      let y = 0;
      let z = 0;
      let rNorm = 0;
      if (morphology === 'elliptical') {
        rNorm = Math.pow(rng(), 2.2);
        const yAspect = Math.min(0.84, Math.max(0.32, (thickness || radius * 0.72) / radius));
        const r = 360 * (radius / 42000) + rNorm * Math.max(100 * (radius / 42000), radius - 360 * (radius / 42000));
        const th = rng() * Math.PI * 2;
        const ph = Math.acos(2 * rng() - 1);
        x = r * Math.sin(ph) * Math.cos(th) * 1.15;
        y = r * Math.cos(ph) * yAspect;
        z = r * Math.sin(ph) * Math.sin(th) * 0.95;
      } else if (morphology === 'sombrero') {
        if (i < count * 0.42) {
          rNorm = Math.pow(rng(), 2.0) * 0.44;
          const r = 240 * (radius / 30000) + rNorm * radius;
          const th = rng() * Math.PI * 2;
          const ph = Math.acos(2 * rng() - 1);
          x = r * Math.sin(ph) * Math.cos(th) * 1.12;
          y = r * Math.cos(ph) * 0.48;
          z = r * Math.sin(ph) * Math.sin(th) * 1.12;
        } else {
          const t = rng();
          rNorm = 0.25 + t * 0.75;
          const r = rNorm * radius;
          const a = rng() * Math.PI * 2;
          x = Math.cos(a) * r;
          y = (rng() - 0.5) * thickness * (1.0 - t * 0.55);
          z = Math.sin(a) * r;
        }
      } else if (morphology === 'ring') {
        if (i < count * 0.28) {
          rNorm = Math.pow(rng(), 1.8) * 0.22;
          const r = rNorm * radius;
          const th = rng() * Math.PI * 2;
          const ph = Math.acos(2 * rng() - 1);
          x = r * Math.sin(ph) * Math.cos(th);
          y = r * Math.cos(ph) * 0.88;
          z = r * Math.sin(ph) * Math.sin(th);
        } else {
          rNorm = 0.62 + (rng() - 0.5) * 0.2;
          const r = rNorm * radius;
          const a = rng() * Math.PI * 2;
          x = Math.cos(a) * r;
          y = (rng() - 0.5) * thickness * 0.5;
          z = Math.sin(a) * r;
        }
      } else if (morphology === 'irregular') {
        if (i < count * barFrac) {
          x = (rng() - 0.5) * radius * 0.95;
          y = (rng() - 0.5) * thickness * 0.7;
          z = (rng() - 0.5) * radius * 0.28;
          rNorm = Math.min(1, Math.hypot(x, z) / radius);
        } else {
          const clump = i % 5;
          const cx = (clump - 2) * radius * 0.22;
          const cz = ((clump % 2) - 0.5) * radius * 0.35;
          rNorm = Math.pow(rng(), 1.2);
          const r = rNorm * radius * 0.55;
          const a = rng() * Math.PI * 2;
          x = cx + Math.cos(a) * r;
          y = (rng() - 0.5) * thickness * (1.2 - rNorm * 0.6);
          z = cz + Math.sin(a) * r;
        }
      } else if (morphology === 'interacting') {
        if (i > count * 0.62) {
          const tailSign = i % 2 === 0 ? 1 : -1;
          const t = rng();
          const ang = t * 2.4 + (tailSign > 0 ? 0.3 : Math.PI + 0.3);
          const r = (0.28 + t * 0.82) * radius;
          x = Math.cos(ang) * r + tailSign * radius * 0.14;
          z = Math.sin(ang) * r * 0.72;
          y = Math.sin(t * Math.PI) * tailSign * radius * 0.22 + (rng() - 0.5) * thickness * 0.6;
          rNorm = Math.min(1, r / radius);
        } else {
          const cs = i % 2 === 0 ? -1 : 1;
          rNorm = Math.pow(rng(), 1.6);
          const r = rNorm * radius * 0.45;
          const a = rng() * Math.PI * 2;
          x = cs * radius * 0.22 + Math.cos(a) * r;
          y = cs * radius * 0.08 + (rng() - 0.5) * thickness;
          z = Math.sin(a) * r;
        }
      } else {
        if (barFrac > 0 && i < count * barFrac) {
          const t = (rng() - 0.5) * 2;
          x = t * radius * 0.28;
          z = (rng() - 0.5) * radius * 0.08;
          y = (rng() - 0.5) * thickness * 1.4;
          rNorm = Math.abs(t) * 0.28;
        } else {
          rNorm = Math.pow(rng(), 1.45);
          const r = (barFrac > 0 ? 0.14 : 0.02) * radius + rNorm * radius * 0.86;
          const armIdx = i % arms;
          const baseAngle = (armIdx / arms) * Math.PI * 2;
          const spin = rNorm * (morphology === 'open-spiral' ? 3.8 : 6.2);
          const spread = (rng() - 0.5) * (morphology === 'open-spiral' ? 0.55 + rNorm * 0.95 : 0.28 + rNorm * 0.72);
          const ang = baseAngle + spin + spread;
          x = Math.cos(ang) * r;
          z = Math.sin(ang) * r;
          y = (rng() - 0.5) * (thickness * (0.45 + 0.55 * (1 - rNorm)) + Math.exp(-rNorm * 5.0) * thickness * 2.2);
        }
      }
      pos[i * 3] = x;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z;
      const mixed = morphology === 'ring' ? (rNorm < 0.3 ? cCore : cArm) : cCore.clone().lerp(cArm, Math.min(1, rNorm * 1.35));
      if (morphology !== 'elliptical' && rNorm > 0.25 && rng() < 0.06) mixed.copy(cHII);
      const lum = morphology === 'elliptical' ? 1.0 - rNorm * 0.6 : 1.0 - rNorm * 0.45;
      col[i * 3] = mixed.r * lum;
      col[i * 3 + 1] = mixed.g * lum;
      col[i * 3 + 2] = mixed.b * lum;
    }

    const geo = track(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = track(
      new THREE.PointsMaterial({
        size: radius * 0.015,
        map: getGlowTexture(),
        vertexColors: true,
        transparent: true,
        opacity: 0.84,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
    );
    const pts = new THREE.Points(geo, mat);
    pts.raycast = () => {};
    this.group.add(pts);

    if (dustCount > 0) {
      const scaledDust = quality.scaledCount(dustCount);
      const dPos = new Float32Array(scaledDust * 3);
      for (let i = 0; i < scaledDust; i++) {
        const rNorm = 0.16 + rng() * 0.75;
        const r = rNorm * radius;
        const ang = ((i % arms) / arms) * Math.PI * 2 + rNorm * 6.0 - 0.14 + (rng() - 0.5) * 0.18;
        dPos[i * 3] = Math.cos(ang) * r;
        dPos[i * 3 + 1] = (rng() - 0.5) * thickness * 0.3;
        dPos[i * 3 + 2] = Math.sin(ang) * r;
      }
      const dustMat = track(
        new THREE.PointsMaterial({
          color: dustColor,
          size: radius * 0.025,
          map: getGlowTexture(),
          transparent: true,
          opacity: 0.52,
          depthWrite: false,
          fog: false,
        }),
      );
      dustMat.userData.baseOpacity = 0.52;
      this.dustMat = dustMat;
      const dustGeo = track(new THREE.BufferGeometry());
      dustGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
      const dustPts = new THREE.Points(dustGeo, dustMat);
      dustPts.raycast = () => {};
      this.group.add(dustPts);
    }

    this.coreGlowMat = track(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
        uniforms: {
          uCoreColor: { value: new THREE.Color(coreColor) },
          uOpacity: { value: 0.65 },
        },
        vertexShader: GALAXY_CORE_GLOW_VERTEX_SHADER,
        fragmentShader: GALAXY_CORE_GLOW_FRAGMENT_SHADER,
      }),
    );
    this.coreGlow = new THREE.Mesh(track(new THREE.PlaneGeometry(2, 2)), this.coreGlowMat);
    const glowDiam = radius * coreScale * 5.2;
    this.coreGlow.scale.set(glowDiam, glowDiam, 1);
    this.coreGlow.raycast = () => {};
    this.group.add(this.coreGlow);
  }

  /** Billboard the core glow; fade dust/core when diving inside (registerCoreFade technique). */
  update(camera: THREE.Camera): void {
    this.coreGlow.lookAt(camera.position);
    this.group.getWorldPosition(this.tmpWorld);
    const d = camera.position.distanceTo(this.tmpWorld);
    const fade = THREE.MathUtils.clamp((d - this.radius * 0.04) / (this.radius * 0.16), 0.12, 1);
    if (this.dustMat) this.dustMat.opacity = 0.52 * fade;
    this.coreGlowMat.uniforms.uOpacity.value = 0.65 * fade;
  }
}
