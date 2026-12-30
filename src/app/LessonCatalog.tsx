import { useEffect, useState, type ReactNode } from 'react';
import { languageTags, type LearningLanguage, type LessonMode } from '../contracts';
import { Icon } from '../ui/Icon';
import { ConversationButton } from '../features/conversations/ConversationButton';
import { PracticeButton } from '../features/oral-practice/PracticeButton';
import { PaperPlane } from '../ui/PaperPlane';
import { useLessonIntent } from './use-lesson-intent';
import { VerbOverview } from '../features/verbs/VerbLevels';
import type { VerbFilter } from '../foundation/verb-levels';
import { LessonDialog } from '../ui/mobile/components';
import { ResourceDialog } from './resources/ResourceDialog';
import '../ui/mobile/mobile.css';
import { lessonModes, modeHref, frenchLessons, portugueseLessons } from './routes';
import { networkHints, touchPreparation } from './lesson-assets';
import './lesson-catalog.css';

const noHold = () => {};
function LessonCover({ mode, language }: { mode: LessonMode; language: LearningLanguage }) {
  const french = language === 'fr';
  const pt = language === 'pt';
  if (mode === 'verb-image') {
    // Reviewed Pexels photograph from the local exercise ledger. Decorative on the catalog.
    return <div className="picture-print">
      <img src="/images/verbs/catch-6528048.jpg" alt="" width="960" height="728" />
    </div>;
  }
  if (mode === 'verb-visible') return <div className="verb-card-forms">
    <span>{pt ? 'ir' : french ? 'aller' : 'go'}</span><span>{pt ? 'vou' : french ? 'vais' : 'went'}</span><span>{pt ? 'ido' : french ? 'allé' : 'gone'}</span>
    <svg viewBox="0 0 42 32" className="form-turn" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2">
      <path d="M3 3Q36 1 36 28m-7-6 7 6 4-9"/>
    </svg>
    <svg viewBox="0 0 42 32" className="form-turn" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2">
      <path d="M5 3Q3 31 39 27m-8-6 8 6-7 4"/>
    </svg>
  </div>;
  if (mode === 'situations') return <div className="situation-tickets">
    <div className="situation-ticket">
      <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2">
        <rect x="6" y="3" width="20" height="22" rx="5" />
        <path d="M10 25 6 30m16-5 4 5M6 16h20M16 8v8M6 8h20m-16 20h12" />
        <circle cx="11" cy="20.5" r="1.5" fill="currentColor" stroke="none" />
        <circle cx="21" cy="20.5" r="1.5" fill="currentColor" stroke="none" />
      </svg>
      <span>{pt ? 'Rio' : 'Paris'} <Icon name="arrowRight" /> {pt ? 'SP' : 'Lyon'}</span>
      <i />
    </div>
  </div>;
  return <div className="sentence-card-words">
    <span>{pt ? 'Tudo bem?' : french ? 'Ça va ?' : 'Hola.'}</span><span>{pt ? 'Tudo ótimo!' : french ? 'Très bien !' : 'Hello.'}</span>
    <svg viewBox="0 0 36 34" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="3">
      <path d="M5 15 8 3m6 18 12-13m-4 22 11-2"/>
    </svg>
  </div>;
}

function Welcome({ name, language }: { name: string | null | undefined; language: LearningLanguage }) {
  const french = language === 'fr';
  const pt = language === 'pt';
  const first = name?.trim().split(/\s+/u)[0];
  const personal = first && !first.includes('@') && !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/iu.test(first);
  const length = personal ? Array.from(first).length : 0;
  return <div className="catalog-welcome" data-name-size={length > 6 ? 'long' : length > 4 ? 'medium' : 'short'}>
    <p>{personal ? <>{pt ? 'Olá, ' : french ? 'Bonjour ' : 'Hi, '}<em><bdi>{first}</bdi></em>{french ? ' !' : '!'}</> : pt ? 'Olá!' : french ? 'Bonjour !' : 'Hello!'}</p>
    <PaperPlane />
  </div>;
}

