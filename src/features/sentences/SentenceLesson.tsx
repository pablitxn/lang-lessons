import { use, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { languageTags, getLanguage, isQuiet, type LessonModuleProps, type SentenceEntry, type VoiceState } from '../../contracts';
import { portugueseFeedback } from './portuguese-feedback';
import { copyFor } from '../../ui/course-copy';
import { createWrittenPracticeBinding } from '../progress/written-practice-binding';
import type { WrittenPracticeBinding } from '../progress/written-snapshot';
import { useWrittenActivity, type WrittenActivityBinding } from '../progress/use-written-activity';
import { LessonToolsVisible } from '../../ui/mobile/lesson-tools-context';
import { PracticeHeading } from '../../ui/mobile/PracticeGuide';
import { Icon } from '../../ui/Icon';
import { LoadingStatus } from '../../ui/LoadingStatus';
import { Notice } from '../../ui/Notice';
import { practiceFeedback, PracticeLayout, useExerciseNavigation, ProgressDialog, ReferenceTable, SentencePrompt } from '../../ui/mobile';
import { createSentenceSession, matchingSentences, type SentenceSession } from './practice-session';
import './sentences.css';
import { getTenseGuide } from '../../content/tense-guide';
import { loadSentences } from '../../content/load-sentences';
import { WrittenTranslation } from './WrittenTranslation';
import { frenchFeedback } from './french-feedback';
import { tenseFocus } from '../../content/tense-focus';
import { useWrittenHint } from './use-written-hint';
import { WrittenTense, type WrittenTenseResult } from './WrittenTense';
import { SentenceExplanation } from './SentenceExplanation';
import { SentenceRewritePractice } from './SentenceRewritePractice';
import { ReviewedTranslationPractice } from './ReviewedTranslationPractice';

export interface SentenceLessonProps extends LessonModuleProps {
  sentences?: readonly SentenceEntry[];
  /** Root-owned connection state can seed a feature mounted after connection. */
  writtenPractice?: WrittenPracticeBinding;
  writtenActivity?: WrittenActivityBinding;
  progressSink?: import("../../contracts").ProgressSink;
  onProgressError?: () => void;
  canWrite?: () => boolean;
  claimUtterance?: (utteranceId: string) => void;
  connectionState?: VoiceState;
  microphoneMuted?: boolean;
  sessionControls?: ReactNode;
  rootVoiceError?: string;
}
const noopSubscribe = () => () => {};
const emptySnapshot = () => null;

export function SentenceLesson(props: SentenceLessonProps) {
  const showTools = useContext(LessonToolsVisible);
  const navigation = useExerciseNavigation();
  const { settings, voice, sessionId } = props;
  const language = settings.learningLanguage ?? 'en';
  const localize = copyFor(language);
  const sentences = props.sentences ?? use(loadSentences(language));
  const writeGate = useRef(props.canWrite); writeGate.current = props.canWrite;
  const complete = useRef(props.onComplete); complete.current = props.onComplete;
  const active = useRef<SentenceSession | null>(null);
  const [progressError, setProgressError] = useState(false);
  const [session, setSession] = useState<SentenceSession | null>(null);
  const releaseRecovery = useRef<(() => void) | undefined>(undefined);
  useLayoutEffect(() => {
    active.current = null; setSession(null); setProgressError(false);
    return () => { releaseRecovery.current?.(); releaseRecovery.current = undefined; active.current?.dispose(); active.current = null; };
  }, [voice, sessionId, props.writtenPractice?.userId, language]);
  useLayoutEffect(() => {
    if (!active.current && matchingSentences(settings.difficulty, sentences, settings.sentenceTense).length) {
      const binding = createWrittenPracticeBinding(props.writtenPractice);
      active.current = createSentenceSession({ voice, sessionId, language, sentences, difficulty: settings.difficulty, tense: settings.sentenceTense,
        onComplete: id => complete.current(id),
        ...(props.writtenPractice ? { writtenPracticeUserId: props.writtenPractice.userId, onWrittenPracticeChange: binding.changed } : {}),
        canWrite: () => writeGate.current?.() !== false,
        ...(props.claimUtterance ? { claimUtterance: props.claimUtterance } : {}),
        ...(props.progressSink ? { progressSink: props.progressSink } : {}),
        onProgressError: () => { setProgressError(true); props.onProgressError?.(); },
        ...(props.connectionState ? { connectionState: props.connectionState } : {}),
        ...(props.microphoneMuted !== undefined ? { microphoneMuted: props.microphoneMuted } : {}),
      });
      releaseRecovery.current = binding.attach(active.current);
      setSession(active.current);
    } else {
      active.current?.setDifficulty(settings.difficulty);
      active.current?.setTense(settings.sentenceTense);
    }
  }, [voice, sessionId, props.writtenPractice?.userId, language, settings.difficulty.grammar, settings.difficulty.vocabulary, settings.sentenceTense]);
  useEffect(() => { if (props.connectionState) active.current?.setInteraction({ connection: props.connectionState }); }, [props.connectionState, session]);
  const view = useSyncExternalStore(session?.subscribe ?? noopSubscribe, session?.getSnapshot ?? emptySnapshot, emptySnapshot);
  const writtenResult = view?.written.result;
  const tenseResult = view?.written.selectedTense && writtenResult?.matchedAlternative
    ? { selected: view.written.selectedTense, correct: view.written.selectedTense === writtenResult.matchedAlternative.tense } : undefined;
  const prompt = view?.assessment.context.mode === 'sentence' && getLanguage(view.assessment.context) === language ? view.assessment.context.sentence : undefined;
  const localFeedback = useMemo(() => language !== 'en' && prompt && writtenResult?.status === 'different' && !writtenResult.missingQuestionMark
    ? (language === 'pt' ? portugueseFeedback : frenchFeedback)(prompt, writtenResult.submittedText) : undefined, [language, prompt, writtenResult]);
  // An explicit request belongs to this finalized attempt, never to the next
  // draft (even if the learner happens to type the very same text again).
  const [requestedReview, setRequestedReview] = useState<typeof writtenResult>();
  const oneReview = !!writtenResult && requestedReview === writtenResult;
  useEffect(() => { if (!writtenResult || settings.helpEnabled) setRequestedReview(undefined); }, [writtenResult, settings.helpEnabled]);
  const writtenHint = useWrittenHint(prompt?.id, writtenResult, (settings.helpEnabled || oneReview) && !localFeedback?.resolved, sessionId, view?.assessment, language);
  const acceptedReview = writtenResult?.status === 'different' && writtenHint?.status === 'ready' && writtenHint.review?.status === 'accepted'
    ? writtenHint.review : undefined;
  const reviewedPracticeKey = acceptedReview && writtenResult && view
    ? JSON.stringify([view.assessment.sessionId, view.assessment.exerciseId, view.assessment.generation, view.writtenRestoreVersion, writtenResult.submittedText, acceptedReview.tense]) : '';
  const [reviewedTense, setReviewedTense] = useState<{ key: string; result: WrittenTenseResult }>();
  const currentReviewedKey = useRef(reviewedPracticeKey); currentReviewedKey.current = reviewedPracticeKey;
  // Editing away and returning to the same text starts fresh transient practice.
  useLayoutEffect(() => { setReviewedTense(undefined); }, [reviewedPracticeKey]);
  const displayedTenseResult = acceptedReview
    ? reviewedTense?.key === reviewedPracticeKey ? reviewedTense.result : undefined : tenseResult;
  if (!view || !session || view.assessment.context.mode !== 'sentence' || getLanguage(view.assessment.context) !== language) {
    return <div className="ll-sentences">{matchingSentences(settings.difficulty, sentences, settings.sentenceTense).length
      ? <LoadingStatus>{localize('Preparing your sentence…', 'Préparation de ta phrase…', 'Preparando sua frase…')}</LoadingStatus>
      : <Notice title={localize('No sentences match these settings', 'Aucune phrase ne correspond à ces critères', 'Nenhuma frase corresponde a estas opções')}>
        {localize(`Try a different tense or change grammar (${settings.difficulty.grammar}) or vocabulary (${settings.difficulty.vocabulary}) in Preferences.`,
          `Dans les préférences, choisis un autre temps ou change le niveau de grammaire (${settings.difficulty.grammar}) ou de vocabulaire (${settings.difficulty.vocabulary}).`, `Escolha outro tempo verbal ou altere o nível de gramática (${settings.difficulty.grammar}) ou vocabulário (${settings.difficulty.vocabulary}).`)}
      </Notice>}</div>;
  }
  const snapshot = view.assessment;
  if (snapshot.context.mode !== 'sentence') return null;
  const sentence = snapshot.context.sentence;
  const stage = snapshot.context.stage;
  const translationAccepted = !!acceptedReview || writtenResult?.status === 'matched';
  const writtenSteps = translationAccepted ? (displayedTenseResult?.correct ? 2 : 1) : 0;
  const explainedAlternative = acceptedReview ? undefined : tenseResult?.correct ? writtenResult?.matchedAlternative
    : stage === 'complete' ? sentence.alternatives[0] : undefined;
  const busy = snapshot.interaction.connection !== 'ready' || snapshot.interaction.intent !== 'practice'
    || snapshot.hintPending || snapshot.interaction.processingCount > 0;
  const changedDifficulty = sentence.difficulty.grammar !== view.requestedDifficulty.grammar
    || sentence.difficulty.vocabulary !== view.requestedDifficulty.vocabulary;
  const changedTense = view.requestedTense !== 'all' && !sentence.alternatives.some(item => item.tense === view.requestedTense);
  const canNext = snapshot.canContinue || snapshot.completed && view.nextPoolSize > 0 && isQuiet(snapshot.interaction);
  const errorInHeader = props.rootVoiceError && (snapshot.systemError === props.rootVoiceError
    || snapshot.systemError === 'Voice is unavailable. Please retry when connected.' || snapshot.systemError === 'Voice is unavailable. Your accepted work is preserved.');
  const rows = !showTools ? [] : stage === 'translation'
    ? language === 'pt'
      ? [['Instrução', 'Leia a frase em espanhol.'], ['Sua resposta', 'Escreva ou diga uma frase completa em português com suas palavras. Confira os acentos e as contrações.'], ['Se o áudio não estiver claro', 'Repita ou esclareça sua resposta. Isso não conta como erro.']]
      : language === 'fr'
      ? [['Consigne', 'Lis la phrase en espagnol.'], ['Ta réponse', 'Écris ou dis une phrase complète en français avec tes propres mots. Respecte les accents et les élisions.'], ['Si le son manque de clarté', 'Répète ou précise ta réponse. Cela ne compte pas comme une erreur.']]
      : [['Message', 'Read the Spanish sentence.'], ['Your response', 'Write or speak a complete English sentence using your own words.'], ['If audio is unclear', 'Repeat or clarify; uncertainty is not a mistake.']]
    : getTenseGuide(language).map(item => [item.label, language !== 'en' ? <span lang="es">{item.guidance}</span> : item.guidance]);

  return <SentenceActivity sessionId={sessionId} binding={props.writtenActivity}><div className="ll-sentences" lang={languageTags[language]} data-exercise-id={snapshot.exerciseId} data-stage={stage} data-language={language}>
    <PracticeLayout language={language} exerciseId={snapshot.exerciseId} navigation={navigation} controls={<div className="ll-actions">
      <ProgressDialog language={language} mode="sentence" identity={snapshot} evidence={snapshot.evidence}
        onHoldChange={session.setPresentationHold} controls={props.sessionControls}>
        <p className="ll-written-progress">{localize('Written translation: ', 'Traduction écrite : ', 'Tradução escrita · ')}{translationAccepted ? localize('Checked', 'Validée', 'Verificada') : writtenHint?.review?.status === 'needs-revision' ? localize('Review the highlighted text', 'Vérifie le texte surligné', 'Revise o trecho destacado') : localize('Not checked', 'À vérifier', 'Sem verificação')}</p>
        <p className="ll-written-progress">{localize('Written tense: ', 'Temps choisi : ', 'Tempo verbal · ')}{displayedTenseResult?.correct ? localize('Checked', 'Validé', 'Verificada') : displayedTenseResult ? localize('Try another tense', 'Essaie un autre temps', 'Tente outro tempo verbal') : localize('Not checked', 'À vérifier', 'Sem verificação')}</p>
      </ProgressDialog>
      <ReferenceTable language={language} title={localize("Sentence practice guide", "Guide de traduction", 'Guia de prática de frases')} caption={stage === 'translation' ? localize('Meaning-focused practice guide', 'Comment rendre le sens de la phrase', 'Guia de interpretação') : localize('Structures for your explanation', 'Structures pour ton explication', 'Estruturas para sua explicação')}
        columns={language === 'pt' ? ['Objetivo', 'Dicas'] : language === 'fr' ? ['Objectif', 'Conseils'] : ['Focus', 'Guidance']} rows={rows} onHoldChange={session.setPresentationHold} controls={props.sessionControls} />
    </div>}>
      {progressError && <Notice className="ll-save-warning" tone="warning">{localize('Progress could not be saved. Your current practice remains available.', 'Impossible d’enregistrer ta progression. Tu peux continuer cet exercice.', 'Não foi possível salvar seu progresso. Você pode continuar este exercício.')}</Notice>}
      <PracticeHeading title={localize('Translation', 'Traduction', 'Tradução')} language={language} unit="steps" completed={writtenSteps} total={2} />
      <WrittenTranslation identity={snapshot} language={language} key={`${snapshot.exerciseId}:${view.writtenRestoreVersion}`}
        draft={view.written.draft} result={writtenResult} onDraftChange={session.editWritten}
        onFinalize={session.finalizeWritten} onInvalidate={session.invalidateWritten}
        sentence={sentence} helpEnabled={settings.helpEnabled || oneReview} hint={writtenHint} localNotes={localFeedback?.notes ?? []}
        onAskTutor={() => setRequestedReview(writtenResult)}
        navigation={stage !== 'complete' && <button type="button" className="practice-skip" ref={navigation.nextButton} data-ready={writtenSteps === 2} data-skip-written-check onClick={() => navigation.move(session.skip)} disabled={view.nextPoolSize === 0} aria-label={localize("Next sentence", "Phrase suivante", 'Próxima frase')} title={localize("Next sentence", "Phrase suivante", 'Próxima frase')}>
          {writtenSteps === 2 ? localize('Next', 'Suivante', 'Próxima') : localize('Skip', 'Passer', 'Pular')}
          <Icon name="arrowRight" size={18} />
        </button>} />
      {writtenResult?.status === 'matched' && writtenResult.matchedAlternative && <WrittenTense language={language} focusAction={tenseFocus(sentence.id)}
        key={`${snapshot.exerciseId}:${view.writtenRestoreVersion}:${writtenResult.submittedText}`} {...(view.written.selectedTense ? { initialSelected: view.written.selectedTense } : {})} expected={writtenResult.matchedAlternative.tense}
        onResultChange={result => session.selectWrittenTense(result.selected)} />}
      {explainedAlternative && <SentenceExplanation sentence={sentence} alternative={explainedAlternative}
        reference={!tenseResult?.correct} />}
      {writtenResult?.status === 'matched' && <SentenceRewritePractice sentence={sentence} identity={snapshot} originalTranslation={writtenResult.submittedText} />}
      {acceptedReview && writtenResult && <ReviewedTranslationPractice
        key={reviewedPracticeKey} sentence={sentence} identity={snapshot} draft={writtenResult.submittedText} review={acceptedReview}
        onTenseResult={result => {
          if (currentReviewedKey.current === reviewedPracticeKey) setReviewedTense({ key: reviewedPracticeKey, result });
        }} />}
      {view.nextPoolSize === 0
        ? <Notice tone="warning">{localize('No sentences match these settings. Change the difficulty or tense in Preferences. Your current work is preserved.', 'Aucune phrase ne correspond à ces critères. Change la difficulté ou le temps dans les préférences. Ton travail est conservé.', 'Nenhuma frase corresponde a estas opções. Mude a dificuldade ou o tempo verbal nas preferências. Sua resposta foi mantida.')}</Notice>
        : (changedDifficulty || changedTense) && <Notice>{changedDifficulty && changedTense
          ? localize('Your new settings apply to the next sentence. Your current work is preserved.', 'Tes nouveaux réglages s’appliqueront à la prochaine phrase. Ton travail est conservé.', 'As alterações valem para a próxima frase. Sua resposta foi mantida.')
          : changedDifficulty
            ? localize('New difficulty settings apply to the next prompt. Your current work is preserved.', 'Le nouveau niveau de difficulté s’appliquera à la prochaine phrase. Ton travail est conservé.', 'A nova dificuldade vale para a próxima frase. Sua resposta foi mantida.')
            : localize('The selected tense applies to the next prompt. Your current work is preserved.', 'Le temps choisi s’appliquera à la prochaine phrase. Ton travail est conservé.', 'O tempo escolhido vale para a próxima frase. Sua resposta foi mantida.')}</Notice>}
      <fieldset className="ll-sentence-actions" disabled={stage === 'complete' ? !canNext : busy}>
        <SentencePrompt language={language} stage={stage} onHint={() => session.requestHint()} onNext={() => navigation.move(session.next)}
          showHint={settings.helpEnabled && snapshot.interaction.connection === 'ready' && snapshot.interaction.intent === 'practice'} />
      </fieldset>
      {stage !== 'translation' && !snapshot.completed && <button type="button" className="ll-button" onClick={() => session.reviseTranslation()}>{localize('Revise my translation', 'Modifier ma traduction', 'Revisar minha tradução')}</button>}
      {snapshot.hintPending && <LoadingStatus>{localize('Preparing a hint…', 'Préparation d’un indice…', 'Preparando uma dica…')}</LoadingStatus>}
      {!snapshot.hintPending && snapshot.hint && <Notice className="ll-hint">{snapshot.hint.text}</Notice>}
      {view.notice && view.hintOrigin !== 'authored-fallback' && <Notice>{view.notice}</Notice>}
      {snapshot.systemError && !errorInHeader && <Notice tone="warning" role="alert">{practiceFeedback(language, snapshot.systemError)}</Notice>}
    </PracticeLayout>
  </div></SentenceActivity>;
}

function SentenceActivity({ sessionId, binding, children }: { sessionId: string; binding: WrittenActivityBinding | undefined; children: ReactNode }) {
  const element = useWrittenActivity(sessionId, binding);
  return <div ref={element}>{children}</div>;
}
