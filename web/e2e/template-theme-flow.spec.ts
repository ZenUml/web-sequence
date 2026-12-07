// Style templates draw with @zenuml/core SVG themes; custom CSS is gone.
//
// - A new diagram from a style template stores `theme` and writes no CSS.
// - A saved diagram whose CSS is a bundled template's CSS gets that template's theme.
// - Any other stored CSS is ignored (default theme) but is kept exactly as stored.
//
// The colours are the ones the old template CSS produced; Core 4.17's theme-ws-*
// themes reproduce them.
import { test, expect, type Page } from '@playwright/test';
import { LEGACY_STYLE_TEMPLATE_CSS } from '../src/domain/templates';

const SEED_FLAGS: Record<string, string> = {
  lastSeenVersion: '"9999.0.0"',
  pledgeModalSeen: 'true',
  loginAndsaveMessageSeen: 'true',
};

const THEMES = [
  { id: 'black-white', theme: 'theme-ws-black-white', fill: 'rgb(255, 255, 255)', stroke: 'rgb(0, 0, 0)' },
  { id: 'blue', theme: 'theme-ws-blue', fill: 'rgba(146, 192, 240, 0.3)', stroke: 'rgb(3, 44, 114)' },
  { id: 'starUMLTheme', theme: 'theme-ws-star-uml', fill: 'rgb(255, 254, 200)', stroke: 'rgb(185, 64, 101)' },
] as const;

const preview = (page: Page) => page.frameLocator('iframe[title="ZenUML preview"]');

async function seedFlags(page: Page) {
  await page.addInitScript((flags: Record<string, string>) => {
    for (const [key, value] of Object.entries(flags)) localStorage.setItem(key, value);
  }, SEED_FLAGS);
}

async function openLibrary(page: Page) {
  await seedFlags(page);
  await page.goto('/?view=diagrams', { waitUntil: 'networkidle' });
}

async function openItem(page: Page, item: Record<string, unknown>) {
  await seedFlags(page);
  await page.goto(`/?code=${encodeURIComponent(JSON.stringify(item))}`);
}

// The current item as the app persists it (`beforeunload` writes the last-code slot).
function storedItem(page: Page) {
  return page.evaluate(() => {
    window.dispatchEvent(new Event('beforeunload'));
    return JSON.parse(localStorage.getItem('code') ?? 'null');
  });
}

function participantPaint(page: Page) {
  return preview(page).locator('#svg-mount > svg rect.participant-box').first().evaluate((r) => ({
    fill: getComputedStyle(r).fill,
    stroke: getComputedStyle(r).stroke,
  }));
}

for (const { id, theme, fill, stroke } of THEMES) {
  test(`the ${id} library template stores ${theme}, writes no CSS and draws the themed SVG`, async ({ page }) => {
    await openLibrary(page);
    await page.getByTestId(`home-template-${id}`).click();
    await expect(preview(page).locator('#svg-mount > svg')).toBeVisible();
    await expect.poll(() => participantPaint(page)).toEqual({ fill, stroke });
    await expect(preview(page).locator('#zenumlstyle')).toHaveCount(0);
    expect(await storedItem(page)).toMatchObject({ theme, css: '' });
  });

  test(`a saved diagram with the ${id} template CSS draws ${theme} and keeps its CSS`, async ({ page }) => {
    const css = LEGACY_STYLE_TEMPLATE_CSS[id];
    await openItem(page, { title: 'Saved', js: 'A->B: hi', css, cssMode: 'less' });
    await expect(preview(page).locator('#svg-mount > svg')).toBeVisible();
    await expect.poll(() => participantPaint(page)).toEqual({ fill, stroke });
    const item = await storedItem(page);
    expect(item.css).toBe(css);
    expect(item.cssMode).toBe('less');
    expect(item.theme).toBeUndefined();
  });
}

test('Blue through the full template picker draws theme-ws-blue', async ({ page }) => {
  await openLibrary(page);
  await page.getByTestId('home-empty-templates').click();
  await page.getByTestId('create-template-blue').click();
  await expect(page.getByLabel('Diagram title')).toHaveValue('Advanced');
  await expect.poll(() => participantPaint(page)).toEqual({ fill: THEMES[1].fill, stroke: THEMES[1].stroke });
});

test('author CSS is ignored by the preview and kept as stored after an edit', async ({ page }) => {
  const css = '#diagram .participant { background: rgb(255, 0, 128) !important; }';
  await openItem(page, { title: 'Mine', js: 'A->B: hi', css, cssMode: 'css' });
  const participant = preview(page).locator('.participant').first();
  await expect(participant).toBeVisible();
  // Default HTML theme, no user stylesheet in the frame.
  await expect(preview(page).locator('#svg-mount > svg')).toHaveCount(0);
  await expect(preview(page).locator('#zenumlstyle')).toHaveCount(0);
  expect(await participant.evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe('rgb(255, 0, 128)');
  // No CSS editor to change it with.
  await expect(page.getByTestId('css-panel-strip')).toHaveCount(0);
  await expect(page.getByTestId('css-editor')).toHaveCount(0);

  const editor = page.getByTestId('dsl-editor').locator('.cm-content');
  await editor.click();
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.insertText('\nB->A: back');
  await expect(preview(page).locator('.message')).toHaveCount(2);
  const item = await storedItem(page);
  expect(item.js).toContain('B->A: back');
  expect(item.css).toBe(css);
  expect(item.cssMode).toBe('css');
});

test('Blue keeps its light frame in dark app chrome; the host backing stays dark', async ({ page }) => {
  await seedFlags(page);
  await page.goto('/');
  await page.getByTestId('header-appearance').click();
  await expect(page.locator('html')).toHaveAttribute('data-appearance', 'dark');
  await page.goto('/?view=diagrams');
  await page.getByTestId('home-template-blue').click();
  await expect.poll(() => participantPaint(page)).toEqual({ fill: THEMES[1].fill, stroke: THEMES[1].stroke });
  const inner = await preview(page).locator('#svg-mount > svg rect.frame-border-inner').first()
    .evaluate((r) => getComputedStyle(r).fill);
  expect(inner).toBe('rgb(255, 255, 255)');
  const outer = await page.locator('iframe[title="ZenUML preview"]').evaluate((iframe) =>
    getComputedStyle(iframe.parentElement!.closest('.editor-preview-canvas')!).backgroundColor);
  expect(outer).toBe('rgb(52, 63, 75)');
});
