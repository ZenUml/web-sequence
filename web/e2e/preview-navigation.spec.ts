import { expect, test, type Locator, type Page } from '@playwright/test';
import { clearEditor } from './helpers/editor';

const frame = (page: Page) => page.locator('iframe[title="ZenUML preview"]');
const preview = (page: Page) => page.getByTestId('preview-viewport');
const participant = (page: Page) => page.frameLocator('iframe[title="ZenUML preview"]').locator('.participant').first();
const participantName = (page: Page) => page.frameLocator('iframe[title="ZenUML preview"]').locator('.participant-name').first();

async function openEditor(page: Page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => {
    localStorage.setItem('lastSeenVersion', '"9999.0.0"');
    localStorage.setItem('pledgeModalSeen', 'true');
    localStorage.setItem('loginAndsaveMessageSeen', 'true');
  });
  await page.goto('/');
  await expect(participant(page)).toBeVisible({ timeout: 20_000 });
  await expect(preview(page)).toBeVisible();
}

async function box(locator: Locator) {
  const result = await locator.boundingBox();
  expect(result, 'expected the diagram target to have a screen position').not.toBeNull();
  return result!;
}

async function transform(page: Page) {
  return frame(page).evaluate((element) => (element as HTMLIFrameElement).style.transform);
}

function readScale(value: string) {
  const match = value.match(/scale\(([-\d.]+)\)/);
  expect(match, `expected an inline preview scale in ${value}`).not.toBeNull();
  return Number(match![1]);
}

test.beforeEach(async ({ page }) => {
  await openEditor(page);
  const handTool = page.getByTestId('renderer-hand-tool');
  await expect(handTool).toHaveAttribute('aria-pressed', 'false');
  await handTool.click();
  await expect(handTool).toHaveAttribute('aria-pressed', 'true');
});

test('left-button drag pans the rendered diagram by the pointer delta', async ({ page }) => {
  const editor = page.getByTestId('dsl-editor').locator('.cm-content');
  const source = await editor.innerText();
  const item = participant(page);
  const before = await box(item);
  const start = { x: before.x + before.width / 2, y: before.y + before.height / 2 };
  const delta = { x: 84, y: 53 };
  const viewportCursor = () => preview(page).evaluate((element) => getComputedStyle(element).cursor);

  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await expect.poll(viewportCursor).toBe('grab');
  await page.mouse.move(start.x + delta.x, start.y + delta.y, { steps: 6 });
  await expect.poll(viewportCursor).toBe('grabbing');
  await page.mouse.up();
  await expect.poll(viewportCursor).not.toBe('grabbing');

  await expect.poll(async () => {
    const after = await box(item);
    return { x: after.x - before.x, y: after.y - before.y };
  }).toEqual(delta);
  expect(await transform(page)).toMatch(/translate\(84px, 53px\) scale\(1\)/);
  await expect.poll(() => editor.innerText()).toBe(source);
  await expect(page.frameLocator('iframe[title="ZenUML preview"]').getByTestId('participant-style-panel')).toHaveCount(0);
});

