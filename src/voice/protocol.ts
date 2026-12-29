import { RESULT_FUNCTION } from './lesson-result';
import { requestsAnswer } from './answer-request';
import { liveLesson, safeDiscussion, safeTutorLine } from './live-lesson';
import { compactLessonRequest, contextLanguage, type LessonTurn } from './lesson-request';
import { sameExercise, isCurrentAttempt, getVerbForms, getFormGuidance, type AttemptRef, type EvidenceResult, type ExerciseContext, type HintRequest,
  type LearnerInput, type LearnerQuestion, type VoiceEvent } from '../contracts';
import type { Operation } from './telemetry-schema';
import { assessSpelling } from '../assessment/spelling';
import { guardTranslationFeedback, guardTranslationHint, TRANSLATION_HINTS } from '../assessment/coaching-policy';

export { coachInstructions, contextLanguage } from './lesson-request';
export const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const clean = (text: string) => text.normalize('NFKC').toLowerCase().replace(/[’‘]/g, "'").replace(/[^\p{L}\p{N}' ]/gu, ' ').replace(/\s+/g, ' ').trim();
/** Conservative lexical guard, not a claim of complete semantic no-spoiler proof. */
export function isSafeCoachText(text: string, context: ExerciseContext): boolean {
  if (!text.trim() || text.length > 600 || /[<>]|```|https?:|base64|\\u[0-9a-f]{4}/i.test(text)) return false;
  const normalized = ` ${clean(text)} `;
  if (context.mode === 'sentence' && context.stage === 'translation') {
    if (guardTranslationFeedback(text).fallback) return false;
    if (contextLanguage(context) !== 'en' && !TRANSLATION_HINTS.some(hint => clean(hint) === clean(text))) return false;
    if (/\b(present|presente|perfect|perfecto|continuous|continuo|progressive|progresivo|simple|auxiliary|auxiliar|participle|participio)\b/i.test(normalized)) return false;
    if (context.sentence.alternatives.some(alternative => {
      const words = clean(alternative.text).split(' ');
      return words.length < 3 ? normalized.includes(` ${words.join(' ')} `)
        : words.some((_, index) => index + 3 <= words.length && normalized.includes(` ${words.slice(index, index + 3).join(' ')} `));
    })) return false;
  }
  if (context.mode !== 'sentence') {
    const allForms = getVerbForms(context.verb);
    const forms = context.mode === 'verb-visible' ? allForms.slice(1) : allForms;
    if (forms.some(form => getFormGuidance(context.verb, form)?.accepted.some(answer => normalized.includes(` ${clean(answer)} `)))) return false;
  }
  return true;
}
export interface LiveDiscussion {
  hear(fragment: string, newTurn?: boolean): void;
  allow(text: string): boolean | 'pending';
  started(text: string, buffered: boolean): void;
  activity?(active: boolean): void;
  update(text: string): void;
  ended(complete: boolean): void;
}
type VoiceRequest = { context: ExerciseContext } & (
  | { kind: 'assessment'; input: LearnerInput; audioAvailable: boolean; compactVerb: boolean }
  | { kind: 'hint'; hint: HintRequest }
  | { kind: 'question'; question: LearnerQuestion }
  | { kind: 'speak'; text: string; resolvesQuestion: boolean; fromHint: boolean }
);
type Pending = VoiceRequest & { id: string; timer: unknown; turn: number; responseId?: string };
export interface RealtimeProtocolOptions {
  sessionId: string;
  /** The same mounted exercise can span several WebRTC connections. Never persisted. */
  lesson?: { sequence: number; acceptedTranslation: string | null };
  send(message: object): void;
  emit(event: VoiceEvent): void;
  setAudioAllowed(allowed: boolean): void;
  /** A Live session owns playback. Its transcript deltas never authorize an assessment. */
  playback: {
    speak(line: string, slower: boolean, started: (buffered?: boolean) => void, ended: () => void): void;
    interrupt(): void;
    prepare?(topic: string, discussion: LiveDiscussion): void;
    learnerSpeech?(active: boolean): void;
  };
  observeRequest?(requestId: string, operation: Operation): void;
  observeTurn?(phase: 'start' | 'stop' | 'reset'): void;
  observeEvent?(event: Record<string, unknown>): void;
  clock?: { setTimeout(callback: () => void, delayMs: number): unknown; clearTimeout(handle: unknown): void };
}
export interface RealtimeProtocol {
  setContext(context: ExerciseContext): void;
  submit(input: LearnerInput): void;
  requestHint(request: HintRequest): void;
  cancelPendingHints(): void;
  askQuestion(question: LearnerQuestion): void;
  receive(raw: string): void;
  interrupt(): void;
  dispose(): void;
}
export function createRealtimeProtocol(options: RealtimeProtocolOptions): RealtimeProtocol {
  let context: ExerciseContext | null = null;
  const lesson = options.lesson ?? { sequence: 0, acceptedTranslation: null };
  let disposed = false;
  const pending = new Map<string, Pending>();
  const transcriptions = new Map<string, { context: ExerciseContext; timer?: unknown }>();
  const finalizedTranscripts = new Set<string>();
  const clock = options.clock ?? { setTimeout: (callback: () => void, delayMs: number) => setTimeout(callback, delayMs),
    clearTimeout: (handle: unknown) => clearTimeout(handle as ReturnType<typeof setTimeout>) };
  const audioItems = new Map<string, { context: ExerciseContext; stageEpoch: number; turn: number;
    previousLine: string | null; committed?: boolean; transcript?: string }>();
  const discardedAudioItems = new Set<string>();
  let stageEpoch = 0;
  let turn = 0;
  let latestTranscriptTurn = 0;
  let lastSpoken: string | null = null;
  let naturalSpeech: LiveDiscussion | undefined;
  let naturalSpeaking = false;
  const retired = new Set<string>();
  const cancellations = new Set<string>();
  const retiredResponses = new Set<string>();
  const latestAttempts = new Map<string, AttemptRef>();
  let speaking: Extract<Pending, { kind: 'speak' }> | null = null;
  let learnerAudioItem: string | null = null;
  let hintEpoch = 0;
  const id = () => `live-${options.sessionId}-${++lesson.sequence}`;
  const emit = (event: VoiceEvent) => { if (!disposed) options.emit(event); };
  const base = () => ({ sessionId: options.sessionId, eventId: id() });
  function current(captured: ExerciseContext) {
    return context && sameExercise(context, captured) && (context.mode !== 'sentence' || captured.mode !== 'sentence' || context.stage === captured.stage);
  }
  function eligibleAudio(captured: { context: ExerciseContext; stageEpoch: number }) {
    return current(captured.context) && captured.stageEpoch === stageEpoch;
  }
  function finishTranscription(itemId: string) {
    const entry = transcriptions.get(itemId); if (!entry) return;
    if (entry.timer !== undefined) clock.clearTimeout(entry.timer);
    transcriptions.delete(itemId);
    emit({ ...base(), type: 'transcription-pending', count: transcriptions.size });
  }
  function clearTranscriptions() {
    for (const itemId of transcriptions.keys()) finishTranscription(itemId);
    finalizedTranscripts.clear();
  }
  function rememberResponse(responseId: string) {
    retiredResponses.add(responseId);
    if (retiredResponses.size > 256) retiredResponses.delete(retiredResponses.values().next().value!);
  }
  function retire(request: Pending) {
    clock.clearTimeout(request.timer); pending.delete(request.id); retired.add(request.id);
    if (retired.size > 1024) retired.delete(retired.values().next().value!);
    if (request.responseId) rememberResponse(request.responseId);
    emit({ ...base(), type: 'response-pending', count: pending.size });
  }
  function cancelResponse(responseId: string) {
    const eventId = `c${++lesson.sequence}`;
    cancellations.add(eventId);
    if (cancellations.size > 100) cancellations.delete(cancellations.values().next().value!);
    options.send({ type: 'response.cancel', response_id: responseId, event_id: eventId });
  }
  function uncertain(request: Pending, message: string) {
    if (request.kind !== 'assessment') return;
    const eventId = id();
    emit({ eventId, sessionId: options.sessionId, type: 'assessment', batch: { ...request.context, eventId,
      results: request.input.attempts.map(ref => ({ ref, status: 'uncertain', source: { kind: 'audio', utteranceId: request.input.utteranceId ?? 'unavailable', audioAvailable: request.audioAvailable }, feedback: message })) } });
  }
  function fail(request: Pending, message: string) {
    retire(request); uncertain(request, message);
    // A bad result on one item cannot close a healthy Live connection.
    // Unverified attempts stay uncertain. Transport errors still fail closed.
    if (request.kind === 'assessment') return 'invalid' as const;
    if (request.kind === 'speak') protocol.interrupt();
    emit({ ...base(), type: 'error', code: 'provider', retryable: true, message });
  }
  function request(value: VoiceRequest) {
    if (disposed) return;
    if (pending.size >= 8) throw new Error('Too many pending voice requests. Wait or stop the session.');
    // The provider echoes this value inside every function call. It only needs
    // to be unique within the adapter, including across connections.
    const requestId = `r${++lesson.sequence}`;
    const capturedTurn = value.kind === 'assessment' && value.input.utteranceId
      ? audioItems.get(value.input.utteranceId)?.turn : undefined;
    const entry: Pending = { ...value, id: requestId, turn: capturedTurn ?? turn, timer: clock.setTimeout(() => {
      const active = pending.get(requestId);
      if (active) fail(active, 'The voice response timed out. Please retry.');
    }, 20000) };
    pending.set(requestId, entry);
    emit({ ...base(), type: 'response-pending', count: pending.size });
    if (entry.kind === 'speak') {
      speaking = entry;
      options.playback.speak(entry.text, entry.text === lastSpoken, buffered => {
        if (speaking !== entry || disposed || !current(entry.context)) return;
        lastSpoken = entry.text;
        options.setAudioAllowed(!buffered);
        emit({ ...base(), type: 'speech', speaker: 'assistant', active: true });
      }, () => {
        if (speaking === entry && !disposed) finishPlayback(entry);
      });
      return;
    }
    options.observeRequest?.(requestId, entry.kind);
    const task = entry.context;
    const targets = entry.kind === 'assessment' ? entry.input.attempts.map(ref => ref.obligation) : [];
    const translating = task.mode === 'sentence' && task.stage === 'translation' && targets.includes('translation');
    if (entry.kind === 'assessment' && (entry.compactVerb || translating)) {
      options.send({ type: 'lesson.assess', requestId, itemId: entry.input.utteranceId, mode: task.mode,
        lessonId: task.mode === 'sentence' ? task.sentence.id : task.verb.id, targets });
      return;
    }
    // Live may already be speaking before the assessor commits this item.
    // Never let its new answer become part of the task being graded.
    const previousLine = entry.kind === 'assessment' ? audioItems.get(entry.input.utteranceId ?? '')?.previousLine : lastSpoken;
    const details: LessonTurn = { requestId,
      ...(previousLine && { previousCoachLine: previousLine }),
      ...(task.mode === 'sentence' && lesson.acceptedTranslation && { acceptedTranslation: lesson.acceptedTranslation }),
      ...(entry.kind === 'assessment' ? { kind: entry.kind, itemId: entry.input.utteranceId!, ...(targets.length && { targets }) }
        : entry.kind === 'question' ? { kind: entry.kind, text: entry.question.text }
        : { kind: entry.kind, level: entry.hint.level, target: entry.hint.target }) };
    options.send(compactLessonRequest(task, details));
  }
  function resolveQuestion() {
    if (![...pending.values()].some(entry => entry.kind === 'question' || entry.kind === 'speak' && entry.resolvesQuestion)) {
      emit({ ...base(), type: 'intent', intent: 'question-resolved' });
    }
  }
  function cancelQuestions(replacingQuestion = false) {
    let cancelled = false;
    for (const entry of pending.values()) if (entry.kind === 'question') {
      if (entry.responseId) cancelResponse(entry.responseId);
      retire(entry);
      cancelled = true;
    }
    if (cancelled && !replacingQuestion) resolveQuestion();
  }
  function parseResult(response: Record<string, unknown>): unknown {
    if (!Array.isArray(response.output)) return null;
    let result: Record<string, unknown> | undefined;
    for (const item of response.output) {
      if (!isObject(item)) return null;
      if (item.type === 'function_call') {
        if (result || item.name !== RESULT_FUNCTION) return null;
        result = item;
      } else if (item.type !== 'message' || item.role !== 'assistant' || !Array.isArray(item.content)
        || !item.content.every(part => isObject(part) && (part.type === 'text' || part.type === 'output_text')
          && typeof part.text === 'string' && part.text.length <= 20000)) return null;
      // Realtime can accompany a forced function with a text preamble. It is
      // ignored; only the function arguments can become coaching or evidence.
    }
    if (!result || typeof result.arguments !== 'string' || result.arguments.length > 20000) return null;
    try { return JSON.parse(result.arguments) as unknown; } catch { return null; }
  }
  function finish(requestEntry: Exclude<Pending, { kind: 'speak' }>, response: Record<string, unknown>) {
    if (!current(requestEntry.context)) { retire(requestEntry); return; }
    if (response.status !== 'completed') { return fail(requestEntry, 'The voice response was interrupted or unavailable. Please retry.'); }
    const payload = parseResult(response);
    if (!isObject(payload) || payload.requestId !== requestEntry.id) {
      return fail(requestEntry, 'The voice response could not be validated. Please retry.');
    }
    if (requestEntry.kind === 'assessment') {
      // A pure question/command can skip the checklist. Settle the allocated
      // refs with uncertainty, never with positive or negative evidence.
      let results = payload.intent !== 'practice' && Array.isArray(payload.results) && !payload.results.length
        ? requestEntry.input.attempts.map(ref => ref.obligation) : payload.results;
      // A learner may try just one form or sentence. Fill omitted slots with the
      // name-only uncertain variant. Unknown or repeated keys still fail.
      if (requestEntry.compactVerb && payload.intent === 'practice'
        && Array.isArray(results) && results.length > 0 && results.length < requestEntry.input.attempts.length) {
        const reported = new Set(results.map(item => isObject(item) ? item.obligation : item));
        results = [...results, ...requestEntry.input.attempts.map(ref => ref.obligation).filter(key => !reported.has(key))];
      }
      if (!Array.isArray(results) || results.length !== requestEntry.input.attempts.length) {
        return fail(requestEntry, 'The assessment was incomplete. Please retry.');
      }
      const details = isObject(response.usage) ? response.usage.input_token_details : null;
      const audioTokens = isObject(details) ? details.audio_tokens : null;
      const audioAvailable = requestEntry.audioAvailable && typeof audioTokens === 'number'
        && Number.isSafeInteger(audioTokens) && audioTokens > 0;
      const mapped: EvidenceResult[] = []; const used = new Set<string>();
      for (const value of results) {
        const item = typeof value === 'string'
          ? { obligation: value, status: 'uncertain', audioClear: false, feedback: '' } : value;
        if (!isObject(item) || typeof item.obligation !== 'string' || used.has(item.obligation)
          || typeof item.status !== 'string' || !['accepted', 'incorrect', 'uncertain'].includes(item.status) || typeof item.audioClear !== 'boolean'
          || typeof item.feedback !== 'string' || item.feedback.length > 600) { return fail(requestEntry, 'The assessment format could not be validated.'); }
        const ref = requestEntry.input.attempts.find(candidate => candidate.obligation === item.obligation);
        if (!ref || ref.obligation.startsWith('spelling:')) { return fail(requestEntry, 'The assessment targeted an unexpected obligation.'); }
        used.add(item.obligation);
        const clear = audioAvailable && item.audioClear;
        const feedback = typeof value === 'string' ? 'Still to practice.'
          : !clear ? 'The audio needs clarification. Please repeat.'
            : isSafeCoachText(item.feedback, requestEntry.context) ? item.feedback
              : 'Your response was processed. Try another attempt or ask for a gradual hint.';
        mapped.push({ ref, status: clear ? item.status as EvidenceResult['status'] : 'uncertain',
          source: { kind: 'audio', utteranceId: requestEntry.input.utteranceId ?? 'unavailable', audioAvailable },
          feedback });
      }
      if (typeof payload.intent !== 'string' || !['practice', 'question', 'pause', 'stop', 'change-mode'].includes(payload.intent)) { return fail(requestEntry, 'The conversation intent could not be validated.'); }
      const fresh = mapped.filter(result => {
        const latest = latestAttempts.get(result.ref.obligation);
        return latest !== undefined && isCurrentAttempt(latest, result.ref);
      });
      const completeCurrent = fresh.length === mapped.length;
      const accepted = fresh.some(result => result.ref.obligation === 'translation' && result.status === 'accepted');
      if (accepted) {
        const captured = audioItems.get(requestEntry.input.utteranceId ?? '');
        const heard = typeof payload.heard === 'string' && payload.heard.length <= 320 ? payload.heard.trim() : '';
        // The structured Live result names the translation the assessor
        // actually accepted. An earlier caption can disagree on inflection.
        // Its arrival time must not select the subsequent explanation rubric.
        lesson.acceptedTranslation = heard || requestEntry.input.text
          || captured?.transcript || null;
      }
      retire(requestEntry);
      if (!completeCurrent && !fresh.length) return;
      if (completeCurrent && requestEntry.turn === turn && payload.intent !== 'practice' && payload.intent !== 'question') {
        emit({ ...base(), type: 'intent', intent: payload.intent as 'pause' | 'stop' | 'change-mode' });
        return;
      }
      const eventId = id();
      // The audio assessor owns evidence only. A verdict must never issue a
      // second answer, preempt Live, or make the speaker wait for grading.
      emit({ eventId, sessionId: options.sessionId, type: 'assessment', batch: { ...requestEntry.context, eventId, results: fresh } });
    } else {
      // Only a question can request a solution. Validate it once, before
      // either showing it or handing the same text to directed playback.
      const requested = requestEntry.kind === 'question' && requestsAnswer(requestEntry.question.text);
      const valid = typeof payload.text === 'string' && (requested
        ? safeTutorLine(payload.text) : isSafeCoachText(payload.text, requestEntry.context));
      if (requestEntry.kind === 'question' && typeof payload.text === 'string' && !valid) {
        retire(requestEntry);
        resolveQuestion();
        return;
      }
      if (typeof payload.text !== 'string' || !valid
        || requestEntry.kind === 'hint' && requestEntry.context.mode === 'sentence' && requestEntry.context.stage === 'translation'
          && guardTranslationHint(payload.text, requestEntry.hint.level).fallback) { return fail(requestEntry, 'The coach response was withheld to preserve this learning stage. Please try a different question or hint.'); }
      retire(requestEntry);
      const hintGeneration = hintEpoch;
      if (requestEntry.kind === 'hint') emit({ ...base(), type: 'hint', hint: { ...requestEntry.hint, text: payload.text, source: 'model' } });
      else emit({ ...base(), type: 'feedback', identity: requestEntry.context, text: payload.text });
      if (requestEntry.turn !== turn || learnerAudioItem) {
        if (requestEntry.kind === 'question') resolveQuestion();
      } else if (current(requestEntry.context) && (requestEntry.kind !== 'hint' || hintGeneration === hintEpoch)) {
        const resolvesQuestion = requestEntry.kind === 'question';
        if (speaking || naturalSpeech) stopPlayback(resolvesQuestion);
        request({ kind: 'speak', context: requestEntry.context, text: payload.text, resolvesQuestion, fromHint: !resolvesQuestion });
      }
    }
  }

  function finishPlayback(entry: Extract<Pending, { kind: 'speak' }>) {
    speaking = null;
    options.setAudioAllowed(false);
    retire(entry);
    emit({ ...base(), type: 'speech', speaker: 'assistant', active: false });
    if (entry.resolvesQuestion) resolveQuestion();
  }
  function showSpeech(active: boolean) {
    if (naturalSpeaking === active) return;
    naturalSpeaking = active;
    emit({ ...base(), type: 'speech', speaker: 'assistant', active });
  }
  function stopPlayback(replacingQuestion = false) {
    options.setAudioAllowed(false);
    options.playback.interrupt();
    if (naturalSpeech) {
      naturalSpeech = undefined;
      showSpeech(false);
    }
    let interruptedQuestion = false;
    for (const entry of pending.values()) if (entry.kind === 'speak') {
      interruptedQuestion ||= entry.resolvesQuestion;
      retire(entry);
    }
    if (speaking) {
      speaking = null;
      emit({ ...base(), type: 'speech', speaker: 'assistant', active: false });
    }
    if (interruptedQuestion && !replacingQuestion) resolveQuestion();
  }
  function prepareDiscussion(task: ExerciseContext) {
    const guard = safeDiscussion(task);
    const epoch = stageEpoch;
    const active = () => !disposed && epoch === stageEpoch && current(task);
    const discussion: LiveDiscussion = {
      ...guard,
      started(text, buffered) {
        if (disposed || !context || !sameExercise(task, context)) return;
        naturalSpeech = discussion;
        options.setAudioAllowed(!buffered);
        showSpeech(true);
        discussion.update(text);
      },
      activity(active) {
        if (naturalSpeech === discussion && !disposed) showSpeech(active);
      },
      update(text) {
        if (naturalSpeech !== discussion || !active()) return;
        lastSpoken = text;
        emit({ ...base(), type: 'feedback', identity: task, text });
      },
      ended(complete) {
        if (naturalSpeech !== discussion || disposed) return;
        naturalSpeech = undefined;
        if (!complete) lastSpoken = null;
        options.setAudioAllowed(false);
        showSpeech(false);
      },
    };
    options.playback.prepare?.(liveLesson(task, lesson.acceptedTranslation), discussion);
  }
  const protocol: RealtimeProtocol = {
    setContext(next) {
      const changed = !context || !current(next);
      if (changed) { stageEpoch++; lastSpoken = null; }
      if (context && !sameExercise(context, next)) {
        options.observeTurn?.('reset');
        // Discard old evidence while retaining the active item until its speech-stop
        // event, so manual navigation cannot leave the session stuck listening.
        for (const itemId of audioItems.keys()) discardedAudioItems.add(itemId);
        while (discardedAudioItems.size > 1024) discardedAudioItems.delete(discardedAudioItems.values().next().value!);
        lesson.acceptedTranslation = null; latestAttempts.clear(); clearTranscriptions(); audioItems.clear();
      }
      if (context && !current(next)) {
        // An acoustic result may advance this same sentence while Live is
        // replying. It can finish, but later captions cannot edit the new stage.
        const advancing = sameExercise(context, next) && context.mode === 'sentence' && next.mode === 'sentence'
          && ((context.stage === 'translation' && next.stage === 'explanation')
            || (context.stage === 'explanation' && next.stage === 'complete'));
        cancelQuestions();
        if (!advancing || speaking) stopPlayback();
        for (const entry of pending.values()) retire(entry);
      }
      if (next.mode !== 'sentence' || next.stage === 'translation') lesson.acceptedTranslation = null;
      context = next;
      if (changed) prepareDiscussion(next);
    },
    submit(input) {
      if (!context || !sameExercise(context, input) || input.attempts.some(ref => !sameExercise(context!, ref))) return;
      if (input.kind === 'typed' && !input.attempts.length) return;
      if (input.kind === 'typed') {
        for (const ref of input.attempts) latestAttempts.set(ref.obligation, ref);
        const eventId = id();
        emit({ eventId, sessionId: options.sessionId, type: 'assessment', batch: { ...context, eventId, results: input.attempts.map(ref => assessSpelling(context!, ref, input.text, input.inputId)) } }); return;
      }
      const audio = input.utteranceId ? audioItems.get(input.utteranceId) : undefined;
      const audioAvailable = Boolean(audio && sameExercise(audio.context, context));
      const stageMismatch = Boolean(audio && context.mode === 'sentence' && !eligibleAudio(audio));
      if (!audioAvailable || stageMismatch && input.attempts.length > 0) {
        const eventId = id(); emit({ eventId, sessionId: options.sessionId, type: 'assessment', batch: { ...context, eventId,
          results: input.attempts.map(ref => ({ ref, status: 'uncertain', source: { kind: 'audio', utteranceId: input.utteranceId ?? 'unavailable', audioAvailable }, feedback: stageMismatch ? 'This speech began in an earlier learning stage. Please give a fresh response.' : 'No current audio is available. Please speak again.' })) } }); return;
      }
      for (const ref of input.attempts) latestAttempts.set(ref.obligation, ref);
      request({ kind: 'assessment', context, input, audioAvailable,
        compactVerb: !!audio?.committed && context.mode !== 'sentence'
          && input.attempts.length > 0 });
    },
    requestHint(hint) {
      if (!context || !sameExercise(context, hint) || (context.mode === 'sentence' && hint.stage !== context.stage)) return;
      options.observeTurn?.('reset');
      for (const entry of pending.values()) if (entry.kind === 'hint') retire(entry);
      request({ kind: 'hint', context, hint });
    },
    cancelPendingHints() {
      hintEpoch++;
      if ([...pending.values()].some(entry => entry.kind === 'speak' && entry.fromHint)) protocol.interrupt();
      for (const entry of pending.values()) if (entry.kind === 'hint') {
        if (entry.responseId) cancelResponse(entry.responseId);
        retire(entry);
      }
    },
    askQuestion(question) {
      if (!context || !sameExercise(context, question) || !question.text.trim() || question.text.length > 4000) return;
      options.observeTurn?.('reset');
      cancelQuestions(true);
      stopPlayback(true);
      emit({ ...base(), type: 'intent', intent: 'question' }); request({ kind: 'question', context, question });
    },
    receive(raw) {
      if (disposed) return;
      let event: unknown;
      try { if (raw.length > 1000000) throw new Error(); event = JSON.parse(raw); } catch { emit({ ...base(), type: 'error', code: 'invalid-event', retryable: true, message: 'A malformed voice event was ignored.' }); return; }
      if (!isObject(event) || typeof event.type !== 'string') return;
      if (event.type !== 'response.done') options.observeEvent?.(event);
      if (event.type === 'input_audio_buffer.speech_started' && context && typeof event.item_id === 'string') {
        if (discardedAudioItems.has(event.item_id) || audioItems.has(event.item_id) || finalizedTranscripts.has(event.item_id)) return;
        if (!transcriptions.has(event.item_id) && !finalizedTranscripts.has(event.item_id)) {
          if (transcriptions.size >= 100) { emit({ ...base(), type: 'error', code: 'provider', retryable: true, message: 'Too many unfinished speech turns. Stop and restart the session.' }); return; }
          transcriptions.set(event.item_id, { context });
          emit({ ...base(), type: 'transcription-pending', count: transcriptions.size });
        }
        learnerAudioItem = event.item_id;
        options.observeTurn?.('start');
        // Duplicate start events must never promote old audio into a new stage.
        audioItems.set(event.item_id, { context, stageEpoch, turn: ++turn, previousLine: lastSpoken });
        if (audioItems.size > 100) audioItems.delete(audioItems.keys().next().value!);
        if (speaking) stopPlayback();
        cancelQuestions();
        options.playback.learnerSpeech?.(true);
        emit({ ...base(), type: 'speech', speaker: 'learner', active: true });
      } else if (event.type === 'input_audio_buffer.speech_stopped') {
        if (typeof event.item_id === 'string') {
          const itemId = event.item_id; const pendingTranscript = transcriptions.get(itemId);
          if (pendingTranscript && pendingTranscript.timer === undefined) pendingTranscript.timer = clock.setTimeout(() => {
            if (!transcriptions.has(itemId)) return;
            finishTranscription(itemId); audioItems.delete(itemId);
            emit({ ...base(), type: 'error', code: 'provider', retryable: true, message: 'Speech transcription timed out. Your exercise is preserved; reconnect and repeat or clarify.' });
          }, 20000);
        }
        if (typeof event.item_id !== 'string' || event.item_id !== learnerAudioItem) return;
        options.observeTurn?.('stop');
        learnerAudioItem = null; emit({ ...base(), type: 'speech', speaker: 'learner', active: false });
        options.playback.learnerSpeech?.(false);
      } else if (event.type === 'input_audio_buffer.committed' && typeof event.item_id === 'string') {
        const captured = audioItems.get(event.item_id);
        if (!captured || captured.committed || captured.turn < latestTranscriptTurn || finalizedTranscripts.has(event.item_id)
          || !eligibleAudio(captured)) return;
        captured.committed = true;
        latestTranscriptTurn = captured.turn;
        emit({ ...base(), type: 'audio-committed', identity: captured.context, utteranceId: event.item_id, text: '',
          final: true, uncertain: false, ...(captured.context.mode === 'sentence'
            ? { sentenceScope: { capturedStage: captured.context.stage, eligible: true } } : {}) });
      }
      else if (event.type === 'conversation.item.input_audio_transcription.completed' || event.type === 'conversation.item.input_audio_transcription.failed') {
        if (typeof event.item_id !== 'string') return;
        const captured = audioItems.get(event.item_id); if (!captured || finalizedTranscripts.has(event.item_id)) return;
        finalizedTranscripts.add(event.item_id);
        if (finalizedTranscripts.size > 100) finalizedTranscripts.delete(finalizedTranscripts.values().next().value!);
        // Transcription can finish out of order. An older final must not become
        // a new attempt after a more recent correction has already been routed.
        if (captured.turn < latestTranscriptTurn) {
          finishTranscription(event.item_id);
          if (!captured.committed) audioItems.delete(event.item_id);
          return;
        }
        latestTranscriptTurn = captured.turn;
        const uncertain = event.type.endsWith('failed') || typeof event.transcript !== 'string' || !event.transcript.trim();
        if (!uncertain && typeof event.transcript === 'string') captured.transcript = event.transcript.slice(0, 4000);
        emit({ ...base(), type: 'transcript', identity: captured.context, utteranceId: event.item_id,
          ...(captured.context.mode === 'sentence' ? { sentenceScope: { capturedStage: captured.context.stage, eligible: Boolean(eligibleAudio(captured)) } } : {}),
          text: typeof event.transcript === 'string' ? event.transcript.slice(0, 4000) : '', final: true, uncertain });
        finishTranscription(event.item_id);
      } else if (event.type === 'response.created' && isObject(event.response)) {
        const response = event.response;
        const requestId = isObject(response.metadata) ? response.metadata.request_id : null;
        if (typeof requestId !== 'string' || typeof response.id !== 'string' || !response.id || response.id.length > 256
          || retiredResponses.has(response.id) || [...pending.values()].some(other => other.responseId === response.id)) return;
        const entry = pending.get(requestId);
        if (!entry || !current(entry.context)) {
          if (retired.has(requestId)) { rememberResponse(response.id); cancelResponse(response.id); }
          return;
        }
        if (entry.kind === 'speak' || entry.responseId) return;
        entry.responseId = response.id;
      } else if (event.type === 'response.done' && isObject(event.response)) {
        const response = event.response;
        const requestId = isObject(response.metadata) ? response.metadata.request_id : null;
        if (typeof requestId !== 'string' || typeof response.id !== 'string' || !response.id
          || response.id.length > 256 || retiredResponses.has(response.id)) return;
        const entry = pending.get(requestId);
        if (!entry || entry.kind === 'speak' || entry.responseId !== undefined && entry.responseId !== response.id
          || [...pending.values()].some(other => other !== entry && other.responseId !== undefined && other.responseId === response.id)) return;
        entry.responseId = response.id;
        const result = finish(entry, response);
        // A provider can report success for a structurally unusable verdict.
        options.observeEvent?.(result === 'invalid' && response.status === 'completed'
          ? { ...event, response: { ...response, status: 'incomplete' } } : event);
      } else if (event.type === 'error') {
        // Server VAD or generation completion can beat our explicit cancel.
        if (isObject(event.error) && event.error.code === 'response_cancel_not_active'
          && typeof event.error.event_id === 'string' && cancellations.delete(event.error.event_id)) return;
        for (const entry of pending.values()) { retire(entry); uncertain(entry, 'The voice provider reported an error. Please retry or stop.'); }
        clearTranscriptions(); protocol.interrupt();
        emit({ ...base(), type: 'error', code: 'provider', retryable: true, message: 'The voice provider reported an error. Please reconnect and retry.' });
      }
    },
    interrupt() { cancelQuestions(); stopPlayback(); },
    dispose() { protocol.interrupt(); for (const entry of pending.values()) retire(entry); clearTranscriptions(); disposed = true; audioItems.clear(); discardedAudioItems.clear(); retired.clear(); },
  };
  return protocol;
}
