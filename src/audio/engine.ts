/**
 * Browser audio: one AudioContext (via Tone.js), a master volume that starts low and is never
 * raised automatically, an AnalyserNode for live features, and the sources (built-in tracks,
 * uploaded files). Nothing is recorded or uploaded; uploaded files are decoded locally.
 */
import * as Tone from 'tone';
import { ANALYSIS, FADE_MS, STIMULI, TARGET_LOUDNESS_LUFS } from '../config/stimuli';
import type { Stimulus } from '../types';
import { applyFades } from './synth';
import { normalizeLoudness } from './loudness';
import { renderStimulus } from './pipeline';
import type { Recording, GeneratedTrackId } from './tracks';
import { BufferClock } from './transport';
import { measureLoudness } from './loudness';

export const DEFAULT_VOLUME = 0.25;

let master: Tone.Gain | null = null;
let analyser: AnalyserNode | null = null;
/** Stereo taps for the spatial view: a 2-channel input split into left and right analysers. */
let stereoIn: GainNode | null = null;
let analyserL: AnalyserNode | null = null;
let analyserR: AnalyserNode | null = null;
let volume = DEFAULT_VOLUME;
const stimulusBuffers = new Map<string, Tone.ToneAudioBuffer>();
const stimulusArrays = new Map<string, Float32Array>();


/** Perceptual-ish volume curve: slider 0-1 → gain. */
const toGain = (v: number) => Math.min(1, Math.max(0, v)) ** 2;

export function audioContext(): AudioContext {
  return Tone.getContext().rawContext as AudioContext;
}

export function sampleRate(): number {
  return audioContext().sampleRate;
}

function ensureGraph() {
  if (!master) {
    master = new Tone.Gain(toGain(volume)).toDestination();
    analyser = audioContext().createAnalyser();
    analyser.fftSize = ANALYSIS.frameSize;
    analyser.smoothingTimeConstant = 0;
    const ctx = audioContext();
    // 'speakers' upmixing copies a mono source to both sides, so mono reads as centred.
    // Factory method, not `new GainNode`, because Tone's context is a wrapper around the native one.
    stereoIn = ctx.createGain();
    stereoIn.channelCount = 2;
    stereoIn.channelCountMode = 'explicit';
    stereoIn.channelInterpretation = 'speakers';
    const split = ctx.createChannelSplitter(2);
    analyserL = ctx.createAnalyser();
    analyserR = ctx.createAnalyser();
    for (const a of [analyserL, analyserR]) {
      a.fftSize = ANALYSIS.frameSize;
      a.smoothingTimeConstant = 0;
    }
    stereoIn.connect(split);
    split.connect(analyserL, 0);
    split.connect(analyserR, 1);
  }
  return { master: master!, analyser: analyser!, stereoIn: stereoIn! };
}

/**
 * Sound gate: no sound of any kind until the setup screen's headphone and photosensitivity
 * confirmations are done (Phase 1 acceptance criterion).
 */
let gateOpen = false;
export function openSoundGate() {
  gateOpen = true;
}
export function soundAllowed() {
  return gateOpen;
}
function assertGate() {
  if (!gateOpen) throw new Error('Sound is blocked until setup is confirmed.');
}

/** A short silent WAV, built at runtime (no file to license or fetch). */
function silentWavUrl(): string {
  const n = 800; // 0.1 s at 8 kHz, 8-bit mono
  const bytes = new Uint8Array(44 + n);
  const dv = new DataView(bytes.buffer);
  const w = (o: number, str: string) => [...str].forEach((c, i) => (bytes[o + i] = c.charCodeAt(0)));
  w(0, 'RIFF'); dv.setUint32(4, 36 + n, true); w(8, 'WAVE'); w(12, 'fmt ');
  dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
  dv.setUint32(24, 8000, true); dv.setUint32(28, 8000, true); dv.setUint16(32, 1, true); dv.setUint16(34, 8, true);
  w(36, 'data'); dv.setUint32(40, n, true);
  bytes.fill(128, 44);
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return `data:audio/wav;base64,${btoa(bin)}`;
}

let unlocked = false;