test('wheel zoom keeps the diagram point under the pointer and reset returns to 100%', async ({ page }) => {
  const item = participant(page);
  const initial = await box(item);
  const start = { x: initial.x + initial.width / 2, y: initial.y + initial.height / 2 };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 60, start.y + 35, { steps: 4 });
  await page.mouse.up();
  const before = await box(item);
  const anchor = { x: before.x + before.width / 2, y: before.y + before.height / 2 };

  await page.mouse.move(anchor.x, anchor.y);
  await page.mouse.wheel(0, -120);
  await expect.poll(async () => readScale(await transform(page))).toBeGreaterThan(1);
  const after = await box(item);
  expect(Math.abs(after.x + after.width / 2 - anchor.x)).toBeLessThanOrEqual(2);
  expect(Math.abs(after.y + after.height / 2 - anchor.y)).toBeLessThanOrEqual(2);

  await page.mouse.wheel(0, 120);
  await expect.poll(async () => readScale(await transform(page))).toBeCloseTo(1, 5);
  const restored = await box(item);
  expect(Math.abs(restored.x - before.x)).toBeLessThanOrEqual(2);
  expect(Math.abs(restored.y - before.y)).toBeLessThanOrEqual(2);

  // A second wheel gesture over blank diagram canvas still changes scale.
  const firstScale = readScale(await transform(page));
  const viewportBox = await box(preview(page));
  const blank = { x: viewportBox.x + viewportBox.width - 28, y: viewportBox.y + viewportBox.height - 28 };
  await page.mouse.move(blank.x, blank.y);
  await page.mouse.wheel(0, -80);
  await expect.poll(async () => readScale(await transform(page))).toBeGreaterThan(firstScale);

  // Reset must work even before a different toolbar command has been selected.
  await page.getByTestId('renderer-zoom-label').click();
  await expect(page.getByTestId('renderer-zoom-label')).toHaveText('100%');
  await expect.poll(() => transform(page)).toBe('translate(0px, 0px) scale(1)');

  // Fit and the existing zoom label reset both remain available after pointer navigation.
  await page.getByTestId('renderer-fit').click();
  await expect(page.getByTestId('renderer-zoom-label')).not.toHaveText('100%');
  await page.getByTestId('renderer-zoom-label').click();
  await expect(page.getByTestId('renderer-zoom-label')).toHaveText('100%');
  await expect.poll(() => transform(page)).toContain('scale(1)');
  await expect.poll(() => transform(page)).toContain('translate(0px, 0px)');
});

test('drag released outside the preview stops, and an ordinary participant click opens its style editor', async ({ page }) => {
  const item = participant(page);
  const before = await box(item);
  const viewportBox = await box(preview(page));
  const start = { x: before.x + before.width / 2, y: before.y + before.height / 2 };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(viewportBox.x + viewportBox.width + 30, start.y + 40, { steps: 5 });
  await page.mouse.up();
  const releasedTransform = await transform(page);
  await page.mouse.move(viewportBox.x + viewportBox.width + 100, start.y + 90, { steps: 3 });
  await expect.poll(() => transform(page)).toBe(releasedTransform);

  await page.getByTestId('renderer-zoom-label').click();
  const clickTarget = await box(participant(page));
  // Click the participant's right edge rather than its name: the name has a
  // separate rename interaction in core.
  await page.mouse.click(clickTarget.x + clickTarget.width - 3, clickTarget.y + clickTarget.height / 2);
  await expect(page.frameLocator('iframe[title="ZenUML preview"]').getByTestId('participant-style-panel')).toBeVisible();
});

