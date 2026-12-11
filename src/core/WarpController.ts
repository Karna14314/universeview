import * as THREE from 'three';
import type CameraControls from 'camera-controls';
import type { FloatingOrigin } from './FloatingOrigin';

export interface WarpState {
  t: number;
  duration: number;
  fromPos: THREE.Vector3;
  toPos: THREE.Vector3;
  fromTgt: THREE.Vector3;
  toTgt: THREE.Vector3;
  targetCanon?: { x: number; y: number; z: number };
  endCanon?: { x: number; y: number; z: number };
  startCanon?: { x: number; y: number; z: number };
  floatingOrigin?: FloatingOrigin;
}

/**
 * Handles smooth cubic-eased warp transitions with FloatingOrigin rebasing
 * (exact port of legacy `warpTo` / `warpState` at lines 28431–28460, 28929–28969).
 */
export class WarpController {
  state: WarpState | null = null;

  start(
    camera: THREE.PerspectiveCamera,
    controls: CameraControls,
    focusedTarget: THREE.Vector3,
    targetObject: THREE.Object3D,
    options: {
      distance?: number;
      duration?: number;
      canonical?: [number, number, number];
      localOffset?: [number, number, number];
      viewOffset?: [number, number, number];
      floatingOrigin?: FloatingOrigin;
    },
    isFreeFlight: boolean,
    syncAngles: () => void,
  ): void {
    const fo = options.floatingOrigin;
    const distance = options.distance ?? 80;
    if (fo) {
      const canon = fo.getObjectCanonicalPos(targetObject, options.localOffset, options.canonical);
      if (!Number.isFinite(canon.x + canon.y + canon.z)) return;
      const camC = fo.getCameraCanonicalPos();
      const dir = options.viewOffset
        ? new THREE.Vector3(options.viewOffset[0], options.viewOffset[1], options.viewOffset[2])
        : new THREE.Vector3(camC.x - canon.x, camC.y - canon.y, camC.z - canon.z);
      if (dir.lengthSq() < 1e-6) dir.set(0.45, 0.32, 0.84);
      dir.normalize();
      const endCanon = { x: canon.x + dir.x * distance, y: canon.y + dir.y * distance, z: canon.z + dir.z * distance };
      const dist = Math.hypot(endCanon.x - camC.x, endCanon.y - camC.y, endCanon.z - camC.z);
      const duration = options.duration ?? (dist < 500 ? 0.95 : dist < 25000 ? 1.3 : 1.6);
      if (isFreeFlight) {
        this.state = null;
        fo.rebaseTo(canon.x, canon.y, canon.z);
        const endR = fo.canonicalToRender(endCanon.x, endCanon.y, endCanon.z);
        const tgtR = fo.canonicalToRender(canon.x, canon.y, canon.z);
        camera.fov = 60;
        camera.updateProjectionMatrix();
        camera.position.copy(endR);
        camera.lookAt(tgtR);
        focusedTarget.copy(tgtR);
        syncAngles();
        return;
      }
      const fromTgt = controls.getTarget(new THREE.Vector3(), true);
      this.state = {
        t: 0,
        duration,
        fromPos: camera.position.clone(),
        toPos: fo.canonicalToRender(endCanon.x, endCanon.y, endCanon.z),
        fromTgt,
        toTgt: fo.canonicalToRender(canon.x, canon.y, canon.z),
        startCanon: { ...camC },
        endCanon,
        targetCanon: { ...canon },
        floatingOrigin: fo,
      };
      focusedTarget.copy(this.state.toTgt);
      return;
    }

    const target = new THREE.Vector3();
    targetObject.getWorldPosition(target);
    const offset = new THREE.Vector3().subVectors(camera.position, target);
    if (offset.lengthSq() < 1e-8) offset.set(0, 0.3, 1);
    offset.normalize().multiplyScalar(distance);
    const endPos = target.clone().add(offset);
    if (isFreeFlight) {
      this.state = null;
      camera.fov = 60;
      camera.updateProjectionMatrix();
      camera.position.copy(endPos);
      camera.lookAt(target);
      focusedTarget.copy(target);
      syncAngles();
      return;
    }
    const fromTgt = controls.getTarget(new THREE.Vector3(), true);
    const duration = options.duration ?? THREE.MathUtils.clamp(camera.position.distanceTo(target) / 5000, 0.8, 2.4);
    this.state = { t: 0, duration, fromPos: camera.position.clone(), toPos: endPos, fromTgt, toTgt: target };
    focusedTarget.copy(target);
  }

