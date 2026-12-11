import { expect, test, type Page } from '@playwright/test';
import midiPackage from '@tonejs/midi';
const { Midi } = midiPackage;
import { mkdir, readFile } from 'node:fs/promises';

const views = ['forest', 'ocean', 'cosmos', 'ink', 'garden'] as const;
const capture = process.env.CAPTURE_MULTIVERSE === '1';
const directory = 'docs/screenshots/multiverse';
function scoreFile() {
  const midi = new Midi();
  [0, 42, 74, 53].forEach((program, voice) => {
    const track = midi.addTrack();
    track.channel = voice;
    track.instrument.number = program;
    for (let i = 0; i < 40; i++) {
      if (i < 12 && voice > 0 && i % 4 !== 0) continue;
      track.addNote({
        midi: 46 + voice * 8 + [0, 4, 7, 9, 5, 2][i % 6],
        time: 1 + i * 0.85,
        duration: 0.65 + voice * 0.32,
        velocity: i < 12 ? 0.29 : 0.72 + (i % 4) * 0.065,
      });
    }
  });
  return { name: 'Four-voice study.mid', mimeType: 'audio/midi', buffer: Buffer.from(midi.toArray()) };
}
async function enter(page: Page) {
  await page.goto('/?fps');
  await page.getByRole('button', { name: 'Enter the Musical World' }).click();
  await page.getByLabel(/wearing headphones/).check();
  await page.getByLabel(/moving light and color/).check();
  await page.getByRole('button', { name: 'Play test tone', exact: true }).click();
  await page.getByRole('button', { name: 'Hear music in default colors' }).click();
  await page.getByRole('button', { name: 'Start the visualizer' }).click();
  await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeEnabled();
}
async function wake(page: Page) {
  await page.mouse.move(60, 100);
  await page.mouse.move(70, 105);
}
async function panel(page: Page, name: string) {
  await wake(page);
  await page.getByRole('button', { name, exact: true }).click();
}
async function switchTo(page: Page, id: string) {
  await panel(page, 'Scene');
  await page.getByRole('combobox', { name: 'Environment', exact: true }).selectOption(id);
  await page.getByRole('button', { name: 'Close panel' }).click();
  await expect(page.locator('canvas[aria-label="Music visualization"]')).toHaveAttribute('data-world', id);
}
async function settled(page: Page) {
  await expect(page.locator('.world canvas')).toHaveAttribute('data-transition', 'false', { timeout: 18000 });
}

test('repeated world changes preserve the recording, audio graph, animation loop, volume and pause state', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    const counts = {
      sources: 0,
      contexts: new Set<WebGL2RenderingContext>(),
      callbacks: new Set<number>(),
      peak: 0,
    };
    Object.assign(window, { worldCounts: counts });
    const audio = AudioContext.prototype.createMediaElementSource;
    AudioContext.prototype.createMediaElementSource = function (el) {
      counts.sources++;
      return audio.call(this, el);
    };
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (t: string, ...args: unknown[]) {
      const ctx = Reflect.apply(get, this, [t, ...args]);
      if (t === 'webgl2' && ctx) counts.contexts.add(ctx);
      return ctx;
    } as typeof get;
    const raf = window.requestAnimationFrame.bind(window),
      cancel = window.cancelAnimationFrame.bind(window);
    window.requestAnimationFrame = (fn) => {
      const id = raf((t) => {
        counts.callbacks.delete(id);
        fn(t);
      });
      counts.callbacks.add(id);
      counts.peak = Math.max(counts.peak, counts.callbacks.size);
      return id;
    };
    window.cancelAnimationFrame = (id) => {
      counts.callbacks.delete(id);
      cancel(id);
    };
  });
  await enter(page);
  await settled(page);
  const metrics = () =>
    page.evaluate(() => {
      const c = (window as any).worldCounts;
      return [c.sources, c.contexts.size, c.callbacks.size];
    });
  const seek = page.getByRole('slider', { name: 'Playback position' }),
    volume = page.getByRole('slider', { name: 'Volume' });
  await volume.fill('0.37');
  const baseline = await metrics();
  for (const id of [...views.slice(1), ...views]) {
    const before = Number(await seek.inputValue());
    await switchTo(page, id);
    await settled(page);
    expect(Number(await seek.inputValue())).toBeGreaterThan(before);
    expect(await volume.inputValue()).toBe('0.37');
    await expect(page.locator('.track-identity')).toContainText('CMJ');
    expect(await metrics()).toEqual(baseline);
  }
  expect(baseline.slice(0, 2)).toEqual([1, 1]);
  await panel(page, 'Pause');
  const position = Number(await seek.inputValue());
  await switchTo(page, 'ink');
  await settled(page);
  expect(Number(await seek.inputValue())).toBeCloseTo(position, 1);
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toHaveCount(1);
  expect(errors).toEqual([]);
});

