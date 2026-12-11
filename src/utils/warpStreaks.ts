import * as THREE from 'three';
import type { QualityProfile } from '../core/QualityProfile';
import { createRng } from './noise';
import { getGlowTexture } from './realmHelpers';

/**
 * Camera-attached hyperspace star-streak & spark animation
 * (exact port of legacy lines 28310–28323, 28970–28986).
 */
export class WarpStreaks {
  private readonly streakLines: THREE.LineSegments;
  private readonly sparkPts: THREE.Points;
  private readonly streakGeo: THREE.BufferGeometry;
  private readonly sparkGeo: THREE.BufferGeometry;
  private readonly streakMat: THREE.LineBasicMaterial;
  private readonly sparkMat: THREE.PointsMaterial;
  private readonly seeds: Array<{ x: number; y: number; z: number; speed: number }> = [];
  private readonly count: number;

  constructor(camera: THREE.Camera, quality: QualityProfile) {
    this.count = quality.scaledCount(320);
    const streakPos = new Float32Array(this.count * 6);
    const sparkPos = new Float32Array(this.count * 3);
    const rng = createRng(28310);

    for (let i = 0; i < this.count; i++) {
      const ang = rng() * Math.PI * 2;
      const r = 5 + rng() * 34;
      const z0 = -20 - rng() * 140;
      const x = Math.cos(ang) * r;
      const y = Math.sin(ang) * r;
      this.seeds.push({ x, y, z: z0, speed: 0.7 + rng() * 1.1 });
      sparkPos[i * 3] = x;
      sparkPos[i * 3 + 1] = y;
      sparkPos[i * 3 + 2] = z0;
    }

    this.streakGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(streakPos, 3));
    this.streakMat = new THREE.LineBasicMaterial({
      color: 0x7ef9ff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
    });
    this.streakLines = new THREE.LineSegments(this.streakGeo, this.streakMat);
    this.streakLines.frustumCulled = false;
    this.streakLines.raycast = () => {};
    this.streakLines.renderOrder = 999;

    this.sparkGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
    this.sparkMat = new THREE.PointsMaterial({
      color: 0xe6f8ff,
      size: 1.35,
      map: getGlowTexture(),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
    });
    this.sparkPts = new THREE.Points(this.sparkGeo, this.sparkMat);
    this.sparkPts.frustumCulled = false;
    this.sparkPts.raycast = () => {};
    this.sparkPts.renderOrder = 999;

    camera.add(this.streakLines);
    camera.add(this.sparkPts);
  }

  update(dt: number, active: boolean, isWarp: boolean, intensity = 0.85): void {
    if (active) {
      this.streakMat.opacity = isWarp ? intensity * 0.85 : 0.42;
      this.sparkMat.opacity = isWarp ? intensity * 0.92 : 0.55;
      const pos = this.streakGeo.getAttribute('position') as THREE.BufferAttribute;
      const spPos = this.sparkGeo.getAttribute('position') as THREE.BufferAttribute;
      const speedMul = isWarp ? 280 : 160;
      for (let i = 0; i < this.count; i++) {
        const s = this.seeds[i];
        s.z += dt * speedMul * s.speed;
        if (s.z > -18) s.z = -160;
        pos.setXYZ(i * 2, s.x, s.y, s.z);
        pos.setXYZ(i * 2 + 1, s.x, s.y, s.z - 18);
        spPos.setXYZ(i, s.x, s.y, s.z);
      }
      pos.needsUpdate = true;
      spPos.needsUpdate = true;
    } else if (this.streakMat.opacity > 0 || this.sparkMat.opacity > 0) {
      this.streakMat.opacity = 0;
      this.sparkMat.opacity = 0;
    }
  }

  dispose(): void {
    this.streakLines.removeFromParent();
    this.sparkPts.removeFromParent();
    this.streakGeo.dispose();
    this.streakMat.dispose();
    this.sparkGeo.dispose();
    this.sparkMat.dispose();
  }
}
