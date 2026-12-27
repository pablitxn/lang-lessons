import type { ExerciseIdentity, SentenceEntry } from '../../contracts';
import { WrittenPractice } from '../writing/WrittenPractice';

export interface SentenceRewritePracticeProps {
  sentence: SentenceEntry;
  identity: ExerciseIdentity;
  originalTranslation: string;
}

/** Further examples retain the accepted sentence as inspiration, without changing its evidence. */
export function SentenceRewritePractice({ sentence, identity, originalTranslation }: SentenceRewritePracticeProps) {
  const language = sentence.language ?? 'en';
  return <WrittenPractice identity={identity} scope={originalTranslation} language={language}
    endpoint="/api/realtime/sentence-rewrite" context={{ sentenceId: sentence.id }}
    title={language === 'fr' ? 'Écris d’autres exemples' : 'Escribe otros ejemplos'} fieldLabel={language === 'fr' ? 'Ton exemple' : 'Tu ejemplo'} className="sentence-rewrite-practice"
    placeholder={language === 'fr' ? 'Écris un autre exemple…' : 'Write another example…'}
    pendingMessage={language === 'fr' ? 'Vérification de ta phrase…' : 'Revisando tu frase…'}
    reference={{ label: language === 'fr' ? 'Phrase de référence' : 'Frase de referencia', text: originalTranslation, className: 'sentence-rewrite-original',
      localOnly: !sentence.alternatives.some(option => option.text === originalTranslation) }} />;
}
