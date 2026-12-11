import { useEffect, useRef, useState } from 'react';
import type * as Tone from 'tone';
import { ANALYSIS, STIMULI, TIMBRE_LABELS, midiToName } from '../config/stimuli';
import { useApp } from '../store/app';
import { load, save } from '../storage/local';
import {
  decodeFile,
  getVolume,
  isPlaying,
  pauseSource,
  playbackDuration,
  playbackPosition,
  playRecording,
  playSource,
  prepareStimuli,
  readFrame,
  readStereo,
  resumeSource,
  sampleRate,
  seekSource,
  setRepeat,
  setVolume,
  startMic,
  stimulusArray,
  stopSource,
  trackBuffer,
} from '../audio/engine';
import { NoteTimeline, scoreFor, noteInput, type MusicalNoteEvent } from '../audio/noteEvents';
import { openMidi } from '../audio/openMidi';
import { SpatialTracker, sideWord } from '../audio/spatial';
import { LiveMapper, referencesFromBuffers, renderStimulus } from '../audio/pipeline';
import { topTimbre, type TimbreReferences } from '../audio/timbreMatch';
import { DEFAULT_TRACK, TRACKS, isRecording, type TrackId } from '../audio/tracks';
import { makeDefaultMap, makePersonalMap } from '../mapping/personalMap';
import { ParticleField, type FieldInput } from '../visuals/particles';
import {
  worldDefaults,
  type Effect,
  type Environment,
  type WorldSettings,
  type WorldNote,
} from '../visuals/worlds/types';
import { artistic, worlds, worldName } from '../visuals/worlds/registry';
import { HeardNotes, mappedNote, scoreHistory } from '../visuals/worlds/shared/events';
import { AssociatorScene } from '../visuals/scene';
import { composeArtwork, paletteSwatches } from '../visuals/artwork';
import { saveArtwork } from '../storage/artGallery';
import MusicPlayer from '../components/MusicPlayer';
import MusicLibrary from '../components/MusicLibrary';
import SceneSelector from '../components/SceneSelector';
import VisualSettings from '../components/VisualSettings';
import { Icon, IconButton } from '../components/Icons';

let warnedThisLoad = false;
let references: Promise<TimbreReferences> | undefined;
function getReferences() {
  return (references ??= prepareStimuli()
    .then(() => {
      const sr = sampleRate();
      return referencesFromBuffers(
        STIMULI.map((s) => ({ stimulus: s, buffer: stimulusArray(s.id) ?? renderStimulus(s, sr) })),
        sr,
      );
    })
    .catch((err) => {
      references = undefined;
      throw err;
    }));
}

export default function Immersive() {
  const [warned, setWarned] = useState(warnedThisLoad);
  const { prefs, setPrefs, go, fingerprint } = useApp();
  useEffect(() => {
    void getReferences().catch(() => undefined);
  }, []);
  if (warned) return <Visualizer />;
  return (
    <div className="warning">
      <div className="page stack">
        <h1>Moving light ahead</h1>
        <p>
          The visualizer fills the screen with moving color. Brightness changes are limited, but if you are
          sensitive to light, take care or turn on reduced motion.
        </p>
        <label className="check">
          <input
            type="checkbox"
            checked={prefs.reducedMotion}
            onChange={(e) => setPrefs({ reducedMotion: e.target.checked })}
          />
          <span>Reduce motion with slow, soft glows.</span>
        </label>
        <p className="quiet">
          {prefs.reducedMotion
            ? 'Reduced motion is on. The forest rests and musical explosions are off.'
            : 'Butterflies and flowers respond to music in ' +
              (fingerprint ? 'your personal colors.' : 'a generic default palette.')}
        </p>
        <div className="row">
          <button
            className="primary"
            autoFocus
            onClick={() => {
              warnedThisLoad = true;
              setWarned(true);
            }}
          >
            Start the visualizer
          </button>
          <button onClick={() => go(fingerprint ? 'results' : 'landing')}>Back</button>
        </div>
      </div>
    </div>
  );
}

