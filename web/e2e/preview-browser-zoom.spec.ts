import { expect, test } from '@playwright/test';

for (const modifier of ['Control', 'Meta']) {
  test(`${modifier}+wheel keeps browser behavior without reaching diagram navigation`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.addInitScript(() => {
      localStorage.setItem('lastSeenVersion', '"9999.0.0"');
      localStorage.setItem('pledgeModalSeen', 'true');
      localStorage.setItem('loginAndsaveMessageSeen', 'true');
      // Observe before the bootstrap stops propagation. Keep the browser default
      // result after dispatch, since headless Chromium does not expose its zoom UI.
      const samples: { modified: boolean; trusted: boolean; prevented: boolean | null }[] = [];
      Object.assign(window, { wheelSamples: samples });
      window.addEventListener('wheel', (event) => {
        const sample = { modified: event.ctrlKey || event.metaKey, trusted: event.isTrusted, prevented: null as boolean | null };
        samples.push(sample);
        setTimeout(() => { sample.prevented = event.defaultPrevented; }, 0);
      }, { capture: true, passive: true });
    });
    await page.goto('/');
    const iframe = page.locator('iframe[title="ZenUML preview"]');
    const participant = page.frameLocator('iframe[title="ZenUML preview"]').locator('.participant').first();
    await expect(participant).toBeVisible({ timeout: 20_000 });
    // A downstream handler models canvas navigation: if it receives a gesture,
    // it would change diagram zoom and cancel the browser default.
    await iframe.evaluate((element) => {
      const frame = (element as HTMLIFrameElement).contentWindow!;
      const doc = (element as HTMLIFrameElement).contentDocument!;
      Object.assign(frame, { canvasWheelCount: 0 });
      doc.addEventListener('wheel', (event) => {
        (frame as Window & { canvasWheelCount: number }).canvasWheelCount++;
        event.preventDefault();
      }, { capture: true, passive: false });
    });
    const state = () => iframe.evaluate((element) => {
      const frame = (element as HTMLIFrameElement).contentWindow as Window & {
        canvasWheelCount: number;
        wheelSamples: { modified: boolean; trusted: boolean; prevented: boolean | null }[];
      };
      return { canvasWheelCount: frame.canvasWheelCount, samples: frame.wheelSamples };
    });
    const label = page.getByTestId('renderer-zoom-label');
    await expect(label).toHaveText('100%');
    await page.getByTestId('renderer-hand-tool').click();

    // Exercise the host-owned viewport path too: modified wheels must bypass
    // camera zoom and remain cancelable by the browser's native zoom behavior.
    const viewport = page.getByTestId('preview-viewport');
    const bounds = (await viewport.boundingBox())!;
    // Pan right to expose real host canvas beside the iframe.
    await page.mouse.move(bounds.x + 40, bounds.y + bounds.height - 40);
    await page.mouse.down();
    await page.mouse.move(bounds.x + 200, bounds.y + bounds.height - 40, { steps: 4 });
    await page.mouse.up();
    await page.mouse.move(bounds.x + 4, bounds.y + 4);
    const hostSamples = () => page.evaluate(() => (window as Window & {
      wheelSamples: { modified: boolean; trusted: boolean; prevented: boolean | null }[];
    }).wheelSamples);
    await page.keyboard.down(modifier);
    try {
      for (const delta of [-120, 120]) {
        const previousCount = (await hostSamples()).length;
        await page.mouse.wheel(0, delta);
        await expect.poll(async () => (await hostSamples()).length).toBe(previousCount + 1);
      }
    } finally {
      await page.keyboard.up(modifier);
    }
    await expect.poll(async () => (await hostSamples()).map(sample => sample.prevented)).toEqual([false, false]);
    expect((await hostSamples()).every(sample => sample.modified && sample.trusted)).toBe(true);
    await expect(label).toHaveText('100%');

    await participant.hover();
    await page.keyboard.down(modifier);
    try {
      for (const delta of [-120, 120]) {
        const previousCount = (await state()).samples.length;
        await page.mouse.wheel(0, delta);
        await expect.poll(async () => (await state()).samples.length).toBe(previousCount + 1);
      }
    } finally {
      await page.keyboard.up(modifier);
    }
    await expect.poll(async () => (await state()).samples.map(sample => sample.prevented)).toEqual([false, false]);
    expect((await state()).samples.every(sample => sample.modified && sample.trusted)).toBe(true);
    expect((await state()).canvasWheelCount).toBe(0);
    await expect(label).toHaveText('100%');

    await page.mouse.wheel(0, -120);
    await expect.poll(async () => (await state()).canvasWheelCount).toBe(1);
    await expect.poll(async () => (await state()).samples.at(-1)?.prevented).toBe(true);
    await expect(label).not.toHaveText('100%');
    await label.click();
    await expect(label).toHaveText('100%');
    await page.getByTestId('renderer-zoom-in').click();
    await expect(label).toHaveText('110%');
    await label.click();
    await expect(label).toHaveText('100%');
  });
}
