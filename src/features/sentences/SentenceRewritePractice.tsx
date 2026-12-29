import { copyFor } from '../../ui/course-copy';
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
    title={copyFor(language)('Escribe otros ejemplos', 'Écris d’autres exemples', 'Escreva outros exemplos')} fieldLabel={copyFor(language)('Tu ejemplo', 'Ton exemple', 'Seu exemplo')} className="sentence-rewrite-practice"
    placeholder={copyFor(language)('Write another example…', 'Écris un autre exemple…', 'Escreva outro exemplo…')}
    pendingMessage={copyFor(language)('Revisando tu frase…', 'Vérification de ta phrase…', 'Verificando sua frase…')}
    reference={{ label: copyFor(language)('Frase de referencia', 'Phrase de référence', 'Frase de referência'), text: originalTranslation, className: 'sentence-rewrite-original',
      localOnly: !sentence.alternatives.some(option => option.text === originalTranslation) }} />;
}
