import { copyFor } from '../../ui/course-copy';
import { snapshotIdentity, snapshotId, snapshotObject, type VerbWrittenSnapshot, type WrittenPracticeSnapshot } from '../progress/written-snapshot';
import {
  getVerbForms, hasValidEvidenceSource, isCurrentAttempt, sameExercise, type EvidenceLedger, type ProgressSink,
  type ExerciseContext, type ExerciseIdentity, type LearnerInput, type Obligation, type VerbEntry,
  type PracticeVerbForm, type LearningLanguage, type VerbMode, type VoiceAdapter, type VoiceEvent,
} from '../../contracts';
import { createAssessmentProgress } from '../progress/assessment-progress';
import { assessSpelling, createAssessmentController, type AssessmentClock, type AssessmentController, type AssessmentSnapshot } from '../../assessment';
import { findPhoto } from '../../content/verb-photo';
import type { VerbPracticeData } from './load-practice';

export interface VerbSessionSnapshot {
  assessment: AssessmentSnapshot;
  drafts: Readonly<Partial<Record<PracticeVerbForm, string>>>;
  coachText: string;
  clarification: string;
  lastUtterance: string;
  question: string;
  muted: boolean;
  canGoBack: boolean;
  acceptedForms: number;
  writtenComplete: boolean;
  pictureComplete: boolean;
  nextPicture: import("../../contracts").NextPicture | null;
}
export interface VerbSessionOptions {
  practice: Pick<VerbPracticeData, 'verbs' | 'photos'>;
  opening?: PictureOpening;
  voice: VoiceAdapter;
  sessionId: string;
  mode: VerbMode;
  language?: LearningLanguage;
  onComplete: (exerciseId: string) => void;
  progressSink?: ProgressSink;
  writtenPracticeUserId?: string;
  onWrittenPracticeChange?: (snapshot: WrittenPracticeSnapshot) => void;
  /** Root supplies a stable gate for its ordered close preparation. */
  canWrite?: () => boolean;
  onProgressError?: () => void;
  clock?: AssessmentClock;
  random?: () => number;
  /** Injectable ephemeral namespace for deterministic fixtures, never persisted. */
  namespace?: string;
  /** Root reserves a live utterance while this feature queues its assessment. */
  claimUtterance?: ((utteranceId: string) => void) | undefined;
}
interface PendingUtterance extends ExerciseIdentity { text: string; utteranceId: string; uncertain: boolean }
interface HistoryEntry {
  verb: VerbEntry;
  drafts: Partial<Record<PracticeVerbForm, string>>;
  finalized: readonly PracticeVerbForm[];
  completed: boolean;
}

function shuffle<T>(items: T[], random = Math.random): T[] {
  for (let index = 0; index < items.length - 1; index++) {
    const sample = random();
    if (!Number.isFinite(sample) || sample < 0 || sample >= 1) {
      throw new RangeError('Random sample must be finite and within [0, 1).');
    }
    const swap = index + Math.floor(sample * (items.length - index));
    [items[index], items[swap]] = [items[swap]!, items[index]!];
  }
  return items;
}

export interface PictureOpening {
  readonly deck: readonly VerbEntry[];
  readonly firstPhotos: VerbPracticeData['photos'];
}

/** Reserve exactly the draws the session would make before its first cue. */
export function preparePictureOpening(practice: VerbSessionOptions['practice'], random = Math.random): PictureOpening {
  const deck = shuffle([...practice.verbs], random);
  const firstPhotos = shuffle(practice.photos.filter(photo => photo.verbId === deck[0]?.id), random);
  if (!firstPhotos.length) throw new Error('No reviewed photograph for the first verb.');
  return { deck, firstPhotos };
}

