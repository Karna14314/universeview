/**
 * Device quality detection.
 *
 * A viewport is treated as MOBILE when it is touch-capable
 * (`navigator.maxTouchPoints > 0`) or narrow (width < 768); otherwise it is
 * DESKTOP. Universes scale particle counts and render targets by
 * `particleMultiplier`, and the renderer caps its pixel ratio by `dprCap`.
 */
export type QualityTier = 'DESKTOP' | 'MOBILE';

export const MOBILE_BREAKPOINT_PX = 768;
export const DESKTOP_DPR_CAP = 2.0;
export const MOBILE_DPR_CAP = 1.5;
export const DESKTOP_PARTICLE_MULTIPLIER = 1.0;
export const MOBILE_PARTICLE_MULTIPLIER = 0.35;
export const PORTRAIT_FOV_DEG = 72;
export const LANDSCAPE_FOV_DEG = 50;

/** Dynamic portrait FOV: 72 when aspect < 1 (portrait), otherwise 50. */
export function fovForAspect(aspect: number): number {
  return aspect < 1 ? PORTRAIT_FOV_DEG : LANDSCAPE_FOV_DEG;
}

function viewportWidth(): number {
  return typeof window !== 'undefined' ? window.innerWidth : 1024;
}

function viewportHeight(): number {
  return typeof window !== 'undefined' ? window.innerHeight : 768;
}

export class QualityProfile {
  tier: QualityTier = 'DESKTOP';
  isMobile = false;
  isTouch = false;
  /** Maximum device pixel ratio the renderer may use. */
  dprCap = DESKTOP_DPR_CAP;
  /** Multiplier for particle counts / render-target sizes. */
  particleMultiplier = DESKTOP_PARTICLE_MULTIPLIER;
  width = 0;
  height = 0;
  aspect = 1;
  /** Vertical FOV in degrees for the current aspect. */
  fov = LANDSCAPE_FOV_DEG;

  constructor() {
    this.refresh();
  }

  static detect(): QualityProfile {
    return new QualityProfile();
  }

  /** Recompute detection from the current viewport. Returns `this` for chaining. */
  refresh(width: number = viewportWidth(), height: number = viewportHeight()): this {
    this.width = width;
    this.height = height;
    this.aspect = height > 0 ? width / height : 1;
    this.isTouch = typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0;
    this.isMobile = this.isTouch || width < MOBILE_BREAKPOINT_PX;
    this.tier = this.isMobile ? 'MOBILE' : 'DESKTOP';
    this.dprCap = this.isMobile ? MOBILE_DPR_CAP : DESKTOP_DPR_CAP;
    this.particleMultiplier = this.isMobile
      ? MOBILE_PARTICLE_MULTIPLIER
      : DESKTOP_PARTICLE_MULTIPLIER;
    this.fov = fovForAspect(this.aspect);
    return this;
  }

  /** FOV for an explicit aspect ratio, or for the current viewport when omitted. */
  fovForAspect(aspect: number = this.aspect): number {
    return fovForAspect(aspect);
  }

  /** Scale a base particle count by this profile's multiplier (minimum 1). */
  scaledCount(baseCount: number): number {
    return Math.max(1, Math.round(baseCount * this.particleMultiplier));
  }

  /** Scale a render-target dimension by this profile's multiplier (minimum 1). */
  scaledDimension(size: number): number {
    return Math.max(1, Math.round(size * this.particleMultiplier));
  }
}

/** Default profile detected from the current browser viewport. */
export const qualityProfile: QualityProfile = new QualityProfile();
