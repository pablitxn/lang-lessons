import { useLayoutEffect, useRef } from 'react';
import type { LearningLanguage, LessonMode } from '../contracts';
import { Icon } from '../ui/Icon';
import type { LessonLoader } from './lesson-assets';
import { lessonModes, modeHref, frenchLessons, portugueseLessons } from './routes';
import { useLessonIntent } from './use-lesson-intent';

export function LessonNavigation({ mode, language, pending, onPrepare }: {
  mode: LessonMode; language: LearningLanguage; pending: string | null; onPrepare?: LessonLoader | undefined;
}) {
  const pt = language === 'pt';
  const french = language === 'fr';
  const home = pt ? 'Todas as lições' : french ? 'Toutes les leçons' : 'All lessons';
  const intent = useLessonIntent(language, onPrepare);
  const nav = useRef<HTMLElement>(null);
  const previous = useRef(mode);
  useLayoutEffect(() => {
    const from = previous.current;
    previous.current = mode;
    if (from === mode || !nav.current || !window.matchMedia('(prefers-reduced-motion: no-preference)').matches) return;
    // Measure both labels in the new layout. A resize or a wrapped row must
    // never send the highlight across the back link or move a hit target.
    const source = nav.current.querySelector(`a[href="${modeHref(from)}"]`)?.getBoundingClientRect();
    const active = nav.current.querySelector<HTMLElement>('[aria-current]');
    const target = active?.getBoundingClientRect();
    if (!source?.width || !active || !target?.width || Math.abs(target.top - source.top) > 1) return;
    active.style.setProperty('--mode-offset', `${source.left - target.left}px`);
    active.style.setProperty('--mode-scale', String(source.width / target.width));
  }, [mode]);
  return <nav ref={nav} className="lesson-heading" aria-label={pt ? 'Lições' : french ? 'Leçons' : 'Lessons'}>
    <a className="back-link" href="#/" aria-label={home} aria-busy={pending === '#/'}>
      <Icon name="arrowLeft" size={18} />
      <span>{home}</span>
    </a>
    {lessonModes(language).map(item => {
      const label = pt ? portugueseLessons[item.id].title : french ? frenchLessons[item.id].title : item.short;
      const name = language !== 'en' ? label : item.title;
      return item.id === mode
        ? <h1 key={item.id} className="lesson-mode" aria-current="page" aria-label={name}>{label}</h1>
        : <a key={item.id} className="lesson-mode" href={modeHref(item.id)} {...intent(item.id)}
            aria-label={name} aria-busy={pending === modeHref(item.id)}>{label}</a>;
    })}
  </nav>;
}
