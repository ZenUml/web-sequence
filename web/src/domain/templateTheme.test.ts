import { describe, expect, it } from 'vitest';
import {
  LEGACY_STYLE_TEMPLATE_CSS,
  PREVIOUS_BUNDLED_BLUE_CSS,
  TEMPLATE_STYLE_COMPAT,
  TEMPLATES,
  documentThemeFor,
  templateThemeForCss,
} from './templates';
import { migrateToPages, switchPage } from './item';
import type { Item } from './types';

// Saved diagrams keep their CSS exactly as stored. Bundled style templates are
// recognised from that CSS and drawn with the matching core SVG theme; any other
// CSS is ignored and the diagram uses the default theme.

const THEME_BY_TEMPLATE = {
  'black-white': 'theme-ws-black-white',
  blue: 'theme-ws-blue',
  starUMLTheme: 'theme-ws-star-uml',
} as const;

function saved(css: string, extra: Partial<Item> = {}): Item {
  return { id: 'saved', title: 'Saved', js: 'A.m()', css, html: '', htmlMode: 'html', cssMode: 'less', jsMode: 'js', pages: [], currentPageId: '', ...extra };
}

// Blue compatibility blocks shipped by earlier releases (oldest first).
const OPAQUE = 'background: #fff !important;';
const TRANSPARENT = 'background: transparent !important; --color-bg-frame: #fff;';
const blueGeometryRules = TEMPLATE_STYLE_COMPAT.blue.slice(TEMPLATE_STYLE_COMPAT.blue.indexOf('// The Blue occurrence has a 2px border;'));
const transparentBlueBeforeGeometry = PREVIOUS_BUNDLED_BLUE_CSS.replace(OPAQUE, TRANSPARENT);

describe('templateThemeForCss', () => {
  it.each(Object.entries(THEME_BY_TEMPLATE))('maps the original %s template CSS to %s', (id, theme) => {
    expect(templateThemeForCss(LEGACY_STYLE_TEMPLATE_CSS[id])).toBe(theme);
  });

  it.each(Object.entries(THEME_BY_TEMPLATE))('maps %s template CSS plus its compatibility block to %s', (id, theme) => {
    expect(templateThemeForCss(LEGACY_STYLE_TEMPLATE_CSS[id] + TEMPLATE_STYLE_COMPAT[id])).toBe(theme);
  });

  it.each(Object.entries(THEME_BY_TEMPLATE))('ignores whitespace differences in %s', (id, theme) => {
    const css = `\n\n  ${LEGACY_STYLE_TEMPLATE_CSS[id].replace(/\n/g, '\r\n    ').replace(/: /g, ':')}  \n`;
    expect(templateThemeForCss(css)).toBe(theme);
  });

  it.each([
    ['opaque before geometry', PREVIOUS_BUNDLED_BLUE_CSS],
    ['transparent before geometry', transparentBlueBeforeGeometry],
    ['opaque with geometry', PREVIOUS_BUNDLED_BLUE_CSS + blueGeometryRules],
    ['transparent with geometry', transparentBlueBeforeGeometry + blueGeometryRules],
    ['opaque with header fix', LEGACY_STYLE_TEMPLATE_CSS.blue + TEMPLATE_STYLE_COMPAT.blue.replace(TRANSPARENT, OPAQUE)],
  ])('maps %s to theme-ws-blue', (_, css) => {
    expect(templateThemeForCss(css)).toBe('theme-ws-blue');
  });

  it.each([
    ['empty', ''],
    ['whitespace only', '  \n\t '],
    ['comments only', '/* nothing */\n// line comment\n'],
    ['author CSS', '.participant { color: hotpink; }'],
    ['an edited template', LEGACY_STYLE_TEMPLATE_CSS.blue + '\n/* user edit */'],
    ['an edited template value', LEGACY_STYLE_TEMPLATE_CSS.blue.replace('#032C72', '#FF0000')],
  ])('returns null for %s', (_, css) => {
    expect(templateThemeForCss(css)).toBeNull();
  });
});

describe('documentThemeFor', () => {
  it('prefers the stored theme over the CSS', () => {
    expect(documentThemeFor({ theme: 'theme-ws-star-uml', css: LEGACY_STYLE_TEMPLATE_CSS.blue })).toBe('theme-ws-star-uml');
  });
  it('falls back to recognising the CSS', () => {
    expect(documentThemeFor({ css: LEGACY_STYLE_TEMPLATE_CSS['black-white'] })).toBe('theme-ws-black-white');
  });
  it('ignores an unknown stored theme value', () => {
    expect(documentThemeFor({ theme: 'theme-evil' as never, css: '' })).toBeNull();
  });
  it('returns null for author CSS and for no CSS', () => {
    expect(documentThemeFor({ css: '.x{}' })).toBeNull();
    expect(documentThemeFor({})).toBeNull();
  });
});

describe('new diagrams from a style template', () => {
  it.each(Object.entries(THEME_BY_TEMPLATE))('%s stores its theme and writes no CSS', (id, theme) => {
    const tpl = TEMPLATES.find((t) => t.id === id)!;
    expect(tpl.item.theme).toBe(theme);
    expect(tpl.item.css).toBe('');
    expect(tpl.item.cssMode).toBe('css');
  });
  it('basic stores no theme and no CSS', () => {
    const tpl = TEMPLATES.find((t) => t.id === 'basic')!;
    expect(tpl.item.theme).toBeUndefined();
    expect(tpl.item.css ?? '').toBe('');
  });
});

describe('loading a saved diagram never rewrites its CSS', () => {
  const stored = [
    LEGACY_STYLE_TEMPLATE_CSS.blue,
    LEGACY_STYLE_TEMPLATE_CSS['black-white'],
    LEGACY_STYLE_TEMPLATE_CSS.starUMLTheme,
    PREVIOUS_BUNDLED_BLUE_CSS,
    '.participant { color: hotpink; }',
  ];
  it.each(stored.map((css, i) => [i, css]))('keeps stored CSS #%s byte-identical', (_, css) => {
    const original = saved(css as string, { cssSettings: { acssConfig: 'x' } });
    const loaded = migrateToPages(original);
    expect(loaded.css).toBe(css);
    expect(loaded.pages[0].css).toBe(css);
    expect(loaded.cssMode).toBe('less');
    expect(loaded.cssSettings).toEqual({ acssConfig: 'x' });
  });
  it('keeps page-owned CSS byte-identical across load and page switch', () => {
    const original = saved('mirror', { pages: [
      { id: 'a', title: 'A', js: 'A.a()', css: LEGACY_STYLE_TEMPLATE_CSS.blue },
      { id: 'b', title: 'B', js: 'B.b()', css: '.custom { color: red }' },
    ], currentPageId: 'b' });
    const loaded = migrateToPages(original);
    expect(loaded.pages.map((p) => p.css)).toEqual([LEGACY_STYLE_TEMPLATE_CSS.blue, '.custom { color: red }']);
    expect(switchPage(loaded, 'a').css).toBe(LEGACY_STYLE_TEMPLATE_CSS.blue);
  });
});
