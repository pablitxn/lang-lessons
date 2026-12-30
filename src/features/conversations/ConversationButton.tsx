import { useEffect, useState } from 'react';
import { languageTags, type LearningLanguage } from '../../contracts';
import { copyFor } from '../../ui/course-copy';
import { LoadingStatus } from '../../ui/LoadingStatus';
import { LessonDialog } from '../../ui/mobile/components';

interface Props { language: LearningLanguage; userId: string | undefined }
const noHold = () => {};

function Workshop({ language, userId }: Props) {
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
  return <workshop.Workshop language={language} userId={userId} />;
}

export function ConversationButton({ language, userId }: Props) {
  const t = copyFor(language);
  const title = t('Conversations', 'Conversations', 'Conversas');
  return <LessonDialog title={title} triggerLabel={title} triggerIcon="voice" onHoldChange={noHold}
    closeLabel={t('Close conversations', 'Fermer les conversations', 'Fechar conversas')}>
    <div className="cc-root" lang={languageTags[language]}>
      <Workshop key={JSON.stringify([language, userId])} language={language} userId={userId} />
    </div>
  </LessonDialog>;
}