export function LessonCatalog({ language, name, userId, preferredMode, onPrepare, signingOut, progress, children }: {
  language: LearningLanguage;
  preferredMode: LessonMode;
  name?: string | null | undefined;
  userId?: string | undefined;
  onPrepare?: ((mode: LessonMode, language: LearningLanguage) => Promise<unknown>) | undefined;
  signingOut: boolean;
  progress?: ReactNode;
  children?: ReactNode;
}) {
  const [filter, setFilter] = useState<VerbFilter>();
  const intent = useLessonIntent(language, signingOut ? undefined : onPrepare);
  const french = language === 'fr';
  const pt = language === 'pt';
  const progressTitle = pt ? 'Progresso' : french ? 'Progrès' : 'Progress';
  useEffect(() => {
    if (!onPrepare || signingOut || !window.matchMedia('(pointer: coarse)').matches || !window.requestIdleCallback) return;
    const idle = window.requestIdleCallback(() => {
      if (document.visibilityState !== 'visible') return;
      for (const mode of touchPreparation(preferredMode, networkHints())) {
        void onPrepare(mode, language).catch(() => {});
      }
    });
    return () => window.cancelIdleCallback(idle);
  }, [language, onPrepare, preferredMode, signingOut]);
  return <section className="lesson-catalog" aria-labelledby="catalog-title" inert={signingOut}>
    <div className="catalog-heading" lang={languageTags[language]}>
      <Welcome language={language} name={name} />
      {pt ? <div className="oral-heading">
        <h1 id="catalog-title">Escolha uma lição</h1>
        <PracticeButton userId={userId} />
      </div> : <h1 id="catalog-title">{french ? 'Choisis une leçon' : 'Choose a lesson'}</h1>}
    </div>
    <nav className="lesson-cards" lang={languageTags[language]} aria-label={pt ? 'Lições' : french ? 'Leçons' : 'Lessons'}>
      {lessonModes(language).map((item, index) => {
        const translation = (pt ? portugueseLessons : frenchLessons)[item.id];
        return <a className={`lesson-card lesson-card-${item.id}`} key={item.id} href={modeHref(item.id)}
          {...intent(item.id)} aria-label={pt ? `Começar a lição ${translation.title}` : french ? `Commencer la leçon ${translation.title}` : `Start ${item.title}`} aria-describedby={`description-${item.id}`}>
          <div className="lesson-card-art" aria-hidden="true"><LessonCover mode={item.id} language={language} /></div>
          <div className="lesson-card-copy">
            <span className="eyebrow">{pt ? 'Lição' : french ? 'Leçon' : 'Lesson'} 0{index + 1}</span>
            <h2>{language !== 'en' ? translation.title : item.short}</h2>
            <p id={`description-${item.id}`}>{language !== 'en' ? translation.description : item.description}</p>
            <span className="lesson-card-start"><span>{pt ? 'Começar' : french ? 'Commencer' : 'Start lesson'}</span>
              <span className="card-arrow"><Icon name="arrowRight" size={20} /></span>
            </span>
          </div>
        </a>;
      })}
    </nav>
    {children}
    <nav className="home-tools ll-mobile" lang={languageTags[language]} aria-label={pt ? 'Ferramentas de estudo' : french ? 'Outils d’apprentissage' : 'Learning tools'}>
      <LessonDialog title={progressTitle} triggerLabel={pt ? 'Meu progresso' : french ? 'Mes progrès' : 'Your progress'}
        triggerText={progressTitle} triggerIcon="progress"
        closeLabel={pt ? 'Fechar progresso' : french ? 'Fermer le suivi des progrès' : 'Close progress'} onHoldChange={noHold}>
        {progress ?? <p>{pt ? 'Nenhum progresso salvo por enquanto.' : french ? 'Aucun progrès enregistré pour le moment.' : 'No saved progress is available here yet.'}</p>}
        <VerbOverview language={language} onFilter={setFilter} />
      </LessonDialog>
      <ConversationButton language={language} userId={userId} />
      <ResourceDialog language={language} filter={filter} onClose={() => setFilter(undefined)} />
    </nav>
  </section>;
}
