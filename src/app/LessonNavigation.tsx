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
  return <nav className="lesson-heading" aria-label={pt ? 'Lições' : french ? 'Leçons' : 'Lessons'}>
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
