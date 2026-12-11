import * as THREE from 'three';
import CameraControls from 'camera-controls';
import type { FloatingOrigin } from './FloatingOrigin';
import type { QualityProfile } from './QualityProfile';
import { WarpStreaks } from '../utils/warpStreaks';
import { WarpController } from './WarpController';

// camera-controls requires the THREE namespace to be installed before use.
CameraControls.install({ THREE });

export interface FocusTargetOptions {
  /** Desired camera distance from the target. Omit to only retarget in place. */
  distance?: number;
  /** Smoothly transition to the target (default true). */
  transition?: boolean;
}

export type NavigationMode = 'orbit' | 'free-flight';

/** Legacy cruise-speed limits (core config, lines 22699–22701). */
const MIN_MOVE_SPEED = 1.5;
const MAX_MOVE_SPEED = 250000;
const DEFAULT_MOVE_SPEED = 24;
const SHIFT_BOOST_MULTIPLIER = 3.4;

/**
 * Camera navigation: `orbit` (smooth-damped `camera-controls` + tap-to-focus)
 * and `free-flight` (legacy 23041–23633: pointer-lock/drag look, WASD thrust,
 * Space/C vertical, Shift boost, wheel speed, dual-zone touch joystick/look).
 */
export class Navigation {
  readonly controls: CameraControls;
  readonly camera: THREE.PerspectiveCamera;
  /** Object the orbit is currently centred on (world position). */
  readonly focusedTarget = new THREE.Vector3();
  mode: NavigationMode = 'orbit';
  /** Free-flight cruise speed in units/second (legacy default 24). */
  moveSpeed = DEFAULT_MOVE_SPEED;
  onModeChange: ((mode: NavigationMode) => void) | null = null;
  onJoystick: ((x: number, y: number, active: boolean) => void) | null = null;

  private readonly domElement: HTMLElement;
  private readonly keys = new Set<string>();
  private yaw = 0;
  private pitch = 0;
  private fastBoostEnabled = false;
  private fastBoostMultiplier = 4;
  private lookPointerId: number | null = null;
  private lastLookX = 0;
  private lastLookY = 0;
  private joystickId: number | null = null;
  private joystickOriginX = 0;
  private joystickOriginY = 0;
  private joystickX = 0;
  private joystickY = 0;
  private disposed = false;
  private readonly warper = new WarpController();
  private streaks: WarpStreaks | null = null;

  constructor(camera: THREE.PerspectiveCamera, domElement: HTMLElement) {
    this.camera = camera;
    this.domElement = domElement;
    this.controls = new CameraControls(camera, domElement);
    // Smooth damping (seconds). `dampingFactor` is deprecated in favour of these.
    this.controls.smoothTime = 0.25;
    this.controls.draggingSmoothTime = 0.12;
    this.focusedTarget.copy(this.controls.getTarget(new THREE.Vector3()));
    this.syncAnglesFromCamera();

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    domElement.addEventListener('pointerdown', this.onPointerDown);
    domElement.addEventListener('pointermove', this.onPointerMove);
    domElement.addEventListener('pointerup', this.onPointerUp);
    domElement.addEventListener('pointercancel', this.onPointerUp);
    domElement.addEventListener('wheel', this.onWheel, { passive: false });
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
  }

  private syncAnglesFromCamera(): void {
    const euler = new THREE.Euler().setFromQuaternion(this.camera.quaternion, 'YXZ');
    this.yaw = euler.y;
    this.pitch = THREE.MathUtils.clamp(euler.x, -1.45, 1.45);
  }

  /** Switch between orbit damping and free-flight control. */
  setMode(mode: NavigationMode): void {
    if (mode === this.mode) return;
    this.mode = mode;
    this.controls.enabled = mode === 'orbit';
    if (mode === 'free-flight') {
      this.syncAnglesFromCamera();
    } else {
      if (document.pointerLockElement === this.domElement) document.exitPointerLock();
      const forward = new THREE.Vector3();
      this.camera.getWorldDirection(forward);
      const dist = Math.max(10, this.camera.position.distanceTo(this.focusedTarget));
      const target = this.camera.position.clone().addScaledVector(forward, dist);
      this.focusedTarget.copy(target);
      void this.controls.setTarget(target.x, target.y, target.z, false);
      this.joystickX = 0;
      this.joystickY = 0;
      this.onJoystick?.(0, 0, false);
    }
    this.onModeChange?.(mode);
  }

  getMode(): NavigationMode {
    return this.mode;
  }

  /** Legacy `setMoveSpeed` (23176–23179), clamped to legacy limits. */
  setMoveSpeed(value: number): void {
    if (!Number.isFinite(value) || value <= 0) return;
    this.moveSpeed = THREE.MathUtils.clamp(value, MIN_MOVE_SPEED, MAX_MOVE_SPEED);
  }