  onOriginRebase(dx: number, dy: number, dz: number): void {
    if (!this.state) return;
    this.state.fromPos.x -= dx; this.state.fromPos.y -= dy; this.state.fromPos.z -= dz;
    this.state.toPos.x -= dx; this.state.toPos.y -= dy; this.state.toPos.z -= dz;
    this.state.fromTgt.x -= dx; this.state.fromTgt.y -= dy; this.state.fromTgt.z -= dz;
    this.state.toTgt.x -= dx; this.state.toTgt.y -= dy; this.state.toTgt.z -= dz;
  }

  cancel(camera: THREE.PerspectiveCamera): void {
    if (!this.state) return;
    this.state = null;
    camera.fov = 60;
    camera.updateProjectionMatrix();
  }

  update(delta: number, camera: THREE.PerspectiveCamera, controls: CameraControls, focusedTarget: THREE.Vector3): boolean {
    const warp = this.state;
    if (!warp) return false;
    warp.t += Math.min(Math.max(delta, 0.016), 0.1) / Math.max(0.05, warp.duration);
    const raw = Math.min(1, warp.t);
    const k = raw < 0.5 ? 4 * raw * raw * raw : 1 - Math.pow(-2 * raw + 2, 3) / 2;
    if (warp.floatingOrigin && warp.startCanon && warp.endCanon && warp.targetCanon) {
      const fo = warp.floatingOrigin;
      const curX = warp.startCanon.x + (warp.endCanon.x - warp.startCanon.x) * k;
      const curY = warp.startCanon.y + (warp.endCanon.y - warp.startCanon.y) * k;
      const curZ = warp.startCanon.z + (warp.endCanon.z - warp.startCanon.z) * k;
      if (Math.hypot(curX - fo.origin.x, curY - fo.origin.y, curZ - fo.origin.z) > 12000) {
        fo.rebaseTo(curX, curY, curZ);
      }
      const pos = fo.canonicalToRender(curX, curY, curZ);
      const tgt = fo.canonicalToRender(warp.targetCanon.x, warp.targetCanon.y, warp.targetCanon.z);
      if (pos.distanceToSquared(tgt) < 1e-4) pos.z += 1;
      focusedTarget.copy(tgt);
      void controls.setLookAt(pos.x, pos.y, pos.z, tgt.x, tgt.y, tgt.z, false);
      controls.update(0);
      const nextFov = 60 + 18 * Math.sin(Math.PI * raw);
      if (Math.abs(camera.fov - nextFov) > 0.1) {
        camera.fov = nextFov;
        camera.updateProjectionMatrix();
      }
      if (raw >= 1) {
        const endDist = Math.hypot(
          warp.endCanon.x - warp.targetCanon.x,
          warp.endCanon.y - warp.targetCanon.y,
          warp.endCanon.z - warp.targetCanon.z,
        );
        if (endDist > 5000) {
          fo.rebaseTo(warp.endCanon.x, warp.endCanon.y, warp.endCanon.z);
        } else {
          fo.rebaseTo(warp.targetCanon.x, warp.targetCanon.y, warp.targetCanon.z);
        }
        const finalPos = fo.canonicalToRender(warp.endCanon.x, warp.endCanon.y, warp.endCanon.z);
        const finalTgt = fo.canonicalToRender(warp.targetCanon.x, warp.targetCanon.y, warp.targetCanon.z);
        focusedTarget.copy(finalTgt);
        void controls.setLookAt(finalPos.x, finalPos.y, finalPos.z, finalTgt.x, finalTgt.y, finalTgt.z, false);
        controls.update(0);
        this.cancel(camera);
      }
      return true;
    }
    const pos = warp.fromPos.clone().lerp(warp.toPos, k);
    const tgt = warp.fromTgt.clone().lerp(warp.toTgt, k);
    focusedTarget.copy(tgt);
    void controls.setLookAt(pos.x, pos.y, pos.z, tgt.x, tgt.y, tgt.z, false);
    controls.update(0);
    camera.fov = 60 + 14 * Math.sin(Math.PI * raw);
    camera.updateProjectionMatrix();
    if (raw >= 1) this.cancel(camera);
    return true;
  }
}
