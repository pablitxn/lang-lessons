import type { LearningLanguage, LessonMode } from '../contracts';
import { Icon } from '../ui/Icon';
import type { LessonLoader } from './lesson-assets';
import { MODES, modeHref, spanishLessons } from './routes';
import { useLessonIntent } from './use-lesson-intent';

export function LessonNavigation({ mode, language, pending, onPrepare }: {
  mode: LessonMode; language: LearningLanguage; pending: string | null; onPrepare?: LessonLoader | undefined;
}) {
  const french = language === 'fr';
  const home = french ? 'Todas las clases' : 'All lessons';
  const intent = useLessonIntent(language, onPrepare);
  return <nav className="lesson-heading" aria-label={french ? 'Clases' : 'Lessons'}>
    <a className="back-link" href="#/" aria-label={home} aria-busy={pending === '#/'}>
      <Icon name="arrowLeft" size={18} />
      <span>{home}</span>
    </a>
    {MODES.map(item => {
      const label = french ? spanishLessons[item.id].title : item.short;
      const name = french ? label : item.title;
      return item.id === mode
        ? <h1 key={item.id} className="lesson-mode" aria-current="page" aria-label={name}>{label}</h1>
        : <a key={item.id} className="lesson-mode" href={modeHref(item.id)} {...intent(item.id)}
            aria-label={name} aria-busy={pending === modeHref(item.id)}>{label}</a>;
    })}
  </nav>;
}
