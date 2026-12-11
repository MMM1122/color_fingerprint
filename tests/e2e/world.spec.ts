import { expect, test, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';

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
for (const viewport of [
  { width: 1366, height: 800 },
  { width: 390, height: 844 },
]) {
  test('forest playback and layout at ' + viewport.width, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', msg=>{if(/shader error|VALIDATE_STATUS false/i.test(msg.text())) errors.push(msg.text());});
    await page.addInitScript(()=>{
      const counter = {created:0,deleted:0};
      Object.assign(window,{forestTextures:counter});
      const proto=WebGL2RenderingContext.prototype;
      const create=proto.createTexture,del=proto.deleteTexture;
      proto.createTexture=function(){counter.created++;return create.call(this);};
      proto.deleteTexture=function(tex){counter.deleted++;return del.call(this,tex);};
    });
    await page.setViewportSize(viewport);
    const size = viewport.width > 600 ? 'desktop' : 'mobile';
    const capture = process.env.CAPTURE_WORLD === '1';
    if (capture) {
      await mkdir('docs/screenshots', { recursive: true });
      await page.goto('/');
      await page.locator('.woodland').waitFor();
      await page.screenshot({ path: 'docs/screenshots/' + size + '-landing.jpg', type: 'jpeg', quality: 86 });
    }
    await enter(page);
    const seek = page.getByRole('slider', { name: 'Playback position' });
    await expect.poll(async () => Number(await seek.inputValue()), { timeout: 20000 }).toBeGreaterThan(1);
    await page.mouse.move(90, 110);
    await page.getByRole('button', { name: 'Pause', exact: true }).click();
    await seek.fill('31');
    await page.waitForTimeout(350);
    expect(Number(await seek.inputValue())).toBeCloseTo(31, 0);
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    await expect.poll(async () => Number(await seek.inputValue()), { timeout: 20000 }).toBeGreaterThan(31.4);
    await page.mouse.move(100, 115);
    if (capture) {
      const samples:number[]=[];
      for(let i=0;i<6;i++) {
        await page.waitForTimeout(1250);
        const value=(await page.locator('.world .status').innerText()).match(/(\d+) fps/);
        if(value) samples.push(Number(value[1]));
      }
      console.log(size+' FPS after playback warmup: '+samples.join(', '));
      await page.mouse.move(120,128);
      await page.screenshot({ path: 'docs/screenshots/' + size + '-forest.jpg', type: 'jpeg', quality: 87 });
    }
    const box = await page.locator('.world .controls').boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width + 1);
    await page.getByRole('button', { name: 'Music library' }).click();
    await page.getByRole('button', { name: 'Favorite Childhood', exact: true }).click();
    await page.getByLabel('Collection').selectOption('Favorites');
    await page.getByRole('button', { name: /^Childhood/ }).click();
    await expect(page.locator('.track-identity')).toContainText('Scott Buckley');
    await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeEnabled();
    await page.getByRole('button', { name: 'Close panel' }).click();
    await page.getByRole('button', { name: 'Scene', exact: true }).click();
    await page.getByLabel('Environment').selectOption('associator');
    await page.getByLabel('Visual effect').selectOption('constellation');
    await expect(page.locator('.world')).toHaveAttribute('data-environment', 'associator');
    await page.getByRole('button', { name: 'Exit', exact: true }).click();
    const textures=await page.evaluate(()=>(window as unknown as {forestTextures:{created:number;deleted:number}}).forestTextures);
    expect(textures.created).toBeGreaterThan(2);
    expect(textures.deleted).toBeGreaterThanOrEqual(3); // forest, fawn and shared wing atlas
    expect(errors).toEqual([]);
  });
}
test('WebGL fallback preserves local listening and transport', async ({ page }) => {
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type: string, ...args: unknown[]) {
      if (type.startsWith('webgl')) return null;
      return Reflect.apply(get, this, [type, ...args]);
    } as typeof get;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await enter(page);
  await expect(page.getByText(/Still artwork/)).toBeVisible();
  await page.getByRole('button', { name: 'Next track' }).click();
  await expect(page.locator('.track-identity')).toContainText('Childhood');
  await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeEnabled();
});

test('local MIDI playback follows a chord, pause, seek and repeat', async ({ page }) => {
  await enter(page);
  // Type 0, 96 PPQ, a C major chord held for four beats, followed by a higher note.
  const events = [
    0, 0xc0, 0, 0, 0x90, 60, 88, 0, 0x90, 64, 64, 0, 0x90, 67, 60, 0x83, 0, 0x80, 60, 0, 0, 0x80, 64, 0, 0,
    0x80, 67, 0, 0, 0x90, 72, 96, 0x83, 0, 0x80, 72, 0, 0, 0xff, 0x2f, 0,
  ];
  const midi = Buffer.from([
    77,
    84,
    104,
    100,
    0,
    0,
    0,
    6,
    0,
    0,
    0,
    1,
    0,
    96,
    77,
    84,
    114,
    107,
    0,
    0,
    0,
    events.length,
    ...events,
  ]);
  await page
    .locator('input[type="file"]')
    .setInputFiles({ name: 'Chord.mid', mimeType: 'audio/midi', buffer: midi });
  await expect(page.locator('.track-identity')).toContainText('four-voice approximation');
  await page.getByRole('button', { name: 'Repeat track' }).click();
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  const seek = page.getByRole('slider', { name: 'Playback position' });
  await seek.fill('2.3');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.locator('.world .status')).toContainText('C5');
  await expect.poll(async () => Number(await seek.inputValue()), { timeout: 10000 }).toBeLessThan(2);
});