/**
 * Must be called from a user gesture (tap or click). On iOS Safari this also:
 *  - asks for a "playback" audio session so the ringer switch doesn't mute Web Audio (Safari 17+),
 *  - plays a silent <audio> element, the older workaround for the same problem,
 *  - resumes the context when the page comes back from the background.
 */
export async function unlockAudio(): Promise<void> {
  try {
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
    if (session) session.type = 'playback';
  } catch {
    /* not supported */
  }
  if (!unlocked) {
    unlocked = true;
    try {
      const el = new Audio(silentWavUrl());
      el.setAttribute('playsinline', '');
      el.play().catch(() => undefined);
    } catch {
      /* ignore */
    }
    document.addEventListener('visibilitychange', () => {
      const ctx = audioContext();
      if (document.visibilityState === 'visible' && ctx.state !== 'running') ctx.resume().catch(() => undefined);
    });
  }
  await Tone.start();
  const ctx = audioContext();
  if (ctx.state !== 'running') await ctx.resume().catch(() => undefined);
  ensureGraph();
}

export function setVolume(v: number) {
  volume = v;
  if (master) master.gain.rampTo(toGain(v), 0.05);
}

export function getVolume() {
  return volume;
}

/** A quiet test tone for the setup screen. */
export async function playTestTone(): Promise<void> {
  assertGate();
  const { master } = ensureGraph();
  const osc = new Tone.Oscillator(440, 'sine');
  const env = new Tone.Gain(0).connect(master);
  osc.connect(env).start();
  const now = Tone.now();
  env.gain.setValueAtTime(0, now);
  env.gain.linearRampToValueAtTime(0.12, now + 0.05);
  env.gain.setValueAtTime(0.12, now + 0.95);
  env.gain.linearRampToValueAtTime(0, now + 1);
  await new Promise((r) => setTimeout(r, 1050));
  osc.stop().dispose();
  env.dispose();
}

async function loadSampleFile(s: Stimulus, sr: number): Promise<Float32Array> {
  const res = await fetch(s.file!);
  const decoded = await audioContext().decodeAudioData(await res.arrayBuffer());
  const n = Math.min(decoded.length, Math.round((s.durationMs / 1000) * sr));
  const out = decoded.getChannelData(0).slice(0, n);
  applyFades(out, sr, FADE_MS);
  normalizeLoudness(out, sr, TARGET_LOUDNESS_LUFS);
  return out;
}

/** Prepare all calibration sounds (synthesized placeholders, or files if configured). */
export async function prepareStimuli(stimuli: Stimulus[] = STIMULI): Promise<void> {
  const sr = sampleRate();
  for (const s of stimuli) {
    if (stimulusBuffers.has(s.id)) continue;
    const arr = s.file ? await loadSampleFile(s, sr) : renderStimulus(s, sr);
    stimulusArrays.set(s.id, arr);
    stimulusBuffers.set(s.id, Tone.ToneAudioBuffer.fromArray(arr));
    await new Promise((r) => setTimeout(r, 0)); // keep the UI responsive
  }
}

export function stimulusArray(id: string) {
  return stimulusArrays.get(id);
}

let stimPlayer: Tone.Player | null = null;
let stimDone: (() => void) | null = null;

/** Stop the calibration sound that is playing, with a short fade so there is no click. */
export function stopStimulus(): void {
  if (stimPlayer) {
    const p = stimPlayer;
    stimPlayer = null;
    p.stop();
    setTimeout(() => p.dispose(), 100);
  }
  stimDone?.();
  stimDone = null;
}

/** Play one calibration sound. Resolves when it ends or is stopped. */
export async function playStimulus(s: Stimulus): Promise<void> {
  assertGate();
  stopStimulus();
  const { master } = ensureGraph();
  if (!stimulusBuffers.has(s.id)) await prepareStimuli([s]);
  const player = new Tone.Player(stimulusBuffers.get(s.id)!).connect(master);
  player.fadeOut = 0.03;
  stimPlayer = player;
  player.start();
  await new Promise<void>((resolve) => {
    stimDone = resolve;
    setTimeout(() => {
      if (stimPlayer === player) {
        stimPlayer = null;
        player.dispose();
      }
      resolve();
    }, s.durationMs + 30);
  });
}