test('hand tool toggle pauses and resumes real pointer navigation without replacing the iframe', async ({ page }) => {
  const handTool = page.getByTestId('renderer-hand-tool');
  const name = participantName(page);
  await expect(handTool).toHaveAttribute('aria-label', 'Hand tool');
  await expect(handTool).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => name.evaluate((element) => getComputedStyle(element).cursor)).toBe('grab');
  const originalFrame = await frame(page).evaluateHandle((element) => element);

  const initialBox = await box(participant(page));
  let point = { x: initialBox.x + initialBox.width / 2, y: initialBox.y + initialBox.height / 2 };
  await page.mouse.move(point.x, point.y);
  await page.mouse.wheel(0, -120);
  await expect.poll(async () => readScale(await transform(page))).toBeGreaterThan(1);

  const zoomedBox = await box(participant(page));
  point = { x: zoomedBox.x + zoomedBox.width / 2, y: zoomedBox.y + zoomedBox.height / 2 };
  await page.mouse.move(point.x, point.y);
  await page.mouse.down();
  await page.mouse.move(point.x + 70, point.y + 45, { steps: 5 });
  await page.mouse.up();
  const activeView = await transform(page);
  expect(activeView).not.toBe('');
  expect(readScale(activeView)).toBeGreaterThan(1);

  await handTool.click();
  await expect(handTool).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(() => name.evaluate((element) => getComputedStyle(element).cursor)).not.toBe('grab');
  const pausedView = await transform(page);
  expect(pausedView).toBe(activeView);

  const pausedBox = await box(participant(page));
  point = { x: pausedBox.x + pausedBox.width / 2, y: pausedBox.y + pausedBox.height / 2 };
  await page.mouse.move(point.x, point.y);
  await page.mouse.wheel(0, -120);
  await page.mouse.move(point.x, point.y);
  await page.mouse.down();
  await page.mouse.move(point.x + 90, point.y + 55, { steps: 5 });
  await page.mouse.up();
  await expect.poll(() => transform(page)).toBe(pausedView);

  await handTool.click();
  await expect(handTool).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => name.evaluate((element) => getComputedStyle(element).cursor)).toBe('grab');
  const resumedBox = await box(participant(page));
  point = { x: resumedBox.x + resumedBox.width / 2, y: resumedBox.y + resumedBox.height / 2 };
  await page.mouse.move(point.x, point.y);
  await page.mouse.wheel(0, -120);
  await expect.poll(async () => readScale(await transform(page))).toBeGreaterThan(readScale(pausedView));

  const afterResumeBox = await box(participant(page));
  point = { x: afterResumeBox.x + afterResumeBox.width / 2, y: afterResumeBox.y + afterResumeBox.height / 2 };
  const beforeResumeDrag = await transform(page);
  await page.mouse.move(point.x, point.y);
  await page.mouse.down();
  await page.mouse.move(point.x + 50, point.y + 30, { steps: 5 });
  await page.mouse.up();
  await expect.poll(() => transform(page)).not.toBe(beforeResumeDrag);

  expect(await frame(page).evaluate((element, original) => element === original, originalFrame)).toBe(true);
});

test('participant name input keeps its text cursor and never pans the camera while dragged', async ({ page }) => {
  const name = participantName(page);
  await expect.poll(() => name.evaluate((element) => getComputedStyle(element).cursor)).toBe('grab');

  const participantBox = await box(participant(page));
  await page.mouse.click(participantBox.x + participantBox.width - 3, participantBox.y + participantBox.height / 2);
  const nameInput = page.frameLocator('iframe[title="ZenUML preview"]').locator('#zenuml-participant-name');
  await expect(nameInput).toBeVisible();
  await expect.poll(() => nameInput.evaluate((element) => getComputedStyle(element).cursor)).not.toBe('grab');

  const before = await transform(page);
  const inputBox = await box(nameInput);
  const start = { x: inputBox.x + inputBox.width * 0.75, y: inputBox.y + inputBox.height / 2 };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x - 24, start.y, { steps: 3 });
  await page.mouse.up();
  await expect.poll(() => transform(page)).toBe(before);
});

test('wheel bursts keep their first anchor until idle, then start a new anchor', async ({ page }) => {
  const item = participant(page);
  const firstBefore = await box(item);
  const firstAnchor = { x: firstBefore.x + firstBefore.width / 2, y: firstBefore.y + firstBefore.height / 2 };
  await page.mouse.move(firstAnchor.x, firstAnchor.y);
  await page.mouse.wheel(0, -80);
  // Moving the pointer during the same sub-300ms burst must not retarget it.
  const secondPointer = { x: firstAnchor.x + 120, y: firstAnchor.y + 70 };
  await page.mouse.move(secondPointer.x, secondPointer.y);
  await page.mouse.wheel(0, -80);
  await expect.poll(async () => readScale(await transform(page))).toBeCloseTo(Math.exp(0.32), 4);
  const afterBurst = await box(item);
  expect(Math.abs(afterBurst.x + afterBurst.width / 2 - firstAnchor.x)).toBeLessThanOrEqual(2);
  expect(Math.abs(afterBurst.y + afterBurst.height / 2 - firstAnchor.y)).toBeLessThanOrEqual(2);

  // This pause is the session boundary under test; the next wheel burst may choose
  // a new pointer anchor.
  await page.waitForTimeout(350);
  const beforeNewBurst = await box(item);
  const newAnchor = { x: beforeNewBurst.x + beforeNewBurst.width * 0.9, y: beforeNewBurst.y + beforeNewBurst.height / 2 };
  const scaleBeforeNewBurst = readScale(await transform(page));
  await page.mouse.move(newAnchor.x, newAnchor.y);
  await page.mouse.wheel(0, -80);
  await expect.poll(async () => readScale(await transform(page))).toBeGreaterThan(scaleBeforeNewBurst);
  const afterNewBurst = await box(item);
  expect(Math.abs(afterNewBurst.x + afterNewBurst.width * 0.9 - newAnchor.x)).toBeLessThanOrEqual(2);
  expect(Math.abs(afterNewBurst.y + afterNewBurst.height / 2 - newAnchor.y)).toBeLessThanOrEqual(2);
});