for (const size of ['desktop', 'mobile']) {
  test('artwork, responsive playback and exports on ' + size, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (msg) => {
      if (/shader error|GL_INVALID|WebGL: INVALID|VALIDATE_STATUS false/i.test(msg.text()))
        errors.push(msg.text());
    });
    await page.setViewportSize(
      size === 'desktop' ? { width: 1280, height: 760 } : { width: 390, height: 844 },
    );
    await enter(page);
    await page.locator('input[type=file]').setInputFiles(scoreFile());
    await expect(page.locator('.track-identity')).toContainText('Four-voice study.mid');
    const canvas = page.locator('.world canvas'),
      seek = page.getByRole('slider', { name: 'Playback position' });
    const shot = async (label: string) => {
      if (capture) {
        await wake(page);
        await page.screenshot({
          path: directory + '/' + size + '-' + label + '.jpg',
          type: 'jpeg',
          quality: 78,
        });
      }
    };
    if (capture) await mkdir(directory, { recursive: true });
    for (const id of views) {
      await panel(page, 'Pause');
      await seek.fill('0');
      await switchTo(page, id);
      if (id === 'ocean' && capture) {
        await expect(canvas).toHaveAttribute('data-transition', 'true');
        await shot('dissolve');
      }
      await settled(page);
      await shot(id + '-quiet');
      await seek.fill('4');
      await panel(page, 'Play');
      await page.waitForTimeout(850);
      if (id !== 'forest')
        await expect.poll(async () => Number(await canvas.getAttribute('data-marks'))).toBeGreaterThan(0);
      await shot(id + '-soft');
      await seek.fill('21');
      await page.waitForTimeout(1700);
      await shot(id + '-energetic');
      if (capture) {
        const samples: number[] = [];
        for (let i = 0; i < 3; i++) {
          await page.waitForTimeout(1250);
          samples.push(Number((await page.locator('.world .status').textContent())?.match(/(\d+) fps/)?.[1]));
        }
        console.log('MULTIVERSE FPS ' + size + ' ' + id + ' ' + samples.join(', '));
      }
      await panel(page, 'Settings');
      await page.getByRole('button', { name: /Reduce motion/ }).click();
      await page.getByRole('button', { name: 'Close panel' }).click();
      await page.waitForTimeout(600);
      await shot(id + '-reduced');
      await panel(page, 'Settings');
      await page.getByRole('button', { name: /Reduce motion/ }).click();
      await page.getByRole('button', { name: 'Close panel' }).click();
      if (id === 'ink' || id === 'garden') {
        await seek.fill(String(Math.floor(Number(await seek.getAttribute('max'))) - 1));
        await expect(page.getByText('Your finished artwork is ready.')).toBeAttached({ timeout: 12000 });
        await panel(page, 'Scene');
        const downloaded = page.waitForEvent('download');
        await page.getByRole('button', { name: 'Download PNG' }).click();
        const file = await downloaded;
        expect(file.suggestedFilename()).toBe('color-fingerprint-' + id + '.png');
        const bytes = await readFile((await file.path())!);
        expect(bytes.subarray(1, 4).toString()).toBe('PNG');
        if (capture && size === 'desktop') await file.saveAs(directory + '/final-' + id + '.png');
        if (id === 'ink') {
          // Title, details and seal are optional; the gallery keeps the piece on this device only.
          await page.getByRole('textbox', { name: 'Title' }).fill('River at dusk');
          await page.getByRole('checkbox', { name: /Show world, track/ }).check();
          await expect(page.getByRole('checkbox', { name: 'Red seal mark' })).toBeChecked();
          const titled = page.waitForEvent('download');
          await page.getByRole('button', { name: 'Download PNG' }).click();
          expect((await titled).suggestedFilename()).toBe('River-at-dusk.png');
          if (capture && size === 'desktop') await (await titled).saveAs(directory + '/final-ink-titled.png');
          await page.getByRole('button', { name: 'Save to My Gallery' }).click();
          await expect(page.locator('.world .status')).toContainText('Saved to My World Gallery', { timeout: 20000 });
          await page.getByText('My World Gallery', { exact: true }).click();
          await expect(page.locator('.art-gallery li')).toHaveCount(1);
          await expect(page.getByRole('textbox', { name: 'Artwork name' })).toHaveValue('River at dusk');
          await page.locator('.art-gallery').getByRole('button', { name: 'Delete' }).click();
          await expect(page.locator('.art-gallery li')).toHaveCount(0);
          await page.getByRole('checkbox', { name: /Show world, track/ }).uncheck();
          await page.getByRole('textbox', { name: 'Title' }).fill('');
        }
        await page.getByRole('button', { name: 'Clear artwork' }).click();
        await expect(canvas).toHaveAttribute('data-marks', '0');
        await page.getByRole('button', { name: 'Replay from blank' }).click();
        await page.getByRole('button', { name: 'Close panel' }).click();
        await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeEnabled();
      }
    }
    await panel(page, 'Scene');
    await shot('gallery');
    expect(await page.locator('.world-card').count()).toBe(5);
    expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true);
    expect(errors).toEqual([]);
  });
}
