import * as THREE from 'three';
import type { World, WorldFrame, WorldId } from '../types';
import { Composition, clamp } from './composition';
export type Brush = CanvasRenderingContext2D;
export interface Easel {
  c: Brush;
  w: number;
  h: number;
  t: number;
  energy: number;
  bass: number;
  f: WorldFrame;
  score: Composition;
}
export interface Painting {
  capacity: number;
  preserveAccents?: boolean;
  draw(e: Easel): void;
  attach?(group: THREE.Group): void;
  update?(f: WorldFrame, t: number, energy: number, bass: number): void;
  dispose?(): void;
}
export function ellipse(c: Brush, x: number, y: number, rx: number, ry: number, angle = 0) {
  c.beginPath();
  c.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), angle, 0, Math.PI * 2);
  c.fill();
}
export function glow(c: Brush, x: number, y: number, r: number, hex: string, alpha: number) {
  const gradient = c.createRadialGradient(x, y, 0, x, y, r);
  gradient.addColorStop(0, hex);
  gradient.addColorStop(1, hex + '00');
  c.save();
  c.globalAlpha *= clamp(alpha);
  c.fillStyle = gradient;
  c.fillRect(x - r, y - r, 2 * r, 2 * r);
  c.restore();
}
const linear = Float32Array.from({ length: 256 }, (_, i) => ((i / 255 + 0.055) / 1.055) ** 2.4);
export function measureLight(pixels: Uint8ClampedArray) {
  let luminance = 0,
    red = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const r = linear[pixels[i]],
      g = linear[pixels[i + 1]],
      b = linear[pixels[i + 2]];
    luminance += 0.2126 * r + 0.7152 * g + 0.0722 * b;
    red += Math.max(0, r - 2 * Math.max(g, b));
  }
  const n = pixels.length / 4;
  return { luminance: luminance / n, red: red / n };
}
export async function paintedWorld(id: WorldId, painting: Painting): Promise<World> {
  const image = new Image();
  image.src = '/scenes/multiverse/' + id + '.jpg';
  try {
    await image.decode();
  } catch (error) {
    painting.dispose?.();
    throw error;
  }
  const sheet = document.createElement('canvas');
  const c = sheet.getContext('2d', { alpha: false })!;
  const meter = document.createElement('canvas');
  meter.width = 40;
  meter.height = 24;
  const sample = meter.getContext('2d', { willReadFrequently: true })!;
  const texture = new THREE.CanvasTexture(sheet);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  const material = new THREE.MeshBasicMaterial({ map: texture, depthWrite: false, depthTest: false });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  plane.renderOrder = -10;
  const group = new THREE.Group();
  group.add(plane);
  painting.attach?.(group);
  const score = new Composition(painting.capacity, painting.preserveAccents);
  let t = 0,
    energy = 0,
    bass = 0,
    elapsed = 1,
    night = 0;
  const light = { luminance: 0, red: 0 };
  return {
    id,
    group,
    light,
    expose(gain) {
      material.color.setScalar(gain);
    },
    reset() {
      score.clear();
      elapsed = 1;
    },
    update(f) {
      score.advance(f, id === 'garden' && f.settings.retain);
      const signal = f.input.silent ? 0 : clamp(f.input.rms * 5);
      energy += (signal - energy) * (1 - Math.exp(-f.dt * 1.6));
      const low = f.held.some((n) => n.midi < 54) || (f.input.midi ?? 100) < 54;
      bass += ((low ? energy : 0) - bass) * (1 - Math.exp(-f.dt * 0.75));
      t += f.dt * (f.reduced ? 0.09 : 1);
      painting.update?.(f, t, energy, bass);
      group.userData.marks = score.marks.length;
      elapsed += f.dt;
      if (elapsed < 1 / (f.reduced ? 12 : 15 + 8 * f.budget)) return;
      const step = elapsed;
      elapsed = 0;
      const edge = Math.round((720 + 480 * f.budget) / 32) * 32;
      const w = Math.max(1, Math.round(Math.min(edge, f.width, edge * f.aspect)));
      const h = Math.max(1, Math.round(w / f.aspect));
      if (sheet.width !== w || sheet.height !== h) {
        texture.dispose();
        sheet.width = w;
        sheet.height = h;
      }
      plane.scale.x = f.aspect;
      c.setTransform(1, 0, 0, 1, 0, 0);
      const cover = Math.max(w / image.naturalWidth, h / image.naturalHeight);
      const iw = image.naturalWidth * cover,
        ih = image.naturalHeight * cover;
      c.drawImage(image, (w - iw) / 2, (h - ih) / 2, iw, ih);
      if (id === 'ink') {
        night += ((f.settings.night ? 1 : 0) - night) * (1 - Math.exp(-step * 0.8));
        c.fillStyle = 'rgba(12,31,45,' + 0.84 * night + ')';
        c.fillRect(0, 0, w, h);
      }
      const unit = h / 640;
      c.save();
      c.scale(unit, unit);
      painting.draw({ c, w: w / unit, h: 640, t, energy, bass, f, score });
      c.restore();
      sample.drawImage(sheet, 0, 0, meter.width, meter.height);
      Object.assign(light, measureLight(sample.getImageData(0, 0, meter.width, meter.height).data));
      texture.needsUpdate = true;
    },
    dispose() {
      painting.dispose?.();
      group.clear();
      plane.geometry.dispose();
      material.dispose();
      texture.dispose();
      sheet.width = sheet.height = 1;
      score.clear();
    },
  };
}