test('662px fine-pointer preview keeps HTML hand navigation available', async ({ page }) => {
  // Begin from the normal desktop editor fixture so the test exercises the live
  // breakpoint transition while retaining the browser's real fine pointer.
  await page.setViewportSize({ width: 662, height: 780 });
  const previewTab = page.getByTestId('layout-tab-preview');
  await expect(previewTab).toBeVisible();
  await previewTab.click();

  const item = participant(page);
  await expect(item).toBeVisible();
  const handTool = page.getByTestId('renderer-hand-tool');
  await expect(handTool).toBeVisible();
  await expect(handTool).toHaveAttribute('aria-pressed', 'true');

  const beforeDrag = await box(item);
  const start = { x: beforeDrag.x + beforeDrag.width / 2, y: beforeDrag.y + beforeDrag.height / 2 };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 48, start.y + 32, { steps: 5 });
  await page.mouse.up();
  await expect.poll(async () => {
    const after = await box(item);
    return { x: after.x - beforeDrag.x, y: after.y - beforeDrag.y };
  }).toEqual({ x: 48, y: 32 });

  const beforeWheel = await box(item);
  const anchor = { x: beforeWheel.x + beforeWheel.width / 2, y: beforeWheel.y + beforeWheel.height / 2 };
  await page.mouse.move(anchor.x, anchor.y);
  await page.mouse.wheel(0, -120);
  await expect.poll(async () => readScale(await transform(page))).toBeGreaterThan(1);
  const afterWheel = await box(item);
  expect(Math.abs(afterWheel.x + afterWheel.width / 2 - anchor.x)).toBeLessThanOrEqual(2);
  expect(Math.abs(afterWheel.y + afterWheel.height / 2 - anchor.y)).toBeLessThanOrEqual(2);

  await handTool.click();
  await expect(handTool).toHaveAttribute('aria-pressed', 'false');
  const pausedView = await transform(page);
  const pausedBox = await box(item);
  const pausedPoint = { x: pausedBox.x + pausedBox.width / 2, y: pausedBox.y + pausedBox.height / 2 };
  await page.mouse.move(pausedPoint.x, pausedPoint.y);
  await page.mouse.wheel(0, -120);
  await page.mouse.down();
  await page.mouse.move(pausedPoint.x + 70, pausedPoint.y + 45, { steps: 5 });
  await page.mouse.up();
  await expect.poll(() => transform(page)).toBe(pausedView);
});

