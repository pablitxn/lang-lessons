import type { ExerciseIdentity, VerbEntry } from '../../contracts';
import { WrittenPractice } from '../writing/WrittenPractice';

export interface VerbSentencePracticeProps { verb: VerbEntry; identity: ExerciseIdentity }

/** Verb examples keep the current lemma as context and never satisfy oral obligations. */
export function VerbSentencePractice({ verb, identity }: VerbSentencePracticeProps) {
  const language = verb.language ?? 'en';
  const lemma = verb.language === 'fr' ? verb.lemma : verb.forms.base.accepted[0] ?? verb.id;
  return <WrittenPractice identity={identity} scope={verb.id} language={language}
    endpoint="/api/realtime/verb-writing" context={{ verbId: verb.id }}
    title={language === 'fr' ? 'Écris d’autres exemples' : 'Escribe otros ejemplos'}
    fieldLabel={language === 'fr' ? `Ta phrase avec « ${lemma} »` : `Tu frase con ${lemma}`}
    placeholder={language === 'fr' ? 'Écris ta propre phrase…' : 'Write your own sentence…'}
    pendingMessage={language === 'fr' ? 'Vérification de ta phrase…' : 'Revisando tu frase…'}
    reference={{ label: language === 'fr' ? 'Verbe :' : 'Verbo:', text: lemma, inline: true }} />;
}
