import { type Easel, type Brush, ellipse } from '../shared/PaintedWorld';
import { type Mark, clamp, TAU } from '../shared/composition';
import { growth } from './seeds';
function leaf(c: Brush, x: number, y: number, dx: number, dy: number, wide: number) {
  c.beginPath();
  c.moveTo(x, y);
  c.bezierCurveTo(x + dx * 0.23, y + dy * 0.77 - wide, x + dx * 0.72, y + dy - wide, x + dx, y + dy);
  c.quadraticCurveTo(x + dx * 0.55, y + dy * 0.45 + wide, x, y);
  c.fill();
}
function blossom(c: Brush, n: Mark, size: number) {
  const petals = n.timbre === 'piano' ? 10 : n.timbre === 'sine' ? 12 : n.timbre === 'strings' ? 4 : 6;
  const layers = n.timbre === 'piano' ? 2 : 1;
  c.save();
  c.rotate(n.phase);
  c.fillStyle = n.hex;
  for (let layer = 0; layer < layers; layer++) {
    c.save();
    c.rotate(layer * 0.34);
    const r = size * (1 - layer * 0.39);
    for (let i = 0; i < petals; i++) {
      c.rotate(TAU / petals);
      const len = r * (n.timbre === 'voice' ? 1 + 0.19 * Math.sin(i * 3 + n.phase) : 1);
      const width = len * (n.timbre === 'sine' ? 0.22 : n.timbre === 'strings' ? 0.47 : 0.48);
      c.beginPath();
      c.moveTo(0, 0);
      c.bezierCurveTo(-width, -len * 0.3, -width * 0.95, -len * 0.93, 0, -len);
      c.bezierCurveTo(width, -len * 1.07, width * 0.8, -len * 0.35, 0, 0);
      c.fillStyle = n.hex;
      c.fill();
      c.strokeStyle = '#f1e9ce70';
      c.lineWidth = 0.52;
      c.stroke();
      c.strokeStyle = '#665a663d';
      c.beginPath();
      c.moveTo(0, -len * 0.18);
      c.quadraticCurveTo(width * 0.19, -len * 0.6, 0, -len * 0.85);
      c.stroke();
    }
    c.restore();
  }
  c.fillStyle = '#a58a49';
  ellipse(c, 0, 0, size * 0.21, size * 0.19);
  c.fillStyle = '#f2da91';
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4;
    ellipse(c, Math.cos(a) * size * 0.12, Math.sin(a) * size * 0.12, 0.65, 0.6);
  }
  c.restore();
}
function plant(e: Easel, n: Mark, retiring = false) {
  const { c, w, h, score, f, t } = e;
  const g = growth(n, score.clock, f.settings.memory, f.reduced);
  const opacity = retiring ? clamp(1 - (score.clock - (n.retiredAt ?? n.born)) / 2) : g.opacity;
  if (opacity < 0.01) return;
  const depth = 0.5 + 0.5 * Math.sin(n.phase),
    size = Math.min(1, w / 560) * (0.65 + depth * 0.45);
  const x = w * n.x,
    y = h * (0.66 + 0.28 * depth);
  c.save();
  c.translate(x, y);
  c.scale(size, size);
  c.globalAlpha = opacity * (0.66 + 0.34 * depth) * (0.6 + 0.4 * f.intensity);
  c.fillStyle = '#786445';
  ellipse(c, 0, 0, 2.8, 1.45, n.phase * 0.2);
  const length = (35 + clamp((n.midi - 35) / 58) * 69 + (n.timbre === 'strings' ? 29 : 0)) * g.stem;
  const bend = Math.sin(n.phase) * length * 0.17 + Math.sin(t * 0.42 + n.phase) * length * 0.018;
  c.lineCap = 'round';
  c.strokeStyle = depth > 0.45 ? '#416547' : '#6c815e';
  c.lineWidth = 1.4 + depth * 0.6;
  c.beginPath();
  c.moveTo(0, 0);
  c.bezierCurveTo(-bend * 0.43, -length * 0.32, bend * 1.33, -length * 0.75, bend, -length);
  c.stroke();
  c.fillStyle = depth > 0.5 ? '#55764e' : '#71865b';
  for (let i = 1; i <= 3; i++) {
    const dy = -length * i * 0.21,
      dx = bend * i * 0.11,
      dir = i % 2 ? 1 : -1;
    leaf(c, dx, dy, dir * (12 + i * 2) * g.stem, -(6 + i * 3) * g.stem, 3 * g.stem);
  }
  if (n.timbre === 'strings' && g.stem > 0.4) {
    for (let i = 0; i < 4; i++) {
      const p = 0.58 + i * 0.12,
        dir = i % 2 ? 1 : -1;
      c.beginPath();
      c.moveTo(bend * p, -length * p);
      c.quadraticCurveTo(bend * p + dir * 8, -length * p - 3, bend * p + dir * 9, -length * p - 8);
      c.stroke();
      if (g.bloom) {
        c.save();
        c.translate(bend * p + dir * 9, -length * p - 8);
        blossom(c, n, (3.5 + 2 * n.velocity) * g.bloom);
        c.restore();
      }
    }
  }
  if (g.stem > 0.72) {
    c.translate(bend, -length);
    c.fillStyle = '#68835f';
    ellipse(c, 0, 0, 2.4, 4.3);
    if (g.bloom > 0) {
      c.scale(1, 0.6 + 0.24 * g.bloom);
      blossom(c, n, (5.7 + 8 * n.velocity) * g.bloom);
    }
  }
  c.restore();
}
export function plants(e: Easel) {
  for (const n of e.score.fading) plant(e, n, true);
  const sorted = e.score.marks.slice().sort((a, b) => Math.sin(a.phase) - Math.sin(b.phase));
  for (const n of sorted) plant(e, n);
}
