import { useEffect, useRef, useState, type MouseEvent, type PointerEvent as ReactPointerEvent } from 'react';

/** A first tap reveals navigation without activating a button under the finger. */
export function useCueNavigation<T extends HTMLElement>() {
  const frame = useRef<T>(null);
  const revealGesture = useRef(false);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    if (!revealed) return;
    const timer = setTimeout(() => setRevealed(false), 4500);
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !frame.current?.contains(event.target)) setRevealed(false);
    };
    document.addEventListener('pointerdown', dismiss);
    return () => { clearTimeout(timer); document.removeEventListener('pointerdown', dismiss); };
  }, [revealed]);

  function onPointerDown(event: ReactPointerEvent<T>) {
    revealGesture.current = false;
    if (event.pointerType !== 'touch' || !(event.target instanceof Element)) return;
    const button = event.target.closest('button');
    if (button && (!button.matches('.verbs-photo-button') || revealed || button.matches(':focus-visible'))) return;
    if (event.target.closest('[role="tooltip"]')) return;
    revealGesture.current = true;
    setRevealed(value => !value);
  }
  function onClickCapture(event: MouseEvent<T>) {
    // The browser may retarget a touch to the newly visible arrow.
    const revealing = revealGesture.current;
    revealGesture.current = false;
    if (revealing && event.detail > 0) {
      event.preventDefault();
      event.stopPropagation();
    }
  }
  return {
    hide: () => setRevealed(false),
    frameProps: {
      ref: frame, 'data-revealed': revealed || undefined, onPointerDown, onClickCapture,
      onPointerCancel: () => { revealGesture.current = false; },
    },
  };
}
