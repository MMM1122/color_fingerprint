# Attribution

## Audio

| File / source | What it is | Source | License |
| --- | --- | --- | --- |
| Calibration sounds (piano, pure tone, bowed strings, sung "ah" × C3, A3, F4, D5, B5) | Synthesized in the browser by `src/audio/synth.ts` | Original code in this repo | Same as this project |
| Built-in tracks "Rain on the keys", "Slow bloom", "Four voices" | Generated in the browser by `src/audio/tracks.ts` | Original code in this repo | Same as this project |
| `public/tracks/yinyun-zhisen-cmj.mp3`: "氤氲之森" (Yinyun Zhi Sen) by CMJ | Recorded music track (2:43), re-encoded to 192 kbps MP3 | Supplied by the site owner | Used with permission (owner confirmed, Nov 6, 2026). Not openly licensed: do not reuse outside this site. |

The synthesized piano and strings are **placeholders**. Spec section 3 asks for openly licensed instrument
samples, and choosing them is an open decision (spec section 11). To use real samples, put the files in
`public/samples/`, list them in `SAMPLE_FILES` in `src/config/stimuli.ts`, and add one row per file here
with its source URL, author and license.

### Recorded listening library

CMJ's “氤氲之森” opens **Forest Waltz**. The source is the site owner's supplied file and the documented site-specific permission above. Separate modification and third-party redistribution rights have not been documented.

The following original MP3 downloads by **Scott Buckley** accompany the synchronized interactive artwork. Each linked track page identifies its recording and CC BY 4.0 license. Playback applies a gain adjustment. The distributed MP3 files are the unedited official downloads. Each player entry displays the artist, source and license. Attribute the work by title to Scott Buckley, credit www.scottbuckley.com.au, retain the license link and identify any changes. Adaptation is permitted under CC BY 4.0. The artist also asks that the music accompany other media, and prohibits isolated resale, streaming-platform reuploads and fingerprinting-service submissions. [License](https://creativecommons.org/licenses/by/4.0/) · [Artist's usage terms](https://www.scottbuckley.com.au/library/using-this-music/)

| Title and official recording page | Collection | Mood | File | Duration |
| --- | --- | --- | --- | --- |
| [Childhood](https://www.scottbuckley.com.au/library/childhood/) | Butterfly Dreams | Tender, nostalgic piano and strings | `public/tracks/childhood.mp3` | 2:17 |
| [Growing Up](https://www.scottbuckley.com.au/library/growing-up/) | Moonlight | Reflective, intimate solo piano | `public/tracks/growing-up.mp3` | 1:55 |
| [Wonderful](https://www.scottbuckley.com.au/library/wonderful/) | Rain and Soul | Bright, relaxed keyboard groove | `public/tracks/wonderful.mp3` | 2:13 |
| [Aurora](https://www.scottbuckley.com.au/library/aurora/) | Aurora | Expansive ambient strings and synths | `public/tracks/aurora.mp3` | 8:18 |

### Echoes of Ink

“All The Tea In China” © 2016 Shane Ivers, Silverman Sound Studios, accompanies the interactive art under CC BY 4.0. The shipped stereo MP3 is the artist's original download. The player applies a gain of 0.44575. A 44.1 kHz browser decode measured 160.17 seconds, a peak of 1.0 and a mono-mid integrated loudness of −15.98 LUFS before gain. [Artist and official recording](https://www.silvermansound.com/free-music/all-the-tea-in-china) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

## Visual artwork

The four landscape plates in `public/scenes/multiverse` were generated specifically for Color Fingerprint using OpenAI image generation. Each distributed JPEG has a smaller gallery preview. The underwater plate depicts kelp and a coral-lined seafloor. The cosmos plate depicts a lavender reflection nebula. The ink plate depicts a shanshui river landscape on rice paper. The garden plate depicts a mossy clearing at dawn. Jellyfish, fish, whale, planets, stars, pigment, cranes, bamboo and flowering plants are drawn and animated by original project code.

The clearing (`public/scenes/forest/moonlit-clearing.jpg`) and fawn (`public/sprites/deer/fawn.png`) were generated specifically for this project with the built-in OpenAI image generation tool. The application distributes compressed versions. The fawn is cut into a body and four lower legs by `scripts/fawn-rig.py` (atlas `public/sprites/deer/fawn-rig.png`); the jointed leg animation and head and ear motion are original project code. The hand-authored vector wing (`public/sprites/butterflies/wing.svg`), visual effects and controls were created for this repository. No third-party stock illustration or animation pack was used.



<details><summary>Artwork generation prompts</summary>

Use case: stylized-concept. Original panoramic 16:9 environment painting for a cinematic music-reactive enchanted woodland at blue hour. Deep emerald ancient woodland, beautifully detailed moss and ferns in the near lower corners, wildflowers, tiny mushrooms, a soft winding woodland path through a clearing at the lower middle, distant overlapping silhouettes and veils of pale jade mist. Pale silver moonlight streams from the upper right through intricate foliage. Painterly naturalist botanical detail with watercolor granulation and soft luminous atmosphere, exquisite concept art, dark midnight green and moss with muted warm gold leaf edges. Deep quieter shadowed left third for later text integration. Widescreen landscape with a strong sense of depth. No text or lettering, no frame, no animals, no human structures, no interface, no icons.

Use case: stylized-concept. One young fallow deer fawn, a delicate naturalist watercolor and gouache illustration for an enchanted moonlit forest. Full body, strict side-on profile facing RIGHT, standing, head raised gently, slender neck, soft alert ears, long delicate legs, all four hooves visible at the same level, legs slightly staggered so each can be animated separately. Realistic woodland anatomy and weight, softly modeled ochre-tawny coat with pale cream spots and feathered fur strokes. Muted cool, forest-green shadows and a moonlit rim at the back, velvety dark eye and soft charcoal nose. Contained within the frame with generous transparent padding on all sides. Single deer only, isolated on a truly transparent background. No ground, no plants, no cast shadow, no backdrop, no labels. Wide, side-profile sprite asset. Not a cartoon.

</details>

## Software

| Package | Version | License |
| --- | --- | --- |
| React, React DOM | 19.3.1 | MIT |
| Zustand | 5.0.16 | MIT |
| Tone.js | 15.1.22 | MIT |
| Meyda | 5.6.3 | MIT |
| Pitchy | 4.1.0 | MIT |
| culori | 4.0.2 | MIT |
| @tonejs/midi | 2.0.28 | MIT |
| Three.js (including `examples/jsm` post-processing passes) | 0.186.1 | MIT |

Dev and test tools: Vite, TypeScript, Vitest, Playwright (all MIT or Apache-2.0).

## Research cited in the product

- Eagleman, D. M., Kagan, A. D., Nelson, S. S., Sagaram, D., & Sarma, A. K. (2007). A standardized test battery for the study of synesthesia. *Journal of Neuroscience Methods*, 159(1), 139–145.
- Rothen, N., Seth, A. K., Witzel, C., & Ward, J. (2013). Diagnosing synaesthesia with online colour pickers: maximising sensitivity and specificity. *Journal of Neuroscience Methods*, 215(1), 156–160.
- Ward, J., Huckstep, B., & Tsakanikos, E. (2006). Sound-colour synaesthesia: to what extent does it use cross-modal mechanisms common to us all? *Cortex*, 42(2), 264–280.

## Borrowed components

SynesthesiaColorPicker was considered (spec section 3) but not used; the OKLCH picker in
`src/screens/ColorPicker.tsx` is original. Credit it here if it is adopted later.
