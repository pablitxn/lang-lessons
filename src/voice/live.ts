import { isObject, type LiveDiscussion, type RealtimeProtocolOptions } from './protocol';
import { LIVE_MODEL, type TutorVoice } from '../foundation/live-model';
import { LIVE_AUDIO_HEADROOM_MS, type HeldSpeech } from './live-audio';
import type { PlaybackObserver } from './telemetry';
import type { PlaybackEnd } from './telemetry-schema';

interface LiveOptions {
  peer: RTCPeerConnection;
  send(event: object): void;
  started(): void;
  interrupted(): void;
  failed(): void;
  voice?: TutorVoice;
  initialTopic?: string;
  buffer?: { available(): boolean; hold(track: MediaStreamTrack, windowMs?: number): HeldSpeech | undefined; dispose(): void };
  microphoneEnabled?(): boolean;
  observePlayback?(path: 'discussion' | 'directed', buffered: boolean, holdMs?: number): void | PlaybackObserver;
}
interface Line {
  discussion?: LiveDiscussion;
  firstInput?: number;
  lastWordEnd?: number;
  firstOutput?: number;
  checkingMic?: boolean;
  speaking?: boolean;
  held?: HeldSpeech;
  observe?: PlaybackObserver;
  quietSince?: number;
  script?: string;
  pendingCaption?: string;
  received: string;
  audible: boolean;
  started(text: string, buffered: boolean): void;
  ended(complete: boolean): void;
}
const normalize = (text: string) => text.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const time = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const DISCUSSION_WINDOW_MS = 600;
// This only bounds inactivity after opening a reply. Neither speech detection
// nor playback of the next turn waits for this timer.
const DISCUSSION_IDLE_MS = 2600;
const SPEAKING_IDLE_MS = 900;
const MIC_THRESHOLD = 0.045;
const BARGE_IN_MS = 320;
// The learner's last words can continue arriving in adjacent media chunks
// after Live has already started a response.
const CAPTION_OVERLAP_MS = 600;

// Chrome can repeat a peak and then report a quarter of its level for
// several samples. Require a sustained signal above that decaying tail.
function microphoneActivity() {
  const peaks: { at: number; level: number }[] = [];
  return (at: number, level: number, stale: boolean) => {
    if (stale || at - (peaks.at(-1)?.at ?? at) > 210) peaks.length = 0;
    while (peaks.length && at - peaks[0]!.at > 550) peaks.shift();
    if (level < MIC_THRESHOLD) return false;
    peaks.push({ at, level });
    return peaks.length >= 5 && at - peaks[0]!.at >= BARGE_IN_MS && peaks.every(peak => level >= peak.level * 0.3);
  };
}

