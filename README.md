# Color Fingerprint 3.0 — The Musical Multiverse

[Production website](https://color-fingerprint.fun) · [Musical Multiverse feature branch](https://github.com/MMM1122/color_fingerprint/tree/feature/musical-multiverse)

## Listen in five worlds

Enter the Musical World, finish sound setup, and open **Scene** during playback. Switching worlds keeps the song, position, volume and personal palette. Choose **Auto — World Effects** to hear the same passage through each world's own artwork.

- **Enchanted Forest · 幻音之森** follows a spotted fawn and butterflies through a moonlit clearing.
- **Ocean of Sound · 深海幻音** places luminous jellyfish by pitch and stereo position. Fish school in the middle distance and sustained bass stirs a current.
- **Cosmic Symphony · 宇宙交响** turns chords into groups of stars and connects successive notes until a phrase ends. A ringed planet and moons orbit independently.
- **Echoes of Ink · 山水有声** deposits mapped pigment and tapered strokes on a misty landscape with bamboo and cranes. Choose light paper or ink-night paper.
- **Garden of Memories · 记忆花园** grows layered flowers, flowering vines, radial blooms and soft blossoms from musical seeds. Memory Garden keeps mature flowers. Living Garden slowly renews them.

**Music library → Collection** offers picks for the active world. The ink collection includes Shane Ivers's “All The Tea In China”. Each recording carries its credit in the player. [Recording credits](ATTRIBUTION.md)

**Capture My World** in Scene downloads a PNG of the artwork, with an optional title, an optional strip of world, track, date and personal palette, and an optional cinnabar seal in Echoes of Ink. **Save to My Gallery** keeps up to 24 pieces in this browser only (IndexedDB), where they can be renamed, downloaded or deleted. Ink, Cosmos and Memory Garden hold the finished piece at the end of a track when repeat is off. Ink and Garden also offer **Clear artwork** and **Replay from blank**. New songs start a fresh composition unless you enable **Keep plants across songs** in Garden. The toolbar fades while listening and returns with pointer movement, touch or keyboard focus.

Structured MIDI supplies independent notes, durations, velocities and pan. Seeking reconstructs a bounded recent score in the active world. Recordings and the microphone supply estimated onsets and a dominant pitch. Seeking clears the recording's observation history. These artistic interpretations use the same personal color map as the forest. Validation, frame rates, screenshots and known limitations: [docs/MULTIVERSE.md](docs/MULTIVERSE.md).

## Why I made this

Like most people, I feel color when I listen to music: a low piano note seems dark and heavy, a high
flute note light and bright. Only a few people have true sound–color synesthesia, but research shows
almost everyone links sounds and colors in similar ways. Higher notes tend to get lighter colors,
whether you're a synesthete or not.

I wanted to see those colors. Color Fingerprint plays you a few short sounds, asks which color each one
brings to mind, and then plays music back to you in your own colors.

## About the project

A site that measures your sound-to-color associations, then visualizes music through your personal
mapping. Built from the Color Fingerprint AI Build Spec (Oct 29, 2026). Sounds, microphone and camera
never leave the device. Accounts are optional: with one, your answers sync across devices through
Supabase. **To put it live, follow [DEPLOY.md](DEPLOY.md).**

**What's in it**

- **Enter the Musical World** opens the sound and light safety setup, then the enchanted forest. Visitors can listen immediately after setup. **Discover My Colors** starts or resumes the personal calibration.
- **Phase 1:** landing, setup and safety, a 60-trial calibration (piano, pure tone, bowed strings and a sung
  "ah" × 5 notes × 3 repeats), results story, immersive visualizer with built-in tracks and file upload,
  local save and JSON export/import.
- **Phase 2:** microphone input, camera view, the voice "ah" timbre, retest flow with a comparison to last
  time, a share card PNG (palette and title only), a calendar reminder for the retest, and iOS audio
  unlock on first tap.
- **Music library.** “氤氲之森” by CMJ opens the forest. The library also includes four recordings by Scott Buckley and a Chinese-inspired instrumental by Shane Ivers. Experimental Audio contains the three original synthesized studies. Favorites and forest settings are saved on this device. See [recording credits](ATTRIBUTION.md).
- **Forest.** Softly drifting mist, articulated butterflies and a spotted fawn share the existing Three.js scene. A smoothed energy envelope and recent accents control flight, gait and occasional leaps. Hoofprints and flowers fade within a fixed particle pool.
- **Scenes and effects.** Choose any artistic world, Plain background or Camera independently of the effect. Reduced motion selects soft glow, stills the forest and prevents jumps and bursts.
  - *Forest Bloom* (automatic in the forest) draws piano sparks, string ribbons, pure-tone rings and voice petals. Musical light uses the current color map.
  - *Fireworks* bursts into sparks at the pitch height.
  - *Water drops*: each note lands like a drop and sends out rings. Higher notes make smaller, quicker rings.
  - *Constellation*: each note becomes a star at its pitch height in your color; thin lines join the stars
    from left to right, so the melody draws its own outline. A pause starts a new constellation.
  - *Soft glow*: the slow, blurred "mind's eye" field.
- **Left/right space** (on by default; switch in the visualizer). The left and right channels are analysed
  separately, so a sound in the left speaker appears on the left of the screen and pitch still sets the
  height: the screen becomes a 2-D sound stage. Position is measured at the current note's harmonics, so in
  a mix the instruments can land in different places. Wide, spacious sound (low left–right correlation,
  e.g. reverb) spreads shapes out. Mono sources (microphone, the calibration sounds) keep the full-width
  spread, and the 60 test sounds stay centred so position never biases a color choice. The built-in tracks
  are now stereo: piano spread like a keyboard (low left, high right), strings right, pure tone left,
  voice centre. Code: `src/audio/spatial.ts`.
- **Accounts (optional):** email + password sign-in and sync across devices (Supabase Auth + Postgres
  with row-level security). Sign out clears the device's copy; delete account removes everything.
  Without the two `VITE_SUPABASE_*` settings the site runs with no account features.
- **Phase 3 (partly):** a short scripted conversational guide on the results page. **Not built:** anonymous
  data collection and "you vs. everyone", which the spec gates on ethics approval (REB/IRB) and consent
  text, and the YAMNet classifier (large dependency, not approved).

## Run it

```bash
npm install
npm run dev        # local dev server
npm test           # unit tests (Vitest): color math, scoring, patterns, mapping, audio, safety
npm run e2e        # end-to-end (Playwright): full flow, Phase 2, accounts (against a mock Supabase)
npm run test:db    # runs the real database setup in in-memory Postgres and checks the privacy rules
npm run build      # typecheck + static build in dist/ (deploy to any static host)
```

Add `?fps` to the URL to show a frame-rate readout in immersive mode.

## Where things live

```
src/config/stimuli.ts       every tunable: stimuli, repetitions, thresholds, timbre temperature, safety limits
src/audio/synth.ts          placeholder synthesis of the three timbres (pure JS, runs in Node for tests)
src/audio/loudness.ts       ITU-R BS.1770 K-weighted loudness normalization
src/audio/features.ts       Meyda + Pitchy per-frame features
src/audio/timbreMatch.ts    reference vectors, distances, softmax weights, smoothing
src/audio/pipeline.ts       stimulus rendering, references, LiveMapper (frame → color)
src/audio/engine.ts         Web Audio via Tone.js: sound gate, volume, playback, analyser
src/audio/tracks.ts         recording catalog and original experimental scores
src/audio/noteEvents.ts     per-note color mapping and transport-aligned score cursor
src/audio/midiWorker.ts     local MIDI import and experimental stereo rendering
src/visuals/worlds/         lazy factories, world lifecycle, note memory and paintings
src/visuals/forest.ts       woodland, butterfly instances, deer rig and personal highlights
src/science/retest.ts       session comparison, retest timing, .ics reminder
src/science/color.ts        culori conversions, CIELUV (D65), ΔE, OKLab means, hue math
src/science/trials.ts       randomized order, no back-to-back repeats
src/science/scoring.ts      consistency, Eagleman-style score, Spearman, patterns, fingerprint
src/mapping/personalMap.ts  anchors → color for any pitch/timbre blend; smoothing
src/mapping/defaultMap.ts   "a generic mapping" for the comparison toggle
src/visuals/safety.ts       flash limiter + independent WCAG flash counter
src/visuals/particles.ts    CPU sim for every style + luminance model (testable headlessly)
src/visuals/shapes.ts       water-drop rings
src/visuals/constellation.ts  constellation stars, lines and background dust
src/visuals/scene.ts        Three.js instanced glows, spark streaks, rings, curve dots, camera layer, one bloom pass
src/visuals/shareCard.ts    share card PNG (palette + title)
src/screens/                Landing, Setup, Calibration, ColorPicker, Results, Guide, Immersive, Share, Info
src/storage/cloud.ts        Supabase client: sign up/in/out, password reset, upload/download, delete account
src/storage/merge.ts        merge device + account fingerprints (union of sessions)
src/store/sync.ts           keeps device and account in step
src/screens/Account.tsx     sign in, create account, reset password, sign out, delete account
supabase/migrations/        database setup (table, row-level security, delete function)
src/storage/local.ts        localStorage wrapper (try/catch, in-memory fallback), schema migration, JSON export/import
```

## Decisions and departures to review

These are places where the build departs from, or fills a gap in, the spec. Each is isolated so it is easy to change.

0. **Palette colors (anchors).** The spec asks for the mean of the three answers in OKLCH. Averaging in
   OKLab turned clashing answers (blue + yellow) into a muddy gray nobody picked, and washed out similar
   ones. Now (`representativeColor` in `src/science/color.ts`): lightness and colorfulness are averaged
   directly, hue is the circular mean weighted by colorfulness, and if the hues disagree too much
   (agreement < 0.5, about 120° apart) the anchor is the answer closest to the others (the medoid). Saved
   fingerprints are rebuilt from their answers on load, so they pick this up. Consistency scores and the
   pattern rules are unchanged (still mean pairwise ΔE in CIELUV and OKLab means), so they stay comparable
   with the research. Live blending between timbres and the 150 ms smoother work in OKLCH too, so color
   changes pass through real hues instead of gray.
   The picker now shows a shade plane (lightness × colorfulness for the current hue) with the part an sRGB
   screen can't show hatched, a gamut-aware hue ring and colorfulness track, and a hex field. Colors stay
   in sRGB on purpose: the visualizer's WebGL canvas is sRGB, so a wide-gamut (P3) pick couldn't be shown
   back to the user. The setup screen asks people to turn off Night Shift / blue-light filters.

1. **Consistency score scale (verified).** Rothen et al. (2013)'s CIELUV cutoff of 135 and Eagleman et al.
   (2007)'s RGB cutoff of 1.0 both *sum* the three pairwise distances per item, then average over items.
   The spec's score is the *mean* pairwise distance, a third of that. The app keeps the spec's mean as the
   primary score and also reports the summed version next to the 135 reference. On the mean scale the
   reference point is 45. Eagleman's score also uses city-block (not Euclidean) RGB distance; the app follows that.
2. **CIELUV white point.** culori's built-in `luv` mode is adapted to D50. The app converts through
   culori's D65 XYZ instead, which matches sRGB and published reference values (unit-tested).
3. **Timbre references are per pitch.** The spec stores one reference vector per timbre. MFCCs shift
   strongly with pitch, so a single averaged vector gave near-uniform weights (low piano read as sine).
   The app keeps one reference per calibration sample and interpolates it to the live pitch.
4. **Extra timbre feature: envelope slope (dB/s).** Overlapping piano notes in real music looked "rich" and
   were labelled strings. Decay vs. sustain survives overlapping notes. With it, the piano demo track is
   labelled "closest to piano" about 62% of frames (was 33%). Instrument matching in mixes is still an
   approximation, as the spec says.
5. **Placeholder sounds.** Instrument samples are an open decision, so piano and strings are synthesized
   in code (no license issues). Swap in real samples via `SAMPLE_FILES` in `config/stimuli.ts`. The demo
   tracks are also generated in code.
6. **Picker start color.** Each trial starts at a random hue (L 0.65, C 0.10) so no hue is favored and
   nothing carries over. The user must touch the picker or choose "No color comes to mind".
7. **Consistency bands.** "Very close" is below the research reference (45 on our scale). The "fairly
   close" upper limit (90) is a design choice with a TODO in config.
8. **Analysis hop.** The AnalyserNode is read once per animation frame (about 735 samples at 44.1 kHz and
   60 fps) rather than an exact 512-sample hop. An AudioWorklet could give the exact hop if needed.
9. **Forest Bloom** uses the existing burst budgets and shared luminance and saturated-red limiters. The forest background bypasses the bloom effect. Reduced motion selects soft glow.
10. **Retest scoring.** The fingerprint's consistency and patterns describe the latest visit; the personal
    map uses every visit's answers. "Moved very little / somewhat / a lot" between visits reuses the
    consistency bands, a design choice.
11. **Camera view.** The camera is drawn dimmed (30%) behind the shapes. Real-world light in the camera
    image is not limited by the flash limiter, which only governs light the site generates.
12. **Visual style.** Calibration keeps its neutral gray surround. Landing and immersive listening use a separately styled woodland palette.

## Playback, privacy and limitations

Recordings stream from the site's own origin when selected. Playback applies the measured stereo-preserving gain before the analysis and volume paths. Microphone and uploaded audio stay on the device. Recorded music uses estimated onsets, dominant pitch and smoothed timbre weights. A polyphonic recording may contain more notes than the live estimator can distinguish.

The three Experimental Audio compositions and local MIDI files supply timed note events directly. Chord notes retain separate pitches, durations, velocities, stereo positions and mapped colors. The scheduler reads the active audio transport. Seeking, looping or switching sources rebuilds or clears active events. Dense passages share a rate budget to limit flashes.

Local MIDI supports standard format 0/1 with beat-based timing. Its four synthesized playback voices approximate instrument programs. String-family programs 40–51 use bowed strings, 52–54 use voice, 72–87 use pure tone and the remainder use piano. Percussion channels, pitch bends and sustain-pedal interpretation are currently omitted. Files are limited to 4 MB, five minutes, 15,000 notes and 1,500 seconds of combined note durations to bound worker memory and synthesis time. Uploaded files are available for the current visit.

Rendering adapts pixel ratio, butterfly count and spark density. Hidden tabs suspend visual work. Devices without WebGL can listen with the still woodland illustration. Physical mobile devices and cross-browser performance remain field checks. The simulated luminance and red-channel tests do not establish medical safety.

See the [desktop and mobile captures and validation notes](ACCEPTANCE.md#living-musical-world). For a local screenshot run, set `CAPTURE_WORLD=1` and run `npm run e2e -- tests/e2e/world.spec.ts --workers=1`. Set `PLAYWRIGHT_CHANNEL=chrome` to use installed Chrome on macOS versions without a matching Playwright Chromium build. Set `PLAYWRIGHT_NATIVE_GPU=1` for the native graphics path.

## Safety model (spec section 6)

- **Sound gate:** the engine throws if anything tries to play before the setup checkboxes are ticked.
- **Mic and camera:** requested only when picked, stopped (tracks ended) when you switch away or leave,
  including if you switch away while the permission prompt is still open. The mic never plays through
  the speakers. Nothing is recorded or uploaded.
- **Flashes (fireworks, water drops, constellation):** at most 4 bursts, 3 drops or 4 stars per second; each
  covers a small part of the screen and fades over ≥ 0.9 s. All light still passes through the limiter below,
  and the 10-clicks-per-second test runs for every style.
- **Flashes (soft glow):** particles fade in over ≥ 0.35 s (0.9 s with reduced motion) and out over ≥ 1.6 s, and spawns
  are capped at 8/s (3/s reduced). On top of that, a limiter caps how fast scene luminance can rise and stops
  any upward swing that would exceed 3 WCAG flashes in a second. A second limiter channel tracks saturated red.
  Tested with the spec's 10-clicks-per-second track, plus an adversarial 10 Hz on/off input.
- **Limitation:** the limiter works on a model of scene luminance computed from the particle state, not on
  rendered pixels. A pixel-level check (e.g. `readPixels` sampled during the e2e run) would be a good Phase 1.5 addition.
