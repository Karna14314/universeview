import type * as THREE from 'three';

/**
 * Display-path wrapper. The legacy renderer has **no post-processing**
 * (audit §1/§4: zero EffectComposer/UnrealBloomPass/ShaderPass hits in the
 * monolith; frames render directly via `renderer.render(scene, camera)` at
 * legacy line 23760, with ACES tone mapping + sRGB output applied by the
 * renderer itself).
 *
 * This class therefore mirrors the legacy path exactly — a single direct
 * render with no composer, passes, or render targets — while isolating the
 * display step so a future pass could be added here without touching the
 * universes. Sizing/DPR are owned by `Engine`, as in the legacy core module
 * (lines 22679–22684). There is no bloom resolution to scale by
 * `QualityProfile` because the legacy look has no bloom stage; the Sun's
 * glow comes from its additive corona shader, ported in `shaders/solar/sun.ts`.
 */
export class PostProcessing {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.Camera;

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
  }

  /** Direct render — identical to the legacy `renderer.render(...)` at line 23760. */
  render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  /** No-op: on the direct path, `Engine.resize()` owns size/pixel-ratio. */
  resize(): void {}

  /** No-op: no composer targets or passes are allocated on this path. */
  dispose(): void {}
}