for (const viewport of [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'narrow fine-pointer', width: 662, height: 780 },
]) {
  test(`mouse down followed by pen continuation pans and ends on mouseup (${viewport.name})`, async ({ page }) => {
    if (viewport.width !== 1440) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.getByTestId('layout-tab-preview').click();
    }

    const handTool = page.getByTestId('renderer-hand-tool');
    await expect(handTool).toBeVisible();
    await expect(handTool).toHaveAttribute('aria-pressed', 'true');
    const item = participant(page);
    await expect(item).toBeVisible();
    const before = await box(item);
    const iframeBox = await box(frame(page));
    const start = { x: before.x + before.width / 2, y: before.y + before.height / 2 };
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();

    const startInFrame = { x: start.x - iframeBox.x, y: start.y - iframeBox.y };
    const dispatchPenMove = async (x: number, y: number) => frame(page).evaluate((iframe, point) => {
      const doc = (iframe as HTMLIFrameElement).contentDocument!;
      doc.dispatchEvent(new doc.defaultView!.PointerEvent('pointermove', {
        bubbles: true,
        cancelable: true,
        pointerType: 'pen',
        pointerId: 4,
        button: -1,
        buttons: 1,
        clientX: point.x,
        clientY: point.y,
      }));
    }, { x, y });

    await dispatchPenMove(startInFrame.x + 80, startInFrame.y + 50);
    await expect.poll(async () => {
      const after = await box(item);
      return { x: after.x - before.x, y: after.y - before.y };
    }).toEqual({ x: 80, y: 50 });

    await page.mouse.up();
    const released = await box(item);
    await dispatchPenMove(startInFrame.x + 130, startInFrame.y + 80);
    await expect.poll(async () => {
      const after = await box(item);
      return { x: after.x - released.x, y: after.y - released.y };
    }).toEqual({ x: 0, y: 0 });
  });
}

test('Present uses an independent fit camera and restores the editor camera', async ({ page }) => {
  const handTool = page.getByTestId('renderer-hand-tool');
  await expect(handTool).toHaveAttribute('aria-pressed', 'true');

  // Establish a visibly different editor camera before entering Present.
  const item = participant(page);
  const initialItem = await box(item);
  const dragStart = { x: initialItem.x + initialItem.width / 2, y: initialItem.y + initialItem.height / 2 };
  await page.mouse.move(dragStart.x, dragStart.y);
  await page.mouse.down();
  await page.mouse.move(dragStart.x + 36, dragStart.y + 24, { steps: 4 });
  await page.mouse.up();
  const editorAnchorBox = await box(item);
  const editorAnchor = { x: editorAnchorBox.x + editorAnchorBox.width / 2, y: editorAnchorBox.y + editorAnchorBox.height / 2 };
  await page.mouse.move(editorAnchor.x, editorAnchor.y);
  await page.mouse.wheel(0, -120);
  await expect.poll(async () => readScale(await transform(page))).toBeGreaterThan(1);
  const editorTransform = await transform(page);

  await page.getByTestId('header-present').click();
  const exitPresent = page.getByTestId('preview-fullscreen');
  await expect(exitPresent).toBeVisible();
  const initialPresentTransform = await transform(page);
  expect(initialPresentTransform).not.toBe(editorTransform);
  const viewportBox = await box(preview(page));
  const iframeBox = await box(frame(page));
  expect(Math.abs(iframeBox.x + iframeBox.width / 2 - (viewportBox.x + viewportBox.width / 2))).toBeLessThanOrEqual(2);
  expect(Math.abs(iframeBox.y + iframeBox.height / 2 - (viewportBox.y + viewportBox.height / 2))).toBeLessThanOrEqual(2);

  // Presentation navigation remains a real mouse interaction, and clicking
  // while dragging must not open the participant editor.
  const presentItem = participant(page);
  const beforeDrag = await box(presentItem);
  const presentStart = { x: beforeDrag.x + beforeDrag.width / 2, y: beforeDrag.y + beforeDrag.height / 2 };
  await page.mouse.move(presentStart.x, presentStart.y);
  await page.mouse.down();
  await page.mouse.move(presentStart.x + 80, presentStart.y + 50, { steps: 5 });
  await page.mouse.up();
  await expect.poll(async () => {
    const after = await box(presentItem);
    return { x: after.x - beforeDrag.x, y: after.y - beforeDrag.y };
  }).toEqual({ x: 80, y: 50 });
  await expect(page.frameLocator('iframe[title="ZenUML preview"]').getByTestId('participant-style-panel')).toHaveCount(0);

  const beforeWheel = await box(presentItem);
  const wheelAnchor = { x: beforeWheel.x + beforeWheel.width / 2, y: beforeWheel.y + beforeWheel.height / 2 };
  const scaleBeforeWheel = readScale(await transform(page));
  await page.mouse.move(wheelAnchor.x, wheelAnchor.y);
  await page.mouse.wheel(0, -80);
  await expect.poll(async () => readScale(await transform(page))).toBeGreaterThan(scaleBeforeWheel);
  const afterWheel = await box(presentItem);
  expect(Math.abs(afterWheel.x + afterWheel.width / 2 - wheelAnchor.x)).toBeLessThanOrEqual(2);
  expect(Math.abs(afterWheel.y + afterWheel.height / 2 - wheelAnchor.y)).toBeLessThanOrEqual(2);
  await expect(page.frameLocator('iframe[title="ZenUML preview"]').getByTestId('participant-style-panel')).toHaveCount(0);
  const presentationAfterGesture = await transform(page);

  await exitPresent.click();
  await expect(exitPresent).toHaveCount(0);
  await expect(handTool).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => transform(page)).toBe(editorTransform);

  // A new presentation starts at the same fitted camera, not the prior
  // presentation's panned and zoomed camera.
  await page.getByTestId('header-present').click();
  await expect(exitPresent).toBeVisible();
  await expect.poll(() => transform(page)).toBe(initialPresentTransform);
  expect(await transform(page)).not.toBe(presentationAfterGesture);
  const resetViewportBox = await box(preview(page));
  const resetFrameBox = await box(frame(page));
  expect(Math.abs(resetFrameBox.x + resetFrameBox.width / 2 - (resetViewportBox.x + resetViewportBox.width / 2))).toBeLessThanOrEqual(2);
  expect(Math.abs(resetFrameBox.y + resetFrameBox.height / 2 - (resetViewportBox.y + resetViewportBox.height / 2))).toBeLessThanOrEqual(2);
});

