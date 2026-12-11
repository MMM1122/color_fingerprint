import * as THREE from 'three';
import { clamp } from '../shared/composition';
import type { WorldFrame } from '../types';
const COUNT = 64;
export class FishSchool {
  readonly states = Array.from({ length: COUNT }, (_, i) => ({
    x: 0.5 + 0.31 * Math.sin(i * 1.7),
    y: 0.4 + 0.12 * Math.sin(i * 0.89),
    vx: 0.035,
    vy: 0.006 * Math.sin(i),
    depth: 0.45 + (0.5 * (i % 9)) / 9,
  }));
  private shape = new THREE.Shape();
  readonly mesh: THREE.InstancedMesh;
  private pose = new THREE.Object3D();
  constructor() {
    this.shape.moveTo(0.9, 0);
    this.shape.quadraticCurveTo(0.22, 0.36, -0.45, 0.045);
    this.shape.lineTo(-0.88, 0.22);
    this.shape.lineTo(-0.8, -0.23);
    this.shape.lineTo(-0.43, -0.045);
    this.shape.quadraticCurveTo(0.22, -0.31, 0.9, 0);
    this.mesh = new THREE.InstancedMesh(
      new THREE.ShapeGeometry(this.shape, 5),
      new THREE.MeshBasicMaterial({
        color: 0x184056,
        transparent: true,
        opacity: 0.66,
        depthTest: false,
        depthWrite: false,
      }),
      COUNT,
    );
    this.mesh.renderOrder = -8;
    this.mesh.frustumCulled = false;
  }
  step(f: WorldFrame, t: number, energy: number, bass: number) {
    const dt = f.dt * (f.reduced ? 0.08 : 1);
    const n = Math.max(16, Math.floor(COUNT * f.budget)),
      aspect = f.aspect;
    this.mesh.count = n;
    const targetY = 0.49 - clamp(((f.input.midi ?? 60) - 60) / 64, -0.3, 0.3) * energy;
    for (let i = 0; i < n; i++) {
      const p = this.states[i];
      let ax = 0,
        ay = 0;
      // Four staggered schoolmates per fish keep the neighborhood work linear.
      for (const k of [1, 3, 7, 11]) {
        const q = this.states[(i + k) % n],
          dx = q.x - p.x,
          dy = q.y - p.y,
          d2 = dx * dx + dy * dy;
        if (d2 > 0.2) continue;
        const push = d2 < 0.004 ? -0.002 / Math.max(0.0003, d2) : 0.13;
        ax += dx * push + (q.vx - p.vx) * 0.15;
        ay += dy * push + (q.vy - p.vy) * 0.15;
      }
      const accent = f.notes[0];
      if (accent && Math.abs(p.x - (0.5 + 0.4 * (accent.pan ?? 0))) < 0.17) ay -= accent.velocity * 0.12;
      const tx =
        0.5 + 0.37 * Math.sin(t * 0.092 + (i % 3) * 0.32) + (f.input.space?.pan ?? 0) * energy * 0.09;
      ax += (tx - p.x) * 0.38 + bass * 0.016;
      ay += (targetY + 0.08 * Math.sin(i + t * 0.12) - p.y) * 0.35;
      p.vx = clamp(p.vx + ax * dt, -0.08, 0.08);
      p.vy = clamp(p.vy + ay * dt, -0.047, 0.047);
      p.x = clamp(p.x + p.vx * dt * (1 + energy * 0.5), 0.015, 0.985);
      p.y = clamp(p.y + p.vy * dt, 0.08, 0.86);
      const s = (0.025 + 0.017 * p.depth) * Math.min(1, aspect);
      this.pose.position.set((p.x * 2 - 1) * aspect, 1 - 2 * p.y, 0);
      this.pose.rotation.z = Math.atan2(-p.vy, p.vx * aspect);
      this.pose.scale.set(s * (1 + 0.08 * Math.sin(t * 4 + i)), s * 0.72, 1);
      this.pose.updateMatrix();
      this.mesh.setMatrixAt(i, this.pose.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  dispose() {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
