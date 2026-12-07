import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';
import type { Item } from '../../domain/types';
import { LEGACY_STYLE_TEMPLATE_CSS } from '../../domain/templates';
import { DiagramThumbnail } from './DiagramThumbnail';

// Thumbnails render like the editor: a bundled style template uses its core SVG
// theme; any other stored CSS is ignored and never sent to the renderer.

function item(extra: Partial<Item>): Item {
  return { id: 't', title: 'T', updatedOn: 1, js: 'A->B: hi', css: '', html: '', htmlMode: 'html', cssMode: 'css', jsMode: 'js', pages: [], currentPageId: 'p', folderId: null, ...extra } as Item;
}

// The thumbnail iframe in jsdom does not run the preview bootstrap; announce ready
// for it and record what the thumbnail posts.
function ready(container: HTMLElement) {
  const frame = container.querySelector('iframe') as HTMLIFrameElement;
  const win = frame.contentWindow as Window;
  const post = vi.spyOn(win, 'postMessage').mockImplementation(() => {});
  window.dispatchEvent(new MessageEvent('message', { data: { type: 'ready' }, source: win }));
  return post;
}
type Msg = { type: string; options?: Record<string, unknown> };
const posts = (post: { mock: { calls: unknown[][] } }) => post.mock.calls.map((c) => c[0] as Msg);
const renderOptions = (post: { mock: { calls: unknown[][] } }) => posts(post).find((m) => m.type === 'render')!.options;

describe('DiagramThumbnail rendering inputs', () => {
  it('renders author CSS diagrams with the default HTML theme and never posts CSS', () => {
    const { container } = render(<DiagramThumbnail item={item({ cssMode: 'less', css: '.participant{color:red}' })} />);
    const post = ready(container);
    expect(renderOptions(post)).toMatchObject({ theme: 'theme-default', renderMode: 'html' });
    expect(posts(post).some((m) => m.type === 'updateCss')).toBe(false);
  });

  it('renders a saved bundled template with its SVG theme', () => {
    const { container } = render(<DiagramThumbnail item={item({ cssMode: 'less', css: LEGACY_STYLE_TEMPLATE_CSS.blue })} />);
    const post = ready(container);
    expect(renderOptions(post)).toMatchObject({ theme: 'theme-ws-blue', renderMode: 'svg' });
  });

  it('renders a stored template theme and refreshes when the theme changes', () => {
    const { container, rerender } = render(<DiagramThumbnail item={item({ theme: 'theme-ws-star-uml' })} />);
    expect(renderOptions(ready(container))).toMatchObject({ theme: 'theme-ws-star-uml', renderMode: 'svg' });
    rerender(<DiagramThumbnail item={item({ theme: 'theme-ws-black-white' })} />);
    expect(renderOptions(ready(container))).toMatchObject({ theme: 'theme-ws-black-white', renderMode: 'svg' });
  });
});
