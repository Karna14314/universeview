import * as THREE from 'three';
import type { QualityProfile } from '../core/QualityProfile';
import type { SelectableInfo, UniverseLayer } from '../universes/types';
import {
  SUN_CORE_FRAGMENT_SHADER,
  SUN_CORE_VERTEX_SHADER,
  SUN_CORONA_FRAGMENT_SHADER,
  SUN_CORONA_VERTEX_SHADER,
} from '../shaders/solar/sun';
import { computeOrbitalPosition, solarAUtoRender } from './orbitalMechanics';
import type { KeplerOrbit } from './orbitalMechanics';
import { createRng } from './noise';

export type TrackFn = <T extends { dispose: () => void }>(item: T) => T;

let glowTextureCache: THREE.CanvasTexture | null = null;

/** Soft radial dot texture (legacy `createGlowDotTexture`, lines 23782–23794). Shared singleton; intentionally never disposed. */
export function getGlowTexture(): THREE.CanvasTexture {
  if (glowTextureCache) return glowTextureCache;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.35, 'rgba(255,255,255,0.55)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }
  glowTextureCache = new THREE.CanvasTexture(canvas);
  return glowTextureCache;
}

export interface StarObject {
  group: THREE.Group;
  coreMat: THREE.ShaderMaterial;
  coronaMat: THREE.ShaderMaterial;
  coronaMesh: THREE.Mesh;
  light: THREE.PointLight;
}

export interface StarSpec {
  radius: number;
  colorCore: number;
  colorEdge: number;
  colorCorona: number;
  lightIntensity: number;
  lightDistance: number;
}

/** Legacy `createStar` core+corona+light (lines 25175–25350, main style). */
export function createStarObject(
  spec: StarSpec,
  quality: QualityProfile,
  track: TrackFn,
): StarObject {
  const group = new THREE.Group();
  const coreGeo = track(
    new THREE.SphereGeometry(spec.radius, quality.isMobile ? 36 : 52, quality.isMobile ? 24 : 38),
  );
  const coreMat = track(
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
  group.add(new THREE.Mesh(coreGeo, coreMat));

  const coronaMat = track(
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
  const coronaMesh = new THREE.Mesh(track(new THREE.PlaneGeometry(1, 1)), coronaMat);
  coronaMesh.scale.setScalar(spec.radius * 6.4);
  coronaMesh.frustumCulled = false;
  coronaMesh.raycast = () => {};
  group.add(coronaMesh);

  const light = new THREE.PointLight(spec.colorCore, spec.lightIntensity, spec.lightDistance, 0.35);
  group.add(light);
  return { group, coreMat, coronaMat, coronaMesh, light };
}

/** Advance a star's shader clocks and face its corona to the camera. */
export function updateStarObject(star: StarObject, elapsed: number, camera: THREE.Camera): void {
  star.coreMat.uniforms.uTime.value = elapsed;
  star.coronaMat.uniforms.uTime.value = elapsed;
  star.coronaMesh.quaternion.copy(camera.quaternion);
}

/** Infer Cosmic Atlas category from `type` when `category` is not explicitly set. */
export function inferCategory(type: string, explicit?: string): string {
  if (explicit) return explicit;
  const t = type.toLowerCase();
  if (/galaxy|spiral|elliptical|irregular|ring galaxy/.test(t)) return 'Galaxies';
  if (/region|spur|supercluster|void/.test(t)) return 'Regions';
  if (/black hole|smbh|kerr|white hole|tde|microlens/.test(t)) return 'Black holes';
  if (/pulsar|magnetar|neutron|quark star/.test(t)) return 'Neutron stars';
  if (/wormhole/.test(t)) return 'Wormholes';
  if (/nebula|remnant|nursery/.test(t)) return 'Nebulae';
  if (/moon|satellite/.test(t)) return 'Moons';
  if (/asteroid|comet|belt|trojan/.test(t)) return 'Asteroids';
  if (/planet|giant|terrestrial|ocean|exoplanet|earth|dwarf/.test(t)) return 'Planets';
  if (/star|dwarf|supergiant|binary|wolf-rayet|protostar|sun/.test(t)) return 'Stars';
  if (/megastructure|aperture|brain|probe|observatory/.test(t)) return 'Megastructures';
  return 'Other discoveries';
}

export type HitInfoInput = Omit<SelectableInfo, 'focusObject'>;

/**
 * Invisible selection proxy (legacy pick roots rebuilt at larger touch
 * targets): a sphere around `parent`, inflated on mobile, raycastable but
 * never rendered (colour/depth writes off, opacity 0).
 */
export function addHitSphere(
  parent: THREE.Object3D,
  radius: number,
  quality: QualityProfile,
  info: HitInfoInput,
  track: TrackFn,
): THREE.Mesh {
  const hitRadius = Math.max(radius * (quality.isMobile ? 2.6 : 1.8), quality.isMobile ? 3.4 : 1.4);
  const mesh = new THREE.Mesh(
    track(new THREE.SphereGeometry(hitRadius, 12, 8)),
    track(
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
        colorWrite: false,
      }),
    ),
  );
  let layer = info.layer;
  for (let node: THREE.Object3D | null = parent; !layer && node; node = node.parent) {
    layer = node.userData.layerGroup as UniverseLayer | undefined;
  }
  const selectable: SelectableInfo = { ...info, focusObject: parent, ...(layer ? { layer } : {}) };
  mesh.userData.selectableInfo = selectable;
  mesh.userData.isHitProxy = true;
  mesh.raycast = THREE.Mesh.prototype.raycast;
  parent.add(mesh);
  return mesh;
}

