import { useEffect, useRef, useState, type RefObject } from 'react';
import { MIN_ZOOM, MAX_ZOOM, type PreviewZoom } from './previewZoom';

interface Point { x: number; y: number }
const ORIGIN: Point = { x: 0, y: 0 };
const WHEEL_IDLE_MS = 300;
const CONTROLS = 'button, a, input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="dialog"], [role="menu"], [role="slider"]';

/** Own the camera outside the same-origin iframe, leaving ordinary diagram clicks intact. */
export function usePreviewNavigation(
  wrapperRef: RefObject<HTMLDivElement | null>,
  iframeRef: RefObject<HTMLIFrameElement | null>,
  active: boolean,
  command: PreviewZoom,
  resolvedScale: number,
  enabled = true,
  initialOffset: Point = ORIGIN,
) {
  // A toolbar command starts a fresh view, even if it resolves to the same scale.
  // Wheel zoom is local to this command, so it also works for uncontrolled callers.
  const [view, setView] = useState<{ command: PreviewZoom; scale: number; offset: Point } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [temporaryActive, setTemporaryActive] = useState(false);
  const current = view?.command === command ? view : { command, scale: resolvedScale, offset: initialOffset };
  const latest = useRef(current);
  latest.current = current;
  // Presentation fit can be smaller than the editor's minimum zoom. Let its
  // first wheel step grow smoothly from that fitted scale without jumping to 25%.
  const minimumScale = useRef(MIN_ZOOM);
  minimumScale.current = Math.min(MIN_ZOOM, resolvedScale);

  useEffect(() => {
    if (!active) return;
    const wrapper = wrapperRef.current;
    const iframe = iframeRef.current;
    if (!wrapper || !iframe) return;
    let drag: { id: number; button: 0 | 1; pointerType: string; forwardedId?: number; start: Point; screenStart: Point | null; offset: Point; target: Element; moved: boolean } | null = null;
    let suppressClick = false;
    let frameDocument: Document | null = null;
    let unbindFrame = () => {};
    let wheelGesture: { anchor: Point; command: PreviewZoom } | null = null;
    let wheelIdleTimer: number | undefined;
    let restoreCursor: (() => void) | null = null;

    const endWheelGesture = () => {
      window.clearTimeout(wheelIdleTimer);
      wheelIdleTimer = undefined;
      wheelGesture = null;
    };

    const update = (scale: number, offset: Point) => {
      latest.current = { command: latest.current.command, scale, offset };
      setView(latest.current);
    };
    const isControl = (event: Event) => {
      // instanceof Element would reject nodes from the iframe's JS realm.
      const target = event.target as Element | null;
      return !!target?.closest?.(CONTROLS);
    };
    const point = (event: MouseEvent, inFrame: boolean): Point => {
      const bounds = wrapper.getBoundingClientRect();
      if (!inFrame) return { x: event.clientX - bounds.left + wrapper.scrollLeft, y: event.clientY - bounds.top + wrapper.scrollTop };
      const frame = iframe.getBoundingClientRect();
      return {
        x: frame.left - bounds.left + event.clientX * latest.current.scale + wrapper.scrollLeft,
        y: frame.top - bounds.top + event.clientY * latest.current.scale + wrapper.scrollTop,
      };
    };
    const screenPoint = (event: MouseEvent): Point | null =>
      event.screenX || event.screenY ? { x: event.screenX, y: event.screenY } : null;
    const dragPosition = (event: MouseEvent, inFrame: boolean): Point => {
      // Captured events can report iframe coordinates from before its last
      // transform. Keep the camera on stable screen deltas.
      const screen = screenPoint(event);
      return drag && screen && drag.screenStart
        ? { x: drag.start.x + screen.x - drag.screenStart.x, y: drag.start.y + screen.y - drag.screenStart.y }
        : point(event, inFrame);
    };
    const showDraggingCursor = (target: Element) => {
      if (restoreCursor) return;
      const elements = [...new Set([target, iframe])]
        .filter((element): element is HTMLElement | SVGElement => 'style' in element);
      const saved = elements.map((element) => ({ element, value: element.style.getPropertyValue('cursor'), priority: element.style.getPropertyPriority('cursor') }));
      for (const element of elements) element.style.setProperty('cursor', 'grabbing', 'important');
      restoreCursor = () => {
        for (const { element, value, priority } of saved) {
          if (value) element.style.setProperty('cursor', value, priority);
          else element.style.removeProperty('cursor');
        }
      };
      wrapper.ownerDocument.documentElement.setAttribute('data-preview-dragging', '');
      frameDocument?.documentElement.setAttribute('data-preview-dragging', '');
      setDragging(true);
    };
    const finish = () => {
      const previous = drag;
      drag = null;
      const restore = restoreCursor;
      restoreCursor = null;
      restore?.();
      if (previous?.target.hasPointerCapture?.(previous.id)) previous.target.releasePointerCapture(previous.id);
      wrapper.ownerDocument.documentElement.removeAttribute('data-preview-dragging');
      frameDocument?.documentElement.removeAttribute('data-preview-dragging');
      setDragging(false);
      setTemporaryActive(false);
    };
    const bind = (target: HTMLElement | Document, inFrame: boolean) => {
      const inside = (event: Event) => inFrame || wrapper.contains(event.target as Node);
      const wheel = (event: WheelEvent) => {
        // This listener runs on the host document before React's capture handler.
        if (event.ctrlKey || event.metaKey) { endWheelGesture(); return; }
        if (!inside(event) || isControl(event)) { endWheelGesture(); return; }
        if (!enabled && drag?.button !== 1) { endWheelGesture(); return; }
        if (!Number.isFinite(event.deltaY) || event.deltaY === 0) return;
        event.preventDefault();
        const middlePosition = drag?.button === 1 ? dragPosition(event, inFrame) : null;
        // A continuous wheel gesture keeps its first viewport anchor, even when
        // the pointer moves. After a pause (or toolbar reset), choose a new one.
        if (!wheelGesture || wheelGesture.command !== latest.current.command) {
          wheelGesture = { anchor: middlePosition ?? point(event, inFrame), command: latest.current.command };
        }
        window.clearTimeout(wheelIdleTimer);
        wheelIdleTimer = window.setTimeout(endWheelGesture, WHEEL_IDLE_MS);
        const { anchor } = wheelGesture;
        const { scale, offset } = latest.current;
        // Normalize line/page wheel units; an exponential factor feels continuous
        // on trackpads and scales equally in both directions.
        const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? wrapper.clientHeight : 1;
        const nextScale = Math.max(minimumScale.current, Math.min(MAX_ZOOM, scale * Math.exp(-event.deltaY * unit * 0.002)));
        const ratio = nextScale / scale;
        const nextOffset = {
          x: anchor.x - (anchor.x - offset.x) * ratio,
          y: anchor.y - (anchor.y - offset.y) * ratio,
        };
        update(nextScale, nextOffset);
        if (drag?.button === 1 && middlePosition) {
          // Keep the temporary hand tool held through wheel zoom, and rebase its
          // next pan against the updated camera so it cannot jump backwards.
          drag.start = middlePosition;
          drag.screenStart = screenPoint(event);
          drag.offset = nextOffset;
        } else finish();
      };
      const down = (event: PointerEvent) => {
        if (!inside(event)) return;
        if (drag) return;
        endWheelGesture();
        suppressClick = false;
        const middle = event.button === 1;
        if (event.pointerType === 'touch' || isControl(event) || (!middle && (event.button !== 0 || !enabled))) return;
        const element = event.target as Element;
        if (!middle && element.ownerDocument?.defaultView?.getComputedStyle(element).cursor !== 'grab') return;
        drag = { id: event.pointerId, button: middle ? 1 : 0, pointerType: event.pointerType, start: point(event, inFrame), screenStart: screenPoint(event), offset: latest.current.offset, target: element, moved: false };
        if (middle) {
          showDraggingCursor(element);
          setTemporaryActive(true);
        }
        // Keep middle-button compatibility mouse events alive for native cursor
        // updates. Its mousedown listener below cancels selection/autoscroll.
        // Listeners in both documents track it without an iframe pointer capture.
        if (!middle) event.preventDefault();
        event.stopPropagation();
        try { if (!middle) drag.target.setPointerCapture?.(event.pointerId); } catch {
          // Forwarded pointer events may have no native active-pointer entry.
          // Document listeners still track the press until its up/cancel event.
        }
      };
      const move = (event: PointerEvent) => {
        if (!drag) return;
        const heldButton = drag.button === 1 ? 4 : 1;
        if (drag.id !== event.pointerId) {
          // Some embedded browsers forward a mouse press followed by pen moves
          // with another pointerId. Only accept that continuation while its
          // initiating button is held; unrelated hover/touch must never move the view.
          if (drag.pointerType !== 'mouse' || event.pointerType !== 'pen' || !(event.buttons & heldButton)) return;
          drag.forwardedId = event.pointerId;
        }
        if (!(event.buttons & heldButton)) { finish(); return; }
        const position = dragPosition(event, inFrame);
        const dx = position.x - drag.start.x;
        const dy = position.y - drag.start.y;
        if (!drag.moved && Math.hypot(dx, dy) < 4) return;
        if (!drag.moved) {
          drag.moved = true;
          suppressClick = true;
          showDraggingCursor(drag.target);
        }
        if (drag.button === 0) event.preventDefault();
        event.stopPropagation();
        update(latest.current.scale, { x: drag.offset.x + dx, y: drag.offset.y + dy });
      };
      const up = (event: PointerEvent) => {
        if (drag && (drag.id === event.pointerId || drag.forwardedId === event.pointerId)) finish();
      };
      const click = (event: MouseEvent) => {
        if (!inside(event)) return;
        if (!suppressClick || event.detail === 0) return;
        suppressClick = false;
        event.preventDefault();
        event.stopImmediatePropagation();
      };
      const mouseDown = (event: MouseEvent) => {
        // Cancel middle-button defaults here instead of on pointerdown, which
        // would also suppress subsequent native mousemove/mouseup events.
        if (event.button === 1 && inside(event) && !isControl(event)) {
          event.preventDefault();
          event.stopPropagation();
        }
      };
      const mouseUp = (event: MouseEvent) => {
        if (drag && event.button === drag.button) finish();
      };
      const auxClick = (event: MouseEvent) => {
        if (event.button !== 1 || !inside(event) || isControl(event)) return;
        suppressClick = false;
        event.preventDefault();
        event.stopImmediatePropagation();
      };
      target.addEventListener('wheel', wheel as EventListener, { passive: false, capture: true });
      target.addEventListener('pointerdown', down as EventListener, true);
      target.addEventListener('pointermove', move as EventListener, true);
      target.addEventListener('pointerup', up as EventListener, true);
      target.addEventListener('pointercancel', up as EventListener, true);
      target.addEventListener('lostpointercapture', up as EventListener, true);
      target.addEventListener('click', click as EventListener, true);
      target.addEventListener('mousedown', mouseDown as EventListener, true);
      target.addEventListener('mouseup', mouseUp as EventListener, true);
      target.addEventListener('auxclick', auxClick as EventListener, true);
      return () => {
        target.removeEventListener('wheel', wheel as EventListener, true);
        target.removeEventListener('pointerdown', down as EventListener, true);
        target.removeEventListener('pointermove', move as EventListener, true);
        target.removeEventListener('pointerup', up as EventListener, true);
        target.removeEventListener('pointercancel', up as EventListener, true);
        target.removeEventListener('lostpointercapture', up as EventListener, true);
        target.removeEventListener('click', click as EventListener, true);
        target.removeEventListener('mousedown', mouseDown as EventListener, true);
        target.removeEventListener('mouseup', mouseUp as EventListener, true);
        target.removeEventListener('auxclick', auxClick as EventListener, true);
      };
    };
    const bindFrame = () => {
      finish();
      endWheelGesture();
      unbindFrame();
      frameDocument = iframe.contentDocument;
      if (!frameDocument) return;
      const doc = frameDocument;
      const style = doc.createElement('style');
      // Cursor and gesture eligibility share the same control exclusions. Diagram
      // labels look draggable in hand mode; inputs and editor panels keep their
      // own cursors and never start a camera drag.
      style.textContent = 'html,body{overflow:hidden}' + (enabled ? 'html,body{cursor:grab}'
        + `html:not([data-preview-dragging]) #diagram *:not(:is(${CONTROLS})):not(:is(${CONTROLS}) *){cursor:grab!important}` : '')
        + 'html[data-preview-dragging],html[data-preview-dragging] *,html[data-preview-dragging] #diagram *{cursor:grabbing!important;user-select:none!important}';
      doc.head.appendChild(style);
      const unbind = bind(doc, true);
      unbindFrame = () => {
        unbind();
        style.remove();
      };
    };
    const hostStyle = wrapper.ownerDocument.createElement('style');
    hostStyle.textContent = 'html[data-preview-dragging],html[data-preview-dragging] *{cursor:grabbing!important;user-select:none!important}';
    wrapper.ownerDocument.head.appendChild(hostStyle);
    const unbindWrapper = bind(wrapper.ownerDocument, false);
    bindFrame();
    iframe.addEventListener('load', bindFrame);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
    // Focusing a srcdoc blurs the host window while the document still has focus.
    // Only a real switch away from the app should cancel the gesture.
    const blur = () => {
      if (!wrapper.ownerDocument.hasFocus()) { finish(); endWheelGesture(); }
    };
    window.addEventListener('blur', blur);
    return () => {
      finish();
      endWheelGesture();
      unbindWrapper();
      hostStyle.remove();
      unbindFrame();
      iframe.removeEventListener('load', bindFrame);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      window.removeEventListener('blur', blur);
    };
  }, [active, enabled, wrapperRef, iframeRef]);

  return { scale: active ? current.scale : resolvedScale, offset: active ? current.offset : ORIGIN, dragging, temporaryActive: active && temporaryActive };
}
