import {
  languageTags, getVerbForms, getFormGuidance, getLanguage, type LearnerSettings, type LessonModuleProps,
  type PracticeVerbForm, type VerbMode, type ProgressSink,
} from '../../contracts';
import { copyFor } from '../../ui/course-copy';
import { loadVerbPractice, type VerbPracticeData } from './load-practice';
import { createWrittenPracticeBinding } from '../progress/written-practice-binding';
import type { WrittenPracticeBinding } from '../progress/written-snapshot';
import { useWrittenActivity, type WrittenActivityBinding } from '../progress/use-written-activity';
import { use, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { practiceFeedback, PracticeLayout, useExerciseNavigation, ProgressDialog, ReferenceTable, SpellingField } from '../../ui/mobile';
import { Icon } from '../../ui/Icon';
import { LoadingStatus } from '../../ui/LoadingStatus';
import { Notice } from '../../ui/Notice';
import { LessonToolsVisible } from '../../ui/mobile/lesson-tools-context';
import { PracticeHeading, PracticeMission } from '../../ui/mobile/PracticeGuide';
import { PictureCue } from './PictureCue';
import { WordCue } from './WordCue';
import { VERB_HINTS } from './verb-hints';
import { createVerbSession, type PictureOpening, type VerbSession } from './practice-session';
import { VerbCompletionCard } from './VerbCompletionCard';
import { presentConjugation } from '../../content/present-conjugation';
import { createPicturePreload } from './picture-preload';
import './verbs.css';
import './writing-lines.css';
import { pictureInformation } from '../../content/verb-photo';
import { getVerbTenseGuide } from '../../content/tense-guide';

export type VerbLessonProps = LessonModuleProps & { mode: VerbMode; practice?: VerbPracticeData; opening?: PictureOpening | undefined; writtenPractice?: WrittenPracticeBinding; writtenActivity?: WrittenActivityBinding; progressSink?: ProgressSink; canWrite?: () => boolean; onProgressError?: () => void; sessionControls?: ReactNode; claimUtterance?: (utteranceId: string) => void; rootVoiceError?: string };
const LABELS: Readonly<Record<PracticeVerbForm, string>> = { base: 'Base form', past: 'Past', participle: 'Past participle', infinitive: 'Infinitif', present: 'Présent — je (sans le pronom)' };

export function VerbLesson({ mode, settings, voice, sessionId, onComplete, sessionControls, claimUtterance, rootVoiceError = '', progressSink, onProgressError, canWrite, writtenActivity, writtenPractice, practice: loaded, opening }: VerbLessonProps) {
  const practice = loaded ?? use(loadVerbPractice(settings.learningLanguage ?? 'en', mode));
  const writeGate = useRef(canWrite); writeGate.current = canWrite;
  const [progressError, setProgressError] = useState(false);
  const completed = useRef(onComplete);
  const claim = useRef(claimUtterance);
  completed.current = onComplete;
  claim.current = claimUtterance;
  const [session, setSession] = useState<VerbSession | null>(null);
  useLayoutEffect(() => {
    setProgressError(false);
    const binding = createWrittenPracticeBinding(writtenPractice);
    const current = createVerbSession({ mode, practice,
      ...(opening && !writtenPractice?.initialSnapshot ? { opening } : {}),
      language: settings.learningLanguage ?? 'en', voice, sessionId, ...(writtenPractice ? { writtenPracticeUserId: writtenPractice.userId, onWrittenPracticeChange: binding.changed } : {}), canWrite: () => writeGate.current?.() !== false, ...(progressSink ? { progressSink } : {}), onProgressError: () => { setProgressError(true); onProgressError?.(); }, onComplete: id => completed.current(id), get claimUtterance() { return claim.current; } });
    const release = binding.attach(current);
    setSession(current);
    return () => { release?.(); current.dispose(); };
  }, [mode, practice, opening, settings.learningLanguage, voice, sessionId, writtenPractice?.userId]);
  const text = copyFor(settings.learningLanguage);
  if (!session || session.mode !== mode || session.language !== (settings.learningLanguage ?? 'en') || session.voice !== voice || session.sessionId !== sessionId) {
    return <LoadingStatus>{text('Preparing your verb practice…', 'Préparation de l’exercice de conjugaison…', 'Preparando a prática de verbos…')}</LoadingStatus>;
  }
  return <>
    {progressError && <Notice className="ll-save-warning" tone="warning">{text(
      'Progress could not be saved. Your current practice remains available.',
      'Impossible d’enregistrer ta progression. Tu peux continuer cet exercice.',
      'Não foi possível salvar seu progresso. Você pode continuar este exercício.',
    )}</Notice>}
    <VerbPractice session={session} practice={practice} settings={settings} rootVoiceError={rootVoiceError}
      {...(writtenActivity ? { writtenActivity } : {})} {...(sessionControls !== undefined ? { sessionControls } : {})} />
  </>;
}

function VerbPractice({ session, practice, settings, sessionControls, rootVoiceError, writtenActivity }: { session: VerbSession; practice: VerbPracticeData; writtenActivity?: WrittenActivityBinding; settings: LearnerSettings; sessionControls?: ReactNode; rootVoiceError: string }) {
  const showTools = useContext(LessonToolsVisible);
  const activityElement = useWrittenActivity(session.sessionId, writtenActivity);
  const state = useSyncExternalStore(session.subscribe, session.getSnapshot, session.getSnapshot);
  const { assessment: snapshot } = state;
  const picture = useRef<HTMLImageElement>(null);
  const preload = useRef<ReturnType<typeof createPicturePreload> | null>(null);
  useEffect(() => { preload.current = createPicturePreload(); return () => { preload.current?.dispose(); preload.current = null; }; }, [session]);
  useEffect(() => {
    // The following cue must not compete with the photograph the learner needs now.
    const current = picture.current;
    const queue = preload.current;
    const schedule = () => queue?.setNext(state.nextPicture);
    if (!current || current.complete) schedule();
    else {
      current.addEventListener('load', schedule);
      current.addEventListener('error', schedule);
    }
    return () => {
      current?.removeEventListener('load', schedule);
      current?.removeEventListener('error', schedule);
      queue?.setNext(null);
    };
  }, [session, state.nextPicture?.key, state.nextPicture?.src]);
  const navigation = useExerciseNavigation();
  const next = () => navigation.move(() => state.writtenComplete ? session.nextVerb(snapshot.exerciseId) : session.skip());
  const context = snapshot.context;
  if (context.mode === 'sentence') return null;
  const language = getLanguage(context);
  const french = language === 'fr';
  const forms = getVerbForms(context.verb);
  const labels = language === 'pt' ? {
    ...LABELS, infinitive: 'Infinitivo', present: 'Presente · eu (sem o pronome)', participle: 'Particípio',
  } : { ...LABELS, participle: french ? 'Participe passé · masculin singulier' : LABELS.participle };
  const text = copyFor(language);
  const isPicture = context.mode === 'verb-image';
  const title = isPicture ? text('Find the verb', 'Trouve le verbe', 'Descubra o verbo') : text('Verb forms', 'Conjugaison', 'Formas do verbo');
  const mission = isPicture
    ? text('Write all three forms of the verb.', 'Écris les trois formes du verbe.', 'Escreva as três formas do verbo.')
    : text('Write the past tense and past participle of this verb.', 'Conjugue ce verbe avec « je », puis donne son participe passé.', 'Escreva o presente com “eu” e o particípio deste verbo.');
  const referenceRows = !showTools ? [] : context.verb.language === 'pt' ? [
    ['Significado', 'Diga o significado do verbo em espanhol.'],
    ['Pronúncia', 'Pronuncie o infinitivo, o presente com “eu” e o particípio. Preste atenção à sílaba tônica e aos sons nasais.'],
    ['Suas frases', 'Invente três frases completas. Use o infinitivo na primeira, o presente na segunda e o particípio na terceira.'],
    ['Escrita', isPicture ? 'Escreva o infinitivo, o presente com “eu” sem o pronome e o particípio.' : 'O infinitivo já aparece na tela. Escreva o presente com “eu” sem o pronome e o particípio.'],
    ...getVerbTenseGuide(language).map(item => [item.label, <span lang="es">{item.guidance}</span>]),
    ...(state.writtenComplete ? [
      ['Conjugação no presente', presentConjugation(context.verb)],
      ['Auxiliar dos tempos compostos', context.verb.auxiliary],
      ...context.verb.notes.map(note => ['Observação', <span lang="es">{note}</span>]),
    ] : [['Conjugação completa', 'Complete as formas do verbo para ver a conjugação e as observações.']]),
  ] : french ? [
    ['Sens', 'Donne le sens du verbe en espagnol.'],
    ['Prononciation', 'Prononce l’infinitif, le présent avec « je » et le participe passé. Entraîne-toi à faire les liaisons.'],
    ['Tes phrases', 'Invente trois phrases complètes. Utilise le verbe à l’infinitif dans la première, au présent dans la deuxième et au participe passé dans la troisième.'],
    ['Orthographe', context.mode === 'verb-image' ? 'Écris l’infinitif, le présent avec « je » sans le pronom et le participe passé au masculin singulier.' : 'L’infinitif est déjà donné. Écris le présent avec « je » sans le pronom et le participe passé au masculin singulier.'],
    ...getVerbTenseGuide(language).map(item => [item.label, <span lang="es">{item.guidance}</span>]),
    ...(context.verb.language === 'fr' && state.writtenComplete ? [
      ['Conjugaison au présent', presentConjugation(context.verb)],
      ['Auxiliaire du passé composé', context.verb.auxiliary],
      ...context.verb.notes.map(note => ['Remarque', <span lang="es">{note}</span>]),
    ] : [['Conjugaison complète', 'Complète les formes du verbe pour voir sa conjugaison et les remarques.']]),
  ] : [
    ['Meaning', 'Say what the verb means in Spanish.'],
    ['Pronunciation', 'Pronounce the base, past, and past participle. Natural connected speech is welcome.'],
    ['Original sentences', 'Create one sentence for each form. Normal subject agreement is valid; a participle needs a complete grammatical construction.'],
    ['Spelling', context.mode === 'verb-image' ? 'Write all three forms.' : 'Write the past and past participle. The base is already supplied.'],
    ...getVerbTenseGuide(language).map(item => [item.label, item.guidance]),
  ];
  const arrows = <nav className="verbs-navigation" aria-label={context.mode === 'verb-image' ? text('Picture navigation', 'Navigation entre les images', 'Navegação pelas imagens') : text('Verb navigation', 'Navigation entre les verbes', 'Navegação pelos verbos')}>
    {context.mode === 'verb-image' && <button ref={navigation.previousButton} type="button" className="verbs-photo-button" onClick={() => navigation.move(session.previous, 'previous')} disabled={!state.canGoBack}
      aria-label={text('Previous image', 'Image précédente', 'Imagem anterior')}>
      <Icon name="arrowLeft" size={20} />
    </button>}
    <button ref={navigation.nextButton} type="button" className="verbs-photo-button" onClick={next}
      aria-label={context.mode === 'verb-image' ? text('Next image', 'Image suivante', 'Próxima imagem') : text('Next word', 'Verbe suivant', 'Próxima palavra')}>
      <Icon name="arrowRight" size={20} />
    </button>
  </nav>;
  const errorInHeader = rootVoiceError && (snapshot.systemError === rootVoiceError || snapshot.systemError === 'Voice is unavailable. Please retry when connected.');
  return <div ref={activityElement} className="verbs-lesson" lang={languageTags[language]} data-exercise={snapshot.exerciseId} data-verb={context.verb.id} data-generation={snapshot.generation}>
    <PracticeLayout language={language} exerciseId={snapshot.exerciseId} navigation={navigation} controls={<div className="ll-actions">
      <ProgressDialog language={language} mode={context.mode} identity={context} evidence={snapshot.evidence}
        onHoldChange={session.controller.setPresentationHold} controls={sessionControls} />
      <ReferenceTable language={language} title={text('Verb practice reference', 'Guide de conjugaison', 'Guia de prática de verbos')} caption={text('Four complementary ways to practice', 'Quatre façons de s’entraîner', 'Quatro formas de praticar')} columns={language === 'pt' ? ['Exercício', 'Instruções'] : french ? ['Exercice', 'Consigne'] : ['Work', 'What to do']}
        rows={referenceRows} onHoldChange={session.controller.setPresentationHold} controls={sessionControls} />
    </div>}>
      <PracticeHeading title={title} language={language} unit="forms" completed={state.acceptedForms} total={session.fields.length} />
      <div className={isPicture ? 'verbs-workspace verbs-workspace-picture' : 'verbs-workspace'}>
        <div className="verbs-prompt">
          {isPicture ? <PictureCue language={language} key={snapshot.exerciseId} image={context.verb.image} imageRef={picture}
            information={pictureInformation(practice.photos, context.verb)} navigation={arrows} onHoldChange={session.controller.setPresentationHold} />
            : <WordCue language={language} key={snapshot.exerciseId} base={getFormGuidance(context.verb, forms[0]!)?.accepted.join(' / ') ?? ''}
              information={'lemma' in context.verb ? context.verb.examples.infinitive[0]! : VERB_HINTS[context.verb.id]} navigation={arrows} onHoldChange={session.controller.setPresentationHold} />}
          <PracticeMission language={language}>{mission}</PracticeMission>
        </div>
        <div className="verbs-answers">
          <div className="practice-response-heading">
            <h3>{text('Your answers', 'Tes réponses', 'Suas respostas')}</h3>
            <button type="button" className="practice-skip" onClick={next} data-ready={state.writtenComplete} data-skip-written-check>
              {state.writtenComplete ? text('Next', isPicture ? 'Suivante' : 'Suivant', isPicture ? 'Próxima' : 'Próximo') : text('Skip', 'Passer', 'Pular')}
              <Icon name="arrowRight" size={18} />
            </button>
          </div>
          {session.fields.map(form => {
            const obligation = `spelling:${form}` as const;
            const record = snapshot.evidence[obligation];
            const result = snapshot.results[obligation];
            return <div key={`${snapshot.exerciseId}:${form}`}><SpellingField inlineSuccess language={language} label={labels[form]} value={state.drafts[form] ?? ''}
              {...(record ? { attempt: record.ref } : {})} {...(result ? { result } : {})} processing={record?.status === 'processing'}
              helpEnabled={settings.helpEnabled} untimedHelp={settings.untimedHelp} guidance={getFormGuidance(context.verb, form)}
              onChange={value => session.edit(form, value)} onFinalize={value => session.finalize(form, value)}
              onActivity={activity => session.controller.setInteraction(activity)} onHoldChange={session.controller.setPresentationHold} />
              {record?.status === 'uncertain' && (state.drafts[form] ?? '').trim() && <button type="button" className="ll-button" onClick={() => session.retrySpelling(form)}>{text('Retry checking', 'Vérifier à nouveau', 'Verificar novamente')} {labels[form]}</button>}
            </div>;
          })}
          {snapshot.systemError && !errorInHeader && <Notice tone="warning" className="verbs-system-error">{practiceFeedback(language, snapshot.systemError)}</Notice>}
          {!snapshot.systemError && state.clarification && <Notice className="verbs-clarification">{state.clarification}</Notice>}
          {snapshot.hintPending && <LoadingStatus>{text('Preparing a hint…', 'Préparation d’un indice…', 'Preparando uma dica…')}</LoadingStatus>}
          {!snapshot.hintPending && snapshot.hint && <Notice className="ll-hint">{snapshot.hint.text}</Notice>}
        </div>
      </div>
      {state.writtenComplete && <VerbCompletionCard mode={context.mode} identity={snapshot} verb={context.verb} entry={practice.dictionary.get(context.verb.id) ?? null}
        onNext={next} />}
    </PracticeLayout>
  </div>;
}