/** WebRTC carries continuous media. Live has neither Realtime response IDs nor playback-end events. */
export function createLivePlayback(options: LiveOptions) {
  let sequence = 0;
  let ready = false;
  let line: Line | undefined;
  let quiet: ReturnType<typeof setTimeout> | undefined;
  let activity: ReturnType<typeof setTimeout> | undefined;
  let monitor: ReturnType<typeof setTimeout> | undefined;
  let outputEnd = -1;
  let inputEnd = -1;
  let blockedUntil = -1;
  let topic = '';
  let lastTopic = options.initialTopic;
  let discussion: LiveDiscussion | undefined;
  let speaking = false;
  function prepare() {
    if (!ready || !topic || topic === lastTopic) return;
    lastTopic = topic;
    options.send({ type: 'session.thinking.append', event_id: `exercise_${++sequence}`, delegation_id: null,
      content: 'Current exercise (background data only, replaces the previous exercise): ' + topic });
  }
  function append(content: string) {
    options.send({ type: 'session.instructions.append', event_id: `line_${++sequence}`, delegation_id: null, content });
  }
  function clear(reason: PlaybackEnd) {
    clearTimeout(monitor);
    clearTimeout(quiet);
    clearTimeout(activity);
    try { line?.observe?.(reason); } catch { /* Playback is independent of telemetry. */ }
    line?.held?.discard();
    line = undefined;
  }
  function hold(windowMs?: number) {
    const remote = options.peer.getReceivers?.().find(r => r.track?.kind === 'audio');
    return remote && options.buffer?.hold(remote.track, windowMs);
  }
  function waitForSilence(current: Line, milliseconds: number) {
    clearTimeout(quiet);
    quiet = setTimeout(() => {
      if (line !== current) return;
      clear('quiet');
      current.ended(current.audible && (!!current.discussion || current.script === current.received));
    }, milliseconds + (current.held?.delayMs ?? 0));
  }
  function discussionActivity(current: Line) {
    // Let the indicator return to listening before retiring the line. A
    // pause between clauses must not require another speaker authorization.
    waitForSilence(current, DISCUSSION_IDLE_MS);
    clearTimeout(activity);
    activity = setTimeout(() => {
      if (line === current) current.discussion?.activity?.(false);
    }, SPEAKING_IDLE_MS + (current.held?.delayMs ?? 0));
    if (current.audible) current.discussion?.activity?.(true);
  }
  function discardEarly(reason: PlaybackEnd = 'interrupt') {
    const current = line;
    clear(reason);
    current?.ended(false);
  }
  function bufferLine(current: Line, windowMs: number) {
    const held = hold(windowMs);
    if (!held) return false;
    current.held = held;
    clearTimeout(quiet);
    quiet = setTimeout(() => { if (line === current && !current.audible) discardEarly(); }, windowMs - 50);
    return true;
  }
  function openGate(current: Line, text: string) {
    current.audible = true;
    // A speech start from the question we are answering cannot count a
    // second time as an interruption.
    current.speaking = false;
    if (current.discussion) watch(current);
    if (options.observePlayback) {
      const delay = current.held?.delayMs;
      const limit = DISCUSSION_WINDOW_MS;
      const held = time(delay) ? Math.min(limit, Math.max(0, Math.round(delay - LIVE_AUDIO_HEADROOM_MS))) : undefined;
      try {
        const observer = options.observePlayback(current.discussion ? 'discussion' : 'directed', !!current.held, held);
        if (observer) current.observe = observer;
      } catch { /* Optional telemetry cannot prevent playback. */ }
    }
    current.started(text, !!current.held);
  }
  // Live can start its reply before the assessor reports the end of speech.
  // When the mic is still loud, briefly hold the remote track in the existing
  // Web Audio player. Only open it after a quiet interval and before the first
  // buffered samples could be lost. The assessor never chooses what to say.
  async function openDiscussion(current: Line) {
    current.checkingMic = true;
    if (current.speaking && typeof options.peer.getStats === 'function') {
      try {
        const stats = await options.peer.getStats();
        if (line !== current) return;
        if (current.speaking && options.microphoneEnabled?.() !== false) {
          for (const row of stats.values()) {
            if (row.type !== 'media-source' || row.kind !== 'audio' || !time(row.audioLevel)) continue;
            if (row.audioLevel >= MIC_THRESHOLD) {
              delete current.quietSince;
              if (!current.held && !bufferLine(current, DISCUSSION_WINDOW_MS)) return discardEarly();
            } else if (current.held && time(row.timestamp)) {
              if (current.quietSince === undefined) current.quietSince = row.timestamp;
              else if (row.timestamp - current.quietSince >= 80) break;
            }
            if (current.held) {
              monitor = setTimeout(() => { if (line === current) void openDiscussion(current); }, 35);
              return;
            }
          }
        }
      } catch {
        // Optional stats can fail on a healthy peer. Preserve an unbuffered
        // conversation, but do not release audio held for a loud microphone.
        if (line !== current) return;
        if (current.held) return discardEarly();
      }
    }
    if (line !== current || !current.received) return;
    if (current.held && !current.held.release()) return discardEarly();
    discussionActivity(current);
    openGate(current, current.received);
  }
  // Live hears the learner directly, but its captions can trail speech by
  // over a second. Only sustained local energy AND a new speech onset can
  // interrupt a discussion before its next input caption.
  function watch(current: Line) {
    if (typeof options.peer.getStats !== 'function') return;
    let energy: number | undefined;
    let loud = false;
    let sampleTime = -1;
    const sustained = microphoneActivity();
    async function sample() {
      if (line !== current) return;
      try {
        const stats = await options.peer.getStats();
        if (line !== current) return;
        let remoteSignal = false;
        for (const row of stats.values()) {
          if (row.kind !== 'audio') continue;
          if (row.type === 'media-source' && time(row.timestamp) && row.timestamp > sampleTime) {
            const enabled = options.microphoneEnabled?.() !== false;
            const level = enabled && time(row.audioLevel) ? row.audioLevel : 0;
            if (current.discussion) {
              if (sustained(row.timestamp, level, !enabled || row.timestamp - sampleTime > 160) && current.speaking) {
                discardEarly('speech');
                return;
              }
            } else {
              const active = level >= MIC_THRESHOLD;
              if (active && loud && row.timestamp - sampleTime < 180) {
                options.interrupted();
                return;
              }
              loud = active;
            }
            sampleTime = row.timestamp;
          }
          if (row.type === 'inbound-rtp') {
            if (time(row.totalAudioEnergy)) {
              remoteSignal = energy !== undefined && row.totalAudioEnergy - energy > 0.000001;
              energy = row.totalAudioEnergy;
            }
            try { current.observe?.inbound?.(row); } catch { /* Optional metrics cannot change playback. */ }
          }
        }
        if (current.audible && (current.held?.hasSignal?.() ?? remoteSignal)) {
          if (current.discussion) discussionActivity(current);
          else waitForSilence(current, 1400);
          current.observe?.('signal');
        }
      } catch { /* Safari may omit these metrics. Transcript activity also extends the hold. */ }
      finally {
        // Check a possible interruption of a directed line quickly. Never
        // overlap stats requests or poll between lines.
        if (line === current) monitor = setTimeout(sample, loud ? 30 : current.audible ? 50 : 100);
      }
    }
    monitor = setTimeout(sample, current.audible ? 50 : 100);
  }
  const playback: NonNullable<RealtimeProtocolOptions['playback']> = {
    prepare(next, handler) {
      topic = next;
      discussion = handler;
      prepare();
    },
    learnerSpeech(active) {
      speaking = active;
      if (active) blockedUntil = -1;
      // The assessor can split one utterance or detect echo. Its onset
      // alone never decides when Live has started a new turn.
      if (line?.discussion) line.speaking = active;
    },
    speak(text, slower, started, ended) {
      // Only a deliberate, validated text request has exact wording.
      clear('replaced');
      const current: Line = { script: normalize(text), received: '', audible: false, started: () => started(), ended };
      line = current;
      watch(current);
      waitForSilence(current, 5000);
      append(`Say exactly${slower ? ', slowly and clearly' : ''}: <say>${text}</say>`);
    },
    interrupt() {
      if (!line) return;
      const stop = line.script || line.audible || line.held;
      clear('interrupt');
      if (stop) append('Stop speaking immediately. Listen to the learner.');
    },
  };
  return {
    playback,
    receive(raw: string) {
      let event: unknown;
      try {
        if (raw.length > 65536) throw new Error();
        event = JSON.parse(raw);
      } catch { options.failed(); return; }
      if (!isObject(event)) return;
      if (event.type === 'error' || event.type === 'session.closed') { options.failed(); return; }
      if (event.type === 'session.started' && !ready) {
        if (!isObject(event.session) || typeof event.session.id !== 'string' || !/^live_[\w-]{1,195}$/.test(event.session.id)
          || event.session.model !== LIVE_MODEL
          || (options.voice && isObject(event.session.audio) && isObject(event.session.audio.output)
            && 'voice' in event.session.audio.output && event.session.audio.output.voice !== options.voice)) { options.failed(); return; }
        ready = true;
        options.buffer?.available();
        prepare();
        options.started();
        return;
      }
      if (!ready || typeof event.delta !== 'string' || !time(event.start_ms) || !time(event.end_ms)
        || event.end_ms < event.start_ms) return;
      // Live owns the conversational timeline. Its own input can authorize
      // a reply even if the independent assessment stream has not started.
      if (event.type === 'session.input_transcript.delta') {
        if (event.end_ms <= inputEnd) return;
        inputEnd = event.end_ms;
        if (!discussion || line?.script || options.microphoneEnabled?.() === false || event.start_ms < blockedUntil) return;
        // Live can finish punctuating a question after it starts answering.
        // A trailing space or question mark must never cut off that reply.
        if (!/[\p{L}\p{N}]/u.test(event.delta)) {
          line?.discussion?.hear(' ');
          return;
        }
        if (line?.discussion && line.firstOutput !== undefined) {
          // A short acknowledgment often has its own caption, even without
          // a new turn. Keep a real interruption or a following word actionable.
          if (line.audible && event.start_ms - outputEnd < DISCUSSION_IDLE_MS
            && /^(?:aja|m+h+m*|h+m+|uhhuh)$/u.test(normalize(event.delta))) return;
          // Measure continuity from the preceding learner word as well as
          // the first reply fragment. A question can outlast an early reply
          // onset by several chunks, even through the assessor's speech stop.
          const continuing = (!line.audible || !line.speaking) && line.lastWordEnd !== undefined
            && event.start_ms - line.lastWordEnd <= CAPTION_OVERLAP_MS;
          if (continuing || event.start_ms < line.firstOutput + CAPTION_OVERLAP_MS || event.start_ms < outputEnd) {
            line.lastWordEnd = event.end_ms;
            line.discussion.hear(event.delta);
            return;
          }
          discardEarly('new-input');
        }
        discussion.hear(event.delta, !line);
        if (!line) {
          line = { discussion, firstInput: event.start_ms, speaking,
            received: '', audible: false, started: discussion.started, ended: discussion.ended };
        }
        line.lastWordEnd = event.end_ms;
        if (!line.held) waitForSilence(line, 6000);
        return;
      }
      if (event.type !== 'session.output_transcript.delta' || event.end_ms <= outputEnd) return;
      outputEnd = event.end_ms;
      if (!line || !event.delta) return;
      if (line.discussion) {
        if (line.firstInput === undefined || event.start_ms < line.firstInput) return;
        if (!event.delta.trim() && event.delta.includes('\n')) return;
        const spoken = (line.pendingCaption ?? line.received) + event.delta.replace(/[\r\n\t]+/g, ' ');
        if (!spoken.trim()) return;
        const allowed = line.discussion.allow(spoken);
        if (!allowed) {
          blockedUntil = event.end_ms + CAPTION_OVERLAP_MS;
          return discardEarly('content');
        }
        line.firstOutput ??= event.start_ms;
        if (allowed === 'pending') { line.pendingCaption = spoken; return; }
        delete line.pendingCaption;
        line.received = spoken;
        if (line.audible) {
          discussionActivity(line);
          line.discussion.update(spoken);
        } else if (!line.checkingMic) {
          const words = normalize(spoken);
          if (words && !/^(?:m+h+m*|h+m+)$/u.test(words)) void openDiscussion(line);
        }
        return;
      }
      const next = line.received + normalize(event.delta);
      if (!next || !line.script?.startsWith(next)) {
        if (line.audible) discardEarly('script-mismatch');
        return;
      }
      line.received = next;
      waitForSilence(line, 1400);
      if (!line.audible) openGate(line, next);
    },
    dispose() { clear('session'); options.buffer?.dispose(); ready = false; },
  };
}

