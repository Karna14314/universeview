import * as THREE from 'three';

/** Minimal tracked-disposable collector (legacy factory `track()` pattern). */
export class Disposables {
  private readonly items: Array<{ dispose: () => void }> = [];

  track<T extends { dispose: () => void }>(item: T | null | undefined): T {
    if (item) this.items.push(item);
    return item as T;
  }

  disposeAll(): void {
    for (const item of this.items) item.dispose();
    this.items.length = 0;
  }
}

const TEXTURE_SLOTS = ['map', 'bumpMap', 'roughnessMap', 'emissiveMap', 'alphaMap'] as const;

/**
 * Dispose every geometry, material, and material texture under an object
 * graph. Safe to call on shared resources (three.js dispose is idempotent)
 * and on objects already disposed individually.
 */
export function disposeObject3D(root: THREE.Object3D): void {
  const textures = new Set<THREE.Texture>();
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    mesh.geometry?.dispose();
    const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
    if (!material) return;
    const materials = Array.isArray(material) ? material : [material];
    for (const mat of materials) {
      const record = mat as unknown as Record<(typeof TEXTURE_SLOTS)[number], THREE.Texture | null>;
      for (const slot of TEXTURE_SLOTS) {
        const tex = record[slot];
        if (tex) textures.add(tex);
      }
      mat.dispose();
    }
  });
  textures.forEach((tex) => tex.dispose());
}
