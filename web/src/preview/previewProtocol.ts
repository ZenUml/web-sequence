// Typed host<->iframe protocol for the ZenUML preview (roadmap §5).
// The iframe is a same-origin srcdoc; messages are validated by `type`.
export interface RenderOptions {
  enableMultiTheme: false;
  // The participant editor is available only in the normal HTML editor preview.
  // Explicit false also resets core's stored flag when switching modes.
  enableParticipantStyleEditing: boolean;
  theme: 'theme-default' | 'theme-dark' | 'theme-clean-dark' | 'theme-darcula'
    // Bundled style templates. @zenuml/core draws these only in renderToSvg.
    | 'theme-ws-blue' | 'theme-ws-black-white' | 'theme-ws-star-uml';
  /** Semantic document colors understood by core releases with the surface API. */
  palette?: Record<string, string>;
  stickyOffset: number; // from the host router search params — NOT window.location inside the iframe
  // Renderer selection. 'html' (default) = @zenuml/core's interactive React diagram.
  // 'svg' = the native vector SVG (renderToSvg), used on mobile where the fixed-px HTML
  // layout overflows the narrow viewport; the SVG fits-to-width and shows the full diagram.
  renderMode?: 'html' | 'svg';
  // SVG sizing. 'fit-width' (default, phone) scales the SVG to the frame width;
  // 'natural' keeps its intrinsic size so the desktop camera can zoom and pan it.
  svgLayout?: 'fit-width' | 'natural';
}

/** Themes that only @zenuml/core's SVG renderer draws. */
export function themeNeedsSvg(theme: RenderOptions['theme'] | undefined): boolean {
  return typeof theme === 'string' && theme.startsWith('theme-ws-');
}

// host → iframe
export type HostMessage =
  // `token` (optional) enables acknowledged delivery: the iframe echoes it back in
  // `rendered` so the host can detect a dropped render and re-post. WebKit/Safari can
  // silently drop a single fire-and-forget render postMessage to a srcdoc iframe under
  // tight timing (prod build), leaving the preview stale — the ack+retry makes delivery
  // reliable across engines. Optional so existing tests/callers still type-check.
  | { type: 'render'; code: string; options: RenderOptions; token?: number }
  | { type: 'updateZoom'; scale: number }
  | { type: 'getPng'; id: number; backingColor?: string }
  | { type: 'getSvg'; id: number; backingColor?: string }
  | { type: 'evalConsole'; id: number; expr: string };

// iframe → host
export type FrameMessage =
  | { type: 'ready' }
  | { type: 'escape' }
  // `token` echoes the render message's token (acknowledged delivery — see HostMessage).
  | { type: 'rendered'; token?: number }
  | { type: 'codeChange'; code: string }
  | { type: 'png'; id: number; dataUrl: string | null }
  | { type: 'svg'; id: number; svg: string | null }
  | { type: 'console'; level: string; args: string[] }
  | { type: 'evalResult'; id: number; ok: boolean; value: string }
  | { type: 'error'; message: string }
  // Natural content size in every mode: embed shrink-wraps the iframe, Present
  // fits it, and editor fit modes resolve their zoom against the available
  // viewport (excluding native scrollbar gutters).
  // width  = .bg-skin-canvas.scrollWidth + 16px right buffer (so lifeline tails / right
  //           edges are not clipped by the card edge).
  // height = #diagram.scrollHeight + 24px bottom buffer (so lifeline dashes at the
  //           foot of each column are not clipped by the iframe bottom).
  | { type: 'contentSize'; width: number; height: number; viewport?: { width: number; height: number } };

const FRAME_TYPES = new Set([
  'ready', 'rendered', 'codeChange', 'png', 'svg', 'console', 'evalResult', 'error',
  'contentSize', 'escape',
]);

export function isFrameMessage(data: unknown): data is FrameMessage {
  return (
    typeof data === 'object' &&
    data !== null &&
    typeof (data as { type?: unknown }).type === 'string' &&
    FRAME_TYPES.has((data as { type: string }).type)
  );
}