test('Present keeps the zoomed view when collapsing and expanding an ALT fragment', async ({ page }) => {
  await clearEditor(page);
  const steps = Array.from({ length: 32 }, (_, i) => `  A -> B: Step ${i + 1}`);
  await page.keyboard.insertText(['A -> B: Start', 'if (confirmed) {', ...steps, '}', 'B -> A: End'].join('\n'));
  const header = frame(page).contentFrame().locator('.fragment .collapsible-header');
  await expect(header).toBeVisible();
  await page.getByTestId('header-present').click();
  await expect(page.getByTestId('preview-fullscreen')).toBeVisible();
  await expect.poll(async () => readScale(await transform(page))).toBeLessThan(1);
  const height = () => frame(page).evaluate(el => el.clientHeight);
  const expandedHeight = await height();

  await header.hover();
  await page.mouse.wheel(0, -400);
  await expect.poll(async () => readScale(await transform(page))).toBeGreaterThan(1);
  const zoomed = await transform(page);

  // Wait for the host to apply the new diagram dimensions before checking the camera.
  const toggle = header.locator('.cursor-pointer');
  await toggle.click();
  await expect.poll(height).toBeLessThan(expandedHeight);
  expect(await transform(page)).toBe(zoomed);
  await toggle.click();
  await expect.poll(height).toBe(expandedHeight);
  expect(await transform(page)).toBe(zoomed);
});

