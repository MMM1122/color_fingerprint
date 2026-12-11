/**
 * "Capture My World": frames a rendered world as a finished PNG with optional title, details and seal.
 * Everything happens on this device. Camera frames never reach here (scene.capture refuses them).
 */
import { PITCHES_MIDI, TIMBRES } from '../config/stimuli';
import type { ColorMap } from '../mapping/personalMap';
import { oklchToHex } from '../science/color';

export interface ArtworkDetails {
  title: string;
  world: string;
  track?: string;
  artist?: string;
  date: Date;
  palette: string[];
}
export interface ArtworkOptions {
  details: boolean;
  seal: boolean;
  light: boolean; // light paper (ink) draws dark text
}
/** One swatch per timbre at a middle pitch, then the pitch extremes: a compact view of the personal map. */
export function paletteSwatches(map: Pick<ColorMap, 'colorFor'>): string[] {
  const mid = PITCHES_MIDI[2];
  const out: string[] = [];
  for (const t of TIMBRES) out.push(oklchToHex(map.colorFor(t, PITCHES_MIDI[0])), oklchToHex(map.colorFor(t, mid)), oklchToHex(map.colorFor(t, PITCHES_MIDI.at(-1)!)));
  return out;
}

/**
 * A restrained cinnabar seal. Its mark is an abstract carving (a sound wave over three ripples), never
 * lettering, so it cannot read as pseudo-Chinese characters.
 */
export function drawSeal(target: CanvasRenderingContext2D, x: number, y: number, size: number) {
  // Carve on a separate layer so the cuts reveal the painting rather than erasing it.
  const layer = document.createElement('canvas');
  layer.width = layer.height = Math.ceil(size);
  const c = layer.getContext('2d')!;
  c.save();
  c.fillStyle = '#a54b43';
  const r = size * 0.09;
  c.beginPath();
  c.roundRect(0, 0, size, size, r);
  c.fill();
  // Carved (paper-coloured) lines, slightly irregular like cut stone.
  c.globalCompositeOperation = 'destination-out';
  c.lineCap = 'round';
  c.lineWidth = size * 0.055;
  c.strokeRect(size * 0.11, size * 0.11, size * 0.78, size * 0.78);
  c.beginPath();
  for (let i = 0; i <= 24; i++) {
    const u = i / 24,
      px = size * (0.2 + 0.6 * u),
      py = size * (0.38 + 0.11 * Math.sin(u * Math.PI * 3) * (1 - Math.abs(u - 0.5)));
    if (i) c.lineTo(px, py);
    else c.moveTo(px, py);
  }
  c.stroke();
  for (let k = 0; k < 3; k++) {
    c.beginPath();
    c.arc(size * 0.5, size * 0.82, size * (0.1 + k * 0.1), Math.PI * 1.15, Math.PI * 1.85);
    c.stroke();
  }
  c.restore();
  target.save();
  target.globalAlpha = 0.86;
  target.drawImage(layer, x, y);
  target.restore();
}

export async function composeArtwork(source: Blob, info: ArtworkDetails, options: ArtworkOptions): Promise<Blob> {
  const image = await createImageBitmap(source);
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const c = canvas.getContext('2d')!;
  c.drawImage(image, 0, 0);
  image.close();
  const unit = Math.max(0.75, canvas.height / 640);
  const ink = options.light ? '#273a37' : '#eef0e6';
  const font = (typeof document !== 'undefined' && getComputedStyle(document.body).fontFamily) || 'serif';
  const margin = 26 * unit;
  if (info.title.trim()) {
    c.save();
    c.fillStyle = ink;
    c.globalAlpha = 0.9;
    c.font = `400 ${22 * unit}px ${font}`;
    c.textBaseline = 'top';
    c.shadowColor = options.light ? 'rgba(237,232,218,.95)' : 'rgba(0,0,0,.45)';
    c.shadowBlur = 8 * unit;
    c.fillText(info.title.trim().slice(0, 80), margin, margin);
    c.restore();
  }
  if (options.details) {
    const line = [info.world, [info.track, info.artist].filter(Boolean).join(' · '), info.date.toLocaleDateString()]
      .filter(Boolean)
      .join('   ');
    const strip = 54 * unit;
    c.save();
    const shade = c.createLinearGradient(0, canvas.height - strip * 1.6, 0, canvas.height);
    shade.addColorStop(0, options.light ? 'rgba(237,232,218,0)' : 'rgba(3,10,14,0)');
    shade.addColorStop(1, options.light ? 'rgba(237,232,218,.82)' : 'rgba(3,10,14,.62)');
    c.fillStyle = shade;
    c.fillRect(0, canvas.height - strip * 1.6, canvas.width, strip * 1.6);
    c.fillStyle = ink;
    c.font = `400 ${13 * unit}px ${font}`;
    c.textBaseline = 'middle';
    c.fillText(line, margin, canvas.height - strip / 2);
    const s = 11 * unit,
      gap = 3 * unit;
    const right = canvas.width - margin - (options.seal ? 64 * unit : 0);
    info.palette.forEach((hex, i) => {
      c.fillStyle = hex;
      c.fillRect(right - (info.palette.length - i) * (s + gap), canvas.height - strip / 2 - s / 2, s, s);
    });
    c.restore();
  }
  if (options.seal) drawSeal(c, canvas.width - margin - 44 * unit, canvas.height - margin - 44 * unit, 44 * unit);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Image export unavailable.'))), 'image/png'),
  );
}
