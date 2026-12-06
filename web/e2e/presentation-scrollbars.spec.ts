import { expect, test, type Page } from '@playwright/test';

const diagrams = {
  small: 'title Small diagram\nA -> B: Request\nB -> C: Response',
  wide: 'title Wide diagram\n' + Array.from({ length: 18 }, (_, i) => `Participant${i} -> Participant${i + 1}: Request`).join('\n'),
  tall: 'title Tall diagram\n' + Array.from({ length: 60 }, (_, i) => `A -> B: Step ${i + 1}`).join('\n'),
};

const preview = (page: Page) => page.getByTestId('preview-iframe');
const viewport = (page: Page) => page.getByTestId('preview-viewport');

async function geometry(page: Page) {
  return preview(page).evaluate((el) => {
    const iframe = el as HTMLIFrameElement;
    const doc = iframe.contentDocument!;
    const canvas = doc.querySelector('.bg-skin-canvas');
    if (!canvas) return null;
    const diagram = canvas.getBoundingClientRect();
    const frame = iframe.getBoundingClientRect();
    const wrapper = iframe.closest<HTMLElement>('[data-testid="preview-viewport"]')!.getBoundingClientRect();
    const root = doc.documentElement;
    return {
      // No scrollbar gutter inside the iframe, including classic scrollbars.
      noGutters: root.clientWidth === iframe.clientWidth && root.clientHeight === iframe.clientHeight,
      // The diagram fits INSIDE the iframe before scaling; overflow suppression
      // must not hide a clipped edge or preserve an editor scroll offset.
      diagramFits: diagram.left >= 0 && diagram.top >= 0 &&
        diagram.right <= iframe.clientWidth + 1 && diagram.bottom <= iframe.clientHeight + 1,
      // The scaled iframe itself fits the presentation viewport on both axes.
      frameFits: frame.left >= wrapper.left - 1 && frame.top >= wrapper.top - 1 &&
        frame.right <= wrapper.right + 1 && frame.bottom <= wrapper.bottom + 1,
      scrollX: root.scrollLeft,
      scrollY: root.scrollTop,
      editorOverflows: root.scrollWidth > root.clientWidth || root.scrollHeight > root.clientHeight,
      outerScrollX: iframe.closest<HTMLElement>('[data-testid="preview-viewport"]')!.scrollLeft,
      outerScrollY: iframe.closest<HTMLElement>('[data-testid="preview-viewport"]')!.scrollTop,
      outerOverflow: getComputedStyle(iframe.closest<HTMLElement>('[data-testid="preview-viewport"]')!).overflow,
    };
  });
}

for (const [size, code] of Object.entries(diagrams)) {
  for (const appearance of ['light', 'dark']) {
    test(`${appearance} presentation fits ${size} diagrams without scrollbars`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.addInitScript(() => {
        localStorage.setItem('lastSeenVersion', '"9999.0.0"');
        localStorage.setItem('pledgeModalSeen', 'true');
        localStorage.setItem('loginAndsaveMessageSeen', 'true');
        localStorage.setItem('previewHandToolEnabled', 'false');
      });
      await page.goto(`/?code=${encodeURIComponent(code)}`);
      await expect(page.frameLocator('[data-testid="preview-iframe"]').locator('.participant').first()).toBeVisible();
      if (appearance === 'dark') await page.getByTestId('header-appearance').click();

      // Preserve the actual frame across the editor/presentation transition.
      const frame = await preview(page).elementHandle();
      if (size === 'tall') {
        await viewport(page).hover();
        await page.mouse.wheel(0, 400);
        await expect.poll(async () => (await geometry(page))?.outerScrollY).toBeGreaterThan(0);
      }
      await page.getByTestId('header-present').click();
      await expect.poll(() => geometry(page)).toMatchObject({ noGutters: true, diagramFits: true, frameFits: true, outerOverflow: 'hidden', outerScrollX: 0, outerScrollY: 0 });
      expect(await frame!.evaluate(el => el === document.querySelector('[data-testid="preview-iframe"]'))).toBe(true);

      await viewport(page).hover();
      await page.mouse.wheel(300, 300);
      await expect.poll(() => geometry(page)).toMatchObject({ scrollX: 0, scrollY: 0, outerScrollX: 0, outerScrollY: 0, diagramFits: true });

      await page.setViewportSize({ width: 1280, height: 720 });
      await expect.poll(() => geometry(page)).toMatchObject({ noGutters: true, diagramFits: true, frameFits: true });
      await page.getByTestId('preview-fullscreen').click();
      await expect(page.getByTestId('header-present')).toBeVisible();
      await expect(preview(page)).toHaveAttribute('scrolling', 'no');
      if (size === 'tall') {
        await expect.poll(() => geometry(page)).toMatchObject({ outerOverflow: 'auto' });
        await expect.poll(() => geometry(page)).toMatchObject({ noGutters: true, scrollX: 0, scrollY: 0 });
        await viewport(page).hover();
        await page.mouse.wheel(0, 400);
        await expect.poll(async () => (await geometry(page))?.outerScrollY).toBeGreaterThan(0);
      }
    });
  }
}
