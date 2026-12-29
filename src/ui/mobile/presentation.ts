import {
  isCurrentAttempt, requiredObligations, sameExercise, type AttemptRef, type EvidenceLedger, type EvidenceResult,
  type EvidenceStatus, type ExerciseIdentity, type LessonMode, type LearningLanguage, type Obligation,
} from '../../contracts';

/** Presentation filtering supplements the controller; it does not accept evidence. */
export function currentSpellingResult(attempt: AttemptRef | undefined, result: EvidenceResult | undefined, value: string): EvidenceResult | undefined {
  return attempt && result && attempt.obligation.startsWith('spelling:')
    && isCurrentAttempt(attempt, result.ref)
    && (result.spelling?.submittedText.normalize('NFC') === value.normalize('NFC') || (result.status === 'uncertain' && !result.spelling))
    ? result : undefined;
}

export interface SpellingSegment { text: string; incorrect: boolean; gap: boolean }
/** Indices are controller-supplied grapheme coordinates, never character guesses. */
export function spellingSegments(result: EvidenceResult): readonly SpellingSegment[] {
  if (!result.spelling) return [];
  const graphemes = Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(result.spelling.submittedText), part => part.segment);
  const incorrect = new Set(result.spelling.incorrectGraphemeIndices);
  const missing = new Set(result.spelling.missingGraphemeIndices);
  const segments: SpellingSegment[] = [];
  for (let index = 0; index <= graphemes.length; index++) {
    if (missing.has(index)) segments.push({ text: '▴', incorrect: true, gap: true });
    if (index < graphemes.length) segments.push({ text: graphemes[index]!, incorrect: incorrect.has(index), gap: false });
  }
  return segments;
}

export const STATUS_TEXT: Readonly<Record<EvidenceStatus, string>> = {
  'not-attempted': 'To do', processing: 'Checking', uncertain: 'Needs clarification', incorrect: 'Try again', accepted: 'Done',
};
export const OBLIGATION_TEXT: Readonly<Record<Obligation, string>> = {
  'spelling:infinitive': 'Orthographe de l’infinitif', 'spelling:present': 'Orthographe du présent avec « je »',
  'pronunciation:infinitive': 'Prononciation de l’infinitif', 'pronunciation:present': 'Prononciation du présent avec « je »',
  'sentence:infinitive': 'Phrase avec l’infinitif', 'sentence:present': 'Phrase au présent',
  'spelling:base': 'Base spelling', 'spelling:past': 'Past spelling', 'spelling:participle': 'Past participle spelling',
  meaning: 'Spanish meaning', 'pronunciation:base': 'Base pronunciation', 'pronunciation:past': 'Past pronunciation',
  'pronunciation:participle': 'Past participle pronunciation', 'sentence:base': 'Original base sentence',
  'sentence:past': 'Original past sentence', 'sentence:participle': 'Original past participle sentence',
  translation: 'Oral translation', tense: 'Tense identification', structure: 'Structure explanation', 'meaning-fit': 'Meaning and why it fits',
};

// Keep authored and provider feedback intact. Only translate built-in assessment messages.
const feedbackMessages = new Map<string, [string, string]>([
  ['Correct form.', ['Forme correcte.', 'Forma correta.']],
  ['Check the highlighted letters and missing-letter markers.', ['Vérifie les lettres surlignées et les marques signalant les lettres manquantes.', 'Confira as letras destacadas e as marcas de letras que faltam.']],
  ['Enter a short spelling attempt before checking this field.', ['Saisis une réponse courte avant de vérifier ce champ.', 'Digite uma resposta curta antes de verificar este campo.']],
  ['Spelling guidance is unavailable.', ['L’aide à l’orthographe est indisponible.', 'A ajuda de ortografia está indisponível.']],
  ['This response needs valid audio evidence or a fresh typed spelling attempt.', ['Répète ta réponse à voix haute ou saisis-la à nouveau.', 'Repita sua resposta em voz alta ou digite novamente.']],
  ['Voice is unavailable. Please retry when connected.', ['Les appels sont indisponibles. Réessaie une fois la connexion rétablie.', 'As chamadas estão indisponíveis. Tente de novo quando a conexão voltar.']],
]);

export function practiceFeedback(language: LearningLanguage, message: string) {
  const pair = feedbackMessages.get(message);
  return pair && language !== 'en' ? pair[language === 'fr' ? 0 : 1] : message;
}

export function progressItems(mode: LessonMode, identity: ExerciseIdentity, ledger: EvidenceLedger, language: LearningLanguage = 'en') {
  const portuguese: Partial<Record<Obligation, string>> = {
    meaning: 'Significado em espanhol', 'spelling:infinitive': 'Escrita do infinitivo', 'spelling:present': 'Escrita do presente com “eu”',
    'spelling:participle': 'Escrita do particípio', 'pronunciation:infinitive': 'Pronúncia do infinitivo',
    'pronunciation:present': 'Pronúncia do presente com “eu”', 'pronunciation:participle': 'Pronúncia do particípio',
    'sentence:infinitive': 'Frase com o infinitivo', 'sentence:present': 'Frase no presente', 'sentence:participle': 'Frase com o particípio',
    translation: 'Tradução oral', tense: 'Identificar o tempo verbal', structure: 'Explicar a estrutura', 'meaning-fit': 'Sentido e uso',
  };
  const french: Partial<Record<Obligation, string>> = { meaning: 'Sens en espagnol', 'spelling:participle': 'Orthographe du participe passé', 'pronunciation:participle': 'Prononciation du participe passé', 'sentence:participle': 'Phrase avec le participe passé', translation: 'Traduction orale', tense: 'Identifier le temps', structure: 'Expliquer la structure', 'meaning-fit': 'Sens et emploi' };
  return requiredObligations(mode, language).map(obligation => {
    const record = ledger[obligation];
    const status = record && record.ref.obligation === obligation && sameExercise(identity, record.ref) ? record.status : 'not-attempted';
    const label = language === 'pt' ? portuguese[obligation] ?? OBLIGATION_TEXT[obligation] : language === 'fr' ? french[obligation] ?? OBLIGATION_TEXT[obligation] : OBLIGATION_TEXT[obligation];
    const feedback = status !== 'not-attempted' && record?.feedback ? practiceFeedback(language, record.feedback) : undefined;
    return { obligation, label, status, feedback };
  });
}

export function attemptKey(attempt: AttemptRef | undefined): string {
  return attempt ? JSON.stringify([attempt.sessionId, attempt.exerciseId, attempt.generation, attempt.obligation, attempt.attemptId, attempt.revision]) : '';
}