/** Feature orchestration only. The shared controller owns every evidence gate and timer. */
export function createVerbSession(options: VerbSessionOptions) {
  const { voice, mode, sessionId } = options;
  const language = options.language ?? 'en';
  const copy = copyFor(language);
  const { verbs, photos: languagePhotos } = options.practice;
  if (!verbs.length || (verbs[0]!.language ?? 'en') !== language) throw new Error('Verb curriculum language mismatch.');
  const forms = getVerbForms(verbs[0]!);
  const emptyDrafts = (): Partial<Record<PracticeVerbForm, string>> => Object.fromEntries(forms.map(form => [form, '']));
  const emptyRevisions = (): Partial<Record<PracticeVerbForm, number>> => Object.fromEntries(forms.map(form => [form, 0]));
  const namespace = options.namespace ?? crypto.randomUUID();
  const listeners = new Set<() => void>();
  const reportProgress = createAssessmentProgress(options.progressSink, () => { if (!disposed) options.onProgressError?.(); });
  const fields: readonly PracticeVerbForm[] = mode === 'verb-image' ? forms : forms.slice(1);
  let generation = 1;
  let restoredExerciseId: string | null = null;
  let oralEpoch = crypto.randomUUID();
  let restoring = false;
  let spellingRestoreAttempts: Partial<Record<PracticeVerbForm, string>> = {};
  let spellingOffsets: Partial<Record<PracticeVerbForm, number>> = {};
  let sequence = 0;
  let disposed = false;
  let initialized = false;
  let scheduledDrain = false;
  let drafts: VerbSessionSnapshot['drafts'] = emptyDrafts();
  let draftRevisions = emptyRevisions();
  let submittedRevisions: Partial<Record<PracticeVerbForm, number>> = {};
  let coachText = copy('Say the meaning in Spanish, pronounce all three forms, and make one original sentence for each. Any order works.', 'Donne le sens en espagnol. Prononce l’infinitif, le présent avec « je » et le participe passé. Invente une phrase pour chaque forme.', 'Diga o significado em espanhol. Pronuncie o infinitivo, o presente com “eu” e o particípio. Invente uma frase com cada forma.');
  let clarification = '';
  const unclearAudio = copy("I didn't catch that clearly. Please say it again when you are ready.", 'Je n’ai pas bien entendu. Répète quand tu veux.', 'Não ouvi bem. Repita quando quiser.');
  let lastUtterance = '';
  let awaitingTranscript: string | undefined;
  let question = '';
  let muted = false;
  let queue: PendingUtterance[] = [];
  let heard = new Set<string>();
  let hintTargetKey = '';
  let hintLevel: 1 | 2 | 3 = 1;
  let pendingHintId = '';
  let pendingQuestionId = '';
  let view: VerbSessionSnapshot;
  let controller: AssessmentController;
  const initialEvents: VoiceEvent[] = [];
  const queueHold = `${namespace}-queued-utterances`;
  const reviewHold = `${namespace}-completed-review`;
  const photoBags = new Map<VerbEntry['id'], (typeof languagePhotos)[number][]>();
  const lastPhotos = new Map<VerbEntry['id'], string>();
  const opening = mode === 'verb-image' ? options.opening : undefined;
  if (opening) photoBags.set(opening.deck[0]!.id, [...opening.firstPhotos]);
  const history = shuffledDeck();
  let historyIndex = 0;

  function newEntry(verb: VerbEntry): HistoryEntry {
    return { verb, drafts: emptyDrafts(), finalized: [], completed: false };
  }
  function withNextPhoto(verb: VerbEntry): VerbEntry {
    let photos = photoBags.get(verb.id);
    if (!photos?.length) {
      photos = shuffle(languagePhotos.filter(photo => photo.verbId === verb.id), options.random);
      if (!photos.length) throw new Error(`No reviewed photograph for ${verb.id}.`);
      if (photos.length > 1 && photos[0]!.src === lastPhotos.get(verb.id)) {
        [photos[0], photos[1]] = [photos[1]!, photos[0]!];
      }
      photoBags.set(verb.id, photos);
    }
    const photo = photos.shift()!;
    lastPhotos.set(verb.id, photo.src);
    return { ...verb, image: { src: photo.src, alt: photo.alt, attribution: photo.attribution } };
  }
  function shuffledDeck(previous?: VerbEntry): HistoryEntry[] {
    // Every round contains each verb once, regardless of its photo collection size.
    const deck = !previous && opening ? [...opening.deck] : shuffle([...verbs], options.random);
    if (deck.length > 1 && deck[0]!.id === previous?.id) {
      [deck[0], deck[1]] = [deck[1]!, deck[0]!];
    }
    // Photo bags are consumed only for new rounds, never while revisiting history.
    return deck.map(verb => newEntry(mode === 'verb-image' ? withNextPhoto(verb) : verb));
  }
  function context(verb: VerbEntry): ExerciseContext {
    return { sessionId, exerciseId: restoredExerciseId ?? `${namespace}:${mode}:${verb.id}:${generation}`, generation, mode, language, verb };
  }
  function checkPendingSpelling(form: PracticeVerbForm) {
    const snapshot = controller.getSnapshot();
    const record = snapshot.evidence[`spelling:${form}`];
    if (record?.status !== 'processing') return;
    const inputId = `local-spelling-${form}-${++sequence}`;
    controller.applyBatch({ ...snapshot.context, eventId: inputId,
      results: [assessSpelling(snapshot.context, record.ref, drafts[form] ?? '', inputId)] });
  }
  function visit(index: number) {
    if (disposed || options.canWrite?.() === false || index === historyIndex || !history[index]) return false;
    const current = history[historyIndex]!;
    current.drafts = { ...drafts };
    current.finalized = fields.filter(form => submittedRevisions[form] === draftRevisions[form]);
    // A deferred adapter may still be checking a submitted draft. Finish that
    // spelling locally under its original ref before silencing history replay.
    for (const form of current.finalized) checkPendingSpelling(form);
    const next = history[index]!;
    voice.interrupt();
    historyIndex = index;
    restoredExerciseId = null; spellingOffsets = {}; spellingRestoreAttempts = {};
    generation++; drafts = { ...next.drafts }; queue = []; heard = new Set();
    draftRevisions = emptyRevisions(); submittedRevisions = {};
    hintTargetKey = ''; hintLevel = 1; lastUtterance = ''; awaitingTranscript = undefined; clarification = '';
    pendingHintId = ''; pendingQuestionId = ''; question = '';
    coachText = copy('Keep speaking naturally, and ask questions whenever you need.', 'Continue à parler naturellement et pose tes questions quand tu veux.', 'Continue falando naturalmente e pergunte sempre que quiser.');
    // Prime the progress observer with fresh local refs without submitting
    // earlier answers again. Oral/provider work never crosses visits.
    restoring = true;
    try {
      controller.startExercise(context(next.verb));
      controller.setInteraction({ learnerSpeaking: false, assistantSpeaking: false });
      for (const form of next.finalized) {
        if (!(drafts[form] ?? '').trim()) continue;
        controller.beginAttempt([`spelling:${form}`]);
        checkPendingSpelling(form);
        submittedRevisions[form] = draftRevisions[form] ?? 0;
      }
      // Completed exercises remain editable for manual review.
      if (next.completed) controller.setPresentationHold(reviewHold, true);
    } finally { restoring = false; }
    publish();
    return true;
  }
  function startNext() {
    if (disposed || options.canWrite?.() === false) return false;
    if (historyIndex === history.length - 1) {
      history.push(...shuffledDeck(history[historyIndex]!.verb));
    }
    return visit(historyIndex + 1);
  }
  function previous() {
    if (disposed || historyIndex === 0) return false;
    return visit(historyIndex - 1);
  }
  function progressLedger(): EvidenceLedger {
    const evidence = controller.getSnapshot().evidence;
    // Only a restored exercise needs its spelling references mapped back to saved revisions.
    if (restoredExerciseId === null) return evidence;
    const ledger = { ...evidence };
    for (const form of fields) {
      const key = `spelling:${form}` as const; const record = ledger[key];
      if (record) ledger[key] = { ...record, ref: { ...record.ref, revision: record.ref.revision + (spellingOffsets[form] ?? 0), attemptId: record.ref.revision === 1 ? spellingRestoreAttempts[form] ?? record.ref.attemptId : record.ref.attemptId } };
    }
    return ledger;
  }
  function snapshotWrittenPractice(): VerbWrittenSnapshot | null {
    if (!options.writtenPracticeUserId) return null;
    const current = controller.getSnapshot(); if (current.context.mode === 'sentence') return null;
    const ledger = progressLedger();
    return { schemaVersion: 1, kind: mode, userId: options.writtenPracticeUserId,
      identity: { sessionId, exerciseId: current.exerciseId, generation: current.generation },
      verbId: current.context.verb.id, photoSrc: current.context.verb.image.src, drafts: { ...drafts },
      records: fields.flatMap(form => { const record = ledger[`spelling:${form}`]; return record ? [{ form,
        revision: record.ref.revision, attemptId: record.ref.attemptId,
        finalized: submittedRevisions[form] === draftRevisions[form] && ['accepted', 'incorrect', 'uncertain'].includes(record.status) }] : []; }) };
  }
  function restoreWrittenPractice(value: unknown): boolean {
    if (disposed || options.canWrite?.() === false || !snapshotObject(value) || Object.keys(value).length !== 8
      || value.schemaVersion !== 1 || value.kind !== mode || !options.writtenPracticeUserId || value.userId !== options.writtenPracticeUserId
      || !snapshotIdentity(value.identity, sessionId) || value.identity.exerciseId === controller.getSnapshot().exerciseId || !snapshotObject(value.drafts) || Object.keys(value.drafts).length !== 3
      || !Object.values(value.drafts).every(draft => typeof draft === 'string' && draft.length <= 1000) || !forms.every(form => Object.hasOwn(value.drafts as object, form))
      || !Array.isArray(value.records) || value.records.length > fields.length) return false;
    const verb = verbs.find(item => item.id === value.verbId); if (!verb) return false;
    const photo = typeof value.photoSrc === 'string' ? findPhoto(languagePhotos, verb.id, value.photoSrc) : undefined;
    if (mode === 'verb-image' ? !photo : value.photoSrc !== verb.image.src) return false;
    const restoredForms = new Set<string>();
    for (const record of value.records) {
      if (!snapshotObject(record) || Object.keys(record).length !== 4 || !fields.includes(record.form as PracticeVerbForm) || restoredForms.has(record.form as string)
        || !Number.isSafeInteger(record.revision) || (record.revision as number) < 1 || !snapshotId(record.attemptId)
        || typeof record.finalized !== 'boolean' || record.finalized && !(value.drafts[record.form as string] as string).trim()) return false;
      restoredForms.add(record.form as string);
    }
    const saved = value as unknown as VerbWrittenSnapshot;
    restoring = true;
    try {
      voice.interrupt(); oralEpoch = crypto.randomUUID(); queue = []; heard = new Set(); muted = true;
      lastUtterance = ''; awaitingTranscript = undefined; question = ''; pendingQuestionId = ''; pendingHintId = ''; clarification = '';
      generation = saved.identity.generation; restoredExerciseId = saved.identity.exerciseId;
      const index = history.findIndex(entry => entry.verb.id === verb.id);
      if (index > 0) [history[0], history[index]] = [history[index]!, history[0]!];
      historyIndex = 0;
      if (mode === 'verb-image' && photo) {
        // The deck reserved one photo at startup. Trade it for the saved photo
        // in the existing shuffle so the first rotation still covers every file.
        const remaining = photoBags.get(verb.id)!;
        const slot = remaining.findIndex(item => item.src === photo.src);
        if (slot >= 0) remaining[slot] = findPhoto(languagePhotos, verb.id, history[0]!.verb.image.src)!;
        lastPhotos.set(verb.id, photo.src);
      }
      const selected = photo ? { ...verb, image: { src: photo.src, alt: photo.alt, attribution: photo.attribution } } : verb;
      history[0] = newEntry(selected); drafts = { ...saved.drafts }; submittedRevisions = {};
      draftRevisions = emptyRevisions(); spellingOffsets = {}; spellingRestoreAttempts = {};
      controller.startExercise(context(selected));
      for (const record of saved.records) {
        spellingOffsets[record.form] = record.revision - 1; spellingRestoreAttempts[record.form] = record.attemptId;
        const obligation = `spelling:${record.form}` as const;
        if (record.finalized) {
          controller.beginAttempt([obligation], record.attemptId);
          checkPendingSpelling(record.form);
          submittedRevisions[record.form] = 0;
        } else controller.invalidate(obligation);
      }
      controller.setInteraction({ connection: 'offline', learnerSpeaking: false, assistantSpeaking: false });
    } finally { restoring = false; }
    publish(); return true;
  }
  // Dictionary presentation is written-only; it must not alter the oral completion ledger.
  function acceptedForms() {
    const snapshot = controller.getSnapshot();
    return fields.filter(form => {
      const obligation = `spelling:${form}` as const;
      const record = snapshot.evidence[obligation];
      return record?.status === 'accepted' && record.ref.obligation === obligation
        && sameExercise(snapshot, record.ref) && record.source !== undefined
        && hasValidEvidenceSource({ ref: record.ref, source: record.source }, voice.mode === 'mock');
    }).length;
  }
  function publish() {
    if (disposed || !initialized) return;
    if (options.progressSink && options.canWrite?.() !== false) reportProgress(progressLedger(), controller.getSnapshot().exerciseId, !restoring);
    if (restoring) return;
    const count = acceptedForms();
    const acceptedWriting = count === fields.length;
    view = { assessment: controller.getSnapshot(), drafts: Object.freeze(drafts), coachText, clarification, lastUtterance, question, muted, canGoBack: historyIndex > 0,
      acceptedForms: count, writtenComplete: acceptedWriting, pictureComplete: mode === 'verb-image' && acceptedWriting,
      nextPicture: mode === 'verb-image' && history[historyIndex + 1] ? { key: `${namespace}:${generation}:${historyIndex + 1}`, src: history[historyIndex + 1]!.verb.image.src } : null };
    if (options.onWrittenPracticeChange) { const saved = snapshotWrittenPractice(); if (saved) options.onWrittenPracticeChange(saved); }
    for (const listener of listeners) listener();
  }
  function scheduleDrain() {
    if (scheduledDrain || disposed || !initialized || queue.length === 0) return;
    scheduledDrain = true;
    queueMicrotask(() => { scheduledDrain = false; drain(); });
  }
  function clearQueue() {
    queue = [];
    if (initialized) controller.setPresentationHold(queueHold, false);
  }
  function failed(identity: ExerciseIdentity, stillRelevant: () => boolean) {
    if (disposed || !sameExercise(controller.getSnapshot(), identity) || !stillRelevant()) return;
    clearQueue();
    controller.handleVoiceEvent({ type: 'error', eventId: `submit-error-${++sequence}`, sessionId,
      code: 'connection', retryable: true, message: copy('This response could not be processed. Your accepted work is safe. Reconnect, then try again.', 'Impossible de traiter ta réponse. Tes réponses validées sont conservées. Reconnecte-toi et réessaie.', 'Não foi possível processar sua resposta. Suas respostas validadas foram preservadas. Conecte novamente e tente de novo.') });
  }
  function submit(input: LearnerInput) {
    const stillRelevant = () => {
      const current = controller.getSnapshot();
      return input.attempts.length ? input.attempts.some(ref => {
        const record = current.evidence[ref.obligation];
        return record?.status === 'processing' && isCurrentAttempt(record.ref, ref);
      }) : input.kind === 'utterance' || current.interaction.questionPending && pendingQuestionId === input.inputId;
    };
    try { Promise.resolve(voice.submit(input)).catch(() => failed(input, stillRelevant)); }
    catch { failed(input, stillRelevant); }
  }
  function oralTargets(): readonly Obligation[] {
    return controller.getOpenObligations().filter(obligation => !obligation.startsWith('spelling:'));
  }
  function drain() {
    if (disposed || !queue.length) return;
    if (options.canWrite?.() === false) { clearQueue(); return; }
    const snapshot = controller.getSnapshot();
    if (snapshot.interaction.questionPending || snapshot.interaction.intent !== 'practice' || snapshot.interaction.connection !== 'ready') {
      clearQueue(); return;
    }
    const targets = oralTargets();
    // Do not supersede a continuing utterance's pending valid evidence.
    if (targets.some(target => snapshot.evidence[target]?.status === 'processing')) return;
    const utterance = queue.shift()!;
    if (!sameExercise(snapshot, utterance)) { scheduleDrain(); if (!queue.length) clearQueue(); return; }
    if (targets.length) {
      const refs = controller.beginAttempt(targets, `utterance-${oralEpoch}-${utterance.utteranceId}`);
      if (refs.length && utterance.uncertain) {
        controller.applyBatch({ ...utterance, eventId: `uncertain-${++sequence}`, results: refs.map(ref => ({
          ref, status: 'uncertain', source: { kind: 'audio', utteranceId: utterance.utteranceId, audioAvailable: false },
          feedback: unclearAudio,
        })) });
      } else if (refs.length) {
        submit({ sessionId, exerciseId: snapshot.exerciseId, generation: snapshot.generation,
          inputId: `oral-${++sequence}`, kind: 'utterance', text: utterance.text, utteranceId: utterance.utteranceId, attempts: refs });
      }
    } else if (utterance.uncertain) {
      coachText = copy("I didn't catch that clearly. Please clarify before we move on.", 'Je n’ai pas bien entendu. Peux-tu préciser ta réponse avant de continuer ?', 'Não ouvi bem. Pode esclarecer sua resposta antes de continuar?');
      clarification = coachText;
      controller.setInteraction({ questionPending: true });
    } else {
      // A prior queued assessment may have completed the oral checklist. Preserve
      // this reserved turn as conversation instead of silently consuming a question.
      submit({ sessionId, exerciseId: snapshot.exerciseId, generation: snapshot.generation,
        inputId: `conversation-${++sequence}`, kind: 'utterance', text: utterance.text,
        utteranceId: utterance.utteranceId, attempts: [] });
    }
    if (!queue.length) controller.setPresentationHold(queueHold, false); else scheduleDrain();
  }
  function handleEvent(event: VoiceEvent) {
    if (disposed || event.sessionId !== sessionId) return;
    const oral = event.type === 'transcript' || event.type === 'audio-committed';
    if (options.canWrite?.() === false && (event.type === 'assessment' || oral)) {
      if (oral && event.final) {
        heard.add(event.utteranceId);
        options.claimUtterance?.(event.utteranceId);
      }
      awaitingTranscript = undefined;
      if (queue.length) clearQueue();
      return;
    }
    if (event.type === 'error' || event.type === 'state' && event.state !== 'ready') awaitingTranscript = undefined;
    if (oral && event.final && heard.has(event.utteranceId)) {
      // The audio already owns its attempt, including while it waits in the queue.
      if (event.type === 'transcript' && awaitingTranscript === event.utteranceId && sameExercise(controller.getSnapshot(), event.identity)) {
        awaitingTranscript = undefined;
        if (!event.uncertain && event.text.trim()) { lastUtterance = event.text; publish(); }
      }
      return;
    }
    controller.handleVoiceEvent(event.type === 'error' && language !== 'en'
      ? { ...event, message: language === 'pt' ? 'O serviço de voz está indisponível. Suas respostas validadas foram preservadas.' : 'Le service vocal est indisponible. Tes réponses validées sont conservées.' }
      : event);
    if (event.type === 'microphone') { muted = event.muted; publish(); }
    if (event.type === 'intent' && event.intent === 'question-resolved') {
      pendingQuestionId = ''; clarification = ''; publish();
    }
    if (event.type === 'intent' && event.intent === 'question') pendingHintId = '';
    if (event.type === 'hint' && event.hint.requestId === pendingHintId && controller.getSnapshot().hint?.requestId === event.hint.requestId) {
      coachText = event.hint.text; publish();
    }
    if (event.type === 'feedback' && sameExercise(controller.getSnapshot(), event.identity)) {
      coachText = event.text; publish();
    }
    if (event.type === 'error' || (event.type === 'state' && event.state !== 'ready') || (event.type === 'intent' && event.intent !== 'question-resolved')) clearQueue();
    if (!oral || !event.final || !sameExercise(controller.getSnapshot(), event.identity)) return;
    heard.add(event.utteranceId);
    awaitingTranscript = event.type === 'audio-committed' ? event.utteranceId : undefined;
    if (event.type === 'transcript') lastUtterance = event.text;
    const interaction = controller.getSnapshot().interaction;
    if (interaction.questionPending && event.type === 'transcript') question = event.text;
    const uncertain = event.type === 'transcript' && (event.uncertain || !event.text.trim());
    clarification = uncertain ? unclearAudio : '';
    if (uncertain) coachText = clarification;
    publish();
    if (interaction.questionPending || interaction.intent !== 'practice' || interaction.connection !== 'ready') return;
    if (!oralTargets().length) return; // Root retains natural conversation after the checklist.
    const claimUtterance = options.claimUtterance;
    if (voice.mode !== 'mock' && !claimUtterance) {
      coachText = copy('Live verb assessment is unavailable in this session. Your current work is safe.', 'L’évaluation orale est indisponible pour cette séance. Tes réponses sont conservées.', 'A avaliação oral está indisponível nesta sessão. Suas respostas foram preservadas.');
      publish(); return;
    }
    claimUtterance?.(event.utteranceId);
    queue.push({ ...event.identity, text: event.text, utteranceId: event.utteranceId, uncertain });
    controller.setPresentationHold(queueHold, true);
    scheduleDrain();
  }

  // Subscribe before setContext so synchronously replayed adapter state is retained.
  const unsubscribeVoice = voice.subscribe(event => initialized ? handleEvent(event) : initialEvents.push(event));
  controller = createAssessmentController({ context: context(history[0]!.verb), allowMock: voice.mode === 'mock',
    ...(options.clock ? { clock: options.clock } : {}),
    onContextChange: next => voice.setContext(next),
    onCancelHint: () => voice.cancelPendingHints?.(),
    onAdvance: snapshot => {
      if (disposed || snapshot.context.mode === 'sentence') return;
      const entry = history[historyIndex]!;
      if (entry.completed) return;
      entry.completed = true;
      options.onComplete(snapshot.exerciseId);
      // Both modes keep the completed verb's dictionary available until Next.
      if (!disposed) publish();
    },
  });
  const unsubscribeController = controller.subscribe(() => { publish(); scheduleDrain(); });
  initialized = true;
  publish();
  for (const event of initialEvents) handleEvent(event);

  function finalize(form: PracticeVerbForm, value: string) {
    if (disposed || options.canWrite?.() === false || !fields.includes(form) || value !== drafts[form] || !value.trim()) return;
    // Controller refs change from editing to processing; that is not a new draft.
    if (submittedRevisions[form] === draftRevisions[form]) return;
    submittedRevisions[form] = draftRevisions[form] ?? 0;
    const refs = controller.beginAttempt([`spelling:${form}`]);
    if (!refs.length) return;
    const snapshot = controller.getSnapshot();
    submit({ sessionId, exerciseId: snapshot.exerciseId, generation: snapshot.generation,
      inputId: `spelling-${form}-${++sequence}`, kind: 'typed', text: value, attempts: refs });
  }

  function nextVerb(expectedExerciseId: string) {
    if (disposed || controller.getSnapshot().exerciseId !== expectedExerciseId || acceptedForms() !== fields.length) return false;
    return startNext();
  }

  return {
    mode, language, sessionId, voice, fields, controller, snapshotWrittenPractice, restoreWrittenPractice,
    getSnapshot: () => view,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    edit(form: PracticeVerbForm, value: string) {
      if (disposed || options.canWrite?.() === false || controller.getSnapshot().completed || !fields.includes(form)) return;
      drafts = { ...drafts, [form]: value };
      draftRevisions[form] = (draftRevisions[form] ?? 0) + 1;
      controller.invalidate(`spelling:${form}`);
    },
    finalize, nextVerb,
    nextPicture(expectedExerciseId: string) {
      return mode === 'verb-image' && nextVerb(expectedExerciseId);
    },
    // Explicit history navigation never reports completion.
    skip: startNext,
    previous,
    retrySpelling(form: PracticeVerbForm) {
      if (disposed || controller.getSnapshot().evidence[`spelling:${form}`]?.status !== 'uncertain') return;
      delete submittedRevisions[form];
      finalize(form, drafts[form] ?? '');
    },
    ask(text: string) {
      if (disposed || !text.trim()) return;
      if (controller.getSnapshot().interaction.connection !== 'ready') {
        clarification = copy('Connect the conversation before asking a question.', 'Démarre un appel avant de poser ta question.', 'Inicie uma chamada antes de fazer sua pergunta.');
        publish(); return;
      }
      question = text.trim(); pendingHintId = ''; clarification = '';
      clearQueue();
      controller.setInteraction({ questionPending: true });
      const snapshot = controller.getSnapshot();
      pendingQuestionId = `question-${++sequence}`;
      // A nonempty conversational question has no assessment targets and cannot pass gates.
      if (voice.askQuestion) {
        const request = { sessionId, exerciseId: snapshot.exerciseId, generation: snapshot.generation, requestId: pendingQuestionId, text: question };
        const stillRelevant = () => pendingQuestionId === request.requestId && controller.getSnapshot().interaction.questionPending;
        try { Promise.resolve(voice.askQuestion(request)).catch(() => failed(request, stillRelevant)); }
        catch { failed(request, stillRelevant); }
      } else submit({ sessionId, exerciseId: snapshot.exerciseId, generation: snapshot.generation,
        inputId: pendingQuestionId, kind: 'typed', text: question, attempts: [] });
    },
    requestHint() {
      if (disposed) return;
      const snapshot = controller.getSnapshot();
      if (snapshot.interaction.connection !== 'ready' || snapshot.interaction.intent !== 'practice'
        || snapshot.interaction.questionPending) return;
      const target = controller.getOpenObligations()[0];
      if (!target) return;
      const targetKey = `${snapshot.exerciseId}:${target}:${snapshot.evidence[target]?.ref.revision ?? 0}`;
      hintLevel = targetKey === hintTargetKey ? Math.min(3, hintLevel + 1) as 1 | 2 | 3 : 1;
      hintTargetKey = targetKey;
      const request = controller.beginHint(target, hintLevel);
      pendingHintId = request.requestId;
      const stillRelevant = () => pendingHintId === request.requestId && controller.getSnapshot().hintPending;
      try { Promise.resolve(voice.requestHint(request)).catch(() => failed(request, stillRelevant)); }
      catch { failed(request, stillRelevant); }
    },
    setMuted(next: boolean) { if (!disposed) voice.setMuted(next); },
    pause() { if (!disposed) { awaitingTranscript = undefined; clearQueue(); controller.setInteraction({ intent: 'pause' }); voice.interrupt(); } },
    resume() { if (!disposed) controller.setInteraction({ intent: 'practice', questionPending: false }); },
    dispose() {
      if (disposed) return;
      disposed = true; queue = [];
      unsubscribeVoice(); unsubscribeController(); controller.dispose(); listeners.clear();
      voice.cancelPendingHints?.();
      // The root owns adapter connect/disconnect and mode-change audio shutdown.
    },
  };
}

export type VerbSession = ReturnType<typeof createVerbSession>;