  /** Fast-travel boost from the HUD slider (legacy 23449–23450, 4×–10×). */
  setFastBoost(enabled: boolean, multiplier: number): void {
    this.fastBoostEnabled = enabled;
    this.fastBoostMultiplier = THREE.MathUtils.clamp(multiplier, 4, 10);
  }

  isFlying(): boolean {
    return this.mode === 'free-flight' && this.hasMoveInput();
  }

  isWarping(): boolean {
    return this.warper.state !== null;
  }

  private hasMoveInput(): boolean {
    const k = this.keys;
    return this.joystickX !== 0 || this.joystickY !== 0 || k.has('KeyW') || k.has('KeyA') || k.has('KeyS') || k.has('KeyD') || k.has('Space') || k.has('KeyC');
  }

  /**
   * Fast travel to a target (legacy `warpTo`, lines 28431–28460): instead of
   * cruising at move-speed for light-year distances, the camera warps in
   * ~1–2 s with an ease-in-out glide and a subtle FOV kick, then settles
   * into orbit/close-up framing. Any manual input cancels the warp.
   */
  onOriginRebase(dx: number, dy: number, dz: number): void {
    this.focusedTarget.x -= dx;
    this.focusedTarget.y -= dy;
    this.focusedTarget.z -= dz;
    this.warper.onOriginRebase(dx, dy, dz);
    if (this.mode === 'orbit') {
      const tgt = this.controls.getTarget(new THREE.Vector3(), true);
      void this.controls.setLookAt(
        this.camera.position.x,
        this.camera.position.y,
        this.camera.position.z,
        tgt.x - dx,
        tgt.y - dy,
        tgt.z - dz,
        false,
      );
    }
  }

  warpTo(
    targetObject: THREE.Object3D,
    options: {
      distance?: number;
      duration?: number;
      canonical?: [number, number, number];
      localOffset?: [number, number, number];
      viewOffset?: [number, number, number];
      floatingOrigin?: FloatingOrigin;
    } = {},
  ): void {
    this.warper.start(
      this.camera,
      this.controls,
      this.focusedTarget,
      targetObject,
      options,
      this.mode === 'free-flight',
      () => this.syncAnglesFromCamera(),
    );
  }

  /** Cancel an in-progress warp, restoring the legacy FOV. */
  cancelWarp(): void {
    this.warper.cancel(this.camera);
  }

  /** Legacy `dollyTarget(factor)` zoom helper (28618/28620). */
  dollyTarget(factor: number): void {
    if (this.mode !== 'orbit') return;
    const dist = Math.max(0.1, this.camera.position.distanceTo(this.focusedTarget));
    void this.controls.dollyTo(dist * factor, true);
  }

  /**
   * Focus the camera on an object. With `distance`, the camera is placed on
   * the target's view ray at that distance; without it, only the orbit
   * target moves and the camera position is kept.
   */
  focusTarget(object3D: THREE.Object3D, options: FocusTargetOptions = {}): void {
    const transition = options.transition ?? true;
    const target = new THREE.Vector3();
    object3D.updateWorldMatrix(true, false);
    object3D.getWorldPosition(target);
    this.focusedTarget.copy(target);

    if (options.distance === undefined) {
      if (this.mode === 'orbit') {
        void this.controls.setTarget(target.x, target.y, target.z, transition);
      }
      return;
    }

    const offset = new THREE.Vector3().subVectors(this.camera.position, target);
    if (offset.lengthSq() < 1e-8) {
      offset.set(0, 0.3, 1);
    }
    offset.normalize().multiplyScalar(options.distance);
    const position = target.clone().add(offset);
    if (this.mode === 'orbit') {
      void this.controls.setLookAt(position.x, position.y, position.z, target.x, target.y, target.z, transition);
      if (!transition) this.controls.update(0);
    } else {
      this.camera.position.copy(position);
      this.camera.lookAt(target);
      this.syncAnglesFromCamera();
    }
  }

  /** Retarget the orbit centre to a world position. */
  setTarget(point: THREE.Vector3, transition = true): void {
    this.focusedTarget.copy(point);
    if (this.mode === 'orbit') {
      void this.controls.setTarget(point.x, point.y, point.z, transition);
    }
  }

  /**
   * Translate camera and orbit target by the same delta (immediately, no
   * transition). Used to follow a moving frame — e.g. the Sun travelling
   * through the galaxy — so the view stays locked to the system while the
   * user orbits/zooms relative to it.
   */
  followByDelta(delta: THREE.Vector3): void {
    this.camera.position.add(delta);
    const target = this.controls.getTarget(new THREE.Vector3(), true);
    target.add(delta);
    this.focusedTarget.copy(target);
    if (this.mode === 'orbit') {
      void this.controls.setTarget(target.x, target.y, target.z, false);
    }
  }

