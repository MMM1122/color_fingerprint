# Musical Multiverse: validation, limitations and remaining work

This note covers the 3.0 branch `feature/musical-multiverse`. It records what was measured, what is
known to be simplified and what is still open. Nothing here has been merged to `main` or promoted
to the production domain.

## What the latest round added

- **Fawn gait (forest).** The fawn used to be one painted image sheared in a vertex shader, so a
  moving leg stretched the neighbouring legs and the background into smeared "ghost legs".
  `scripts/fawn-rig.py` now cuts the painting into a body and four lower legs (cut at the hind hocks
  and the front elbows), packed into `public/sprites/deer/fawn-rig.png` with the layout in
  `src/visuals/fawnRig.json`. Each leg is its own quad that rotates about its joint in a lateral
  walking sequence and folds only its own pixels. At rest the rig reproduces the painting exactly.
- **Fish schooling (ocean).** Flocking now uses a uniform spatial hash (own and eight surrounding
  cells, at most seven neighbours per fish) for alignment, cohesion and separation, with soft
  boundary steering. Each fish has its own temperament, so accents and stereo position move only
  part of the school. Fish keep their bellies down when they turn.
- **Capture My World.** Optional title, an optional strip with world, track, artist, date and the
  personal palette, and an optional cinnabar seal for Echoes of Ink. The seal carving is an abstract
  wave and ripples, never lettering. Exports render from the WebGL canvas on demand; the renderer
  does not keep `preserveDrawingBuffer`. Camera frames are refused.
- **My World Gallery.** "Save to My Gallery" keeps a captured PNG, its name, world, track and
  palette in this browser's IndexedDB. Pieces can be renamed, downloaded or deleted. The store holds
  at most 24 pieces and drops the oldest. Nothing is uploaded.
- **Player controls.** Controls fade only while music plays. They stay visible while paused or
  loading, and reappear when a new track loads.

## Automated checks

Run on this branch, 11 December 2026:

| Check | Result |
| --- | --- |
| `npm test` | 86 of 86 passed (new: fawn rig, spatial-grid schooling, gallery bounds, palette summary) |
| `npm run build` | passed |
| `npm run e2e` | 16 of 16 passed, including world switching, playback continuity, capture, gallery save and delete, reduced motion and WebGL fallback |

No account, research or database code changed, so `npm run test:db` was not rerun.

## Frame rate

Measured by the multiverse browser test (`CAPTURE_MULTIVERSE=1`) in headless Chromium 1.63 with
**software WebGL (SwiftShader)** on a 4-core 2.1 GHz Xeon cloud container, automatic quality, three
readings 1.25 s apart while a four-voice MIDI study played. These are a lower bound: a laptop GPU
should do better, and real devices still need a field check with `?fps`.

| World | Desktop 1280 × 760 | Mobile 390 × 844 |
| --- | --- | --- |
| Enchanted Forest | 43, 39, 41 | 58, 42, 38 |
| Ocean of Sound | 57, 57, 37 | 58, 59, 59 |
| Cosmic Symphony | 57, 59, 58 | 59, 60, 58 |
| Echoes of Ink | 33, 30, 30 | 58, 53, 55 |
| Garden of Memories | 47, 45, 43 | 59, 58, 58 |

## Screenshots

`docs/screenshots/multiverse/` holds desktop and mobile captures of every world before playback
(`-quiet`), during soft and energetic passages, in reduced motion, the world gallery, the
forest-to-ocean dissolve, and finished artworks (`final-ink.png`, `final-ink-titled.png`,
`final-garden.png`). Regenerate with `CAPTURE_MULTIVERSE=1 npx playwright test tests/e2e/multiverse.spec.ts`.

## Known limitations

- The four new worlds paint their creatures and effects with Canvas 2D onto one texture inside the
  shared Three.js scene, over a generated backdrop plate per world. Only the fish school is an
  instanced mesh. This keeps one renderer and one loop, but it is not shader-based deformation.
- Ink diffusion is a procedural approximation (layered irregular pigment fronts that widen as they
  dry) over at most 78 marks. It is not a fluid simulation or an accumulating render texture.
- Recordings and the microphone provide one estimated dominant pitch per detected onset. Only
  structured MIDI or the built-in studies give separate chord notes.
- Exports use the canvas's current backing resolution, which adaptive quality may lower on slow
  devices.
- Frame rates above come from software rendering; physical phones, Safari and Firefox are untested.
- Artistic mappings (pitch to height, timbre to creature or flower form) are creative choices, not
  validated perceptual findings. The automated flash tests do not establish medical safety.

## Optional or incomplete items

- **Recommended music collections.** Only one new recording was added: Shane Ivers's "All The Tea In
  China" (CC BY 4.0) for Echoes of Ink. Ocean, Cosmos and Garden currently recommend existing
  library tracks. Guqin, xiao, dizi, pipa, neo-soul, jazz and space-ambient picks still need
  recordings whose rights the owner has verified. None were downloaded or invented.
- No GPU fallback beyond the existing still-illustration mode for devices without WebGL.
- No compressed (KTX2/Basis) textures; the plates are JPEG.

## Local testing and preview deployment

```sh
npm ci
npm test
npm run build
npx playwright install chromium
npm run e2e
```

Preview: push the branch and use the Vercel preview for `feature/musical-multiverse` in the
`color-fingerprint` project (see [DEPLOY.md](../DEPLOY.md)). Promoting to `color-fingerprint.fun`
requires the owner's approval.
