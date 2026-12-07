import { describe, it, expect } from 'vitest';
import { editorKeymap } from './keymap';

describe('editorKeymap', () => {
  it('binds the spec shortcuts with modern key identifiers', () => {
    const keys = editorKeymap.map((k) => k.key);
    expect(keys).toContain('Mod-f'); // find
    expect(keys).toContain('Mod-/'); // toggle comment
    expect(keys).toContain('Mod-]'); // indent more
    expect(keys).toContain('Mod-['); // indent less
    expect(keys).toContain('Mod-Alt-f'); // find & replace
  });

  it('has no CSS formatting binding (custom CSS was removed)', () => {
    expect(editorKeymap.map((k) => k.key)).not.toContain('Mod-Shift-f');
  });
});