test('Present inherits a disabled hand tool and keeps its camera fixed', async ({ page }) => {
  const handTool = page.getByTestId('renderer-hand-tool');
  await expect(handTool).toHaveAttribute('aria-pressed', 'true');
  await handTool.click();
  await expect(handTool).toHaveAttribute('aria-pressed', 'false');

  await page.getByTestId('header-present').click();
  const exitPresent = page.getByTestId('preview-fullscreen');
  await expect(exitPresent).toBeVisible();
  const item = participant(page);
  const originalTransform = await transform(page);
  const originalBox = await box(item);
  const start = { x: originalBox.x + originalBox.width / 2, y: originalBox.y + originalBox.height / 2 };
  await page.mouse.move(start.x, start.y);
  await expect.poll(() => frame(page).evaluate((iframe) => {
    const doc = (iframe as HTMLIFrameElement).contentDocument!;
    return doc.defaultView!.getComputedStyle(doc.documentElement).cursor;
  })).not.toBe('grab');

  await page.mouse.down();
  await page.mouse.move(start.x + 80, start.y + 50, { steps: 5 });
  await page.mouse.up();
  await page.mouse.move(start.x, start.y);
  await page.mouse.wheel(0, -80);
  await expect.poll(() => transform(page)).toBe(originalTransform);
  const after = await box(item);
  expect(Math.abs(after.x - originalBox.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(after.y - originalBox.y)).toBeLessThanOrEqual(1);
  await expect(page.frameLocator('iframe[title="ZenUML preview"]').getByTestId('participant-style-panel')).toHaveCount(0);

  await exitPresent.click();
  await expect(exitPresent).toHaveCount(0);
  await expect(handTool).toHaveAttribute('aria-pressed', 'false');
});

for (const mode of ['preview', 'Present'] as const) {
  for (const handEnabled of [false, true] as const) {
    test(`middle mouse temporarily pans with the hand tool ${handEnabled ? 'on' : 'off'} (${mode})`, async ({ page }) => {
      const handTool = page.getByTestId('renderer-hand-tool');
      await expect(handTool).toHaveAttribute('aria-pressed', 'true');
      if (!handEnabled) {
        await handTool.click();
        await expect(handTool).toHaveAttribute('aria-pressed', 'false');
      }
      const expectedPreference = handEnabled ? 'true' : 'false';
      await expect.poll(() => page.evaluate(() => localStorage.getItem('previewHandToolEnabled'))).toBe(expectedPreference);

      if (mode === 'Present') {
        await page.getByTestId('header-present').click();
        await expect(page.getByTestId('preview-fullscreen')).toBeVisible();
      }

      const item = participant(page);
      const itemName = participantName(page);
      const before = await box(item);
      const nameBefore = await box(itemName);
      const start = { x: nameBefore.x + nameBefore.width / 2, y: nameBefore.y + nameBefore.height / 2 };
      const nameCursor = () => itemName.evaluate((element) => getComputedStyle(element).cursor);
      const iframeCursor = () => frame(page).evaluate((iframe) => getComputedStyle(iframe).cursor);
      const viewportCursor = () => preview(page).evaluate((element) => getComputedStyle(element).cursor);
      const handCursor = page.locator('[data-preview-hand-cursor]');
      await page.mouse.move(start.x, start.y);
      const cursorBeforeDrag = await nameCursor();
      await frame(page).evaluate((element) => {
        const iframe = element as HTMLIFrameElement;
        const window = iframe.contentWindow!;
        for (const type of ['mousedown', 'mousemove', 'mouseup']) {
          iframe.dataset[type] = '0';
          window.addEventListener(type, () => {
            iframe.dataset[type] = String(Number(iframe.dataset[type]) + 1);
          }, true);
        }
      });
      await page.mouse.down({ button: 'middle' });
      await expect(frame(page)).toHaveAttribute('data-mousedown', '1');
      await expect.poll(nameCursor).toBe('grabbing');
      await expect.poll(iframeCursor).toBe('grabbing');
      await expect.poll(viewportCursor).toBe('grabbing');
      await expect(handCursor).toHaveCount(0);
      if (mode === 'preview') await expect(handTool).toHaveAttribute('aria-pressed', 'true');
      await expect.poll(() => page.evaluate(() => localStorage.getItem('previewHandToolEnabled'))).toBe(expectedPreference);
      await page.mouse.move(start.x + 70, start.y + 45, { steps: 5 });
      await expect.poll(() => frame(page).evaluate((iframe) => Number((iframe as HTMLIFrameElement).dataset.mousemove))).toBeGreaterThan(0);
      await expect.poll(nameCursor).toBe('grabbing');
      await expect.poll(iframeCursor).toBe('grabbing');
      await expect.poll(viewportCursor).toBe('grabbing');
      await page.mouse.up({ button: 'middle' });
      await expect(frame(page)).toHaveAttribute('data-mouseup', '1');
      await expect.poll(async () => {
        const after = await box(item);
        return { x: after.x - before.x, y: after.y - before.y };
      }).toEqual({ x: 70, y: 45 });
      await expect.poll(nameCursor).toBe(cursorBeforeDrag);
      await expect.poll(iframeCursor).not.toBe('grabbing');
      await expect.poll(viewportCursor).not.toBe('grabbing');
      await expect.poll(() => handCursor.count()).toBe(0);
      if (mode === 'preview') await expect(handTool).toHaveAttribute('aria-pressed', expectedPreference);
      await expect.poll(() => page.evaluate(() => localStorage.getItem('previewHandToolEnabled'))).toBe(expectedPreference);

      if (!handEnabled) {
        const afterMiddle = await box(item);
        const afterMiddleTransform = await transform(page);
        const leftStart = { x: afterMiddle.x + afterMiddle.width / 2, y: afterMiddle.y + afterMiddle.height / 2 };
        await page.mouse.move(leftStart.x, leftStart.y);
        await page.mouse.down({ button: 'left' });
        await page.mouse.move(leftStart.x + 70, leftStart.y + 45, { steps: 5 });
        await page.mouse.up({ button: 'left' });
        await page.mouse.move(leftStart.x, leftStart.y);
        await page.mouse.wheel(0, -80);
        await expect.poll(() => transform(page)).toBe(afterMiddleTransform);
        const afterDisabledGestures = await box(item);
        expect(Math.abs(afterDisabledGestures.x - afterMiddle.x)).toBeLessThanOrEqual(1);
        expect(Math.abs(afterDisabledGestures.y - afterMiddle.y)).toBeLessThanOrEqual(1);
      }
      if (mode === 'Present') {
        await page.getByTestId('preview-fullscreen').click();
        await expect(page.getByTestId('preview-fullscreen')).toHaveCount(0);
      }
      await expect(handTool).toHaveAttribute('aria-pressed', expectedPreference);
      await expect.poll(() => page.evaluate(() => localStorage.getItem('previewHandToolEnabled'))).toBe(expectedPreference);
    });
  }
}

test('hand tool preference persists across reloads and exposes the middle-button tooltip', async ({ page }) => {
  const getPreference = () => page.evaluate(() => localStorage.getItem('previewHandToolEnabled'));
  await page.evaluate(() => localStorage.removeItem('previewHandToolEnabled'));
  await page.reload();
  await expect(participant(page)).toBeVisible();
  await expect.poll(getPreference).toBe('false');
  await expect(page.getByTestId('renderer-hand-tool')).toHaveAttribute('aria-pressed', 'false');

  await page.getByTestId('renderer-hand-tool').click();
  await expect(page.getByTestId('renderer-hand-tool')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(getPreference).toBe('true');
  await page.reload();
  await expect(participant(page)).toBeVisible();
  await expect(page.getByTestId('renderer-hand-tool')).toHaveAttribute('aria-pressed', 'true');

  await page.getByTestId('renderer-hand-tool').click();
  await expect(page.getByTestId('renderer-hand-tool')).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(getPreference).toBe('false');
  await page.reload();
  await expect(participant(page)).toBeVisible();
  await expect(page.getByTestId('renderer-hand-tool')).toHaveAttribute('aria-pressed', 'false');
  const restoredHandTool = page.getByTestId('renderer-hand-tool');
  await restoredHandTool.hover();
  await expect(page.getByRole('tooltip')).toContainText('Hold middle mouse button to pan temporarily');
});
