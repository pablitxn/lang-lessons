import { copyFor } from '../../ui/course-copy';
import { createSentenceWrittenPractice } from './written-practice';
import { snapshotIdentity, snapshotObject, type WrittenPracticePort, type WrittenPracticeSnapshot } from '../progress/written-snapshot';
import {
  isCurrentAttempt, isQuiet, sameExercise, type Tense, type ProgressSink, type Difficulty, type ExerciseContext,
  type LearnerInput, type Obligation, type LearningLanguage, type SentenceEntry, type SentenceTenseSelection,
  type VoiceAdapter, type VoiceEvent, type VoiceState,
} from '../../contracts';
import { createAssessmentProgress } from '../progress/assessment-progress';
import { createAssessmentController, type AssessmentClock, type AssessmentController, type AssessmentSnapshot, type InteractionPatch } from '../../assessment';
import { guardTranslationHint, guardTranslationFeedback } from '../../assessment/coaching-policy';
export { TRANSLATION_HINTS, guardTranslationHint } from '../../assessment/coaching-policy';

export function matchingSentences(difficulty: Difficulty, sentences: readonly SentenceEntry[], tense: SentenceTenseSelection = 'all'): readonly SentenceEntry[] {
  return sentences.filter(sentence => sentence.difficulty.grammar === difficulty.grammar
    && sentence.difficulty.vocabulary === difficulty.vocabulary
    && (tense === 'all' || sentence.alternatives.some(alternative => alternative.tense === tense)));
}
function pick(pool: readonly SentenceEntry[], previous: string | undefined, random: () => number): SentenceEntry {
  const candidates = pool.length > 1 ? pool.filter(sentence => sentence.id !== previous) : pool;
  const sample = random();
  if (!Number.isFinite(sample) || sample < 0 || sample >= 1) throw new RangeError('Random sample must be within [0, 1).');
  if (!candidates.length) throw new Error('No authored sentence matches both difficulty settings.');
  return candidates[Math.floor(sample * candidates.length)]!;
}

export interface SentenceLessonSnapshot {
  assessment: AssessmentSnapshot;
  requestedDifficulty: Difficulty;
  requestedTense: SentenceTenseSelection;
  nextPoolSize: number;
  lastResponse: string;
  notice: string;
  muted: boolean;
  hintLevel: 0 | 1 | 2 | 3;
  hintOrigin: 'none' | 'model' | 'mock' | 'authored-fallback';
  coachText: string;
  written: ReturnType<ReturnType<typeof createSentenceWrittenPractice>['getSnapshot']>;
  writtenRestoreVersion: number;
}
export interface SentenceSessionOptions {
  voice: VoiceAdapter;
  sessionId: string;
  difficulty: Difficulty;
  tense?: SentenceTenseSelection;
  language?: LearningLanguage;
  onComplete: (exerciseId: string) => void;
  progressSink?: ProgressSink;
  writtenPracticeUserId?: string;
  onWrittenPracticeChange?: (snapshot: WrittenPracticeSnapshot) => void;
  /** Root supplies a stable gate for its ordered close preparation. */
  canWrite?: () => boolean;
  /** Reserve a final turn before the root forwards unclaimed speech as conversation. */
  claimUtterance?: (utteranceId: string) => void;
  onProgressError?: () => void;
  clock?: AssessmentClock;
  connectionState?: VoiceState;
  microphoneMuted?: boolean;
  sentences: readonly SentenceEntry[];
  random?: () => number;
}
export interface SentenceSession extends WrittenPracticePort {
  editWritten(value: string): void;
  invalidateWritten(): void;
  finalizeWritten(expectedDraft?: string): void;
  selectWrittenTense(tense: Tense): void;
  getSnapshot(): SentenceLessonSnapshot;
  subscribe(listener: () => void): () => void;
  setDifficulty(difficulty: Difficulty): void;
  setTense(tense: SentenceTenseSelection): void;
  setInteraction(patch: InteractionPatch): void;
  setPresentationHold(id: string, held: boolean): void;
  setMuted(muted: boolean): void;
  pause(paused: boolean): void;
  askQuestion(text: string): void;
  resolveQuestion(): void;
  requestHint(): boolean;
  reviseTranslation(): void;
  next(): boolean;
  skip(): boolean;
  dispose(): void;
}

