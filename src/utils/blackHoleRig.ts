import * as THREE from 'three';
import type { QualityProfile } from '../core/QualityProfile';
import {
  BH_DISK_FRAGMENT_SHADER,
  BH_DISK_VERTEX_SHADER,
  BH_LENS_FRAGMENT_SHADER,
  BH_LENS_VERTEX_SHADER,
} from '../shaders/exotic/blackHole';
import type { TrackFn } from './realmHelpers';

/**
 * Black-hole rig ported from legacy `createBlackHoleRig`
 * (lines 26024–26103): black event-horizon sphere, additive photon-ring
 * lens billboard (8× ehRadius plane, always camera-facing), and a tilted
 * accretion disk ring with Doppler-boosted banded shader.
 */
export interface BlackHoleRigOptions {
  ehRadius?: number;
  diskInner?: number;
  diskOuter?: number;
  innerCol?: [number, number, number];
  midCol?: [number, number, number];
  outerCol?: [number, number, number];
  lensColA?: [number, number, number];
  lensColB?: [number, number, number];
  doppler?: number;
  tiltX?: number;
  tiltY?: number;
  archedLensing?: boolean;
}

export class BlackHoleRig {
  readonly group = new THREE.Group();
  private readonly lensMat: THREE.ShaderMaterial;
  private readonly diskMat: THREE.ShaderMaterial;
  private readonly lensBillboard: THREE.Mesh;

  constructor(options: BlackHoleRigOptions, quality: QualityProfile, track: TrackFn) {
    const ehRadius = options.ehRadius ?? 18;
    const diskInner = options.diskInner ?? 23;
    const diskOuter = options.diskOuter ?? 79;
    const innerCol = options.innerCol ?? [1.0, 0.96, 0.88];
    const midCol = options.midCol ?? [1.0, 0.48, 0.14];
    const outerCol = options.outerCol ?? [0.56, 0.34, 0.96];
    const lensColA = options.lensColA ?? [0.55, 0.38, 1.0];
    const lensColB = options.lensColB ?? [1.0, 0.72, 0.35];
    const doppler = options.doppler ?? 0.25;
    const tiltX = options.tiltX ?? Math.PI * 0.44;
    const tiltY = options.tiltY ?? 0.22;

    const horizon = new THREE.Mesh(
      track(new THREE.SphereGeometry(ehRadius, quality.isMobile ? 28 : 40, quality.isMobile ? 20 : 30)),
      track(new THREE.MeshBasicMaterial({ color: 0x000000 })),
    );
    this.group.add(horizon);

    this.lensMat = track(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uColA: { value: new THREE.Color(...lensColA) },
          uColB: { value: new THREE.Color(...lensColB) },
          uDoppler: { value: doppler },
          uArched: { value: options.archedLensing ? 1.0 : 0.0 },
        },
        vertexShader: BH_LENS_VERTEX_SHADER,
        fragmentShader: BH_LENS_FRAGMENT_SHADER,
      }),
    );
    this.lensBillboard = new THREE.Mesh(
      track(new THREE.PlaneGeometry(ehRadius * 8.0, ehRadius * 8.0)),
      this.lensMat,
    );
    this.lensBillboard.raycast = () => {};
    this.group.add(this.lensBillboard);

    this.diskMat = track(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uInnerR: { value: diskInner },
          uSpanR: { value: Math.max(1, diskOuter - diskInner) },
          uInnerCol: { value: new THREE.Color(...innerCol) },
          uMidCol: { value: new THREE.Color(...midCol) },
          uOuterCol: { value: new THREE.Color(...outerCol) },
          uDoppler: { value: doppler },
        },
        vertexShader: BH_DISK_VERTEX_SHADER,
        fragmentShader: BH_DISK_FRAGMENT_SHADER,
      }),
    );
    const diskMesh = new THREE.Mesh(
      track(new THREE.RingGeometry(diskInner, diskOuter, 128, 4)),
      this.diskMat,
    );
    diskMesh.rotation.x = tiltX;
    diskMesh.rotation.y = tiltY;
    diskMesh.raycast = () => {};
    this.group.add(diskMesh);
  }

  /** Advance shader clocks and face the lens billboard to the camera. */
  update(dt: number, camera: THREE.Camera): void {
    this.lensMat.uniforms.uTime.value += dt;
    this.diskMat.uniforms.uTime.value += dt;
    this.lensBillboard.lookAt(camera.position);
  }
}
