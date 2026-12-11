import * as THREE from 'three';

/**
 * Fixed-capacity ring buffer that traces a body's world-space path as a
 * `THREE.Line`. Points are stored circularly; each `push` rewrites the
 * ordered history into the geometry attribute (oldest to newest).
 */
export class TrailBuffer {
  readonly line: THREE.Line;
  private readonly capacity: number;
  private readonly ring: Float32Array;
  private readonly ordered: Float32Array;
  private readonly geometry: THREE.BufferGeometry;
  private readonly positionAttribute: THREE.BufferAttribute;
  private head = 0;
  private count = 0;

  constructor(capacity: number, color: THREE.ColorRepresentation, opacity = 0.8) {
    this.capacity = Math.max(2, Math.floor(capacity));
    this.ring = new Float32Array(this.capacity * 3);
    this.ordered = new Float32Array(this.capacity * 3);
    this.geometry = new THREE.BufferGeometry();
    this.positionAttribute = new THREE.BufferAttribute(this.ordered, 3);
    this.positionAttribute.setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('position', this.positionAttribute);
    this.geometry.setDrawRange(0, 0);
    const material = new THREE.LineBasicMaterial({
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.line = new THREE.Line(this.geometry, material);
    this.line.frustumCulled = false;
    this.line.renderOrder = -1;
  }

  push(point: THREE.Vector3): void {
    const i = this.head * 3;
    this.ring[i] = point.x;
    this.ring[i + 1] = point.y;
    this.ring[i + 2] = point.z;
    this.head = (this.head + 1) % this.capacity;
    this.count = Math.min(this.count + 1, this.capacity);

    const start = this.count === this.capacity ? this.head : 0;
    for (let k = 0; k < this.count; k++) {
      const src = ((start + k) % this.capacity) * 3;
      const dst = k * 3;
      this.ordered[dst] = this.ring[src];
      this.ordered[dst + 1] = this.ring[src + 1];
      this.ordered[dst + 2] = this.ring[src + 2];
    }
    this.geometry.setDrawRange(0, this.count);
    this.positionAttribute.needsUpdate = true;
  }

  clear(): void {
    this.head = 0;
    this.count = 0;
    this.geometry.setDrawRange(0, 0);
    this.positionAttribute.needsUpdate = true;
  }

  setVisible(visible: boolean): void {
    this.line.visible = visible;
  }

  dispose(): void {
    this.geometry.dispose();
    const material = this.line.material;
    if (Array.isArray(material)) material.forEach((m) => m.dispose());
    else material.dispose();
  }
}
