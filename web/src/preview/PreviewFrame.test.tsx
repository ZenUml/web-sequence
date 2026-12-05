import { createRef } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, act, fireEvent } from '@testing-library/react';

vi.mock('@zenuml/core/dist/zenuml?url', () => ({ default: '/zenuml-test-url.js' }));

import { TEMPLATES } from '../domain/templates';
import { computeCss } from './transpilers';
import { PreviewFrame, type PreviewHandle } from './PreviewFrame';

describe('PreviewFrame', () => {
  beforeEach(() => vi.restoreAllMocks());

  it('keeps camera scrollbars in the host and preserves the iframe across presentation', () => {
    const props = { code: 'A.b', css: '', stickyOffset: 0 };
    const { container, rerender } = render(<PreviewFrame {...props} />);
    const iframe = container.querySelector('iframe')!;
    const srcdoc = iframe.getAttribute('srcdoc');
    expect(iframe).toHaveAttribute('scrolling', 'no');
    expect(iframe.closest('[data-testid="preview-viewport"]')).toHaveClass('overflow-auto');
    rerender(<PreviewFrame {...props} fit />);
    expect(iframe).toHaveAttribute('scrolling', 'no');
    expect(container.querySelector('iframe')).toBe(iframe);
    expect(iframe.getAttribute('srcdoc')).toBe(srcdoc);
    rerender(<PreviewFrame {...props} />);
    expect(iframe).toHaveAttribute('scrolling', 'no');
    expect(iframe.closest('[data-testid="preview-viewport"]')).toHaveClass('overflow-auto');
    expect(container.querySelector('iframe')).toBe(iframe);
    rerender(<PreviewFrame {...props} fit embed />);
    expect(container.querySelector('iframe')).not.toHaveAttribute('scrolling');
  });

  it('accepts Escape only from its own iframe while presenting, without replacing the iframe', () => {
    const onExitPresentation = vi.fn();
    const props = { code: 'A.b', css: '', stickyOffset: 0, onExitPresentation };
    const { container, rerender } = render(<PreviewFrame {...props} fit />);
    const iframe = container.querySelector('iframe')!;
    const send = (source: MessageEventSource | null) => act(() => {
      window.dispatchEvent(new MessageEvent('message', { source, data: { type: 'escape' } }));
    });
    send(window);
    expect(onExitPresentation).not.toHaveBeenCalled();
    send(iframe.contentWindow);
    expect(onExitPresentation).toHaveBeenCalledTimes(1);
    rerender(<PreviewFrame {...props} />);
    expect(container.querySelector('iframe')).toBe(iframe);
    send(iframe.contentWindow);
    expect(onExitPresentation).toHaveBeenCalledTimes(1);
    rerender(<PreviewFrame {...props} fit embed />);
    send(iframe.contentWindow);
    expect(onExitPresentation).toHaveBeenCalledTimes(1);
  });

  it.each(['black-white', 'blue', 'starUMLTheme'])('keeps real compiled %s template CSS on the compatible renderer when mobile requests SVG', async (id) => {
    const item = TEMPLATES.find(t => t.id === id)!.item;
    const { code: css } = await computeCss(item.css!, item.cssMode!, item.cssSettings);
    const ref = createRef<PreviewHandle>();
    const { container } = render(<PreviewFrame ref={ref} code={item.js!} css={css} stickyOffset={0} svgMode readOnly />);
    const iframe = container.querySelector('iframe')!;
    const post = vi.fn();
    Object.defineProperty(iframe, 'contentWindow', { value: { postMessage: post }, configurable: true });
    act(() => window.dispatchEvent(new MessageEvent('message', { source: iframe.contentWindow, data: { type: 'ready' } })));
    const message = post.mock.calls.find(([m]) => m.type === 'render')![0];
    expect(message.options.renderMode).toBe('html');
    expect(message.options.enableParticipantStyleEditing).toBe(false);
    expect(post).toHaveBeenCalledWith(expect.objectContaining({ type: 'updateCss', css }), '*');
    act(() => window.dispatchEvent(new MessageEvent('message', { source: iframe.contentWindow, data: { type: 'rendered', token: message.token } })));
    expect(ref.current!.getExportSnapshot()).toMatchObject({ code: item.js, css, renderMode: 'html' });
  });

  it('switches blank SVG → custom CSS HTML → blank SVG without remount, stale ack or hidden-edit export', () => {
    const ref = createRef<PreviewHandle>();
    const base = { code: 'A.b', css: '', stickyOffset: 0, svgMode: true, readOnly: true, autoPreview: false };
    const { container, rerender } = render(<PreviewFrame ref={ref} {...base} />);
    const iframe = container.querySelector('iframe')!;
    const post = vi.fn();
    Object.defineProperty(iframe, 'contentWindow', { value: { postMessage: post }, configurable: true });
    const send = (data: unknown) => act(() => window.dispatchEvent(new MessageEvent('message', { source: iframe.contentWindow, data })));
    const latest = () => post.mock.calls.filter(([m]) => m.type === 'render').at(-1)![0];
    send({ type: 'ready' }); const svg = latest();
    send({ type: 'rendered', token: svg.token });
    expect(ref.current!.getExportSnapshot()?.renderMode).toBe('svg');
    rerender(<PreviewFrame ref={ref} {...base} code="Unsaved.edit" css=".participant{background:red}" />);
    const html = latest();
    expect(html.options).toMatchObject({ renderMode: 'html', enableParticipantStyleEditing: false });
    expect(html.code).toBe('A.b');
    expect(container.querySelector('iframe')).toBe(iframe);
    expect(ref.current!.getExportSnapshot()).toBeNull();
    send({ type: 'rendered', token: svg.token });
    expect(ref.current!.getExportSnapshot()).toBeNull();
    send({ type: 'rendered', token: html.token });
    expect(ref.current!.getExportSnapshot()).toMatchObject({ renderMode: 'html', code: 'A.b', css: '.participant{background:red}' });
    rerender(<PreviewFrame ref={ref} {...base} />);
    const cleared = latest();
    expect(cleared.options.renderMode).toBe('svg');
    expect(ref.current!.getExportSnapshot()).toBeNull();
    expect(container.querySelector('iframe')).toBe(iframe);
  });

  it('sets srcdoc with the assembled document', () => {
    const { container } = render(<PreviewFrame code="A.b" css="" stickyOffset={0} />);
    const iframe = container.querySelector('iframe')!;
    expect(iframe).toBeTruthy();
    expect(iframe.getAttribute('srcdoc')).toContain('id="mounting-point"');
  });

  it('posts a render message after the iframe reports ready', () => {
    const { container } = render(<PreviewFrame code="A.b" css="" stickyOffset={7} />);
    const iframe = container.querySelector('iframe') as HTMLIFrameElement;
    const post = vi.fn();
    Object.defineProperty(iframe, 'contentWindow', { value: { postMessage: post }, configurable: true });
    act(() => { window.dispatchEvent(new MessageEvent('message', { source: iframe.contentWindow, data: { type: 'ready' } })); });
    expect(post).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'render', code: 'A.b', options: expect.objectContaining({ stickyOffset: 7 }) }),
      '*',
    );
  });

  it.each([
    { mode: 'editor', props: {}, enabled: true },
    { mode: 'shared visitor', props: { readOnly: true }, enabled: false },
    { mode: 'embed', props: { embed: true }, enabled: false },
    { mode: 'presentation', props: { fit: true }, enabled: false },
    { mode: 'mobile SVG', props: { svgMode: true }, enabled: false },
  ])('posts participant style editing $enabled in $mode mode', ({ props, enabled }) => {
    const { container } = render(<PreviewFrame code="A.b" css="" stickyOffset={0} {...props} />);
    const iframe = container.querySelector('iframe') as HTMLIFrameElement;
    const post = vi.fn();
    Object.defineProperty(iframe, 'contentWindow', { value: { postMessage: post }, configurable: true });
    act(() => { window.dispatchEvent(new MessageEvent('message', { source: iframe.contentWindow, data: { type: 'ready' } })); });
    expect(post).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'render',
        options: expect.objectContaining({ enableParticipantStyleEditing: enabled }),
      }),
      '*',
    );
  });

  it('turns participant style editing off in presentation and back on in the editor even with auto-preview off', () => {
    const base = { code: 'A.b', css: '', stickyOffset: 0, autoPreview: false };
    const { container, rerender } = render(<PreviewFrame {...base} />);
    const iframe = container.querySelector('iframe') as HTMLIFrameElement;
    const post = vi.fn();
    Object.defineProperty(iframe, 'contentWindow', { value: { postMessage: post }, configurable: true });
    act(() => { window.dispatchEvent(new MessageEvent('message', { source: iframe.contentWindow, data: { type: 'ready' } })); });

    post.mockClear();
    rerender(<PreviewFrame {...base} fit />);
    expect(post).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'render', options: expect.objectContaining({ enableParticipantStyleEditing: false }) }),
      '*',
    );

    post.mockClear();
    rerender(<PreviewFrame {...base} />);
    expect(post).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'render', options: expect.objectContaining({ enableParticipantStyleEditing: true }) }),
      '*',
    );
  });

  it('routes codeChange and console messages to callbacks', () => {
    const onCodeChange = vi.fn();
    const onConsole = vi.fn();
    const { container } = render(
      <PreviewFrame code="A.b" css="" stickyOffset={0} onCodeChange={onCodeChange} onConsole={onConsole} />,
    );
    const iframe = container.querySelector('iframe') as HTMLIFrameElement;
    Object.defineProperty(iframe, 'contentWindow', { value: { postMessage: vi.fn() }, configurable: true });
    act(() => {
      window.dispatchEvent(new MessageEvent('message', { source: iframe.contentWindow, data: { type: 'codeChange', code: 'C.d' } }));
      window.dispatchEvent(new MessageEvent('message', { source: iframe.contentWindow, data: { type: 'console', level: 'log', args: ['hi'] } }));
    });
    expect(onCodeChange).toHaveBeenCalledWith('C.d');
    expect(onConsole).toHaveBeenCalledWith({ level: 'log', args: ['hi'] });
  });

  it('re-render after iframe reload uses the latest code, not the initial (stale-closure regression)', () => {
    const { container, rerender } = render(<PreviewFrame code="A.b" css=".a{}" stickyOffset={0} />);
    const iframe = container.querySelector('iframe') as HTMLIFrameElement;
    const post = vi.fn();
    Object.defineProperty(iframe, 'contentWindow', { value: { postMessage: post }, configurable: true });
    act(() => { window.dispatchEvent(new MessageEvent('message', { source: iframe.contentWindow, data: { type: 'ready' } })); });
    rerender(<PreviewFrame code="C.d" css=".a{}" stickyOffset={0} />); // code changed
    post.mockClear();
    act(() => { window.dispatchEvent(new MessageEvent('message', { source: iframe.contentWindow, data: { type: 'ready' } })); }); // reload re-readies
    expect(post).toHaveBeenCalledWith(expect.objectContaining({ type: 'render', code: 'C.d' }), '*');
  });

  it('posts updateCss (not a full render) when only css changes after ready', () => {
    const { container, rerender } = render(<PreviewFrame code="A.b" css=".a{}" stickyOffset={0} />);
    const iframe = container.querySelector('iframe') as HTMLIFrameElement;
    const post = vi.fn();
    Object.defineProperty(iframe, 'contentWindow', { value: { postMessage: post }, configurable: true });
    act(() => { window.dispatchEvent(new MessageEvent('message', { source: iframe.contentWindow, data: { type: 'ready' } })); });
    post.mockClear();
    rerender(<PreviewFrame code="A.b" css=".b{}" stickyOffset={0} />);
    expect(post).toHaveBeenCalledWith(expect.objectContaining({ type: 'updateCss', css: '.b{}' }), '*');
  });

  it('on ready posts BOTH a render AND an updateCss carrying the current css', () => {
    const { container } = render(<PreviewFrame code="A.b" css=".a{}" stickyOffset={0} />);
    const iframe = container.querySelector('iframe') as HTMLIFrameElement;
    const post = vi.fn();
    Object.defineProperty(iframe, 'contentWindow', { value: { postMessage: post }, configurable: true });
    act(() => { window.dispatchEvent(new MessageEvent('message', { source: iframe.contentWindow, data: { type: 'ready' } })); });
    expect(post).toHaveBeenCalledWith(expect.objectContaining({ type: 'render', code: 'A.b' }), '*');
    expect(post).toHaveBeenCalledWith(expect.objectContaining({ type: 'updateCss', css: '.a{}' }), '*');
  });

  it('css that changes BEFORE ready still reaches the iframe (latest css on ready)', () => {
    const { container, rerender } = render(<PreviewFrame code="A.b" css=".a{}" stickyOffset={0} />);
    const iframe = container.querySelector('iframe') as HTMLIFrameElement;
    const post = vi.fn();
    Object.defineProperty(iframe, 'contentWindow', { value: { postMessage: post }, configurable: true });
    rerender(<PreviewFrame code="A.b" css=".later{}" stickyOffset={0} />); // css changes while !ready
    act(() => { window.dispatchEvent(new MessageEvent('message', { source: iframe.contentWindow, data: { type: 'ready' } })); });
    expect(post).toHaveBeenCalledWith(expect.objectContaining({ type: 'updateCss', css: '.later{}' }), '*');
  });

  it('getPng posts a getPng message and resolves on the matching png reply', async () => {
    const ref = createRef<PreviewHandle>();
    const { container } = render(<PreviewFrame ref={ref} code="A.b" css="" stickyOffset={0} />);
    const iframe = container.querySelector('iframe') as HTMLIFrameElement;
    let sent: any = null;
    Object.defineProperty(iframe, 'contentWindow', { value: { postMessage: (m: any) => { sent = m; } }, configurable: true });
    const p = ref.current!.getPng();
    expect(sent).toEqual(expect.objectContaining({ type: 'getPng' }));
    act(() => { window.dispatchEvent(new MessageEvent('message', { source: iframe.contentWindow, data: { type: 'png', id: sent.id, dataUrl: 'data:image/png;base64,X' } })); });
    await expect(p).resolves.toBe('data:image/png;base64,X');
  });

  // #824: auto-preview gating + the manual render() handle. These are the cheap,
  // debounce-precise mirror of e2e PRV-6 (with auto-preview OFF, edits don't re-render
  // until a manual refresh). Fake timers let us advance PAST the 500ms debounce and
  // prove the always-on render did NOT fire — the false-green the old e2e missed.
  it('with autoPreview OFF, a code change does NOT re-render even after the debounce', () => {
    vi.useFakeTimers();
    try {
      const { container, rerender } = render(
        <PreviewFrame code="A.b" css="" stickyOffset={0} autoPreview={false} />,
      );
      const iframe = container.querySelector('iframe') as HTMLIFrameElement;
      const post = vi.fn();
      Object.defineProperty(iframe, 'contentWindow', { value: { postMessage: post }, configurable: true });
      act(() => { window.dispatchEvent(new MessageEvent('message', { source: iframe.contentWindow, data: { type: 'ready' } })); });
      post.mockClear(); // ignore the ready-triggered render

      rerender(<PreviewFrame code="C.d" css="" stickyOffset={0} autoPreview={false} />); // edit
      act(() => { vi.advanceTimersByTime(2000); }); // well past PREVIEW_DEBOUNCE (500ms)

      // Auto-preview is OFF → no render posted for the edit.
      expect(post).not.toHaveBeenCalledWith(
        expect.objectContaining({ type: 'render', code: 'C.d' }), '*',
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it('switches HTML theme without revealing unsaved DSL when auto-preview is off', () => {
    const base = { css: '', stickyOffset: 0, autoPreview: false };
    const { container, rerender } = render(<PreviewFrame {...base} code="A.b" />);
    const iframe = container.querySelector('iframe') as HTMLIFrameElement;
    const post = vi.fn();
    Object.defineProperty(iframe, 'contentWindow', { value: { postMessage: post }, configurable: true });
    act(() => { window.dispatchEvent(new MessageEvent('message', { source: iframe.contentWindow, data: { type: 'ready' } })); });
    rerender(<PreviewFrame {...base} code="C.d" />);
    post.mockClear();
    rerender(<PreviewFrame {...base} code="C.d" theme="theme-clean-dark" />);

    expect(post).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'render', code: 'A.b', options: expect.objectContaining({ theme: 'theme-clean-dark', renderMode: 'html' }) }),
      '*',
    );
    expect(post).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'render', code: 'C.d' }), '*');
  });

  it('switches SVG theme without revealing unsaved DSL when auto-preview is off', () => {
    const base = { css: '', stickyOffset: 0, autoPreview: false, svgMode: true };
    const { container, rerender } = render(<PreviewFrame {...base} code="A.b" theme="theme-default" />);
    const iframe = container.querySelector('iframe') as HTMLIFrameElement;
    const post = vi.fn();
    Object.defineProperty(iframe, 'contentWindow', { value: { postMessage: post }, configurable: true });
    act(() => window.dispatchEvent(new MessageEvent('message', { source: iframe.contentWindow, data: { type: 'ready' } })));
    rerender(<PreviewFrame {...base} code="C.d" theme="theme-default" />);
    post.mockClear();
    rerender(<PreviewFrame {...base} code="C.d" theme="theme-dark" />);
    expect(post).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'render', code: 'A.b', options: expect.objectContaining({ theme: 'theme-dark', renderMode: 'svg' }) }),
      '*',
    );
  });

  it('with autoPreview OFF, the imperative render() forces a re-render of the current code', () => {
    const ref = createRef<PreviewHandle>();
    const { container, rerender } = render(
      <PreviewFrame ref={ref} code="A.b" css="" stickyOffset={0} autoPreview={false} />,
    );
    const iframe = container.querySelector('iframe') as HTMLIFrameElement;
    const post = vi.fn();
    Object.defineProperty(iframe, 'contentWindow', { value: { postMessage: post }, configurable: true });
    act(() => { window.dispatchEvent(new MessageEvent('message', { source: iframe.contentWindow, data: { type: 'ready' } })); });

    rerender(<PreviewFrame ref={ref} code="C.d" css="" stickyOffset={0} autoPreview={false} />); // edit (no auto render)
    post.mockClear();

    // Manual refresh → renders the LATEST code on demand.
    act(() => { ref.current!.render(); });
    expect(post).toHaveBeenCalledWith(expect.objectContaining({ type: 'render', code: 'C.d' }), '*');
  });

  it('with autoPreview ON (default), a code change re-renders after the debounce', () => {
    vi.useFakeTimers();
    try {
      const { container, rerender } = render(<PreviewFrame code="A.b" css="" stickyOffset={0} />);
      const iframe = container.querySelector('iframe') as HTMLIFrameElement;
      const post = vi.fn();
      Object.defineProperty(iframe, 'contentWindow', { value: { postMessage: post }, configurable: true });
      act(() => { window.dispatchEvent(new MessageEvent('message', { source: iframe.contentWindow, data: { type: 'ready' } })); });
      post.mockClear();

      rerender(<PreviewFrame code="C.d" css="" stickyOffset={0} />); // edit
      act(() => { vi.advanceTimersByTime(600); }); // past the 500ms debounce

      expect(post).toHaveBeenCalledWith(expect.objectContaining({ type: 'render', code: 'C.d' }), '*');
    } finally {
      vi.useRealTimers();
    }
  });

  it('render() is a no-op before the iframe reports ready', () => {
    const ref = createRef<PreviewHandle>();
    const { container } = render(<PreviewFrame ref={ref} code="A.b" css="" stickyOffset={0} autoPreview={false} />);
    const iframe = container.querySelector('iframe') as HTMLIFrameElement;
    const post = vi.fn();
    Object.defineProperty(iframe, 'contentWindow', { value: { postMessage: post }, configurable: true });
    // No 'ready' dispatched yet.
    act(() => { ref.current!.render(); });
    expect(post).not.toHaveBeenCalled();
  });

  it('routes error messages to onError', () => {
    const onError = vi.fn();
    const { container } = render(<PreviewFrame code="A.b" css="" stickyOffset={0} onError={onError} />);
    const iframe = container.querySelector('iframe') as HTMLIFrameElement;
    Object.defineProperty(iframe, 'contentWindow', { value: { postMessage: vi.fn() }, configurable: true });
    act(() => { window.dispatchEvent(new MessageEvent('message', { source: iframe.contentWindow, data: { type: 'error', message: 'boom' } })); });
    expect(onError).toHaveBeenCalledWith('boom');
  });

  // M05 embed: the srcdoc bakes the core-chrome suppression CSS ONLY when embed.
  // DISCRIMINATING: default (non-embed, jsdom has empty location.search) must NOT
  // carry it; an explicit embed prop must.
  it('bakes embed chrome-suppression CSS into the srcdoc only when embed', () => {
    const { container: plain } = render(<PreviewFrame code="A.b" css="" stickyOffset={0} />);
    expect(plain.querySelector('iframe')!.getAttribute('srcdoc')).not.toContain('zenuml-embed-suppress');

    const { container: embedded } = render(<PreviewFrame code="A.b" css="" stickyOffset={0} embed />);
    const srcdoc = embedded.querySelector('iframe')!.getAttribute('srcdoc')!;
    expect(srcdoc).toContain('id="zenuml-embed-suppress"');
    expect(srcdoc).toContain('.footer{display:none !important}');
  });

  // DISCRIMINATING (round-5): in embed mode, a 'contentSize' message must set BOTH
  // explicit pixel width and height on the iframe — width shrink-wraps the horizontal
  // stranding gap; height is the existing round-4 card-hugging. In non-embed mode the
  // message must be silently ignored (no style change, no crash).
  //
  // The width comes from .bg-skin-canvas.scrollWidth (the inline-block DiagramFrame
  // root — NOT from #diagram/docScrollWidth which equal the full iframe clientWidth).
  // Removing the 'contentSize' case from the switch OR wiring it to only set height
  // makes this test fail.
  it('in embed mode: contentSize message sets both iframe width and height', () => {
    const { container } = render(<PreviewFrame code="A.b" css="" stickyOffset={0} embed />);
    const iframe = container.querySelector('iframe') as HTMLIFrameElement;
    Object.defineProperty(iframe, 'contentWindow', { value: { postMessage: vi.fn() }, configurable: true });
    act(() => {
      window.dispatchEvent(new MessageEvent('message', { source: iframe.contentWindow, data: { type: 'contentSize', width: 265, height: 344 } }));
    });
    expect(iframe.style.width).toBe('265px');
    expect(iframe.style.height).toBe('344px');
  });

  it('desktop canvas uses the full natural diagram size so panning can reveal every edge', () => {
    const { container } = render(<PreviewFrame code="A.b" css="" stickyOffset={0} />);
    const iframe = container.querySelector('iframe') as HTMLIFrameElement;
    Object.defineProperty(iframe, 'contentWindow', { value: { postMessage: vi.fn() }, configurable: true });
    act(() => {
      window.dispatchEvent(new MessageEvent('message', { source: iframe.contentWindow, data: { type: 'contentSize', width: 265, height: 344 } }));
    });
    expect(iframe.style.width).toBe('265px');
    expect(iframe.style.height).toBe('344px');
    expect(iframe.style.transform).toBe('translate(0px, 0px) scale(1)');
  });

  it.each([
    { ctrlKey: true, cancelable: true },
    { ctrlKey: true, cancelable: false },
    { metaKey: true, cancelable: true },
  ])('reserves modified wheel events on the host canvas for the browser: %j', (modifiers) => {
    const { container } = render(<PreviewFrame code="A.b" css="" stickyOffset={0} />);
    const viewport = container.querySelector('[data-testid="preview-viewport"]')!;
    const canvasWheel = vi.fn((event: Event) => event.preventDefault());
    viewport.addEventListener('wheel', canvasWheel, true);

    const event = new WheelEvent('wheel', { deltaY: -120, bubbles: true, ...modifiers });
    viewport.dispatchEvent(event);

    expect(canvasWheel).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
    const plainWheel = new WheelEvent('wheel', { deltaY: -120, bubbles: true, cancelable: true });
    viewport.dispatchEvent(plainWheel);
    expect(canvasWheel).toHaveBeenCalledTimes(1);
    expect(plainWheel.defaultPrevented).toBe(true);
  });

  it('editor zoom: manual zoom scales the camera while keeping host scrollbars unscaled', () => {
    const onZoomChange = vi.fn();
    const { container } = render(
      <PreviewFrame code="A.b" css="" stickyOffset={0} zoom={{ kind: 'manual', scale: 2 }} onZoomChange={onZoomChange} />,
    );
    const iframe = container.querySelector('iframe') as HTMLIFrameElement;
    Object.defineProperty(iframe, 'contentWindow', { value: { postMessage: vi.fn() }, configurable: true });
    act(() => {
      window.dispatchEvent(new MessageEvent('message', { source: iframe.contentWindow, data: { type: 'contentSize', width: 400, height: 600 } }));
    });
    expect(iframe.style.transform).toBe('translate(0px, 0px) scale(2)');
    expect(iframe.style.transformOrigin).toBe('0 0');
    expect(iframe.style.width).toBe('400px');
    expect(iframe.style.height).toBe('600px');
    expect(iframe.closest('[data-testid="preview-viewport"]')).toHaveClass('overflow-auto');
    expect((iframe.closest('[data-testid="preview-viewport"]') as HTMLElement).style.transform).toBe('');
    expect(iframe).toHaveAttribute('scrolling', 'no');
    expect(onZoomChange).toHaveBeenLastCalledWith(2);
  });

  it('mobile zoom sends the latest content scale on ready and resets it for the desktop camera', () => {
    const props = { code: 'A.b', css: '', stickyOffset: 0 };
    const { container, rerender } = render(<PreviewFrame {...props} svgMode zoom={{ kind: 'manual', scale: 2 }} />);
    const iframe = container.querySelector('iframe') as HTMLIFrameElement;
    const post = vi.fn();
    Object.defineProperty(iframe, 'contentWindow', { value: { postMessage: post }, configurable: true });
    act(() => window.dispatchEvent(new MessageEvent('message', { source: iframe.contentWindow, data: { type: 'ready' } })));
    expect(post).toHaveBeenCalledWith({ type: 'updateZoom', scale: 2 }, '*');
    expect(iframe.style.transform).toBe('');
    rerender(<PreviewFrame {...props} svgMode zoom={{ kind: 'manual', scale: 0.5 }} />);
    expect(post).toHaveBeenLastCalledWith({ type: 'updateZoom', scale: 0.5 }, '*');
    rerender(<PreviewFrame {...props} zoom={{ kind: 'manual', scale: 2 }} />);
    expect(post).toHaveBeenCalledWith({ type: 'updateZoom', scale: 1 }, '*');
    expect(container.querySelector('iframe')).toBe(iframe);
  });

  // DISCRIMINATING: fit-width uses viewport width / diagram width (not height).
  it.each([false, true])('fit width uses its owning viewport, excluding native gutters (mobile: %s)', (svgMode) => {
    class FakeRO {
      constructor(private cb: ResizeObserverCallback) {}
      observe(el: Element) {
        Object.defineProperty(el, 'clientWidth', { value: 800, configurable: true });
        Object.defineProperty(el, 'clientHeight', { value: 300, configurable: true });
        this.cb([{ target: el } as ResizeObserverEntry], this as unknown as ResizeObserver);
      }
      unobserve() {}
      disconnect() {}
    }
    const prev = globalThis.ResizeObserver;
    globalThis.ResizeObserver = FakeRO as unknown as typeof ResizeObserver;
    try {
      const onZoomChange = vi.fn();
      const { container } = render(
        <PreviewFrame code="A.b" css="" stickyOffset={0} svgMode={svgMode} zoom={{ kind: 'fit-width' }} onZoomChange={onZoomChange} />,
      );
      const iframe = container.querySelector('iframe') as HTMLIFrameElement;
      Object.defineProperty(iframe, 'contentWindow', { value: { postMessage: vi.fn() }, configurable: true });
      act(() => {
        window.dispatchEvent(new MessageEvent('message', { source: iframe.contentWindow, data: { type: 'contentSize', width: 400, height: 600 } }));
      });
      expect(onZoomChange).toHaveBeenLastCalledWith(2);
      expect(container.querySelector('iframe')!.style.transform).toBe(svgMode ? '' : 'translate(0px, 0px) scale(2)');
      act(() => {
        window.dispatchEvent(new MessageEvent('message', { source: iframe.contentWindow, data: {
          type: 'contentSize', width: 400, height: 600, viewport: { width: 785, height: 300 },
        } }));
      });
      expect(onZoomChange).toHaveBeenLastCalledWith(svgMode ? 785 / 400 : 2);
    } finally {
      globalThis.ResizeObserver = prev;
    }
  });

  it('wheel zoom keeps the cursor anchor fixed, reports the scale, and reset works at an unchanged 100% command', () => {
    const onZoomChange = vi.fn();
    const props = { code: 'A.b', css: '', stickyOffset: 0, onZoomChange };
    const { container, getByTestId, rerender } = render(<PreviewFrame {...props} />);
    const iframe = container.querySelector('iframe')!;
    act(() => window.dispatchEvent(new MessageEvent('message', { source: iframe.contentWindow, data: { type: 'contentSize', width: 800, height: 600 } })));
    fireEvent.wheel(getByTestId('preview-viewport'), { clientX: 200, clientY: 100, deltaY: -Math.log(2) / 0.002 });
    expect(iframe.style.transform).toBe('translate(-200px, -100px) scale(2)');
    expect(onZoomChange).toHaveBeenLastCalledWith(2);
    // The inverse gesture returns both the scale AND anchor translation to zero.
    fireEvent.wheel(getByTestId('preview-viewport'), { clientX: 200, clientY: 100, deltaY: Math.log(2) / 0.002 });
    expect(iframe.style.transform).toBe('translate(0px, 0px) scale(1)');
    fireEvent.wheel(getByTestId('preview-viewport'), { clientX: 200, clientY: 100, deltaY: -Math.log(2) / 0.002 });
    rerender(<PreviewFrame {...props} zoom={{ kind: 'manual', scale: 1 }} />);
    expect(iframe.style.transform).toBe('translate(0px, 0px) scale(1)');
    expect(container.querySelector('iframe')).toBe(iframe);
    fireEvent.wheel(getByTestId('preview-viewport'), { clientX: 300, clientY: 150, deltaY: -Math.log(2) / 0.002 });
    expect(iframe.style.transform).toBe('translate(-300px, -150px) scale(2)');
  });

  it('keeps the first wheel anchor until 300ms after the last wheel, then picks a new anchor', () => {
    vi.useFakeTimers();
    try {
      const { container, getByTestId, unmount } = render(<PreviewFrame code="A.b" css="" stickyOffset={0} />);
      const iframe = container.querySelector('iframe')!;
      act(() => window.dispatchEvent(new MessageEvent('message', { source: iframe.contentWindow, data: { type: 'contentSize', width: 800, height: 600 } })));
      const viewport = getByTestId('preview-viewport');
      const delta = Math.log(2) / 0.002;
      fireEvent.wheel(viewport, { clientX: 100, clientY: 50, deltaY: -delta });
      expect(iframe.style.transform).toBe('translate(-100px, -50px) scale(2)');
      act(() => vi.advanceTimersByTime(200));
      fireEvent.wheel(viewport, { clientX: 300, clientY: 150, deltaY: -delta });
      expect(iframe.style.transform).toBe('translate(-300px, -150px) scale(4)');
      // More than 300ms since the first wheel, but only 200ms since the last.
      act(() => vi.advanceTimersByTime(200));
      fireEvent.wheel(viewport, { clientX: 500, clientY: 300, deltaY: delta });
      expect(iframe.style.transform).toBe('translate(-100px, -50px) scale(2)');
      act(() => vi.advanceTimersByTime(300));
      fireEvent.wheel(viewport, { clientX: 300, clientY: 200, deltaY: delta });
      expect(iframe.style.transform).toBe('translate(100px, 75px) scale(1)');
      unmount();
    } finally {
      vi.useRealTimers();
    }
  });

  it('normalizes line wheel units, clamps extreme zoom, and ignores editor controls inside the iframe', () => {
    const onZoomChange = vi.fn();
    const { container } = render(<PreviewFrame code="A.b" css="" stickyOffset={0} onZoomChange={onZoomChange} />);
    const iframe = container.querySelector('iframe')!;
    const doc = iframe.contentDocument!;
    const input = doc.createElement('input');
    doc.body.appendChild(input);
    fireEvent.wheel(input, { deltaY: -100 });
    expect(onZoomChange).toHaveBeenLastCalledWith(1);
    fireEvent.wheel(doc.body, { deltaY: -1, deltaMode: 1 });
    expect(onZoomChange).toHaveBeenLastCalledWith(Math.exp(0.032));
    fireEvent.wheel(doc.body, { deltaY: -10000 });
    expect(onZoomChange).toHaveBeenLastCalledWith(4);
    fireEvent.wheel(doc.body, { deltaY: 10000 });
    expect(onZoomChange).toHaveBeenLastCalledWith(0.25);
  });

  it('pauses pointer navigation without moving the canvas and resumes at the same scale', () => {
    const props = { code: 'A.b', css: '', stickyOffset: 0 };
    const { container, getByTestId, rerender } = render(<PreviewFrame {...props} />);
    const iframe = container.querySelector('iframe')!;
    act(() => window.dispatchEvent(new MessageEvent('message', { source: iframe.contentWindow, data: { type: 'contentSize', width: 800, height: 600 } })));
    const wheel = { clientX: 200, clientY: 100, deltaY: -Math.log(2) / 0.002 };
    fireEvent.wheel(getByTestId('preview-viewport'), wheel);
    const transform = iframe.style.transform;
    expect(transform).toBe('translate(-200px, -100px) scale(2)');
    rerender(<PreviewFrame {...props} navigationEnabled={false} />);
    expect(iframe.style.transform).toBe(transform);
    expect(getByTestId('preview-viewport').style.cursor).toBe('');
    const event = new WheelEvent('wheel', { ...wheel, bubbles: true, cancelable: true });
    act(() => iframe.contentDocument!.body.dispatchEvent(event));
    expect(event.defaultPrevented).toBe(false);
    fireEvent.wheel(getByTestId('preview-viewport'), wheel);
    expect(iframe.style.transform).toBe(transform);
    rerender(<PreviewFrame {...props} navigationEnabled />);
    expect(container.querySelector('iframe')).toBe(iframe);
    fireEvent.wheel(getByTestId('preview-viewport'), { ...wheel, clientX: 300, clientY: 200, deltaY: -wheel.deltaY });
    expect(iframe.style.transform).toBe('translate(50px, 50px) scale(1)');
  });

  it.each([1, 4])('continues a mouse press forwarded as pen moves and ends on pointer %i release', (releaseId) => {
    const { container } = render(<PreviewFrame code="A.b" css="" stickyOffset={0} />);
    const iframe = container.querySelector('iframe')!;
    const body = iframe.contentDocument!.body;
    act(() => window.dispatchEvent(new MessageEvent('message', { source: iframe.contentWindow, data: { type: 'contentSize', width: 800, height: 600 } })));
    fireEvent.pointerDown(body, { pointerType: 'mouse', pointerId: 1, button: 0, buttons: 1, clientX: 100, clientY: 80 });
    // Neither an unrelated touch nor a hovering pen belongs to this mouse drag.
    fireEvent.pointerMove(body, { pointerType: 'touch', pointerId: 4, buttons: 1, clientX: 160, clientY: 120 });
    fireEvent.pointerMove(body, { pointerType: 'pen', pointerId: 4, buttons: 0, clientX: 160, clientY: 120 });
    expect(iframe.style.transform).toBe('translate(0px, 0px) scale(1)');
    fireEvent.pointerMove(body, { pointerType: 'pen', pointerId: 4, buttons: 1, clientX: 160, clientY: 120 });
    expect(iframe.style.transform).toBe('translate(60px, 40px) scale(1)');
    fireEvent.pointerUp(body, { pointerType: releaseId === 1 ? 'mouse' : 'pen', pointerId: releaseId, button: 0, buttons: 0 });
    fireEvent.pointerMove(body, { pointerType: 'pen', pointerId: 4, buttons: 1, clientX: 220, clientY: 200 });
    expect(iframe.style.transform).toBe('translate(60px, 40px) scale(1)');
  });

  it.each([
    { fit: false, navigationEnabled: false },
    { fit: false, navigationEnabled: true },
    { fit: true, navigationEnabled: false },
    { fit: true, navigationEnabled: true },
  ])('temporarily pans with the middle button and restores the cursor: %j', (mode) => {
    const { container, getByTestId } = render(<PreviewFrame code="A.b" css="" stickyOffset={0} {...mode} />);
    const iframe = container.querySelector('iframe')!;
    const doc = iframe.contentDocument!;
    const viewport = getByTestId('preview-viewport');
    act(() => window.dispatchEvent(new MessageEvent('message', { source: iframe.contentWindow, data: { type: 'contentSize', width: 800, height: 600 } })));
    const originalCursor = viewport.style.cursor;
    const down = new PointerEvent('pointerdown', { pointerType: 'mouse', pointerId: 7, button: 1, buttons: 4, clientX: 100, clientY: 80, screenX: 400, screenY: 300, bubbles: true, cancelable: true });
    act(() => doc.body.dispatchEvent(down));
    expect(down.defaultPrevented).toBe(false);
    expect(viewport.style.cursor).toBe('grabbing');
    expect(iframe.style.cursor).toBe('grabbing');
    expect(doc.body.style.cursor).toBe('grabbing');
    expect(document.querySelector('[data-preview-hand-cursor]')).toBeNull();
    expect(doc.documentElement).toHaveAttribute('data-preview-dragging');
    const nativeMouseDown = vi.fn();
    doc.body.addEventListener('mousedown', nativeMouseDown, { once: true });
    const mouseDown = new MouseEvent('mousedown', { button: 1, buttons: 4, bubbles: true, cancelable: true });
    act(() => doc.body.dispatchEvent(mouseDown));
    expect(mouseDown.defaultPrevented).toBe(true);
    expect(nativeMouseDown).not.toHaveBeenCalled();
    doc.body.removeEventListener('mousedown', nativeMouseDown);
    fireEvent.pointerMove(doc.body, { pointerType: 'mouse', pointerId: 7, buttons: 4, clientX: 160, clientY: 120, screenX: 470, screenY: 345 });
    expect(iframe.style.transform).toBe('translate(70px, 45px) scale(1)');
    expect(document.querySelector('[data-preview-hand-cursor]')).toBeNull();
    fireEvent.pointerUp(doc.body, { pointerType: 'mouse', pointerId: 7, button: 1, buttons: 0 });
    expect(viewport.style.cursor).toBe(originalCursor);
    expect(doc.documentElement.hasAttribute('data-preview-dragging')).toBe(false);
    expect(document.querySelector('[data-preview-hand-cursor]')).toBeNull();
    const auxClick = new MouseEvent('auxclick', { button: 1, bubbles: true, cancelable: true });
    act(() => doc.body.dispatchEvent(auxClick));
    expect(auxClick.defaultPrevented).toBe(true);
    // Releasing the middle button ends navigation even when another button moves.
    fireEvent.pointerMove(doc.body, { pointerType: 'mouse', pointerId: 7, buttons: 1, clientX: 240, clientY: 180 });
    expect(iframe.style.transform).toBe('translate(70px, 45px) scale(1)');
  });

  it('tracks a middle-button drag on the host document without pointer capture', () => {
    const { container } = render(<PreviewFrame code="A.b" css="" stickyOffset={0} navigationEnabled={false} />);
    const iframe = container.querySelector('iframe')!;
    const frameDocument = iframe.contentDocument!;
    const target = frameDocument.createElement('span');
    frameDocument.body.appendChild(target);
    const setPointerCapture = vi.fn();
    Object.defineProperty(target, 'setPointerCapture', { configurable: true, value: setPointerCapture });
    act(() => window.dispatchEvent(new MessageEvent('message', {
      source: iframe.contentWindow,
      data: { type: 'contentSize', width: 800, height: 600 },
    })));

    const down = new PointerEvent('pointerdown', {
      pointerType: 'mouse', pointerId: 31, button: 1, buttons: 4,
      clientX: 100, clientY: 80, screenX: 400, screenY: 300,
      bubbles: true, cancelable: true,
    });
    act(() => target.dispatchEvent(down));
    expect(down.defaultPrevented).toBe(false);
    expect(setPointerCapture).not.toHaveBeenCalled();
    expect(document.documentElement).toHaveAttribute('data-preview-dragging');
    expect(frameDocument.documentElement).toHaveAttribute('data-preview-dragging');
    expect(document.querySelector('[data-preview-hand-cursor]')).toBeNull();

    act(() => document.body.dispatchEvent(new PointerEvent('pointermove', {
      pointerType: 'mouse', pointerId: 31, button: -1, buttons: 4,
      clientX: 170, clientY: 125, screenX: 470, screenY: 345,
      bubbles: true, cancelable: true,
    })));
    expect(iframe.style.transform).toBe('translate(70px, 45px) scale(1)');
    expect(document.documentElement).toHaveAttribute('data-preview-dragging');
    expect(frameDocument.documentElement).toHaveAttribute('data-preview-dragging');
    expect(document.querySelector('[data-preview-hand-cursor]')).toBeNull();

    act(() => document.body.dispatchEvent(new PointerEvent('pointerup', {
      pointerType: 'mouse', pointerId: 31, button: 1, buttons: 0, bubbles: true,
    })));
    expect(document.documentElement.hasAttribute('data-preview-dragging')).toBe(false);
    expect(frameDocument.documentElement.hasAttribute('data-preview-dragging')).toBe(false);
    expect(document.querySelector('[data-preview-hand-cursor]')).toBeNull();
  });

  it('keeps the middle-button hand cursor on a mouse-to-pen continuation until forwarded pointerup', () => {
    const { container } = render(<PreviewFrame code="A.b" css="" stickyOffset={0} navigationEnabled={false} />);
    const iframe = container.querySelector('iframe')!;
    const body = iframe.contentDocument!.body;
    act(() => window.dispatchEvent(new MessageEvent('message', { source: iframe.contentWindow, data: { type: 'contentSize', width: 800, height: 600 } })));
    fireEvent.pointerDown(body, { pointerType: 'mouse', pointerId: 1, button: 1, buttons: 4, clientX: 100, clientY: 80 });
    expect(document.querySelector('[data-preview-hand-cursor]')).toBeNull();
    fireEvent.pointerMove(body, { pointerType: 'pen', pointerId: 4, buttons: 1, clientX: 160, clientY: 120 });
    expect(iframe.style.transform).toBe('translate(0px, 0px) scale(1)');
    fireEvent.pointerMove(body, { pointerType: 'pen', pointerId: 4, buttons: 4, clientX: 160, clientY: 120 });
    expect(iframe.style.transform).toBe('translate(60px, 40px) scale(1)');
    fireEvent.pointerUp(body, { pointerType: 'pen', pointerId: 4, button: 1, buttons: 0 });
    expect(iframe.contentDocument!.documentElement.hasAttribute('data-preview-dragging')).toBe(false);
    expect(document.querySelector('[data-preview-hand-cursor]')).toBeNull();
  });

  it('sets the captured target and iframe cursor immediately and restores their original styles', () => {
    const { container } = render(<PreviewFrame code="A.b" css="" stickyOffset={0} navigationEnabled={false} />);
    const iframe = container.querySelector('iframe')!;
    const doc = iframe.contentDocument!;
    const target = doc.createElement('span');
    target.style.setProperty('cursor', 'text', 'important');
    doc.body.appendChild(target);
    iframe.style.cursor = 'crosshair';
    fireEvent.pointerDown(target, { pointerType: 'mouse', pointerId: 1, button: 1, buttons: 4 });
    expect(target.style.cursor).toBe('grabbing');
    expect(target.style.getPropertyPriority('cursor')).toBe('important');
    expect(iframe.style.cursor).toBe('grabbing');
    expect(iframe.style.getPropertyPriority('cursor')).toBe('important');
    expect(document.querySelector('[data-preview-hand-cursor]')).toBeNull();
    fireEvent.pointerMove(target, { pointerType: 'mouse', pointerId: 1, buttons: 4, clientX: 60, clientY: 40 });
    fireEvent.pointerUp(target, { pointerType: 'mouse', pointerId: 1, button: 1, buttons: 0 });
    expect(target.style.cursor).toBe('text');
    expect(target.style.getPropertyPriority('cursor')).toBe('important');
    expect(iframe.style.cursor).toBe('crosshair');
    expect(iframe.style.getPropertyPriority('cursor')).toBe('');
    expect(document.querySelector('[data-preview-hand-cursor]')).toBeNull();
    expect(doc.documentElement.hasAttribute('data-preview-dragging')).toBe(false);
  });

  it.each(['cancel', 'unmount'] as const)('cleans up the middle-button hand cursor on %s', (end) => {
    const { container, unmount } = render(<PreviewFrame code="A.b" css="" stickyOffset={0} navigationEnabled={false} />);
    const iframe = container.querySelector('iframe')!;
    const doc = iframe.contentDocument!;
    const body = doc.body;
    const viewport = container.querySelector<HTMLElement>('[data-testid="preview-viewport"]')!;
    const originalBodyCursor = body.style.cursor;
    const originalIframeCursor = iframe.style.cursor;
    const originalViewportCursor = viewport.style.cursor;
    fireEvent.pointerDown(body, { pointerType: 'mouse', pointerId: 9, button: 1, buttons: 4, clientX: 100, clientY: 80 });
    expect(document.querySelector('[data-preview-hand-cursor]')).toBeNull();
    expect(doc.documentElement).toHaveAttribute('data-preview-dragging');

    if (end === 'cancel') {
      fireEvent.pointerCancel(body, { pointerType: 'mouse', pointerId: 9, button: 1, buttons: 0 });
    } else {
      unmount();
    }
    expect(document.querySelector('[data-preview-hand-cursor]')).toBeNull();
    expect(doc.documentElement.hasAttribute('data-preview-dragging')).toBe(false);
    expect(body.style.cursor).toBe(originalBodyCursor);
    expect(iframe.style.cursor).toBe(originalIframeCursor);
    expect(container.querySelector<HTMLElement>('[data-testid="preview-viewport"]')?.style.cursor ?? '').toBe(originalViewportCursor);
  });

  it('uses stable screen deltas when captured iframe-local coordinates lag its camera transform', () => {
    const { container } = render(<PreviewFrame code="A.b" css="" stickyOffset={0} navigationEnabled={false} />);
    const iframe = container.querySelector('iframe')!;
    const body = iframe.contentDocument!.body;
    act(() => window.dispatchEvent(new MessageEvent('message', { source: iframe.contentWindow, data: { type: 'contentSize', width: 800, height: 600 } })));
    fireEvent.pointerDown(body, { pointerType: 'mouse', pointerId: 1, button: 1, buttons: 4, clientX: 100, clientY: 80, screenX: 400, screenY: 300 });
    fireEvent.pointerMove(body, { pointerType: 'mouse', pointerId: 1, buttons: 4, clientX: 150, clientY: 110, screenX: 450, screenY: 330 });
    expect(iframe.style.transform).toBe('translate(50px, 30px) scale(1)');
    vi.spyOn(iframe, 'getBoundingClientRect').mockReturnValue(new DOMRect(50, 30, 800, 600));
    fireEvent.pointerMove(body, { pointerType: 'mouse', pointerId: 1, buttons: 4, clientX: 160, clientY: 120, screenX: 460, screenY: 340 });
    expect(iframe.style.transform).toBe('translate(60px, 40px) scale(1)');
    fireEvent.pointerUp(body, { pointerType: 'mouse', pointerId: 1, button: 1, buttons: 0 });
  });

  it('keeps the temporary hand held through wheel zoom and rebases the next pan', () => {
    const { container, getByTestId } = render(<PreviewFrame code="A.b" css="" stickyOffset={0} navigationEnabled={false} />);
    const iframe = container.querySelector('iframe')!;
    const viewport = getByTestId('preview-viewport');
    act(() => window.dispatchEvent(new MessageEvent('message', { source: iframe.contentWindow, data: { type: 'contentSize', width: 800, height: 600 } })));
    fireEvent.pointerDown(viewport, { pointerType: 'mouse', pointerId: 1, button: 1, buttons: 4, clientX: 100, clientY: 80 });
    fireEvent.pointerMove(viewport, { pointerType: 'mouse', pointerId: 1, buttons: 4, clientX: 160, clientY: 120 });
    fireEvent.wheel(viewport, { clientX: 160, clientY: 120, deltaY: -Math.log(2) / 0.002 });
    expect(iframe.style.transform).toBe('translate(-40px, -40px) scale(2)');
    expect(viewport.style.cursor).toBe('grabbing');
    fireEvent.pointerMove(viewport, { pointerType: 'mouse', pointerId: 1, buttons: 4, clientX: 170, clientY: 130 });
    expect(iframe.style.transform).toBe('translate(-30px, -30px) scale(2)');
    fireEvent.pointerUp(viewport, { pointerType: 'mouse', pointerId: 1, button: 1, buttons: 0 });
    fireEvent.wheel(viewport, { deltaY: -100 });
    expect(iframe.style.transform).toBe('translate(-30px, -30px) scale(2)');
  });

  it('does not start temporary middle-button navigation from an input', () => {
    const { container } = render(<PreviewFrame code="A.b" css="" stickyOffset={0} navigationEnabled={false} />);
    const iframe = container.querySelector('iframe')!;
    const doc = iframe.contentDocument!;
    const input = doc.createElement('input');
    doc.body.appendChild(input);
    act(() => window.dispatchEvent(new MessageEvent('message', { source: iframe.contentWindow, data: { type: 'contentSize', width: 800, height: 600 } })));
    fireEvent.pointerDown(input, { pointerType: 'mouse', pointerId: 1, button: 1, buttons: 4, clientX: 100, clientY: 80 });
    fireEvent.pointerMove(doc.body, { pointerType: 'mouse', pointerId: 1, buttons: 4, clientX: 160, clientY: 120 });
    expect(iframe.style.transform).toBe('translate(0px, 0px) scale(1)');
    expect(doc.documentElement.hasAttribute('data-preview-dragging')).toBe(false);
  });

  it.each(['default', 'pointer', 'text'])('does not start panning from a %s cursor', (cursor) => {
    const { container } = render(<PreviewFrame code="A.b" css="" stickyOffset={0} />);
    const iframe = container.querySelector('iframe')!;
    const target = iframe.contentDocument!.createElement('div');
    target.style.cursor = cursor;
    iframe.contentDocument!.body.appendChild(target);
    act(() => window.dispatchEvent(new MessageEvent('message', { source: iframe.contentWindow, data: { type: 'contentSize', width: 800, height: 600 } })));
    fireEvent.pointerDown(target, { pointerType: 'mouse', pointerId: 1, button: 0, buttons: 1, clientX: 100, clientY: 80 });
    fireEvent.pointerMove(target, { pointerType: 'mouse', pointerId: 1, buttons: 1, clientX: 160, clientY: 120 });
    fireEvent.pointerMove(target, { pointerType: 'pen', pointerId: 4, buttons: 1, clientX: 160, clientY: 120 });
    fireEvent.pointerUp(target, { pointerType: 'mouse', pointerId: 1, button: 0, buttons: 0 });
    expect(iframe.style.transform).toBe('translate(0px, 0px) scale(1)');
  });

  it.each([{ embed: true }, { fit: true, navigationEnabled: false }, { svgMode: true }])('leaves native wheel behavior alone when hand navigation is unavailable: %j', (mode) => {
    const { container } = render(<PreviewFrame code="A.b" css="" stickyOffset={0} {...mode} />);
    const event = new WheelEvent('wheel', { deltaY: -100, bubbles: true, cancelable: true });
    act(() => container.querySelector('iframe')!.contentDocument!.body.dispatchEvent(event));
    expect(event.defaultPrevented).toBe(false);
  });

  it('does not carry desktop gesture zoom into the mobile SVG preview', () => {
    const props = { code: 'A.b', css: '', stickyOffset: 0 };
    const { container, getByTestId, rerender } = render(<PreviewFrame {...props} />);
    act(() => window.dispatchEvent(new MessageEvent('message', {
      source: container.querySelector('iframe')!.contentWindow,
      data: { type: 'contentSize', width: 800, height: 600 },
    })));
    fireEvent.wheel(getByTestId('preview-viewport'), { deltaY: -Math.log(2) / 0.002 });
    expect(container.querySelector('iframe')!.style.transform).toBe('translate(0px, 0px) scale(2)');
    rerender(<PreviewFrame {...props} svgMode />);
    expect(container.querySelector('iframe')!.style.transform).toBe('');
    rerender(<PreviewFrame {...props} />);
    expect(container.querySelector('iframe')!.style.transform).toBe('translate(0px, 0px) scale(2)');
  });

  it('editor zoom: present (fit) mode ignores the editor zoom', () => {
    const { container } = render(
      <PreviewFrame code="A.b" css="" stickyOffset={0} fit zoom={{ kind: 'manual', scale: 2 }} />,
    );
    const iframe = container.querySelector('iframe') as HTMLIFrameElement;
    expect(iframe.style.transform).toBe('');
    expect(iframe.className).toContain('h-full');
  });

  it('inherits hand navigation in Present and restores the editor camera on Exit', () => {
    const props = { code: 'A.b', css: '', stickyOffset: 0 };
    const { container, getByTestId, rerender } = render(<PreviewFrame {...props} />);
    const iframe = container.querySelector('iframe')!;
    const viewport = getByTestId('preview-viewport');
    const body = iframe.contentDocument!.body;
    const delta = -Math.log(2) / 0.002;
    act(() => window.dispatchEvent(new MessageEvent('message', { source: iframe.contentWindow, data: { type: 'contentSize', width: 800, height: 600 } })));
    fireEvent.wheel(viewport, { clientX: 100, clientY: 50, deltaY: delta });
    const editorCamera = iframe.style.transform;
    expect(editorCamera).toBe('translate(-100px, -50px) scale(2)');

    rerender(<PreviewFrame {...props} fit />);
    expect(iframe.style.transform).toBe('translate(0px, 0px) scale(1)');
    fireEvent.pointerDown(body, { pointerType: 'mouse', pointerId: 1, button: 0, buttons: 1, clientX: 40, clientY: 30 });
    fireEvent.pointerMove(body, { pointerType: 'mouse', pointerId: 1, buttons: 1, clientX: 70, clientY: 50 });
    fireEvent.pointerUp(body, { pointerType: 'mouse', pointerId: 1, button: 0, buttons: 0 });
    expect(iframe.style.transform).toBe('translate(30px, 20px) scale(1)');
    fireEvent.wheel(viewport, { clientX: 200, clientY: 100, deltaY: delta });
    expect(iframe.style.transform).toBe('translate(-140px, -60px) scale(2)');

    rerender(<PreviewFrame {...props} />);
    expect(iframe.style.transform).toBe(editorCamera);
    rerender(<PreviewFrame {...props} fit />);
    expect(iframe.style.transform).toBe('translate(0px, 0px) scale(1)');
    expect(container.querySelector('iframe')).toBe(iframe);
  });

  // PHASE 2 fit: when `fit` AND a contentSize arrives, the iframe is sized to its
  // natural px and gets a centered camera transform. In jsdom ResizeObserver is an
  // inert stub and the wrapper has no layout (clientWidth 0) → the guarded measure
  // falls back to scale(1). Proves the message is HONORED in non-embed fit mode.
  it('in fit mode: contentSize sizes the iframe to natural px + applies a centered transform (RO-absent fallback = scale 1)', () => {
    const { container } = render(<PreviewFrame code="A.b" css="" stickyOffset={0} fit />);
    const iframe = container.querySelector('iframe') as HTMLIFrameElement;
    Object.defineProperty(iframe, 'contentWindow', { value: { postMessage: vi.fn() }, configurable: true });
    act(() => {
      window.dispatchEvent(new MessageEvent('message', { source: iframe.contentWindow, data: { type: 'contentSize', width: 400, height: 300 } }));
    });
    expect(iframe.style.width).toBe('400px');
    expect(iframe.style.height).toBe('300px');
    expect(iframe.style.transform).toBe('translate(0px, 0px) scale(1)');
    expect(iframe.style.transformOrigin).toBe('0 0');
  });

  it.each([
    { width: 400, height: 200, scale: 0.5 },
    { width: 2000, height: 1000, scale: 0.1 },
  ])('centers a fitted $width×$height diagram and zooms smoothly from scale $scale', ({ width, height, scale }) => {
    const observed: Element[] = [];
    class FakeRO {
      constructor(private cb: ResizeObserverCallback) {}
      observe(el: Element) {
        observed.push(el);
        // Make the wrapper report a measurable size smaller than the diagram.
        Object.defineProperty(el, 'clientWidth', { value: 200, configurable: true });
        Object.defineProperty(el, 'clientHeight', { value: 150, configurable: true });
        this.cb([{ target: el } as ResizeObserverEntry], this as unknown as ResizeObserver);
      }
      unobserve() {}
      disconnect() {}
    }
    const prev = globalThis.ResizeObserver;
    globalThis.ResizeObserver = FakeRO as unknown as typeof ResizeObserver;
    try {
      const { container, getByTestId } = render(<PreviewFrame code="A.b" css="" stickyOffset={0} fit />);
      const iframe = container.querySelector('iframe') as HTMLIFrameElement;
      Object.defineProperty(iframe, 'contentWindow', { value: { postMessage: vi.fn() }, configurable: true });
      act(() => {
        window.dispatchEvent(new MessageEvent('message', { source: iframe.contentWindow, data: { type: 'contentSize', width, height } }));
      });
      expect(observed.length).toBeGreaterThan(0);
      expect(iframe.style.transform).toBe(`translate(0px, 25px) scale(${scale})`);
      fireEvent.wheel(getByTestId('preview-viewport'), { clientX: 100, clientY: 75, deltaY: -Math.log(2) / 0.002 });
      expect(iframe.style.transform).toBe(`translate(-100px, -25px) scale(${scale * 2})`);
      fireEvent.wheel(getByTestId('preview-viewport'), { clientX: 100, clientY: 75, deltaY: Math.log(2) / 0.002 });
      expect(iframe.style.transform).toBe(`translate(0px, 25px) scale(${scale})`);
    } finally {
      globalThis.ResizeObserver = prev;
    }
  });

  // GUARD: a missing ResizeObserver must not crash and must leave scale at 1.
  it('in fit mode: missing ResizeObserver does not crash (scale stays 1)', () => {
    const prev = globalThis.ResizeObserver;
    // @ts-expect-error intentionally remove for the feature-detect path
    delete globalThis.ResizeObserver;
    try {
      const { container } = render(<PreviewFrame code="A.b" css="" stickyOffset={0} fit />);
      const iframe = container.querySelector('iframe') as HTMLIFrameElement;
      Object.defineProperty(iframe, 'contentWindow', { value: { postMessage: vi.fn() }, configurable: true });
      act(() => {
        window.dispatchEvent(new MessageEvent('message', { source: iframe.contentWindow, data: { type: 'contentSize', width: 400, height: 300 } }));
      });
      expect(iframe.style.width).toBe('400px');
      expect(iframe.style.transform).toBe('translate(0px, 0px) scale(1)');
    } finally {
      globalThis.ResizeObserver = prev;
    }
  });

  // Embed must stay byte-identical even if `fit` is somehow also set: embed wins.
  it('embed sizing is unchanged when fit is also true (embed branch wins)', () => {
    const { container } = render(<PreviewFrame code="A.b" css="" stickyOffset={0} embed fit />);
    const iframe = container.querySelector('iframe') as HTMLIFrameElement;
    Object.defineProperty(iframe, 'contentWindow', { value: { postMessage: vi.fn() }, configurable: true });
    act(() => {
      window.dispatchEvent(new MessageEvent('message', { source: iframe.contentWindow, data: { type: 'contentSize', width: 265, height: 344 } }));
    });
    expect(iframe.style.width).toBe('265px');
    expect(iframe.style.height).toBe('344px');
    expect(iframe.style.transform).toBe('');
    expect(iframe.className).toBe('border-0');
  });

  // ---- SVG render mode (mobile) ----
  // On mobile the HTML diagram overflows the narrow viewport (fixed-px layout, no
  // reflow). svgMode tells the iframe to render the native vector SVG instead, which
  // fits-to-width and shows the full diagram. The host signals it via renderMode.
  it('sends renderMode "svg" in the render options when svgMode is set', () => {
    const { container } = render(<PreviewFrame code="A.b" css="" stickyOffset={0} svgMode />);
    const iframe = container.querySelector('iframe') as HTMLIFrameElement;
    const post = vi.fn();
    Object.defineProperty(iframe, 'contentWindow', { value: { postMessage: post }, configurable: true });
    act(() => { window.dispatchEvent(new MessageEvent('message', { source: iframe.contentWindow, data: { type: 'ready' } })); });
    expect(post).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'render', options: expect.objectContaining({ renderMode: 'svg' }) }),
      '*',
    );
  });

  it('defaults renderMode to "html" when svgMode is not set', () => {
    const { container } = render(<PreviewFrame code="A.b" css="" stickyOffset={0} />);
    const iframe = container.querySelector('iframe') as HTMLIFrameElement;
    const post = vi.fn();
    Object.defineProperty(iframe, 'contentWindow', { value: { postMessage: post }, configurable: true });
    act(() => { window.dispatchEvent(new MessageEvent('message', { source: iframe.contentWindow, data: { type: 'ready' } })); });
    expect(post).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'render', options: expect.objectContaining({ renderMode: 'html' }) }),
      '*',
    );
  });

  // ---- Acknowledged render delivery (WebKit dropped-postMessage fix) ----
  // WebKit/Safari silently drops a single fire-and-forget render postMessage to the
  // srcdoc iframe under tight prod timing, so the preview never re-renders after first
  // paint. Each render carries a token; the iframe echoes it in `rendered`; an unacked
  // render is re-posted.
  it('render messages carry a token', () => {
    const { container } = render(<PreviewFrame code="A.b" css="" stickyOffset={0} />);
    const iframe = container.querySelector('iframe') as HTMLIFrameElement;
    const post = vi.fn();
    Object.defineProperty(iframe, 'contentWindow', { value: { postMessage: post }, configurable: true });
    act(() => { window.dispatchEvent(new MessageEvent('message', { source: iframe.contentWindow, data: { type: 'ready' } })); });
    expect(post).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'render', token: expect.any(Number) }),
      '*',
    );
  });

  it('re-posts the render when no "rendered" ack arrives (dropped-message resilience)', () => {
    vi.useFakeTimers();
    try {
      const { container } = render(<PreviewFrame code="A.b" css="" stickyOffset={0} />);
      const iframe = container.querySelector('iframe') as HTMLIFrameElement;
      const post = vi.fn();
      Object.defineProperty(iframe, 'contentWindow', { value: { postMessage: post }, configurable: true });
      act(() => { window.dispatchEvent(new MessageEvent('message', { source: iframe.contentWindow, data: { type: 'ready' } })); });
      // The first render was posted with a token; capture it.
      const firstRender = post.mock.calls.find((c) => (c[0] as { type: string }).type === 'render')![0] as { token: number };
      post.mockClear();
      // No ack within the ack window → the same token is re-posted.
      act(() => { vi.advanceTimersByTime(300); });
      expect(post).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'render', token: firstRender.token }),
        '*',
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it('stops retrying once a matching "rendered" ack arrives', () => {
    vi.useFakeTimers();
    try {
      const { container } = render(<PreviewFrame code="A.b" css="" stickyOffset={0} />);
      const iframe = container.querySelector('iframe') as HTMLIFrameElement;
      const post = vi.fn();
      Object.defineProperty(iframe, 'contentWindow', { value: { postMessage: post }, configurable: true });
      act(() => { window.dispatchEvent(new MessageEvent('message', { source: iframe.contentWindow, data: { type: 'ready' } })); });
      const firstRender = post.mock.calls.find((c) => (c[0] as { type: string }).type === 'render')![0] as { token: number };
      // Iframe acks the render → no further re-posts.
      act(() => { window.dispatchEvent(new MessageEvent('message', { source: iframe.contentWindow, data: { type: 'rendered', token: firstRender.token } })); });
      post.mockClear();
      act(() => { vi.advanceTimersByTime(2000); });
      expect(post).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'render' }), '*');
    } finally {
      vi.useRealTimers();
    }
  });

  it('accepts a slow committed render after the delivery retry budget is exhausted', () => {
    vi.useFakeTimers();
    try {
      const ref = createRef<PreviewHandle>();
      const { container } = render(<PreviewFrame ref={ref} code="A.b" css="" stickyOffset={0} />);
      const iframe = container.querySelector('iframe') as HTMLIFrameElement;
      const post = vi.fn();
      Object.defineProperty(iframe, 'contentWindow', { value: { postMessage: post }, configurable: true });
      act(() => window.dispatchEvent(new MessageEvent('message', { source: iframe.contentWindow, data: { type: 'ready' } })));
      const token = post.mock.calls.find(([message]) => message.type === 'render')![0].token;
      act(() => vi.advanceTimersByTime(2000));
      act(() => window.dispatchEvent(new MessageEvent('message', { source: iframe.contentWindow, data: { type: 'rendered', token } })));
      expect(ref.current?.getExportSnapshot()).toMatchObject({ code: 'A.b' });
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps the iframe transparent and independent of document CSS and theme without remounting', () => {
    const { container, rerender } = render(<PreviewFrame code="A.b" css="" stickyOffset={0} theme="theme-dark" />);
    const iframe = container.querySelector('iframe') as HTMLIFrameElement;
    const post = vi.fn();
    Object.defineProperty(iframe, 'contentWindow', { value: { postMessage: post }, configurable: true });
    const emit = (data: unknown) => act(() => window.dispatchEvent(new MessageEvent('message', { source: iframe.contentWindow, data })));
    emit({ type: 'ready' });
    expect(iframe.style.backgroundColor).toBe('transparent');
    expect(iframe.style.colorScheme).toBe('normal');
    post.mockClear();
    rerender(<PreviewFrame code="A.b" css="#diagram .bg-skin-canvas{background:#fff}" stickyOffset={0} theme="theme-default" />);
    expect(container.querySelector('iframe')).toBe(iframe);
    expect(post).toHaveBeenCalledWith(expect.objectContaining({ type: 'updateCss', css: expect.stringContaining('#fff') }), '*');
    expect(post.mock.calls.filter(([message]) => message.type === 'surface' || message.type === 'updateBacking')).toHaveLength(0);
    expect(iframe.style.backgroundColor).toBe('transparent');
    expect(iframe.style.colorScheme).toBe('normal');
  });

  it('seeds dark theme and SoftDark frame roles before core loads', () => {
    const { container, rerender } = render(<PreviewFrame code="A.b" css="" stickyOffset={0} theme="theme-dark" />);
    const iframe = container.querySelector('iframe')!;
    const srcdoc = iframe.getAttribute('srcdoc')!;
    expect(srcdoc).toContain('data-zenuml-initial-theme="theme-dark"');
    expect(srcdoc).toContain('id="zenuml-host-backing">html,body{background:transparent}');
    expect(decodeURIComponent(srcdoc)).toContain('"frameBg":"#343F4B"');
    expect(decodeURIComponent(srcdoc)).not.toContain('"canvasBg"');
    rerender(<PreviewFrame code="A.b" css="" stickyOffset={0} theme="theme-default" />);
    expect(container.querySelector('iframe')).toBe(iframe);
  });

  it('re-renders with svg mode when svgMode flips on after ready (e.g. rotate to a narrow viewport)', () => {
    const { container, rerender } = render(<PreviewFrame code="A.b" css="" stickyOffset={0} svgMode={false} />);
    const iframe = container.querySelector('iframe') as HTMLIFrameElement;
    const post = vi.fn();
    Object.defineProperty(iframe, 'contentWindow', { value: { postMessage: post }, configurable: true });
    act(() => { window.dispatchEvent(new MessageEvent('message', { source: iframe.contentWindow, data: { type: 'ready' } })); });
    post.mockClear();
    vi.useFakeTimers();
    rerender(<PreviewFrame code="A.b" css="" stickyOffset={0} svgMode />);
    act(() => { vi.runAllTimers(); });
    vi.useRealTimers();
    expect(post).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'render', options: expect.objectContaining({ renderMode: 'svg' }) }),
      '*',
    );
  });
});
