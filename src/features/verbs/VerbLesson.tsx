import { loadVerbPractice, type VerbPracticeData } from './load-practice';
import { createWrittenPracticeBinding } from '../progress/written-practice-binding';
import type { WrittenPracticeBinding } from '../progress/written-snapshot';
import { useWrittenActivity, type WrittenActivityBinding } from '../progress/use-written-activity';
import { use, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { type LearnerSettings, type LessonModuleProps, type PracticeVerbForm, type VerbMode, getVerbForms, getFormGuidance, getLanguage } from '../../contracts';
import { PracticeLayout, useExerciseNavigation, ProgressDialog, ReferenceTable, SpellingField } from '../../ui/mobile';
import { Icon } from '../../ui/Icon';
import { LoadingStatus } from '../../ui/LoadingStatus';
import { Notice } from '../../ui/Notice';
import { LessonToolsVisible } from '../../ui/mobile/lesson-tools-context';
import { PictureCue } from './PictureCue';
import { WordCue } from './WordCue';
import { VERB_HINTS } from './verb-hints';
import { createVerbSession, type PictureOpening, type VerbSession } from './practice-session';
import { VerbCompletionCard } from './VerbCompletionCard';
import { frenchPresent } from '../../content/french-present';
import { createPicturePreload } from './picture-preload';
import type { ProgressSink } from '../../contracts';
import './verbs.css';
import './writing-lines.css';
import { pictureInformation } from '../../content/verb-photo';
import { getVerbTenseGuide } from '../../content/tense-guide';

export type VerbLessonProps = LessonModuleProps & { mode: VerbMode; practice?: VerbPracticeData; opening?: PictureOpening | undefined; writtenPractice?: WrittenPracticeBinding; writtenActivity?: WrittenActivityBinding; progressSink?: ProgressSink; canWrite?: () => boolean; onProgressError?: () => void; sessionControls?: ReactNode; claimUtterance?: (utteranceId: string) => void; rootVoiceError?: string };
const LABELS: Readonly<Record<PracticeVerbForm, string>> = { base: 'Base form', past: 'Past', participle: 'Past participle', infinitive: 'Infinitivo', present: 'Presente — je (sin el pronombre)' };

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
  if (!session || session.mode !== mode || session.language !== (settings.learningLanguage ?? 'en') || session.voice !== voice || session.sessionId !== sessionId) return <LoadingStatus>{settings.learningLanguage === 'fr' ? 'Preparando tu práctica de verbos…' : 'Preparing your verb practice…'}</LoadingStatus>;
  return <>{progressError && <Notice className="ll-save-warning" tone="warning">{settings.learningLanguage === 'fr' ? 'No se pudo guardar el progreso. Tu práctica actual sigue disponible.' : 'Progress could not be saved. Your current practice remains available.'}</Notice>}<VerbPractice session={session} practice={practice} settings={settings} rootVoiceError={rootVoiceError} {...(writtenActivity ? { writtenActivity } : {})} {...(sessionControls !== undefined ? { sessionControls } : {})} /></>;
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
  const labels = { ...LABELS, participle: french ? 'Participio pasado · masculino singular' : LABELS.participle };
  const text = (english: string, spanish: string) => french ? spanish : english;
  const referenceRows = !showTools ? [] : french ? [
    ['Significado', 'Decí el significado en español.'],
    ['Pronunciación', 'Pronunciá el infinitivo, la forma de je en presente y el participio. Practicá los enlaces naturales.'],
    ['Oraciones propias', 'Usá el infinitivo en una construcción natural (por ejemplo, después de otro verbo), una forma conjugada en presente y el participio dentro de una oración completa.'],
    ['Escritura', context.mode === 'verb-image' ? 'Escribí el infinitivo, el presente de je sin el pronombre y el participio pasado en masculino singular.' : 'Escribí el presente de je sin el pronombre y el participio pasado en masculino singular. El infinitivo ya está visible.'],
    ...getVerbTenseGuide(language).map(item => [item.label, item.guidance]),
    ...(context.verb.language === 'fr' && state.writtenComplete ? [
      ['Presente: conjugación', frenchPresent(context.verb)],
      ['Auxiliar del passé composé', context.verb.auxiliary],
      ...context.verb.notes.map(note => ['Nota', note]),
    ] : [['Conjugación completa', 'Completá los campos escritos para consultar la conjugación y las notas de este verbo.']]),
  ] : [
    ['Meaning', 'Say what the verb means in Spanish.'],
    ['Pronunciation', 'Pronounce the base, past, and past participle. Natural connected speech is welcome.'],
    ['Original sentences', 'Create one sentence for each form. Normal subject agreement is valid; a participle needs a complete grammatical construction.'],
    ['Spelling', context.mode === 'verb-image' ? 'Write all three forms.' : 'Write the past and past participle. The base is already supplied.'],
    ...getVerbTenseGuide(language).map(item => [item.label, item.guidance]),
  ];
  const arrows = <nav className="verbs-navigation" aria-label={context.mode === 'verb-image' ? text('Picture navigation', 'Navegación por imágenes') : text('Verb navigation', 'Navegación por verbos')}>
    {context.mode === 'verb-image' && <button ref={navigation.previousButton} type="button" className="verbs-photo-button" onClick={() => navigation.move(session.previous, 'previous')} disabled={!state.canGoBack}
      aria-label={text('Previous image', 'Imagen anterior')}>
      <Icon name="arrowLeft" size={20} />
    </button>}
    <button ref={navigation.nextButton} type="button" className="verbs-photo-button" onClick={next}
      aria-label={context.mode === 'verb-image' ? text('Next image', 'Siguiente imagen') : text('Next word', 'Siguiente verbo')}>
      <Icon name="arrowRight" size={20} />
    </button>
  </nav>;
  const errorInHeader = rootVoiceError && (snapshot.systemError === rootVoiceError || snapshot.systemError === 'Voice is unavailable. Please retry when connected.');
  return <div ref={activityElement} className="verbs-lesson" lang={french ? 'es' : 'en'} data-exercise={snapshot.exerciseId} data-verb={context.verb.id} data-generation={snapshot.generation}>
    <PracticeLayout exerciseId={snapshot.exerciseId} navigation={navigation} controls={<div className="ll-actions">
      <ProgressDialog language={language} mode={context.mode} identity={context} evidence={snapshot.evidence}
        onHoldChange={session.controller.setPresentationHold} controls={sessionControls} />
      <ReferenceTable language={language} title={text('Verb practice reference', 'Guía de práctica de verbos')} caption={text('Four complementary ways to practice', 'Cuatro maneras complementarias de practicar')} columns={french ? ['Práctica', 'Cómo hacerlo'] : ['Work', 'What to do']}
        rows={referenceRows} onHoldChange={session.controller.setPresentationHold} controls={sessionControls} />
    </div>}>
      <div className={context.mode === 'verb-image' ? 'verbs-workspace verbs-workspace-picture' : 'verbs-workspace'}>
        <div className="verbs-prompt">
          {context.mode === 'verb-image' ? <PictureCue language={language} key={snapshot.exerciseId} image={context.verb.image} imageRef={picture}
            information={pictureInformation(practice.photos, context.verb)} navigation={arrows} onHoldChange={session.controller.setPresentationHold} />
            : <WordCue language={language} key={snapshot.exerciseId} base={getFormGuidance(context.verb, forms[0]!)?.accepted.join(' / ') ?? ''}
              information={context.verb.language === 'fr' ? context.verb.image.alt : VERB_HINTS[context.verb.id]} navigation={arrows} onHoldChange={session.controller.setPresentationHold} />}
        </div>
        <div className="verbs-answers">
          {session.fields.map(form => {
            const obligation = `spelling:${form}` as const;
            const record = snapshot.evidence[obligation];
            const result = snapshot.results[obligation];
            return <div key={`${snapshot.exerciseId}:${form}`}><SpellingField inlineSuccess language={language} label={labels[form]} value={state.drafts[form] ?? ''}
              {...(record ? { attempt: record.ref } : {})} {...(result ? { result } : {})} processing={record?.status === 'processing'}
              helpEnabled={settings.helpEnabled} untimedHelp={settings.untimedHelp} guidance={getFormGuidance(context.verb, form)}
              onChange={value => session.edit(form, value)} onFinalize={value => session.finalize(form, value)}
              onActivity={activity => session.controller.setInteraction(activity)} onHoldChange={session.controller.setPresentationHold} />
              {record?.status === 'uncertain' && (state.drafts[form] ?? '').trim() && <button type="button" className="ll-button" onClick={() => session.retrySpelling(form)}>{text('Retry checking', 'Volver a comprobar')} {labels[form]}</button>}
            </div>;
          })}
          {snapshot.systemError && !errorInHeader && <Notice tone="warning" className="verbs-system-error">{snapshot.systemError}</Notice>}
          {!snapshot.systemError && state.clarification && <Notice className="verbs-clarification">{state.clarification}</Notice>}
          {snapshot.hintPending && <LoadingStatus>{text('Preparing a hint…', 'Preparando una pista…')}</LoadingStatus>}
          {!snapshot.hintPending && snapshot.hint && <Notice className="ll-hint">{snapshot.hint.text}</Notice>}
        </div>
      </div>
      {state.writtenComplete && <VerbCompletionCard mode={context.mode} identity={snapshot} verb={context.verb} entry={practice.dictionary.get(context.verb.id) ?? null}
        onNext={next} />}
    </PracticeLayout>
  </div>;
}
