import * as THREE from 'three';
import type { QualityProfile } from '../core/QualityProfile';
import {
  SKY_DOME_FRAGMENT_SHADER,
  SKY_DOME_VERTEX_SHADER,
} from '../shaders/solar/skyDome';
import {
  STARFIELD_FRAGMENT_SHADER,
  STARFIELD_VERTEX_SHADER,
} from '../shaders/solar/starfield';
import { NEBULA_FRAGMENT_SHADER, NEBULA_VERTEX_SHADER } from '../shaders/solar/nebula';
import { createRng } from '../utils/noise';
import { disposeObject3D } from '../utils/disposables';

/**
 * Solar-system backdrop, ported from the legacy deep-space module (lines
 * 23807–24046): dust-band dome, blackbody-coloured starfield with galactic
 * band bias and twinkle/diffraction shader, and layered fbm nebulae.
 * Legacy scale is preserved (95,000-unit dome, 56,000–84,000 star shell);
 * the group sky-locks to the camera each frame so the moving galactic
 * frame can never leave the dome (far plane 160,000).
 * Star count is scaled by `quality.particleMultiplier`.
 */
export class SolarBackdrop {
  readonly group = new THREE.Group();
  private readonly starMaterial: THREE.ShaderMaterial;
  private readonly nebulaMaterials: THREE.ShaderMaterial[] = [];

