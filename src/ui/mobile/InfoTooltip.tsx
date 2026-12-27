import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '../Icon';
import './info-tooltip.css';

export interface InfoTooltipProps {
  text: string;
  /** Optional companion control, outside the descriptive tooltip text. */
  action?: ReactNode;
  label: string;
  triggerContent?: ReactNode;
  language?: string;
  id?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  holdId?: string;
  onHoldChange?: (id: string, held: boolean) => void;
  className?: string;
  buttonClassName?: string;
  tooltipClassName?: string;
  /** Related controls may open the same tooltip without being inside its anchor. */
  relatedTriggerSelector?: string;
  /** An error marker or input can own the floating help instead of the icon. */
  externalAnchor?: HTMLElement | null;
  portal?: boolean;
  placement?: 'above' | 'below';
  /** Use this surrounding box as the built-in icon's vertical boundary. */
  anchorBoundarySelector?: string;
  /** Avoid obscuring these learning surfaces when choosing a side. */
  avoidSelectors?: readonly string[];
  /** Space a local hint can temporarily share with its instructions. */
  hintSlotSelector?: string;
  disabled?: boolean;
}

/** Shared hover/focus/tap help; the floating content never participates in cue layout. */
export function InfoTooltip(props: InfoTooltipProps) {
  const generatedId = useId();
  const id = props.id ?? generatedId;
  const root = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const tooltip = useRef<HTMLSpanElement>(null);
  const hoverStarted = useRef(false);
  const [internalOpen, setInternalOpen] = useState(false);
  const open = !props.disabled && (props.open ?? internalOpen);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const latest = useRef(props); latest.current = props;
  const setOpen = useCallback((next: boolean) => {
    if (latest.current.open === undefined) setInternalOpen(next);
    latest.current.onOpenChange?.(next);
  }, []);
  const related = useCallback((target: EventTarget | null) => target instanceof Element
    && Boolean(latest.current.relatedTriggerSelector && target.closest(latest.current.relatedTriggerSelector)), []);
  const contains = useCallback((target: EventTarget | null) => target instanceof Node && Boolean(
    root.current?.contains(target) || tooltip.current?.contains(target) || latest.current.externalAnchor?.contains(target)), []);
  const containsFocus = useCallback(() => contains(document.activeElement) || related(document.activeElement), [contains, related]);
  const clearCloseTimer = useCallback(() => { clearTimeout(closeTimer.current); closeTimer.current = undefined; }, []);
  const leave = useCallback((target: EventTarget | null) => {
    if (contains(target) || related(target) || containsFocus()) return;
    clearCloseTimer();
    if (!latest.current.portal) { setOpen(false); return; }
    // The short grace period lets a pointer cross the gap into the floating text.
    closeTimer.current = setTimeout(() => { if (!containsFocus()) setOpen(false); }, 120);
  }, [clearCloseTimer, contains, containsFocus, related, setOpen]);

  useEffect(() => () => clearCloseTimer(), [clearCloseTimer]);
  useEffect(() => { if (props.disabled) setOpen(false); }, [props.disabled, setOpen]);

  useLayoutEffect(() => {
    if (!open || !props.holdId) return;
    const holdId = props.holdId;
    const onHoldChange = props.onHoldChange;
    onHoldChange?.(holdId, true);
    return () => onHoldChange?.(holdId, false);
  }, [open, props.holdId, props.onHoldChange]);

  useEffect(() => {
    if (!open) return;
    const dismiss = (event: PointerEvent) => {
      if (!contains(event.target) && !related(event.target)) setOpen(false);
    };
    const blur = (event: FocusEvent) => { if (!contains(event.target) && !related(event.target)) setOpen(false); };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setOpen(false); }
    };
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('focusin', blur);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', dismiss); document.removeEventListener('focusin', blur); document.removeEventListener('keydown', escape); };
  }, [open, contains, related, setOpen]);

  useEffect(() => {
    const anchor = props.externalAnchor;
    if (!open || !anchor) return;
    const pointerLeave = (event: PointerEvent) => leave(event.relatedTarget);
    anchor.addEventListener('pointerenter', clearCloseTimer);
    anchor.addEventListener('pointerleave', pointerLeave);
    return () => { anchor.removeEventListener('pointerenter', clearCloseTimer); anchor.removeEventListener('pointerleave', pointerLeave); };
  }, [open, props.externalAnchor, clearCloseTimer, leave]);

  useLayoutEffect(() => {
    if (!open) return;
    const hintSlot = props.hintSlotSelector
      ? button.current?.closest('.ll-mobile')?.querySelector(props.hintSlotSelector) : null;
    const position = () => {
      if (!button.current || !tooltip.current || !root.current) return;
      if (props.portal) {
        const anchor = props.externalAnchor ?? button.current;
        const boundary = !props.externalAnchor && props.anchorBoundarySelector
          ? button.current.closest(props.anchorBoundarySelector) ?? anchor : anchor;
        positionPortal(tooltip.current, anchor, boundary, props.placement ?? 'above', props.avoidSelectors ?? []);
        return;
      }
      const viewport = window.visualViewport;
      let top = (viewport?.offsetTop ?? 0) + 8;
      let bottom = top + (viewport?.height ?? window.innerHeight) - 16;
      // Respect the exercise's scroll viewport as well as the browser viewport.
      for (let ancestor = root.current.parentElement; ancestor; ancestor = ancestor.parentElement) {
        if (/(auto|scroll|hidden|clip)/u.test(getComputedStyle(ancestor).overflowY)) {
          const innerTop = ancestor.getBoundingClientRect().top + ancestor.clientTop;
          top = Math.max(top, innerTop + 8);
          bottom = Math.min(bottom, innerTop + ancestor.clientHeight - 8);
        }
      }
      const anchor = button.current.getBoundingClientRect();
      const exercise = button.current.closest('.ll-mobile') ?? document;
      const slot = hintSlot?.getBoundingClientRect();
      const beside = Boolean(slot && slot.left >= anchor.right && slot.top < anchor.bottom);
      if (slot) {
        const holder = root.current;
        holder.style.setProperty('--hint-left', `${slot.left - holder.getBoundingClientRect().left}px`);
        holder.style.setProperty('--hint-width', `${slot.width}px`);
        tooltip.current.toggleAttribute('data-beside', beside);
      }
      const box = tooltip.current.getBoundingClientRect();
      for (const selector of props.avoidSelectors ?? []) {
        const area = exercise.querySelector(selector)?.getBoundingClientRect();
        if (area && area.left < box.right && area.right > box.left && area.top >= anchor.bottom) {
          bottom = Math.min(bottom, area.top - 4);
        }
      }
      const above = anchor.top - top;
      const below = bottom - anchor.bottom;
      const required = tooltip.current.scrollHeight + 2;
      const placeBelow = (props.placement === 'below' && below >= required)
        || (above < required && below > above);
      const gap = slot && !beside && placeBelow ? Math.min(16, Math.max(0, below - required)) : 0;
      if (slot) tooltip.current.style.marginTop = `${gap}px`;
      const available = beside ? Math.min(anchor.bottom, bottom - 8) - top : placeBelow ? below - gap : above;
      const hidden = available < 24 || anchor.bottom <= top || anchor.top >= bottom;
      tooltip.current.dataset.placement = hidden ? 'hidden' : beside ? 'side' : placeBelow ? 'below' : 'above';
      tooltip.current.style.maxHeight = `${Math.max(0, available)}px`;
      tooltip.current.style.visibility = hidden ? 'hidden' : '';
    };
    position();
    window.addEventListener('resize', position);
    document.addEventListener('scroll', position, true);
    window.visualViewport?.addEventListener('resize', position);
    window.visualViewport?.addEventListener('scroll', position);
    const observer = new ResizeObserver(position);
    if (button.current) observer.observe(button.current);
    if (hintSlot) observer.observe(hintSlot);
    if (props.externalAnchor) observer.observe(props.externalAnchor);
    return () => {
      window.removeEventListener('resize', position);
      document.removeEventListener('scroll', position, true);
      window.visualViewport?.removeEventListener('resize', position);
      window.visualViewport?.removeEventListener('scroll', position);
      observer.disconnect();
    };
  }, [open, props.text, props.portal, props.externalAnchor, props.placement, props.anchorBoundarySelector, props.avoidSelectors, props.hintSlotSelector]);

  const content = open && <span ref={tooltip} id={props.action ? undefined : id} role={props.action ? undefined : 'tooltip'} lang={props.language ?? 'en'}
    className={`ll-info-tooltip${props.portal ? ' ll-info-tooltip-portal' : ''}${props.tooltipClassName ? ` ${props.tooltipClassName}` : ''}`}
    onMouseEnter={clearCloseTimer} onMouseLeave={event => leave(event.relatedTarget)}>
    {props.action ? <><span id={id} role="tooltip" lang={props.language ?? 'en'}>{props.text}</span>{props.action}</> : props.text}
  </span>;

  return <span ref={root} className={`ll-info-tooltip-root${props.className ? ` ${props.className}` : ''}`}
    onMouseEnter={clearCloseTimer} onMouseLeave={event => leave(event.relatedTarget)}
    onFocus={() => { if (!props.disabled) setOpen(true); }}
    onBlur={event => { if (!contains(event.relatedTarget) && !related(event.relatedTarget)) setOpen(false); }}
    onKeyDown={event => {
      const inPanel = tooltip.current?.contains(event.target as Node);
      if (event.key === 'Escape') {
        event.preventDefault(); event.stopPropagation();
        if (inPanel) (props.externalAnchor ?? button.current)?.focus({ preventScroll: true });
        setOpen(false);
      }
      if (event.key !== 'Tab' || !props.action) return;
      // Some platforms skip buttons by default. Keep the action adjacent
      // to its trigger, including when a portal moves it to the document end.
      if (inPanel) {
        if (!event.shiftKey && !props.portal) return;
        if (event.shiftKey) event.preventDefault();
        button.current?.focus({ preventScroll: true });
      } else if (!event.shiftKey && event.target === button.current) {
        const action = tooltip.current?.querySelector<HTMLButtonElement>('button:enabled');
        if (action) { event.preventDefault(); action.focus({ preventScroll: true }); }
      }
    }}>
    <button ref={button} type="button" className={`ll-button ll-info-button${props.buttonClassName ? ` ${props.buttonClassName}` : ''}`}
      aria-label={props.label} aria-expanded={open} aria-describedby={open ? id : undefined}
      disabled={props.disabled} onClick={() => setOpen(true)}
      onPointerMove={event => {
        // Mounting the next cue under a stationary pointer must not open its help.
        if (props.disabled || event.pointerType === 'touch' || hoverStarted.current) return;
        hoverStarted.current = true;
        setOpen(true);
      }}
      onPointerLeave={() => { hoverStarted.current = false; }}>
      {props.triggerContent ?? <Icon name="info" size={20} />}
    </button>
    {props.portal && content ? createPortal(content, document.body) : content}
  </span>;
}

