import * as THREE from 'three';

/** Normalized flight coordinates keep both wings inside the same clearing on resize. */
export function flight(seed: number, phase: number, lift: number) {
  const t = phase * (0.13 + 0.05 * Math.sin(seed * 3));
  const x = 0.74 * Math.sin(seed * 2.4 + t) + 0.15 * Math.sin(seed + t * 2.7);
  const y = 0.33 * Math.sin(seed * 4.9 + t * 1.7) + 0.1 * Math.cos(t * 3.1 + seed) + lift;
  return { x, y, bank: 0.45 * Math.sin(seed + t * 1.8) };
}

export function butterflyCount(width: number, density: number, budget: number) {
  return Math.round((width < 640 ? 6 : width < 1000 ? 10 : 16) * density * budget);
}

export class Butterflies {
  private geometry = new THREE.PlaneGeometry(1, 1);
  private texture: THREE.Texture;
  private material: THREE.MeshBasicMaterial;
  readonly mesh: THREE.InstancedMesh;
  private transform = new THREE.Object3D();
  private phase = 0;
  private lift = 0;
  readonly positions = Array.from({ length: 16 }, () => new THREE.Vector2());
  constructor() {
    this.geometry.translate(0.5, 0, 0);
    this.texture = new THREE.TextureLoader().load('sprites/butterflies/wing.svg');
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.material = new THREE.MeshBasicMaterial({
      map: this.texture,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.InstancedMesh(this.geometry, this.material, 32);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -2;
  }
  step(count: number, aspect: number, dt: number, energy: number, pitch: number, still: boolean) {
    if (!still) {
      this.phase += dt * (0.18 + energy * 1.2);
      this.lift += (Math.max(-1, Math.min(1, pitch)) * 0.28 - this.lift) * (1 - Math.exp(-dt / 2));
    }
    this.mesh.count = count * 2;
    for (let i = 0; i < count; i++) {
      const seed = i + 0.65;
      const p = flight(seed, this.phase, this.lift);
      this.positions[i].set(p.x * aspect, p.y);
      const size = 0.031 + 0.03 * (0.5 + 0.5 * Math.sin(seed * 11));
      const fold = 0.56 + 0.42 * Math.sin(this.phase * (9 + (i % 5)) + seed);
      for (let wing = 0; wing < 2; wing++) {
        const sign = wing === 0 ? -1 : 1;
        this.transform.position.set(p.x * aspect, p.y, 0);
        this.transform.rotation.z = p.bank + sign * (0.1 + fold * 0.09);
        this.transform.scale.set(sign * size * (wing ? fold : 0.92 * fold + 0.07), size * 0.94, 1);
        this.transform.updateMatrix();
        this.mesh.setMatrixAt(i * 2 + wing, this.transform.matrix);
      }
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  dispose() {
    this.mesh.dispose();
    this.geometry.dispose();
    this.texture.dispose();
    this.material.dispose();
  }
}
