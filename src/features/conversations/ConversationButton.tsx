import { useEffect, useState } from 'react';
import { languageTags, type LearningLanguage } from '../../contracts';
import { copyFor } from '../../ui/course-copy';
import { Icon } from '../../ui/Icon';
import { LoadingStatus } from '../../ui/LoadingStatus';
import { LessonDialog } from '../../ui/mobile/components';
import type { Visit } from './Workshop';
import './dialog.css';

interface Props { language: LearningLanguage; userId: string | undefined }

function Workshop({ language, userId, visit, onVisit }: Props & { visit: Visit | undefined; onVisit(next: Visit): void }) {
  const t = copyFor(language);
  const [workshop, setWorkshop] = useState<typeof import('./Workshop') | 'error'>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    void import('./Workshop').then(module => { if (current) setWorkshop(module); }, () => { if (current) setWorkshop('error'); });
    return () => { current = false; };
  }, [attempt]);
  if (!workshop) return <LoadingStatus>{t('Opening conversations…', 'Ouverture des conversations…', 'Abrindo conversas…')}</LoadingStatus>;
  if (workshop === 'error') return <div role="alert">
    {t('Couldn’t load conversations.', 'Chargement impossible.', 'Não foi possível carregar as conversas.')}
    <button className="quiet-button" type="button" onClick={() => { setWorkshop(undefined); setAttempt(attempt + 1); }}>
      {t('Retry', 'Réessayer', 'Tentar de novo')}
    </button>
  </div>;
  return <workshop.Workshop language={language} userId={userId} visit={visit} onVisit={onVisit} />;
}

export function ConversationButton({ language, userId }: Props) {
  return <ConversationDialog key={JSON.stringify([language, userId])} language={language} userId={userId} />;
}

function ConversationDialog({ language, userId }: Props) {
  const [visit, setVisit] = useState<Visit>();
  const t = copyFor(language);
  const title = t('Conversations', 'Conversations', 'Conversas');
  const back = t('Back to activities', 'Retour aux activités', 'Voltar às atividades');
  return <LessonDialog title={visit === 'oral' ? 'Entrelinhas' : visit?.title ?? title} triggerLabel={title} triggerIcon="voice"
    onHoldChange={(_, open) => { if (!open) setVisit(undefined); }}
    leading={visit ? <button type="button" className="cc-back" aria-label={back} title={back} onClick={() => setVisit(undefined)}>
      <Icon name="arrowLeft" size={23} />
    </button> : <Icon name="voice" size={32} />}
    closeLabel={t('Close conversations', 'Fermer les conversations', 'Fechar conversas')}>
    <div className="cc-root" lang={languageTags[language]}>
      <Workshop language={language} userId={userId} visit={visit} onVisit={setVisit} />
    </div>
  </LessonDialog>;
}
