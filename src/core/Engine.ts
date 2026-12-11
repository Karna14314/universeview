import * as THREE from 'three';
import { QualityProfile } from './QualityProfile';

export interface EngineOptions {
  antialias?: boolean;
  logarithmicDepthBuffer?: boolean;
  near?: number;
  far?: number;
  clearColor?: THREE.ColorRepresentation;
}

/**
 * Owns the WebGL renderer, the root scene, and the perspective camera.
 * Pixel ratio is adaptive (capped by {@link QualityProfile.dprCap}) and
 * resize handling keeps size, aspect, and portrait/landscape FOV in sync.
 */
export class Engine {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly quality: QualityProfile;

  private readonly canvas: HTMLCanvasElement;
  private readonly near: number;
  private readonly far: number;
  private readonly handleResize = (): void => {
    this.resize();
  };

  constructor(
    canvas: HTMLCanvasElement,
    quality: QualityProfile = new QualityProfile(),
    options: EngineOptions = {},
  ) {
    this.canvas = canvas;
    this.quality = quality;
    this.near = options.near ?? 0.1;
    this.far = options.far ?? 160000;

    // Legacy renderer setup verbatim (legacy lines 22662–22684; audit §1):
    // antialias, high-performance, alpha false, logarithmic depth, then
    // ACES filmic tone mapping at exposure 1.06, sRGB output (the r170
    // default, here made explicit), and shadows disabled.
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: options.antialias ?? true,
      alpha: false,
      logarithmicDepthBuffer: options.logarithmicDepthBuffer ?? true,
      powerPreference: 'high-performance',
    });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = false;
    if (options.clearColor !== undefined) {
      this.renderer.setClearColor(options.clearColor);
    }

    this.scene = new THREE.Scene();
    // Legacy camera (line 22691): fov 60, near 0.1, far 160000.
    this.camera = new THREE.PerspectiveCamera(60, quality.aspect, this.near, this.far);
    this.camera.position.set(0, 0, 10);

    window.addEventListener('resize', this.handleResize);
    this.resize();
  }

  /** Adaptive pixel ratio: device ratio capped by the quality profile. */
  private pixelRatio(): number {
    const deviceRatio = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    return Math.min(deviceRatio, this.quality.dprCap);
  }

  /** Refit renderer and camera to the canvas size and current aspect/FOV. */
  resize(): void {
    const width = this.canvas.clientWidth || window.innerWidth;
    const height = this.canvas.clientHeight || window.innerHeight;
    this.quality.refresh(width, height);
    this.renderer.setPixelRatio(this.pixelRatio());
    // CSS (100vw / 100dvh on #app) owns the display size; do not override it.
    this.renderer.setSize(width, height, false);
    this.camera.aspect = this.quality.aspect;
    this.camera.fov = 60;
    this.camera.near = this.near;
    this.camera.far = this.far;
    this.camera.updateProjectionMatrix();
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    window.removeEventListener('resize', this.handleResize);
    this.scene.traverse((object) => {
      const mesh = object as THREE.Mesh;
      mesh.geometry?.dispose();
      const material = mesh.material;
      if (Array.isArray(material)) {
        material.forEach((item) => item.dispose());
      } else {
        material?.dispose();
      }
    });
    this.scene.clear();
    this.renderer.dispose();
  }
}