/* ------------------------------------------------------------------ */
/* Immersive sources                                                   */
/* ------------------------------------------------------------------ */

let recorded: {el: HTMLAudioElement; node: MediaElementAudioSourceNode; gain: GainNode} | null = null;
let bufferSource: AudioBufferSourceNode | null = null;
let envelope: GainNode | null = null;
let buffer: AudioBuffer | null = null;
let clock: BufferClock | null = null;
let repeating = false;
let onFinished: (() => void) | undefined;

function connectMusic(node: AudioNode) {
  const graph = ensureGraph();
  Tone.connect(node, graph.master);
  node.connect(graph.analyser);
  node.connect(graph.stereoIn);
}

/** Stream only the selected recording. Gain was measured on the shipped stereo file. */
export async function playRecording(track: Recording, loop: boolean, ended: () => void) {
  assertGate();
  stopSource();
  const el = new Audio();
  el.preload = 'auto';
  el.loop = loop;
  el.src = new URL(track.file, document.baseURI).href;
  const node = audioContext().createMediaElementSource(el);
  const gain = audioContext().createGain();
  gain.gain.value = track.gain;
  node.connect(gain);
  connectMusic(gain);
  recorded = {el, node, gain};
  el.onended = ended;
  await el.play();
}

export function trackBuffer(id: GeneratedTrackId, signal: AbortSignal): Promise<Tone.ToneAudioBuffer> {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const worker = new Worker(new URL('./trackWorker.ts', import.meta.url), { type: 'module' });
    const close = () => { signal.removeEventListener('abort', abort); worker.terminate(); };
    const abort = () => { close(); reject(new DOMException('Track selection changed', 'AbortError')); };
    signal.addEventListener('abort', abort, { once: true });
    worker.onmessage = (e: MessageEvent<{ left: Float32Array; right: Float32Array }>) => {
      close();
      try { resolve(Tone.ToneAudioBuffer.fromArray([e.data.left, e.data.right])); }
      catch (err) { reject(err); }
    };
    worker.onerror = err => { close(); reject(err); };
    worker.postMessage({ id, sampleRate: sampleRate() });
  });
}

/** Decode a user's file locally. It never leaves the device. */
export async function decodeFile(file: File): Promise<Tone.ToneAudioBuffer> {
  const decoded = await audioContext().decodeAudioData(await file.arrayBuffer());
  const mid = new Float32Array(decoded.length);
  const channels = Array.from({length: decoded.numberOfChannels}, (_, n) => decoded.getChannelData(n));
  let peak = 0;
  for (const ch of channels) for (let i = 0; i < ch.length; i++) {
    mid[i] += ch[i] / channels.length; peak = Math.max(peak, Math.abs(ch[i]));
  }
  const gain = Math.min(peak ? .89 / peak : 1, 10 ** ((TARGET_LOUDNESS_LUFS - measureLoudness(mid, decoded.sampleRate)) / 20));
  for (const ch of channels) for (let i = 0; i < ch.length; i++) ch[i] *= gain;
  return new Tone.ToneAudioBuffer(decoded);
}

function releaseBufferNode() {
  if (!bufferSource) return;
  const src = bufferSource;
  const gain = envelope!;
  bufferSource = null; envelope = null;
  const now = audioContext().currentTime;
  gain.gain.cancelScheduledValues(now);
  gain.gain.setValueAtTime(gain.gain.value, now);
  gain.gain.linearRampToValueAtTime(0, now + .025);
  src.onended = () => { src.disconnect(); gain.disconnect(); };
  src.stop(now + .03);
}

function startBufferAt(offset: number) {
  releaseBufferNode();
  if (!buffer || !clock) return;
  const ctx = audioContext();
  const src = ctx.createBufferSource();
  src.buffer = buffer; src.loop = repeating;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0,ctx.currentTime);
  gain.gain.linearRampToValueAtTime(1,ctx.currentTime+.06);
  envelope=gain;src.connect(gain);connectMusic(gain);
  src.onended = () => {
    if (src !== bufferSource) return;
    clock?.hold(buffer?.duration ?? 0);
    src.disconnect(); gain.disconnect(); bufferSource = null; envelope = null;
    onFinished?.();
  };
  const now = ctx.currentTime;
  src.start(now, offset);
  clock.start(now, offset);
  bufferSource = src;
}