/** Choose nearby free vertical space without covering the prompt or answer input. */
function positionPortal(element: HTMLElement, anchor: HTMLElement, boundary: Element, placement: 'above' | 'below', avoidSelectors: readonly string[]) {
  const viewport = window.visualViewport;
  const leftEdge = (viewport?.offsetLeft ?? 0) + 8;
  const topEdge = (viewport?.offsetTop ?? 0) + 8;
  const rightEdge = leftEdge + (viewport?.width ?? window.innerWidth) - 16;
  const bottomEdge = topEdge + (viewport?.height ?? window.innerHeight) - 16;
  const anchorBox = anchor.getBoundingClientRect();
  const boundaryBox = boundary.getBoundingClientRect();
  element.style.visibility = 'hidden';
  if (!anchor.isConnected || anchorBox.bottom <= topEdge || anchorBox.top >= bottomEdge) return;
  // A portal must not linger when its anchor has scrolled out of the exercise.
  for (let ancestor = anchor.parentElement; ancestor; ancestor = ancestor.parentElement) {
    if (!/(auto|scroll|hidden|clip)/u.test(getComputedStyle(ancestor).overflowY)) continue;
    const box = ancestor.getBoundingClientRect();
    if (anchorBox.bottom <= box.top || anchorBox.top >= box.bottom) return;
  }
  element.style.maxWidth = `${Math.max(0, Math.min(360, rightEdge - leftEdge))}px`;
  element.style.maxHeight = 'none';
  const width = element.getBoundingClientRect().width;
  const height = element.getBoundingClientRect().height;
  const left = Math.max(leftEdge, Math.min(anchorBox.left, rightEdge - width));
  let spaces = [{ top: topEdge, bottom: bottomEdge }];
  for (const selector of avoidSelectors) for (const protectedElement of document.querySelectorAll(selector)) {
    const box = protectedElement.getBoundingClientRect();
    if (!box.width || !box.height || box.right <= left || box.left >= left + width || getComputedStyle(protectedElement).visibility === 'hidden') continue;
    const top = box.top - 8; const bottom = box.bottom + 8;
    spaces = spaces.flatMap(space => bottom <= space.top || top >= space.bottom ? [space]
      : [{ top: space.top, bottom: Math.min(top, space.bottom) }, { top: Math.max(bottom, space.top), bottom: space.bottom }].filter(item => item.bottom > item.top));
  }
  const candidates = spaces.flatMap(space => {
    const belowTop = Math.max(space.top, boundaryBox.bottom + 8);
    const aboveBottom = Math.min(space.bottom, boundaryBox.top - 8);
    return [
      { placement: 'below', top: belowTop, bottom: space.bottom, distance: Math.max(0, belowTop - boundaryBox.bottom) },
      { placement: 'above', top: space.top, bottom: aboveBottom, distance: Math.max(0, boundaryBox.top - aboveBottom) },
    ].filter(item => item.bottom - item.top >= Math.min(40, height));
  });
  candidates.sort((a, b) => {
    const aFits = a.bottom - a.top >= height; const bFits = b.bottom - b.top >= height;
    return Number(bFits) - Number(aFits) || Number(b.placement === placement) - Number(a.placement === placement) || a.distance - b.distance;
  });
  const selected = candidates[0];
  if (!selected) return;
  const available = selected.bottom - selected.top;
  element.style.maxHeight = `${available}px`;
  const top = selected.placement === 'below' ? selected.top : selected.bottom - Math.min(height, available);
  element.style.left = `${left}px`; element.style.top = `${top}px`;
  element.dataset.placement = selected.placement;
  element.style.visibility = '';
}
