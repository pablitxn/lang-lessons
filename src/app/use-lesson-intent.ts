import { useEffect, useRef, type PointerEvent } from 'react';
import type { LearningLanguage, LessonMode } from '../contracts';
import { networkHints } from './lesson-assets';

/** Both navigation surfaces warm only the selected lesson's static assets. */
export function useLessonIntent(language: LearningLanguage, onPrepare?: (mode: LessonMode, language: LearningLanguage) => Promise<unknown>) {
  const hover = useRef<number | undefined>(undefined);
  const cancelHover = () => window.clearTimeout(hover.current);
  useEffect(() => cancelHover, [language, onPrepare]);
  function prepare(mode: LessonMode, delay = 0) {
    cancelHover();
    if (!onPrepare || networkHints()?.saveData) return;
    // Ignore brief pointer crossings. A real entry owns any loading error and its retry UI.
    const start = () => { void onPrepare(mode, language).catch(() => {}); };
    if (delay) hover.current = window.setTimeout(start, delay);
    else start();
  }
  return (mode: LessonMode) => ({
    onPointerEnter: (event: PointerEvent) => { if (event.pointerType === 'mouse') prepare(mode, 100); },
    onPointerLeave: cancelHover,
    onPointerDown: () => prepare(mode),
    onFocus: () => prepare(mode),
  });
}