type OralTurn = Extract<VoiceEvent, { type: 'transcript' | 'audio-committed' }>;
const usable = (turn: OralTurn) => turn.type === 'audio-committed' || !turn.uncertain && Boolean(turn.text.trim());
const maxQueuedTurns = 3;

/** Orchestrates the shared controller; there is no feature-owned evidence reducer. */
export function createSentenceSession(options: SentenceSessionOptions): SentenceSession {
  const voice = options.voice;
  const language = options.language ?? options.sentences[0]?.language ?? 'en';
  const sentences = options.sentences;
  const localize = copyFor(language);
  const random = options.random ?? Math.random;
  let requestedDifficulty = { ...options.difficulty };
  let requestedTense = options.tense ?? 'all';
  let sequence = 0;
  let generation = 1;
  let disposed = false;
  let lastResponse = '';
  let notice = '';
  let coachText = '';
  let muted = options.microphoneMuted ?? true;
  let hintLevel: 0 | 1 | 2 | 3 = 0;
  let hintOrigin: SentenceLessonSnapshot['hintOrigin'] = 'none';
  let utterances = new Set<string>();
  let awaitingTranscript: string | undefined;
  const queue: OralTurn[] = [];
  const queueHold = 'sentence-queued-utterances';
  let view: SentenceLessonSnapshot;
  const listeners = new Set<() => void>();
  const reportProgress = createAssessmentProgress(options.progressSink, () => { if (!disposed) options.onProgressError?.(); });
  const identityPrefix = `sentence-${globalThis.crypto.randomUUID()}`;
  let oralEpoch = crypto.randomUUID();
  let writtenRestoreVersion = 0;
  let currentExerciseId = `${identityPrefix}-${generation}`;
  let nextPool = matchingSentences(requestedDifficulty, sentences, requestedTense);
  const first = pick(nextPool, undefined, random);
  function context(sentence: SentenceEntry): ExerciseContext {
    return { sessionId: options.sessionId, exerciseId: currentExerciseId, generation,
      mode: 'sentence', stage: 'translation', language, sentence };
  }
  function makeWritten(next: ExerciseContext) {
    if (next.mode !== 'sentence') throw new Error('Expected sentence context.');
    return createSentenceWrittenPractice({ identity: { sessionId: next.sessionId, exerciseId: next.exerciseId, generation: next.generation }, sentence: next.sentence,
      ...(options.writtenPracticeUserId ? { userId: options.writtenPracticeUserId } : {}),
      ...(options.progressSink ? { sink: options.progressSink } : {}), onError: () => { if (!disposed) options.onProgressError?.(); } });
  }
  let written = makeWritten(context(first)); let writtenIdentity = currentExerciseId;
  let controller: AssessmentController;
  function publish() {
    if (disposed) return;
    const assessment = controller.getSnapshot();
    if (queue.length && (!readyForResponse() || options.canWrite?.() === false || !sameExercise(assessment, queue[0]!.identity))) {
      clearQueue();
      return;
    }
    if (options.canWrite?.() !== false) reportProgress(assessment.evidence, assessment.exerciseId);
    const previous = view;
    const answer = written.getSnapshot();
    view = Object.freeze({ assessment, requestedDifficulty: { ...requestedDifficulty },
      requestedTense, nextPoolSize: nextPool.length, lastResponse, notice, muted,
      hintLevel, hintOrigin, coachText, written: answer, writtenRestoreVersion });
    // Voice and presentation changes do not need to clone the written event history.
    if (options.onWrittenPracticeChange && (previous?.assessment.exerciseId !== assessment.exerciseId
      || previous.written.draft !== answer.draft || previous.written.finalized !== answer.finalized
      || previous.written.selectedTense !== answer.selectedTense)) {
      const saved = written.snapshotWrittenPractice();
      if (saved) options.onWrittenPracticeChange(saved);
    }
    for (const listener of listeners) listener();
  }
  function updateSelection(difficulty: Difficulty, tense: SentenceTenseSelection) {
    if (difficulty.grammar === requestedDifficulty.grammar && difficulty.vocabulary === requestedDifficulty.vocabulary && tense === requestedTense) return;
    requestedDifficulty = { ...difficulty };
    requestedTense = tense;
    nextPool = matchingSentences(requestedDifficulty, sentences, requestedTense);
    publish();
  }
  function startNext(): boolean {
    if (disposed || options.canWrite?.() === false) return false;
    if (!nextPool.length) { notice = localize('No authored prompt matches the selected difficulty and tense. Change either in Preferences.', 'Aucune phrase ne correspond au niveau et au temps choisis. Modifie ta sélection dans les préférences.', 'Nenhuma frase corresponde a essa dificuldade e tempo verbal. Altere uma das opções nas preferências.'); publish(); return false; }
    const current = controller.getSnapshot().context;
    const sentence = pick(nextPool, current.mode === 'sentence' ? current.sentence.id : undefined, random);
    voice.interrupt();
    generation++; currentExerciseId = `${identityPrefix}-${generation}`;
    utterances = new Set(); awaitingTranscript = undefined; lastResponse = ''; notice = ''; coachText = ''; hintLevel = 0; hintOrigin = 'none';
    controller.startExercise(context(sentence));
    return true;
  }
  controller = createAssessmentController({ context: context(first), allowMock: voice.mode === 'mock',
    ...(options.clock ? { clock: options.clock } : {}),
    onCancelHint: () => voice.cancelPendingHints?.(),
    onContextChange: next => { if (next.exerciseId !== writtenIdentity) { written = makeWritten(next); writtenIdentity = next.exerciseId; } hintLevel = 0; hintOrigin = 'none'; coachText = ''; voice.setContext(next); },
    onAdvance: snapshot => { options.onComplete(snapshot.exerciseId); startNext(); },
  });
  const unsubscribeController = controller.subscribe(publish);
  controller.setInteraction({ connection: options.connectionState ?? 'offline' });

  function current(identity: { sessionId: string; exerciseId: string; generation: number }) {
    return !disposed && sameExercise(controller.getSnapshot(), identity);
  }
  function reportFailure(identity: ExerciseContext) {
    if (!current(identity) || options.canWrite?.() === false) return;
    notice = localize('The voice request failed. Previously accepted work is preserved; retry when connected.', 'La demande vocale a échoué. Tes réponses validées sont conservées. Réessaie une fois la connexion rétablie.', 'A solicitação de voz falhou. Suas respostas aceitas foram mantidas. Tente novamente quando a conexão voltar.');
    controller.handleVoiceEvent({ type: 'error', eventId: `sentence-error-${++sequence}`, sessionId: options.sessionId,
      code: 'provider', retryable: true, message: localize('Voice is unavailable. Please reconnect and try again.', 'Le service vocal est indisponible. Reconnecte-toi et réessaie.', 'Voz indisponível. Reconecte e tente novamente.') });
  }
  function submit(input: LearnerInput, identity: ExerciseContext) {
    const failed = () => {
      if (input.attempts.length && !input.attempts.some(ref => {
        const record = controller.getSnapshot().evidence[ref.obligation];
        return record?.status === 'processing' && isCurrentAttempt(record.ref, ref);
      })) return;
      reportFailure(identity);
    };
    try { void voice.submit(input).catch(failed); } catch { failed(); }
  }
  function readyForResponse() {
    const { interaction, completed } = controller.getSnapshot();
    return !disposed && !completed && interaction.connection === 'ready' && interaction.intent === 'practice'
      && !interaction.questionPending;
  }
  function processResponse(turn: OralTurn, obligations: readonly Obligation[]) {
    const { text, utteranceId } = turn;
    const identity = controller.getSnapshot().context;
    const attempts = controller.beginAttempt(obligations, `oral-${oralEpoch}-${++sequence}`);
    if (!attempts.length) return;
    hintOrigin = 'none'; coachText = '';
    if (!usable(turn)) {
      notice = localize('The audio was unclear. Please repeat; this is not a learner error.', 'Je n’ai pas bien entendu. Répète ta réponse. Cela ne compte pas comme une erreur.', 'O áudio não ficou claro. Repita, por favor. Isso não conta como erro.');
      controller.applyBatch({ ...identity, eventId: `unclear-${++sequence}`, results: attempts.map(ref => ({ ref,
        status: 'uncertain', source: { kind: 'audio', utteranceId, audioAvailable: false },
        feedback: localize('The audio needs clarification. Please repeat your response.', 'Le son n’était pas clair. Répète ta réponse.', 'Não entendi bem o áudio. Repita sua resposta.') })) });
      return;
    }
    notice = '';
    submit({ ...identity, inputId: `oral-input-${++sequence}`, kind: 'utterance', text, utteranceId, attempts }, identity);
    publish();
  }
  function clearQueue() {
    queue.length = 0;
    controller.setPresentationHold(queueHold, false);
  }
  function drainQueue() {
    if (disposed || !queue.length) return;
    while (queue.length) {
      const { context, evidence, sentenceStage } = controller.getSnapshot();
      const next = queue[0]!;
      if (!readyForResponse() || options.canWrite?.() === false || !sameExercise(context, next.identity)) break;
      if (next.sentenceScope?.capturedStage !== sentenceStage) {
        // Never promote a translation into explanation evidence. After the last
        // verdict the most recent follow-up can still be a natural question.
        const latest = queue.at(-1)!;
        if (sentenceStage === 'complete' && usable(latest)) {
          submit({ ...context, inputId: `conversation-${++sequence}`, kind: 'utterance',
            text: latest.text, utteranceId: latest.utteranceId, attempts: [] }, context);
        } else {
          notice = localize('Please give a fresh response for this stage.', 'Donne une nouvelle réponse pour cette étape.', 'Dê uma nova resposta para esta etapa.');
        }
        break;
      }
      const obligations = controller.getOpenObligations();
      if (obligations.some(key => evidence[key]?.status === 'processing')) return;
      queue.shift();
      processResponse(next, obligations);
    }
    clearQueue();
  }
  function receive(event: VoiceEvent) {
    if (disposed || event.sessionId !== options.sessionId) return;
    const oral = event.type === 'transcript' || event.type === 'audio-committed';
    if (options.canWrite?.() === false && (event.type === 'assessment' || oral)) {
      if (oral && event.final) {
        utterances.add(event.utteranceId);
        options.claimUtterance?.(event.utteranceId);
      }
      awaitingTranscript = undefined;
      if (queue.length) clearQueue();
      return;
    }
    const before = controller.getSnapshot();
    if (event.type === 'error' || event.type === 'state' && event.state !== 'ready') awaitingTranscript = undefined;
    if (oral) {
      if (!current(event.identity)) return;
      if (event.final && utterances.has(event.utteranceId)) {
        // A verdict can advance the stage before its transcript arrives. Only
        // the latest eligible audio can still update the displayed response.
        if (event.type === 'transcript' && awaitingTranscript === event.utteranceId) {
          awaitingTranscript = undefined;
          if (usable(event)) { lastResponse = event.text; publish(); }
        }
        return;
      }
      controller.handleVoiceEvent(event);
      if (!event.final) return;
      // Even an ineligible final utterance must not be replayed into a later stage.
      utterances.add(event.utteranceId);
      if (!event.sentenceScope?.eligible || event.sentenceScope.capturedStage !== before.sentenceStage) {
        // A delayed question can still reach the root without any grading refs.
        if (!event.sentenceScope) options.claimUtterance?.(event.utteranceId);
        notice = localize('This speech began before the current learning stage. Please give a fresh response for this stage.', 'Tu as commencé à parler avant le début de cette étape. Répète ta réponse.', 'Você começou a falar antes desta etapa. Responda de novo, por favor.');
        publish(); return;
      }
      if (!readyForResponse()) return;
      awaitingTranscript = event.type === 'audio-committed' ? event.utteranceId : undefined;
      if (event.type === 'transcript' && usable(event)) lastResponse = event.text;
      if (queue.length && queue[0]!.sentenceScope?.capturedStage !== before.sentenceStage) clearQueue();
      const obligations = controller.getOpenObligations();
      if (!obligations.length) { publish(); return; } // Root handles questions after completion.
      if (queue.length || obligations.some(key => before.evidence[key]?.status === 'processing')) {
        if (!options.claimUtterance && voice.mode !== 'mock') return;
        options.claimUtterance?.(event.utteranceId);
        // Keep recent corrections when speech arrives faster than verdicts.
        if (queue.length === maxQueuedTurns) queue.shift();
        queue.push(event);
        if (queue.length === 1) controller.setPresentationHold(queueHold, true);
        else publish();
      } else {
        processResponse(event, obligations);
      }
      return;
    }
    if (event.type === 'hint') {
      const guarded = event.hint.stage === 'translation'
        ? guardTranslationHint(event.hint.text, event.hint.level) : { text: event.hint.text, fallback: false };
      if (controller.applyHint({ ...event.hint, text: guarded.text })) {
        hintOrigin = guarded.fallback ? 'authored-fallback' : event.hint.source;
        if (guarded.fallback) notice = localize('A reviewed meaning-focused prompt is shown because the generated hint could not be safely displayed.', 'L’indice proposé n’a pas pu être affiché. Voici un indice vérifié sur le sens de la phrase.', 'A dica gerada não pôde ser exibida com segurança. Mostramos uma dica do curso sobre o sentido da frase.');
        if (guarded.fallback) queueMicrotask(() => {
          if (current(before) && controller.getSnapshot().hint?.requestId === event.hint.requestId) voice.cancelPendingHints?.();
        });
        publish();
      }
      return;
    }
    if (event.type === 'assessment') {
      // No raw pre-acceptance corrective text can bypass the hint envelope via feedback.
      const results = event.batch.results.map(result => ({ ...result,
        feedback: before.sentenceStage === 'translation'
          ? result.status === 'accepted' ? localize('Oral translation accepted. Now explain your actual construction.', 'Traduction orale validée. Explique maintenant la construction que tu as utilisée.', 'Tradução oral aceita. Agora explique a construção que você usou.')
            : result.status === 'uncertain' ? localize('The audio needs clarification. Please repeat without penalty.', 'Je n’ai pas bien entendu. Tu peux répéter sans pénalité.', 'O áudio não ficou claro. Pode repetir sem perder pontos.')
              : localize('Review the Spanish context and try again, or ask for a gradual hint.', 'Relis la phrase en espagnol et réessaie, ou demande un indice.', 'Releia o contexto em espanhol e tente novamente ou peça uma dica.')
          : result.feedback,
      }));
      controller.handleVoiceEvent({ ...event, batch: { ...event.batch, results } });
      if (queue.length) queueMicrotask(drainQueue);
      return;
    }
    if (event.type === 'feedback') {
      if (!current(event.identity)) return;
      const guarded = before.sentenceStage === 'translation'
        ? guardTranslationFeedback(event.text) : { text: event.text, fallback: false };
      coachText = guarded.text;
      if (guarded.fallback) hintOrigin = 'authored-fallback';
      controller.handleVoiceEvent(event); publish(); return;
    }
    if (event.type === 'microphone') muted = event.muted;
    controller.handleVoiceEvent(event.type === 'error' ? { ...event, message: localize('Voice is unavailable. Your accepted work is preserved.', 'Le service vocal est indisponible. Tes réponses validées sont conservées.', 'A voz está indisponível. Suas respostas aceitas foram mantidas.') } : event);
    publish();
  }
  const unsubscribeVoice = voice.subscribe(receive);
  publish();

  const session: SentenceSession = {
    editWritten(value) { if (!disposed && value !== view.written.draft && options.canWrite?.() !== false) { written.edit(value); publish(); } },
    invalidateWritten() { if (!disposed && view.written.finalized && options.canWrite?.() !== false) { written.invalidate(); publish(); } },
    finalizeWritten(expectedDraft) {
      const { draft, finalized } = view.written;
      if (disposed || finalized || !draft.trim() || (expectedDraft !== undefined && expectedDraft !== draft)
        || options.canWrite?.() === false) return;
      written.finalize();
      publish();
    },
    selectWrittenTense(tense) { if (!disposed && options.canWrite?.() !== false) { written.selectTense(tense); publish(); } },
    snapshotWrittenPractice: () => written.snapshotWrittenPractice(),
    restoreWrittenPractice(value) {
      if (disposed || options.canWrite?.() === false || !snapshotObject(value) || value.kind !== 'sentence'
        || !snapshotIdentity(value.identity, options.sessionId) || value.identity.exerciseId === controller.getSnapshot().exerciseId) return false;
      const sentence = sentences.find(item => item.id === value.sentenceId); if (!sentence) return false;
      const next: ExerciseContext = { ...value.identity, mode: 'sentence', stage: 'translation', language, sentence };
      const restored = makeWritten(next); if (!restored.restoreWrittenPractice(value)) return false;
      voice.interrupt(); written = restored; writtenIdentity = value.identity.exerciseId;
      generation = value.identity.generation; currentExerciseId = value.identity.exerciseId; writtenRestoreVersion++;
      oralEpoch = crypto.randomUUID(); utterances = new Set(); awaitingTranscript = undefined; lastResponse = ''; notice = ''; coachText = ''; muted = true;
      controller.startExercise(next); controller.setInteraction({ connection: 'offline', learnerSpeaking: false, assistantSpeaking: false });
      publish(); return true;
    },
    getSnapshot: () => view,
    subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    setDifficulty(difficulty) { updateSelection(difficulty, requestedTense); },
    setTense(tense) { updateSelection(requestedDifficulty, tense); },
    setInteraction: patch => controller.setInteraction(patch),
    setPresentationHold: (id, held) => controller.setPresentationHold(id, held),
    setMuted(next) { if (disposed) return; voice.setMuted(next); },
    pause(paused) { if (disposed) return; if (paused) { awaitingTranscript = undefined; voice.interrupt(); } controller.setInteraction({ intent: paused ? 'pause' : 'practice' }); },
    askQuestion(text) {
      if (disposed || !text.trim()) return;
      if (controller.getSnapshot().interaction.connection !== 'ready') {
        notice = localize('Connect the conversation before asking a question.', 'Démarre un appel avant de poser ta question.', 'Inicie uma chamada antes de fazer uma pergunta.'); publish(); return;
      }
      const identity = controller.getSnapshot().context;
      controller.setInteraction({ questionPending: true });
      if (voice.askQuestion) {
        try { void voice.askQuestion({ ...identity, requestId: `question-${++sequence}`, text: text.trim() }).catch(() => reportFailure(identity)); }
        catch { reportFailure(identity); }
      } else submit({ ...identity, inputId: `question-${++sequence}`, kind: 'typed', text: text.trim(), attempts: [] }, identity);
    },
    resolveQuestion() { controller.setInteraction({ questionPending: false }); },
    requestHint() {
      const snapshot = controller.getSnapshot();
      if (disposed || snapshot.completed || snapshot.sentenceStage === 'complete' || snapshot.hintPending
        || snapshot.interaction.connection !== 'ready' || snapshot.interaction.intent !== 'practice'
        || snapshot.interaction.processingCount > 0 || snapshot.interaction.questionPending) return false;
      const target = controller.getOpenObligations()[0];
      if (!target) return false;
      hintLevel = Math.min(3, hintLevel + 1) as 1 | 2 | 3;
      const request = controller.beginHint(target, hintLevel);
      const identity = snapshot.context;
      try { void voice.requestHint(request).catch(() => reportFailure(identity)); } catch { reportFailure(identity); }
      return true;
    },
    reviseTranslation() {
      if (disposed || options.canWrite?.() === false) return;
      if (queue.length) clearQueue();
      awaitingTranscript = undefined;
      notice = localize('Say your revised translation. Its explanation will be assessed again.', 'Dis ta nouvelle traduction. Ton explication sera réévaluée.', 'Diga sua nova tradução. A explicação será avaliada novamente.'); lastResponse = '';
      // Allocate real controller refs before translation reset removes dependent evidence.
      for (const obligation of ['tense', 'structure', 'meaning-fit'] as const) {
        if (controller.getSnapshot().evidence[obligation]) controller.invalidate(obligation);
      }
      controller.invalidate('translation');
    },
    next() {
      if (disposed) return false;
      const snapshot = controller.getSnapshot();
      if (snapshot.completed) return isQuiet(snapshot.interaction) && startNext();
      if (controller.manualContinue()) return true;
      notice = localize('Finish all four requirements and close any question or helper before continuing.', 'Termine les quatre étapes et ferme les questions et les aides avant de continuer.', 'Conclua os quatro requisitos e feche as perguntas e ajudas antes de continuar.'); publish(); return false;
    },
    skip() {
      // Explicit navigation works offline or paused and never reports completion.
      return !disposed && startNext();
    },
    dispose() { if (disposed) return; disposed = true; queue.length = 0; unsubscribeVoice(); unsubscribeController(); voice.cancelPendingHints?.(); controller.dispose(); listeners.clear(); },
  };
  return session;
}
