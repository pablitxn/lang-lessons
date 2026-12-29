import { copyFor } from '../../ui/course-copy';
import type { ExerciseIdentity, VerbEntry } from '../../contracts';
import { WrittenPractice } from '../writing/WrittenPractice';

export interface VerbSentencePracticeProps { verb: VerbEntry; identity: ExerciseIdentity }

/** Verb examples keep the current lemma as context and never satisfy oral obligations. */
export function VerbSentencePractice({ verb, identity }: VerbSentencePracticeProps) {
  const language = verb.language ?? 'en';
  const text = copyFor(language);
  const lemma = 'lemma' in verb ? verb.lemma : verb.forms.base.accepted[0] ?? verb.id;
  return <WrittenPractice identity={identity} scope={verb.id} language={language}
    endpoint="/api/realtime/verb-writing" context={{ verbId: verb.id }}
    title={text('Escribe otros ejemplos', 'Écris d’autres exemples', 'Escreva outros exemplos')}
    fieldLabel={language === 'pt' ? `Sua frase com “${lemma}”` : language === 'fr' ? `Ta phrase avec « ${lemma} »` : `Tu frase con ${lemma}`}
    placeholder={text('Write your own sentence…', 'Écris ta propre phrase…', 'Escreva sua própria frase…')}
    pendingMessage={text('Revisando tu frase…', 'Vérification de ta phrase…', 'Verificando sua frase…')}
    reference={{ label: text('Verbo:', 'Verbe :', 'Verbo'), text: lemma, inline: true }} />;
}