type Source = TrackId | 'mic' | 'file';
type Panel = 'Music library' | 'Settings' | 'Scene' | null;
const catalog = (src: Source) => TRACKS.find((t) => t.id === src);
const showFps = new URLSearchParams(location.search).has('fps');

function Visualizer() {
  const { fingerprint, prefs, setPrefs, go, startCalibration } = useApp();
  const [source, setSource] = useState<Source>(DEFAULT_TRACK);
  const [status, setStatus] = useState('Preparing the track…');
  const [readout, setReadout] = useState('Listening…');
  const [playing, setPlaying] = useState(false);
  const [busy, setBusy] = useState(true);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, updateVolume] = useState(getVolume);
  const [repeat, setRepeating] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [fileName, setFileName] = useState('');
  const [panel, setPanel] = useState<Panel>(null);
  const [awake, setAwake] = useState(true);
  const [view, setView] = useState<Environment>('forest');
  const [style, setStyle] = useState<Effect>('auto');
  const [personal, setPersonal] = useState(true);
  const [stereo, setStereo] = useState(() => load<boolean>('stereo') ?? true);
  const [intensity, setIntensity] = useState(() => load<number>('intensity') ?? 0.8);
  const [settings, setSettings] = useState<WorldSettings>(() => ({
    ...worldDefaults,
    ...load<WorldSettings>('forest'),
  }));
  const clearedAt = useRef<Partial<Record<Environment, number>>>({});
  const [webgl, setWebgl] = useState(true);
  const [art, setArtState] = useState(() => ({ title: '', details: false, seal: true, ...load<{ details: boolean; seal: boolean }>('artwork') }));
  const setArt = (v: Partial<typeof art>) =>
    setArtState((prev) => {
      const next = { ...prev, ...v };
      save('artwork', { details: next.details, seal: next.seal });
      return next;
    });
  const [galleryVersion, setGalleryVersion] = useState(0);
  const [fps, setFps] = useState(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const panelHeading = useRef<HTMLHeadingElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const localFile = useRef<Tone.ToneAudioBuffer | null>(null);
  const generation = useRef(0);
  const timeline = useRef<NoteTimeline | null>(null);
  const fileNotes = useRef<MusicalNoteEvent[] | null>(null);
  const loadJob = useRef<AbortController | null>(null);
  const discontinuity = useRef(0);
  const scene = useRef<AssociatorScene | null>(null);
  const sourceRef = useRef<Source>(DEFAULT_TRACK);
  const cameraVideo = useRef<HTMLVideoElement | null>(null);
  const latest = useRef({
    view,
    style,
    personal,
    stereo,
    intensity,
    settings,
    reduced: prefs.reducedMotion,
    repeat,
    shuffle,
    panel,
    fingerprint,
  });
  latest.current = {
    view,
    style,
    personal,
    stereo,
    intensity,
    settings,
    reduced: prefs.reducedMotion,
    repeat,
    shuffle,
    panel,
    fingerprint,
  };
  const track = catalog(source);

  function updateSettings(change: Partial<WorldSettings>) {
    setSettings((prev) => {
      const value = { ...prev, ...change };
      save('forest', value);
      return value;
    });
  }
  async function capture(keep: boolean) {
    setStatus(keep ? 'Saving to My World Gallery…' : 'Preparing your artwork…');
    try {
      const raw = await scene.current!.capture(view);
      const entry = artistic(view) ? worlds[view] : null;
      const palette = paletteSwatches(fingerprint && personal ? makePersonalMap(fingerprint.anchors) : makeDefaultMap());
      const title = art.title.trim();
      const blob = await composeArtwork(
        raw,
        {
          title,
          world: entry ? entry.name + ' · ' + entry.chinese : '',
          track: track?.title ?? (fileName || undefined),
          artist: track?.artist,
          date: new Date(),
          palette,
        },
        { details: art.details, seal: view === 'ink' && art.seal, light: view === 'ink' && !settings.night },
      );
      if (keep) {
        await saveArtwork({
          name: title || (entry?.name ?? 'Artwork') + ' ' + new Date().toLocaleDateString(),
          world: entry?.name ?? view,
          track: track?.title ?? (fileName || undefined),
          palette,
          image: blob,
        });
        setGalleryVersion((v) => v + 1);
        setStatus('Saved to My World Gallery on this device.');
        return;
      }
      const url = URL.createObjectURL(blob),
        a = document.createElement('a');
      a.href = url;
      a.download = (title ? title.replace(/[^\w\u4e00-\u9fff-]+/g, '-') : 'color-fingerprint-' + view) + '.png';
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 2000);
      setStatus('Artwork saved as PNG.');
    } catch (err) {
      setStatus((err as Error).message);
    }
  }
  function closePanel() {
    setPanel(null);
    opener.current?.focus();
  }
  function togglePanel(name: Panel) {
    if (panel === name) {
      closePanel();
      return;
    }
    opener.current = document.activeElement as HTMLElement;
    setPanel(name);
  }
  useEffect(() => {
    if (panel) panelHeading.current?.focus();
  }, [panel]);

  function next(direction: number) {
    const current = sourceRef.current;
    const list = TRACKS.filter(
      (t) => t.collection !== 'Experimental Audio' || catalog(current)?.collection === 'Experimental Audio',
    );
    const i = list.findIndex((t) => t.id === current);
    const jump =
      latest.current.shuffle && list.length > 1
        ? 1 + Math.floor(Math.random() * (list.length - 1))
        : direction;
    void start(list[(i + jump + list.length) % list.length].id);
  }
  async function start(src: Source, upload?: File) {
    const ticket = ++generation.current;
    clearedAt.current = {};
    loadJob.current?.abort();
    timeline.current = null;
    discontinuity.current++;
    stopSource();
    setBusy(true);
    setPlaying(false);
    setPosition(0);
    setDuration(0);
    sourceRef.current = src;
    setSource(src);
    const finished = () => {
      if (ticket !== generation.current) return;
      const cfg = latest.current;
      if (cfg.view === 'ink' || cfg.view === 'cosmos' || (cfg.view === 'garden' && cfg.settings.memory)) {
        setPlaying(false);
        setPosition(playbackDuration());
        setStatus('Your finished artwork is ready.');
      } else next(1);
    };
    try {
      if (src === 'mic') {
        setStatus('Waiting for microphone permission…');
        await startMic();
      } else if (src === 'file') {
        setStatus('Opening your file…');
        if (upload) {
          let decoded: Tone.ToneAudioBuffer;
          let notes: MusicalNoteEvent[] | null = null;
          if (/\.midi?$/i.test(upload.name)) {
            const controller = new AbortController();
            loadJob.current = controller;
            const midi = await openMidi(upload, controller.signal);
            decoded = midi.buffer;
            notes = midi.notes;
          } else decoded = await decodeFile(upload);
          if (ticket !== generation.current) {
            decoded.dispose();
            return;
          }
          localFile.current?.dispose();
          localFile.current = decoded;
          fileNotes.current = notes;
          setFileName(upload.name);
        }
        if (!localFile.current) throw new Error('Choose a local audio file.');
        timeline.current = fileNotes.current ? new NoteTimeline(fileNotes.current) : null;
        playSource(localFile.current, latest.current.repeat, finished);
      } else {
        setStatus('Preparing the track…');
        const t = catalog(src)!;
        if (isRecording(t)) await playRecording(t, latest.current.repeat, finished);
        else {
          const controller = new AbortController();
          loadJob.current = controller;
          const buf = await trackBuffer(t.id, controller.signal);
          if (ticket !== generation.current) {
            buf.dispose();
            return;
          }
          timeline.current = new NoteTimeline(scoreFor(t.id));
          playSource(buf, latest.current.repeat, finished);
          buf.dispose();
        }
      }
      if (ticket !== generation.current) return;
      setPlaying(true);
      setDuration(playbackDuration());
      setStatus('');
    } catch (err) {
      if (ticket !== generation.current) return;
      stopSource();
      if (src === 'mic') {
        sourceRef.current = DEFAULT_TRACK;
        setSource(DEFAULT_TRACK);
      }
      setStatus(
        src === 'mic'
          ? 'Microphone unavailable. Check your browser permission or play a track.'
          : 'Playback could not start. ' + (err as Error).message,
      );
    } finally {
      if (ticket === generation.current) setBusy(false);
    }
  }
  async function togglePlay() {
    if (source === 'mic') {
      if (playing) {
        stopSource();
        setPlaying(false);
      } else await start('mic');
    } else if (isPlaying()) {
      pauseSource();
      setPosition(playbackPosition());
      setPlaying(false);
    } else if (!playbackDuration()) await start(source);
    else {
      try {
        await resumeSource();
        setPlaying(isPlaying());
      } catch {
        setStatus('Press play again to resume audio.');
      }
    }
  }

  useEffect(() => {
    let disposed = false,
      raf = 0;
    let field: ParticleField;
    const frame = new Float32Array(ANALYSIS.frameSize),
      left = frame.slice(),
      right = frame.slice();
    const resize = () => {
      scene.current?.resize();
    };
    window.addEventListener('resize', resize);
    async function init() {
      const refs = await getReferences();
      if (disposed) return;
      try {
        scene.current = new AssociatorScene(canvas.current!, 320);
      } catch {
        setWebgl(false);
      }
      if (cameraVideo.current) scene.current?.setVideo(cameraVideo.current);
      let mappedFingerprint = latest.current.fingerprint,
        usePersonal = latest.current.personal;
      const makeMap = () =>
        mappedFingerprint && usePersonal ? makePersonalMap(mappedFingerprint.anchors) : makeDefaultMap();
      const mapper = new LiveMapper(sampleRate(), refs, makeMap());
      const spatial = new SpatialTracker(sampleRate());
      field = new ParticleField({
        reducedMotion: latest.current.reduced,
        intensity: latest.current.intensity,
        aspect: 1,
      });
      const heard = new HeardNotes();
      let previousClock = 0;
      let last = performance.now(),
        windowStart = last,
        lastUI = 0,
        frames = 0,
        seen = -1,
        lastSustain = 0;
      const loop = (now: number) => {
        if (disposed || document.hidden) return;
        const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
        last = now;
        const cfg = latest.current;
        if (mappedFingerprint !== cfg.fingerprint || usePersonal !== cfg.personal) {
          mappedFingerprint = cfg.fingerprint;
          usePersonal = cfg.personal;
          mapper.map = makeMap();
        }
        readFrame(frame);
        const s = mapper.step(frame, now, dt * 1000);
        const f = s.features;
        readStereo(left, right);
        const stereoFrame = spatial.step(left, right, f.pitched ? f.pitchHz : null, dt * 1000);
        const space =
          cfg.stereo && stereoFrame.active ? { pan: stereoFrame.pan, width: stereoFrame.width } : null;
        const timbre = topTimbre(s.weights);
        const input: FieldInput = {
          color: s.color,
          midi: s.midi,
          rms: f.rms,
          onset: f.onset,
          flatness: f.flatness,
          silent: f.silent || !isPlaying(),
          timbre,
          space,
          timestamp: playbackPosition(),
          confidence: f.clarity,
        };
        if (scene.current) {
          field.setReducedMotion(cfg.reduced);
          const native = cfg.style === 'auto' || cfg.reduced;
          const dedicated = artistic(cfg.view) && cfg.view !== 'forest' && native;
          field.opts.style =
            cfg.style === 'auto' ? (cfg.view === 'forest' ? 'forest-bloom' : 'glow') : cfg.style;
          field.opts.aspect = scene.current.aspect;
          field.opts.intensity = cfg.intensity;
          const score = timeline.current;
          const clock = playbackPosition(),
            playingNow = isPlaying();
          if (clock + 0.05 < previousClock && seen === discontinuity.current) discontinuity.current++;
          previousClock = clock;
          if (seen !== discontinuity.current) {
            field.clearEffects();
            heard.clear();
            clearedAt.current = {};
            score?.reset();
            seen = discontinuity.current;
            lastSustain = 0;
          }
          let notes: FieldInput[] | undefined;
          let worldNotes: WorldNote[] = [];
          if (score) {
            notes = [];
            if (isPlaying()) {
              const batch = score.advance(clock);
              if (batch.rebuilt) {
                field.clearEffects();
                lastSustain = clock;
              }
              worldNotes = batch.on.map((n) => mappedNote(n, mapper.map, cfg.stereo));
              notes = batch.on.map((n) => noteInput(n, mapper.map, cfg.stereo));
              if (field.opts.style === 'forest-bloom' && !cfg.reduced && clock - lastSustain > 0.72) {
                for (const n of score.active.values())
                  if (n.timbre === 'strings' && clock - n.startTime > 0.7)
                    notes.push({
                      ...noteInput(n, mapper.map, cfg.stereo),
                      duration: n.startTime + n.duration - clock,
                    });
                lastSustain = clock;
              }
              let current: MusicalNoteEvent | undefined;
              for (const n of score.active.values())
                if (!current || n.startTime > current.startTime) current = n;
              if (current)
                Object.assign(input, noteInput(current, mapper.map, cfg.stereo), {
                  rms: f.rms,
                  onset: batch.on.length > 0,
                });
              else input.silent = true;
            }
          }
          if (!score) worldNotes = heard.detect(input, clock, generation.current);
          const cutoff = clearedAt.current[cfg.view] ?? -1;
          scene.current.updateWorld(cfg.view, {
            position: clock,
            playing: playingNow,
            dt,
            input,
            field,
            notes: worldNotes.filter((n) => n.time > cutoff),
            held: score
              ? Array.from(score.active.values(), (n) => mappedNote(n, mapper.map, cfg.stereo))
              : [],
            history: () =>
              (score
                ? scoreHistory(score.notes, clock, mapper.map, cfg.stereo)
                : heard.history.slice()
              ).filter((n) => n.time > cutoff),
            generation: generation.current,
            revision: discontinuity.current,
            native,
            settings: cfg.settings,
            reduced: cfg.reduced,
            intensity: cfg.intensity,
            aspect: scene.current.aspect,
            width: canvas.current!.clientWidth,
            budget: field.opts.budget ?? 1,
          });
          field.update(input, dt, now / 1000, dedicated ? [] : notes);
          scene.current.render(field, now / 1000, cfg.reduced);
        }
        if (now - lastUI >= 250) {
          if (scene.current?.worlds.failed)
            setStatus('The landscape could not load. Select another world, then try again.');
          setPosition(playbackPosition());
          setDuration(playbackDuration());
          const side = input.space ? sideWord(input.space.pan) : null;
          const label = input.timbre ? TIMBRE_LABELS[input.timbre].toLowerCase() : '';
          setReadout(
            input.silent || input.midi == null
              ? 'Listening…'
              : (timeline.current ? label + ', ' : 'Closest to ' + label + ', around ') +
                  midiToName(input.midi) +
                  (side ? ', ' + side : ''),
          );
          lastUI = now;
        }
        frames++;
        if (now - windowStart >= 1200) {
          const rate = (frames * 1000) / (now - windowStart);
          if (showFps) setFps(Math.round(rate));
          field.opts.budget = scene.current?.adapt(rate, cfg.settings.quality) ?? 1;
          frames = 0;
          windowStart = now;
        }
        raf = requestAnimationFrame(loop);
      };
      function visibility() {
        cancelAnimationFrame(raf);
        if (!document.hidden && !disposed) {
          last = windowStart = performance.now();
          frames = 0;
          raf = requestAnimationFrame(loop);
        }
      }
      document.addEventListener('visibilitychange', visibility);
      removeVisibility = () => document.removeEventListener('visibilitychange', visibility);
      visibility();
    }
    let removeVisibility = () => {};
    void init().catch(() => {
      if (!disposed) {
        setWebgl(false);
        setStatus('The visualizer could not initialize.');
      }
    });
    void start(DEFAULT_TRACK);
    return () => {
      disposed = true;
      generation.current++;
      loadJob.current?.abort();
      stopSource();
      localFile.current?.dispose();
      localFile.current = null;
      removeVisibility();
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      scene.current?.dispose();
      scene.current = null;
    };
  }, []);

  useEffect(() => {
    if (view !== 'projector') return;
    let cancelled = false,
      stream: MediaStream | undefined;
    const el = document.createElement('video');
    el.muted = true;
    el.playsInline = true;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        el.srcObject = stream;
        await el.play();
        if (!cancelled) {
          cameraVideo.current = el;
          scene.current?.setVideo(el);
          setStatus('');
        }
      } catch {
        if (!cancelled) {
          setStatus('Camera unavailable. Check your browser permission.');
          setView('forest');
        }
      }
    })();
    return () => {
      cancelled = true;
      cameraVideo.current = null;
      scene.current?.setVideo(null);
      stream?.getTracks().forEach((t) => t.stop());
      el.srcObject = null;
    };
  }, [view]);

  const idle = useRef(0);
  const wakeControls = useRef(() => {
    setAwake(true);
    clearTimeout(idle.current);
    idle.current = window.setTimeout(() => setAwake(false), 3200);
  });
  // A newly loaded or finished track brings the controls back, so its player is reachable at once.
  useEffect(() => wakeControls.current(), [busy, source, fileName]);
  useEffect(() => {
    const wake = wakeControls.current;
    const key = (e: KeyboardEvent) => {
      wake();
      if (e.key === 'Escape') {
        if (latest.current.panel) closePanel();
        else if (!document.fullscreenElement) go(useApp.getState().fingerprint ? 'results' : 'landing');
      }
    };
    wake();
    window.addEventListener('keydown', key);
    window.addEventListener('pointermove', wake);
    window.addEventListener('pointerdown', wake);
    window.addEventListener('focusin', wake);
    return () => {
      clearTimeout(idle.current);
      window.removeEventListener('keydown', key);
      window.removeEventListener('pointermove', wake);
      window.removeEventListener('pointerdown', wake);
      window.removeEventListener('focusin', wake);
    };
  }, [go]);
  // Controls only fade while music plays; paused or loading, the player stays visible.
  const chromed = awake || panel !== null || !playing || busy;
  return (
    <div
      className={'immersive world ' + (view === 'forest' ? 'in-forest' : '')}
      data-environment={view}
      style={
        !webgl && artistic(view)
          ? {
              backgroundImage: 'url(' + worlds[view].backdrop + ')',
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }
          : undefined
      }
    >
      <canvas
        ref={canvas}
        role="img"
        aria-label="Music visualization"
        style={{ visibility: webgl ? 'visible' : 'hidden' }}
      />
      <h1 className="visually-hidden">{fingerprint ? 'Music in your colors' : 'Music in default colors'}</h1>
      <header className={'world-top chrome ' + (chromed ? '' : 'hidden')}>
        <div className="world-brand">
          <Icon name="print" />
          <div>
            <b>Color Fingerprint</b>
            <span>The Musical Multiverse</span>
          </div>
        </div>
        <div className="world-tools">
          {document.fullscreenEnabled && (
            <IconButton
              name="fullscreen"
              label="Toggle fullscreen"
              onClick={() => {
                void (
                  document.fullscreenElement
                    ? document.exitFullscreen()
                    : document.documentElement.requestFullscreen()
                ).catch(() => setStatus('Fullscreen is unavailable.'));
              }}
            />
          )}
          <IconButton
            name="settings"
            label="Settings"
            aria-expanded={panel === 'Settings'}
            onClick={() => togglePanel('Settings')}
          />
          <IconButton
            name="scene"
            label="Scene"
            aria-expanded={panel === 'Scene'}
            onClick={() => togglePanel('Scene')}
          />
          <IconButton name="close" label="Exit" onClick={() => go(fingerprint ? 'results' : 'landing')} />
        </div>
      </header>
      {panel && (
        <aside className="world-panel" aria-label={panel}>
          <div className="panel-heading">
            <h2 tabIndex={-1} ref={panelHeading}>
              {panel}
            </h2>
            <IconButton name="close" label="Close panel" onClick={closePanel} />
          </div>
          {panel === 'Music library' && (
            <MusicLibrary
              view={view}
              source={source}
              playing={playing}
              file={fileName}
              onSelect={(src) => void start(src)}
              onUpload={() => fileInput.current?.click()}
            />
          )}
          {panel === 'Scene' && (
            <SceneSelector
              view={view}
              setView={(v) => {
                setStatus('');
                setView(v);
              }}
              settings={settings}
              update={updateSettings}
              capture={(keep) => void capture(keep)}
              art={art}
              setArt={setArt}
              galleryVersion={galleryVersion}
              canReplay={source !== 'mic' && duration > 0}
              clear={() => {
                clearedAt.current[view] = playbackPosition();
                if (scene.current?.worlds.active?.id === view) scene.current.worlds.active.reset();
                setStatus('Artwork cleared.');
              }}
              replay={() => {
                seekSource(0);
                discontinuity.current++;
                setPosition(0);
                setStatus('');
                if (!isPlaying()) void togglePlay();
              }}
              style={style}
              setStyle={setStyle}
              reduced={prefs.reducedMotion}
              webgl={webgl}
            />
          )}
          {panel === 'Settings' && (
            <VisualSettings
              settings={settings}
              update={updateSettings}
              intensity={intensity}
              setIntensity={(v) => {
                setIntensity(v);
                save('intensity', v);
              }}
              reduced={prefs.reducedMotion}
              toggleReduced={() => setPrefs({ reducedMotion: !prefs.reducedMotion })}
              stereo={stereo}
              toggleStereo={() => {
                setStereo(!stereo);
                save('stereo', !stereo);
              }}
              personal={personal}
              hasColors={!!fingerprint}
              palette={setPersonal}
              calibrate={() => {
                startCalibration();
                go('calibration');
              }}
            />
          )}
        </aside>
      )}
      <input
        ref={fileInput}
        hidden
        type="file"
        accept="audio/*,.mid,.midi"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void start('file', f);
        }}
      />
      <div className={'world-bottom chrome ' + (chromed || status ? '' : 'hidden')}>
        <div className="scene-caption">
          <span>{worldName(view)}</span>
          <small>
            {!webgl
              ? 'Still artwork · WebGL unavailable'
              : prefs.reducedMotion
                ? 'Reduced motion · Soft glow'
                : personal && fingerprint
                  ? 'Personal colors'
                  : 'Default colors'}
          </small>
        </div>
        <div className="status">
          <span role="status">{status}</span>
          {!status && (
            <span
              hidden={!showFps && !settings.diagnostics}
              title={
                timeline.current
                  ? 'From the musical score'
                  : 'Estimated dominant pitch and closest calibrated timbre'
              }
            >
              {readout}
            </span>
          )}
          {showFps && ' · ' + fps + ' fps'}
        </div>
        <div className={'controls ' + (chromed ? '' : 'hidden')} role="group" aria-label="Music player">
          <MusicPlayer
            track={track}
            title={track?.title ?? (source === 'mic' ? 'Microphone' : fileName || 'Local audio')}
            artist={
              track?.artist ??
              (source === 'file' && fileNotes.current
                ? 'Local MIDI · four-voice approximation'
                : 'On this device')
            }
            playing={playing}
            mic={source === 'mic'}
            busy={busy}
            position={position}
            duration={duration}
            volume={volume}
            repeat={repeat}
            shuffle={shuffle}
            library={panel === 'Music library'}
            toggle={() => void togglePlay()}
            previous={() => next(-1)}
            next={() => next(1)}
            seek={(v) => {
              seekSource(v);
              discontinuity.current++;
              setPosition(v);
            }}
            changeVolume={(v) => {
              setVolume(v);
              updateVolume(v);
            }}
            toggleRepeat={() => {
              setRepeat(!repeat);
              setRepeating(!repeat);
            }}
            toggleShuffle={() => setShuffle(!shuffle)}
            openLibrary={() => togglePanel('Music library')}
          />
        </div>
      </div>
    </div>
  );
}