/** Legacy planet wiring orbit derivation (lines 25456–25459). */
export function keplerFromAU(au: number, e: number, iDeg: number, period: number, m0: number): KeplerOrbit {
  return {
    a: solarAUtoRender(au),
    e,
    i: (iDeg * Math.PI) / 180,
    omega: (m0 * 0.7) % (Math.PI * 2),
    lan: (m0 * 0.4) % (Math.PI * 2),
    period,
    m0,
  };
}

/** Legacy `createOrbitLine` (lines 25138–25151), flagged for HUD toggling. */
export function createOrbitLineHelper(
  orbit: KeplerOrbit,
  colorHex: number,
  opacity: number,
  track: TrackFn,
): THREE.LineLoop {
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
      new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity, depthWrite: false }),
    ),
  );
  line.userData.isOrbitLine = true;
  line.raycast = () => {};
  return line;
}

/** Seeded spherical point cloud (galaxies, swarms, clusters). */
export function pointsCloud(
  count: number,
  radius: number,
  colorA: THREE.ColorRepresentation,
  colorB: THREE.ColorRepresentation,
  pointSize: number,
  seed: number,
  track: TrackFn,
  flatten = 0.35,
): THREE.Points {
  const rng = createRng(seed);
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const ca = new THREE.Color(colorA);
  const cb = new THREE.Color(colorB);
  for (let i = 0; i < count; i++) {
    const r = radius * (0.25 + rng() * 0.75);
    const th = rng() * Math.PI * 2;
    const ph = Math.acos(2 * rng() - 1);
    pos[i * 3] = r * Math.sin(ph) * Math.cos(th);
    pos[i * 3 + 1] = r * Math.cos(ph) * flatten;
    pos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
    const t = rng();
    col[i * 3] = ca.r + (cb.r - ca.r) * t;
    col[i * 3 + 1] = ca.g + (cb.g - ca.g) * t;
    col[i * 3 + 2] = ca.b + (cb.b - ca.b) * t;
  }
  const geo = track(new THREE.BufferGeometry());
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = track(
    new THREE.PointsMaterial({
      size: pointSize,
      map: getGlowTexture(),
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const pts = new THREE.Points(geo, mat);
  pts.raycast = () => {};
  return pts;
}

/** Text label sprite (legacy named-star/constellation label technique). */
export function labelSprite(
  text: string,
  colorCss: string,
  height: number,
  track: TrackFn,
): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.font = '600 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.9)';
    ctx.shadowBlur = 10;
    ctx.fillStyle = colorCss;
    ctx.fillText(text, 256, 48);
  }
  const tex = track(new THREE.CanvasTexture(canvas));
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = track(
    new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.92 }),
  );
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(height * (512 / 96), height, 1);
  sprite.raycast = () => {};
  return sprite;
}

/** Soft additive glow sprite (lens-flare / halo technique). */
export function glowSprite(
  color: THREE.ColorRepresentation,
  scale: number,
  opacity: number,
  track: TrackFn,
): THREE.Sprite {
  const mat = track(
    new THREE.SpriteMaterial({
      map: getGlowTexture(),
      color,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const sprite = new THREE.Sprite(mat);
  sprite.scale.setScalar(scale);
  sprite.raycast = () => {};
  return sprite;
}
