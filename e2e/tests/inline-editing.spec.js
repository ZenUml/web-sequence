import { test, expect } from '@playwright/test';
import { suppressOneTimeModals } from './helpers/onetime';

// Check the rendered colors: CSS in the host document cannot style the core iframe.
async function expectReadable(label) {
  const contrast = await label.evaluate((el) => {
    const style = getComputedStyle(el);
    const luminance = (color) => {
      const channels = color
        .match(/[\d.]+/g)
        .slice(0, 3)
        .map(Number)
        .map((c) => {
          const value = c / 255;
          return value <= 0.04045
            ? value / 12.92
            : ((value + 0.055) / 1.055) ** 2.4;
        });
      return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
    };
    const foreground = luminance(style.color);
    const background = luminance(style.backgroundColor);
    return (
      (Math.max(foreground, background) + 0.05) /
      (Math.min(foreground, background) + 0.05)
    );
  });
  expect(contrast).toBeGreaterThanOrEqual(4.5);
}

for (const appearance of ['light', 'dark']) {
  for (const field of [
    {
      name: 'participant',
      selector: '.participant .editable-span-base',
      text: 'Client',
      replacement: 'RenamedClient',
    },
    {
      name: 'message',
      selector: '.message .editable-span-base',
      text: '请求处理',
      replacement: '更新后的请求',
    },
  ]) {
    test(`inline ${field.name} stays readable on hover and edit (${appearance})`, async ({
      page,
    }) => {
      await suppressOneTimeModals(page);
      await page.addInitScript((value) => {
        localStorage.setItem('appearance', JSON.stringify(value));
      }, appearance);
      await page.goto(
        `/?code=${encodeURIComponent('Client->Server: 请求处理')}`,
      );
      const frame = page.frameLocator('[data-testid="preview-iframe"]');
      const label = frame
        .locator(field.selector)
        .filter({ hasText: field.text })
        .first();
      await expect(label).toBeVisible({ timeout: 20_000 });

      await label.hover();
      await expect(label).toHaveClass(/editable-span-hover/);
      await expectReadable(label);

      await label.click();
      await expect(label).toHaveAttribute('contenteditable', 'true');
      await expectReadable(label);
      await label.fill(field.replacement);
      await page.keyboard.press('Enter');

      await expect(page.getByTestId('dsl-editor')).toContainText(
        field.replacement,
      );
      const savedLabel = frame
        .locator(field.selector)
        .filter({ hasText: field.replacement })
        .first();
      await expect(savedLabel).toBeVisible();
      await expect(savedLabel).not.toHaveAttribute('contenteditable', 'true');
    });
  }
}
