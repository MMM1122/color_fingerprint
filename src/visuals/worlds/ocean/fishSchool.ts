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
        color: 0x2a6475,
        transparent: true,
        opacity: 0.72,
        depthTest: false,
        depthWrite: false,
      }),
      COUNT,
    );
    this.mesh.renderOrder = -8;
    this.mesh.frustumCulled = false;
  }
  /** Uniform spatial hash: each fish looks only at its own and the eight surrounding cells. */
  private readonly cell = 0.09;
  private readonly cols = Math.ceil(1 / this.cell) + 1;
  private readonly heads = new Int16Array(this.cols * this.cols);
  private readonly next = new Int16Array(COUNT);
  /** Individual temperament, so fish do not all react identically. */
  private readonly temper = Float32Array.from({ length: COUNT }, (_, i) => 0.55 + 0.9 * ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1);
  neighbors = 0;
  step(f: WorldFrame, t: number, energy: number, bass: number) {
    const dt = Math.min(0.05, f.dt) * (f.reduced ? 0.08 : 1);
    const n = Math.max(16, Math.floor(COUNT * f.budget)),
      aspect = f.aspect;
    this.mesh.count = n;
    this.heads.fill(-1);
    const key = (x: number, y: number) =>
      Math.min(this.cols - 1, Math.max(0, Math.floor(y / this.cell))) * this.cols +
      Math.min(this.cols - 1, Math.max(0, Math.floor(x / this.cell)));
    for (let i = 0; i < n; i++) {
      const k = key(this.states[i].x, this.states[i].y);
      this.next[i] = this.heads[k];
      this.heads[k] = i;
    }
    const targetY = 0.49 - clamp(((f.input.midi ?? 60) - 60) / 64, -0.3, 0.3) * energy;
    const accent = f.reduced ? undefined : f.notes.find((m) => m.velocity > 0.55);
    const density = clamp(f.notes.length / 3 + energy);
    let checked = 0;
    for (let i = 0; i < n; i++) {
      const p = this.states[i],
        temper = this.temper[i];
      let ax = 0,
        ay = 0,
        cx = 0,
        cy = 0,
        vx = 0,
        vy = 0,
        count = 0;
      const gx = Math.floor(p.x / this.cell),
        gy = Math.floor(p.y / this.cell);
      for (let oy = -1; oy <= 1 && count < 7; oy++)
        for (let ox = -1; ox <= 1 && count < 7; ox++) {
          const X = gx + ox,
            Y = gy + oy;
          if (X < 0 || Y < 0 || X >= this.cols || Y >= this.cols) continue;
          for (let j = this.heads[Y * this.cols + X]; j !== -1 && count < 7; j = this.next[j]) {
            if (j === i) continue;
            const q = this.states[j],
              dx = q.x - p.x,
              dy = q.y - p.y,
              d2 = dx * dx + dy * dy;
            checked++;
            if (d2 > this.cell * this.cell) continue;
            count++;
            cx += q.x;
            cy += q.y;
            vx += q.vx;
            vy += q.vy;
            // Separation grows sharply inside a body length.
            if (d2 < 0.0009) {
              const push = 0.0009 / Math.max(0.00005, d2) - 1;
              ax -= dx * push * 3;
              ay -= dy * push * 3;
            }
          }
        }
      if (count) {
        const schooling = 0.6 + 0.9 * density;
        ax += (cx / count - p.x) * 0.35 * schooling + (vx / count - p.vx) * 0.6 * schooling;
        ay += (cy / count - p.y) * 0.35 * schooling + (vy / count - p.vy) * 0.6 * schooling;
      }
      // A strong accent nearby makes that part of the school veer away.
      if (accent) {
        const ex = 0.5 + 0.4 * (accent.pan ?? Math.sin(accent.time * 7)),
          dx = p.x - ex;
        if (Math.abs(dx) < 0.18) {
          ax += Math.sign(dx || 1) * accent.velocity * 0.5 * temper;
          ay -= accent.velocity * 0.18 * temper;
        }
      }
      // Slow wandering home, with only part of the school following stereo sound.
      const pan = (f.input.space?.pan ?? 0) * energy * (temper > 1 ? 0.16 : 0.04);
      const tx = 0.5 + 0.37 * Math.sin(t * 0.092 + (i % 3) * 0.32) + pan;
      ax += (tx - p.x) * 0.12 + bass * 0.016;
      ay += (targetY + 0.08 * Math.sin(i + t * 0.12) - p.y) * 0.2 * temper;
      // Boundary avoidance steers before the edge rather than clamping against it.
      if (p.x < 0.08) ax += (0.08 - p.x) * 4;
      if (p.x > 0.92) ax -= (p.x - 0.92) * 4;
      if (p.y < 0.12) ay += (0.12 - p.y) * 4;
      if (p.y > 0.82) ay -= (p.y - 0.82) * 4;
      const limit = 0.05 + 0.04 * density;
      p.vx = clamp(p.vx + ax * dt, -limit, limit);
      p.vy = clamp(p.vy + ay * dt, -limit * 0.55, limit * 0.55);
      p.x = clamp(p.x + p.vx * dt * (1 + energy * 0.5), 0.015, 0.985);
      p.y = clamp(p.y + p.vy * dt, 0.08, 0.86);
      const s = (0.03 + 0.02 * p.depth) * Math.min(1, aspect);
      this.pose.position.set((p.x * 2 - 1) * aspect, 1 - 2 * p.y, 0);
      // Smooth heading; tail beat speeds up with swimming speed.
      const heading = Math.atan2(-p.vy, p.vx * aspect);
      const speed = Math.hypot(p.vx, p.vy);
      this.pose.rotation.z = heading;
      this.pose.scale.set(s * (1 + 0.08 * Math.sin(t * (3 + speed * 60) + i)), s * 0.72 * (p.vx < 0 ? -1 : 1), 1);
      this.pose.updateMatrix();
      this.mesh.setMatrixAt(i, this.pose.matrix);
    }
    this.neighbors = checked / n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  dispose() {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