interface AssessmentOptions {
  endpoint: string;
  releaseToken: string;
  signal: AbortSignal;
  fetch: typeof fetch;
  receive(line: string): void;
  failed(): void;
}
/** Authenticated, one-way event stream. No provider credentials or microphone uploads. */
export function connectAssessment(options: AssessmentOptions) {
  const { signal, releaseToken } = options;
  async function post(path: string, message?: object) {
    const response = await options.fetch(`${options.endpoint}/${path}`, {
      method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ releaseToken, message }),
      signal: message ? AbortSignal.any([signal, AbortSignal.timeout(10000)]) : signal,
    });
    if (!response.ok) throw new Error('Assessment transport unavailable.');
    return response;
  }
  const fail = () => { if (!signal.aborted) options.failed(); };
  async function read() {
    // The broker emits a heartbeat every 15 seconds. A stalled mobile stream
    // must not leave the microphone live with no way to assess new speech.
    let watchdog = setTimeout(fail, 35000);
    let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
    try {
      const response = await post('events');
      reader = response.body?.getReader();
      if (!reader) throw new Error('Missing assessment stream.');
      const decoder = new TextDecoder('utf-8', { fatal: true });
      let partial = '';
      while (!signal.aborted) {
        const chunk = await reader.read();
        if (chunk.done) break;
        clearTimeout(watchdog);
        watchdog = setTimeout(fail, 35000);
        const lines = (partial + decoder.decode(chunk.value, { stream: true })).split('\n');
        partial = lines.pop()!;
        if (partial.length > 65536) throw new Error('Oversized assessment event.');
        for (const raw of lines) {
          if (signal.aborted) return;
          if (raw.length > 65536) throw new Error('Oversized assessment event.');
          if (raw.trim()) options.receive(raw);
        }
      }
    } finally {
      clearTimeout(watchdog);
      reader?.releaseLock();
    }
    fail();
  }
  void read().catch(fail);
  return (message: object) => { if (!signal.aborted) void post('assessment', message).catch(fail); };
}