  initStreaks(scene: THREE.Scene, quality: QualityProfile): void {
    if (!this.camera.parent) scene.add(this.camera);
    this.streaks = new WarpStreaks(this.camera, quality);
  }
  update(delta: number): boolean {
    const warping = this.warper.update(delta, this.camera, this.controls, this.focusedTarget);
    const boosting = this.mode === 'free-flight' && this.hasMoveInput() && (this.fastBoostEnabled || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'));
    this.streaks?.update(delta, warping || boosting, warping, warping ? 0.85 : 0.45);
    if (warping) return true;
    if (this.mode === 'orbit') return this.controls.update(delta);
    return this.updateFlight(delta);
  }

  private updateFlight(delta: number): boolean {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'));
    this.camera.quaternion.copy(q);
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(q);

    const fwdIn =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0) +
      this.joystickY;
    const strafeIn =
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) +
      this.joystickX;
    const upIn = (this.keys.has('Space') ? 1 : 0) - (this.keys.has('KeyC') ? 1 : 0);

    const move = new THREE.Vector3()
      .addScaledVector(forward, fwdIn)
      .addScaledVector(right, strafeIn);
    move.y += upIn;
    if (move.lengthSq() > 0) {
      const boost = this.fastBoostEnabled
        ? this.fastBoostMultiplier
        : this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')
          ? SHIFT_BOOST_MULTIPLIER
          : 1;
      move.normalize().multiplyScalar(this.moveSpeed * boost * Math.min(delta, 0.1));
      this.camera.position.add(move);
    }
    this.focusedTarget.copy(this.camera.position).addScaledVector(forward, 50);
    return true;
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (this.warper.state && ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'KeyC', 'Escape'].includes(e.code)) {
      this.cancelWarp();
    }
    this.keys.add(e.code);
    if (this.mode === 'free-flight') {
      if (e.code === 'Space') e.preventDefault();
      if (e.code === 'KeyL') {
        if (document.pointerLockElement === this.domElement) document.exitPointerLock();
        else {
          try {
            this.domElement.requestPointerLock();
          } catch { /* pointer lock optional */ }
        }
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onPointerDown = (e: PointerEvent): void => {
    this.cancelWarp();
    if (this.mode !== 'free-flight') return;
    if (e.pointerType === 'touch' && e.clientX < window.innerWidth / 2 && this.joystickId === null) {
      this.joystickId = e.pointerId;
      this.joystickOriginX = e.clientX;
      this.joystickOriginY = e.clientY;
      this.joystickX = 0;
      this.joystickY = 0;
      this.onJoystick?.(0, 0, true);
    } else if (this.lookPointerId === null) {
      this.lookPointerId = e.pointerId;
      this.lastLookX = e.clientX;
      this.lastLookY = e.clientY;
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (this.mode !== 'free-flight') return;
    if (document.pointerLockElement === this.domElement) {
      this.yaw -= e.movementX * 0.0022;
      this.pitch = THREE.MathUtils.clamp(this.pitch - e.movementY * 0.0022, -1.45, 1.45);
      return;
    }
    if (e.pointerId === this.joystickId) {
      this.joystickX = THREE.MathUtils.clamp((e.clientX - this.joystickOriginX) / 60, -1, 1);
      this.joystickY = THREE.MathUtils.clamp((this.joystickOriginY - e.clientY) / 60, -1, 1);
      this.onJoystick?.(this.joystickX, this.joystickY, true);
    } else if (e.pointerId === this.lookPointerId) {
      this.yaw -= (e.clientX - this.lastLookX) * 0.004;
      this.pitch = THREE.MathUtils.clamp(this.pitch - (e.clientY - this.lastLookY) * 0.004, -1.45, 1.45);
      this.lastLookX = e.clientX;
      this.lastLookY = e.clientY;
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (e.pointerId === this.lookPointerId) this.lookPointerId = null;
    if (e.pointerId === this.joystickId) {
      this.joystickId = null;
      this.joystickX = 0;
      this.joystickY = 0;
      this.onJoystick?.(0, 0, false);
    }
  };

  private onWheel = (e: WheelEvent): void => {
    if (this.mode !== 'free-flight') return;
    e.preventDefault();
    this.setMoveSpeed(this.moveSpeed * (e.deltaY < 0 ? 1.15 : 0.87));
  };

  private onPointerLockChange = (): void => {
    if (document.pointerLockElement !== this.domElement && this.lookPointerId !== null) {
      this.lookPointerId = null;
    }
  };

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.domElement.removeEventListener('pointerdown', this.onPointerDown);
    this.domElement.removeEventListener('pointermove', this.onPointerMove);
    this.domElement.removeEventListener('pointerup', this.onPointerUp);
    this.domElement.removeEventListener('pointercancel', this.onPointerUp);
    this.domElement.removeEventListener('wheel', this.onWheel);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    if (document.pointerLockElement === this.domElement) document.exitPointerLock();
    this.streaks?.dispose();
    this.streaks = null;
    this.controls.dispose();
  }
}