export function playSource(decoded: Tone.ToneAudioBuffer, loop = true, ended?: () => void): void {
  assertGate(); stopSource();
  buffer = decoded.get()!;
  clock = new BufferClock(buffer.duration);
  repeating = loop; onFinished = ended;
  startBufferAt(0);
}

export function playbackPosition() {
  if (micStream) return audioContext().currentTime-micStartedAt;
  return recorded?.el.currentTime ?? clock?.position(audioContext().currentTime, repeating) ?? 0;
}
export function playbackDuration() {
  const d = recorded?.el.duration ?? clock?.duration ?? 0;
  return Number.isFinite(d) ? d : 0;
}
export function setRepeat(loop: boolean) {
  if (bufferSource && clock) clock.start(audioContext().currentTime, playbackPosition());
  repeating = loop;
  if (bufferSource) bufferSource.loop = loop;
  if (recorded) recorded.el.loop = loop;
}
export function seekSource(seconds: number) {
  const offset = Math.max(0, Math.min(playbackDuration(), seconds));
  if (recorded) recorded.el.currentTime = offset;
  else if (bufferSource) startBufferAt(offset);
  else clock?.hold(offset);
}
export function pauseSource(): void {
  recorded?.el.pause();
  if (bufferSource) { clock?.hold(playbackPosition()); releaseBufferNode(); }
}
export async function resumeSource(): Promise<void> {
  assertGate();
  if (recorded) await recorded.el.play();
  else if (clock && !bufferSource) startBufferAt(playbackPosition() >= clock.duration ? 0 : playbackPosition());
}
export function stopSource(): void {
  releaseBufferNode();
  buffer = null; clock = null; onFinished = undefined;
  if (recorded) {
    const {el,node,gain} = recorded;
    el.onended = null; el.pause(); node.disconnect(); gain.disconnect();
    el.removeAttribute('src'); el.load(); recorded = null;
  }
  stopMic();
}
export function isPlaying(): boolean {
  return Boolean(bufferSource || recorded && !recorded.el.paused || micStream);
}

/* ------------------------------------------------------------------ */
/* Microphone (Phase 2)                                                */
/* ------------------------------------------------------------------ */

let micStartedAt=0;
let micStream: MediaStream | null = null;
let micNode: MediaStreamAudioSourceNode | null = null;
/** Bumped by every stop, so a permission prompt that resolves late can't turn the mic back on. */
let micGeneration = 0;

/**
 * Ask for the microphone only now (when the user picks it). The signal goes to the analyser only,
 * never to the speakers, so there is no feedback. Nothing is recorded or uploaded.
 */
export async function startMic(): Promise<void> {
  assertGate();
  const { analyser, stereoIn } = ensureGraph();
  stopSource();
  const gen = ++micGeneration;
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    video: false,
  });
  if (gen !== micGeneration) {
    stream.getTracks().forEach((t) => t.stop());
    throw new Error('Microphone was turned off before it started.');
  }
  micStream = stream;
  micStartedAt=audioContext().currentTime;
  micNode = audioContext().createMediaStreamSource(stream);
  micNode.connect(analyser);
  micNode.connect(stereoIn);
}

/** Stop the microphone completely (the browser's recording indicator turns off). */
export function stopMic(): void {
  micGeneration++;
  micNode?.disconnect();
  micStream?.getTracks().forEach((t) => t.stop());
  micNode = null;
  micStream = null;
}

export function micActive(): boolean {
  return micStream != null;
}

/** Copy the latest analysis frame (2048 samples) into `out`. */
/** Left and right time-domain frames for the spatial view. */
export function readStereo(outL: Float32Array<ArrayBuffer>, outR: Float32Array<ArrayBuffer>): void {
  ensureGraph();
  analyserL!.getFloatTimeDomainData(outL);
  analyserR!.getFloatTimeDomainData(outR);
}

export function readFrame(out: Float32Array<ArrayBuffer>): void {
  ensureGraph().analyser.getFloatTimeDomainData(out);
}
