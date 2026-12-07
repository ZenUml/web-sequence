import { describe, expect, it } from 'vitest';
import type { PreviewExportSnapshot } from '../preview/PreviewFrame';
import { resolveExportTheme } from './renderExport';

const snapshot: PreviewExportSnapshot = {
  code: 'A->B: Hello', theme: 'theme-dark', renderMode: 'svg',
};

describe('export themes', () => {
  it('matches the visible SVG theme when requested', () => {
    expect(resolveExportTheme(snapshot, 'match')).toBe('theme-dark');
    expect(resolveExportTheme(snapshot, 'light')).toBe('theme-default');
  });

  it('keeps a bundled template theme for both choices', () => {
    for (const theme of ['theme-ws-blue', 'theme-ws-black-white', 'theme-ws-star-uml'] as const) {
      expect(resolveExportTheme({ ...snapshot, theme }, 'light')).toBe(theme);
      expect(resolveExportTheme({ ...snapshot, theme }, 'match')).toBe(theme);
    }
  });
});