  constructor(quality: QualityProfile) {
    this.group.name = 'solar-backdrop';
    const rng = createRng(20261211);

    // 1. Deep-space dome with galactic dust band.
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(95000, 32, 24),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          uColorZenith: { value: new THREE.Color(0x02040a) },
          uColorHorizon: { value: new THREE.Color(0x051020) },
          uColorBand: { value: new THREE.Color(0x0d2136) },
          uColorWarm: { value: new THREE.Color(0x1b1528) },
        },
        vertexShader: SKY_DOME_VERTEX_SHADER,
        fragmentShader: SKY_DOME_FRAGMENT_SHADER,
      }),
    );
    dome.renderOrder = -10;
    dome.frustumCulled = false;
    this.group.add(dome);

    // 2. Blackbody spectral starfield (procedural fill; Hipparcos catalog
    //    subset of the legacy field is not ported).
    const starCount = quality.scaledCount(14000);
    const starPos = new Float32Array(starCount * 3);
    const starCol = new Float32Array(starCount * 3);
    const starSize = new Float32Array(starCount);
    const starPhase = new Float32Array(starCount);
    const tempSamples = [3100, 3800, 4600, 5800, 6800, 8800, 14000, 24000];
    const galTilt = new THREE.Euler(0.32, 0.0, -0.35);
    const tmpVec = new THREE.Vector3();
    for (let i = 0; i < starCount; i++) {
      const r = 56000 + rng() * 28000;
      const theta = rng() * Math.PI * 2;
      const u = (rng() - 0.5) * 2;
      const biasedU = rng() < 0.5 ? u * 0.22 : u;
      const phi = Math.acos(THREE.MathUtils.clamp(biasedU, -1, 1));
      tmpVec
        .set(r * Math.sin(phi) * Math.cos(theta), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(theta))
        .applyEuler(galTilt);
      starPos[i * 3] = tmpVec.x;
      starPos[i * 3 + 1] = tmpVec.y;
      starPos[i * 3 + 2] = tmpVec.z;
      const c = blackbodyColor(tempSamples[Math.floor(rng() * tempSamples.length)] ?? 5800);
      const magPow = Math.pow(rng(), 3.6);
      const lum = 0.25 + magPow * 0.45;
      starCol[i * 3] = c.r * lum;
      starCol[i * 3 + 1] = c.g * lum;
      starCol[i * 3 + 2] = c.b * lum;
      starSize[i] = 2.6 + magPow * 10.5;
      starPhase[i] = rng() * Math.PI * 2;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute('aColor', new THREE.BufferAttribute(starCol, 3));
    starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSize, 1));
    starGeo.setAttribute('aPhase', new THREE.BufferAttribute(starPhase, 1));
    this.starMaterial = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, quality.dprCap) },
      },
      vertexShader: STARFIELD_VERTEX_SHADER,
      fragmentShader: STARFIELD_FRAGMENT_SHADER,
    });
    const starPoints = new THREE.Points(starGeo, this.starMaterial);
    starPoints.frustumCulled = false;
    this.group.add(starPoints);

    // 3. Layered fbm nebula billboards — legacy clusters verbatim
    //    (lines 24009–24015: positions, scales, colours, seeds, layers).
    const nebulaClusters = [
      { pos: [19800, 6600, -52800], scale: 46200, colorA: 0x0b5e6e, colorB: 0x4de8e0, opacity: 0.24, seed: 1.4, dark: false, layers: 3 },
      { pos: [-35200, 12100, -39600], scale: 50600, colorA: 0x481a7a, colorB: 0xd94be8, opacity: 0.2, seed: 4.7, dark: false, layers: 3 },
      { pos: [31900, -9900, 37400], scale: 42900, colorA: 0x7a3812, colorB: 0xe8b95a, opacity: 0.2, seed: 8.2, dark: false, layers: 3 },
      { pos: [-17600, 2200, -46200], scale: 39600, colorA: 0x020408, colorB: 0x04070e, opacity: 0.64, seed: 12.1, dark: true, layers: 2 },
      { pos: [26400, -4400, 30800], scale: 35200, colorA: 0x020408, colorB: 0x04070e, opacity: 0.58, seed: 15.9, dark: true, layers: 2 },
    ];
    const nebPlaneGeo = new THREE.PlaneGeometry(1, 1);
    for (const cluster of nebulaClusters) {
      for (let l = 0; l < cluster.layers; l++) {
        const mat = new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          fog: false,
          side: THREE.DoubleSide,
          blending: cluster.dark ? THREE.NormalBlending : THREE.AdditiveBlending,
          uniforms: {
            uColorA: { value: new THREE.Color(cluster.colorA) },
            uColorB: { value: new THREE.Color(cluster.colorB) },
            uSeed: { value: cluster.seed + l * 2.31 },
            uTime: { value: 0 },
            uOpacity: { value: cluster.opacity * (1 - l * 0.18) },
            uIsDark: { value: cluster.dark ? 1.0 : 0.0 },
          },
          vertexShader: NEBULA_VERTEX_SHADER,
          fragmentShader: NEBULA_FRAGMENT_SHADER,
        });
        this.nebulaMaterials.push(mat);
        const mesh = new THREE.Mesh(nebPlaneGeo, mat);
        const s = cluster.scale * (1 + l * 0.22);
        mesh.scale.set(s, s * (0.75 + (l % 2) * 0.25), 1);
        mesh.position.set(cluster.pos[0] + (l - 1) * 3080, cluster.pos[1] + (l - 1) * 1980, cluster.pos[2] + (l - 1) * 2420);
        mesh.lookAt(0, 0, 0);
        mesh.rotateZ(l * 0.65);
        mesh.rotateX((l - 1) * 0.25);
        mesh.renderOrder = cluster.dark ? -8 : -7;
        mesh.frustumCulled = false;
        this.group.add(mesh);
      }
    }
  }

  update(elapsed: number, cameraPosition: THREE.Vector3): void {
    this.group.position.copy(cameraPosition);
    this.starMaterial.uniforms.uTime.value = elapsed;
    for (const mat of this.nebulaMaterials) mat.uniforms.uTime.value = elapsed;
  }

  dispose(): void {
    disposeObject3D(this.group);
    this.nebulaMaterials.length = 0;
  }
}

/** Tanner/Helland blackbody colour approximation, as in the legacy field. */
function blackbodyColor(tempK: number): THREE.Color {
  const t = THREE.MathUtils.clamp(tempK / 100, 10, 400);
  let r = 0;
  let g = 0;
  let b = 0;
  if (t <= 66) {
    r = 255;
    g = THREE.MathUtils.clamp(99.4708 * Math.log(t) - 161.1195, 0, 255);
    b = t <= 19 ? 0 : THREE.MathUtils.clamp(138.5177 * Math.log(t - 10) - 305.0448, 0, 255);
  } else {
    r = THREE.MathUtils.clamp(329.6987 * Math.pow(t - 60, -0.1332), 0, 255);
    g = THREE.MathUtils.clamp(288.1221 * Math.pow(t - 60, -0.0755), 0, 255);
    b = 255;
  }
  return new THREE.Color(r / 255, g / 255, b / 255);
}
