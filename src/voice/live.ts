import { isObject, type RealtimeProtocolOptions } from './protocol';
import type { HeldSpeech, TutorCues } from './tutor-cues';
import { listenForCue } from './discussion-cues';

interface LiveOptions {
  peer: RTCPeerConnection;
  send(event: object): void;
  started(): void;
  interrupted(): void;
  failed(): void;
  cues?: TutorCues;
  microphoneEnabled?(): boolean;
}
interface Line {
  local?: AbortController;
  discussion?: { allow(text: string): boolean; update(text: string): void } | undefined;
  quick?: ReturnType<typeof listenForCue>;
  playingCue?: boolean;
  skippedEnd?: number;
  spoken?: string;
  firstInput?: number;
  checkingMic?: boolean;
  speaking?: boolean;
  held?: HeldSpeech;
  quietSince?: number;
  candidates: readonly string[];
  directed: boolean;
  received: string;
  audible: boolean;
  started(text: string, buffered?: boolean): void;
  ended(complete: boolean): void;
}
const normalize = (text: string) => text.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const time = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;

/** WebRTC carries continuous media. Live has neither Realtime response IDs nor playback-end events. */
export function createLivePlayback(options: LiveOptions) {
  let sequence = 0;
  let ready = false;
  let matchesVoice = false;
  let line: Line | undefined;
  let quiet: ReturnType<typeof setTimeout> | undefined;
  let monitor: ReturnType<typeof setTimeout> | undefined;
  let outputEnd = -1;
  let inputEnd = -1;
  let hint = '';
  let discussion = '';
  function prepare() {
    if (!ready) return;
    options.send({ type: 'session.thinking.append', event_id: `hint_${++sequence}`, delegation_id: null,
      content: (hint ? `Current approved hint, only if asked for help: “${hint}”` : 'No hint is currently approved.')
        + (discussion ? ` DISCUSSION. They translated ${JSON.stringify(discussion)}. The app already asked about tense, formation and meaning. For the next learner turn, anticipate the end and respond on the final syllable.` : ' Mode RESTRICTED.') });
  }
  function append(content: string) {
    options.send({ type: 'session.instructions.append', event_id: `line_${++sequence}`, delegation_id: null, content });
  }
  function clear() {
    clearTimeout(monitor);
    clearTimeout(quiet);
    line?.local?.abort();
    line?.quick?.cancel();
    line?.held?.discard();
    line = undefined;
  }
  function waitForSilence(current: Line, milliseconds: number) {
    clearTimeout(quiet);
    quiet = setTimeout(() => {
      if (line !== current) return;
      clear();
      current.ended(current.audible && (!!current.discussion || current.candidates.some(text => normalize(text) === current.received)));
    }, milliseconds + (current.held?.delayMs ?? 0));
  }
  function discardEarly() {
    clear();
    append('Stop speaking. Let the learner finish. Wait for the next instruction.');
  }
  // Live can start its reply before the assessor reports the end of speech.
  // When the mic is still loud, briefly hold the remote track in the existing
  // Web Audio player. Only open it after a quiet interval and before the first
  // buffered samples could be lost. Otherwise wait for the graded response.
  async function openDiscussion(current: Line) {
    current.checkingMic = true;
    if (current.speaking && typeof options.peer.getStats === 'function') {
      try {
        const stats = await options.peer.getStats();
        if (line !== current) return;
        if (current.speaking && options.microphoneEnabled?.() !== false) {
          for (const row of stats.values()) {
            if (row.type !== 'media-source' || row.kind !== 'audio' || !time(row.audioLevel)) continue;
            if (row.audioLevel >= 0.045) {
              delete current.quietSince;
              if (!current.held) {
                const remote = options.peer.getReceivers?.().find(r => r.track?.kind === 'audio');
                const held = remote && options.cues?.hold?.(remote.track);
                if (!held) return discardEarly();
                current.held = held;
                clearTimeout(quiet);
                quiet = setTimeout(() => { if (line === current && !current.audible) discardEarly(); }, 550);
              }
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
        if (line === current) discardEarly();
        return;
      }
    }
    if (line !== current || !current.spoken) return;
    if (current.held && !current.held.release()) return discardEarly();
    waitForSilence(current, 1400);
    current.audible = true;
    watch(current);
    current.started(current.spoken, !!current.held);
  }
  // Sample only during a pending line. Local microphone energy can beat the
  // round trip through the assessor. Its VAD remains authoritative for turns.
  function watch(current: Line) {
    if (typeof options.peer.getStats !== 'function') return;
    let energy: number | undefined;
    let loud = false;
    let sampleTime = -1;
    async function sample() {
      if (line !== current) return;
      try {
        const stats = await options.peer.getStats();
        if (line !== current) return;
        for (const row of stats.values()) {
          if (row.kind !== 'audio') continue;
          if (row.type === 'media-source' && time(row.timestamp) && row.timestamp > sampleTime) {
            const active = row.audioLevel >= 0.045 && options.microphoneEnabled?.() !== false;
            if (active && loud && row.timestamp - sampleTime < 180) { options.interrupted(); return; }
            sampleTime = row.timestamp;
            loud = active;
          }
          if (!current.local && !current.playingCue && row.type === 'inbound-rtp' && time(row.totalAudioEnergy)) {
            if (current.audible && energy !== undefined && row.totalAudioEnergy - energy > 0.000001) {
              waitForSilence(current, 750);
            }
            energy = row.totalAudioEnergy;
          }
        }
      } catch { /* Safari may omit these metrics. Transcript activity also extends the hold. */ }
      finally {
        // Confirm a possible interruption quickly. Keep idle sampling lower,
        // avoid overlapping stats requests and ignore repeated cached samples.
        if (line === current) monitor = setTimeout(sample, loud ? 30 : current.audible ? 50 : 100);
      }
    }
    monitor = setTimeout(sample, current.audible ? 50 : 100);
  }
  const playback: NonNullable<RealtimeProtocolOptions['playback']> = {
    prepare(next, topic) {
      hint = next;
      discussion = topic ?? '';
      // The session processes appends in timeline order. Send any immediate
      // spoken feedback for a stage change before its silent hint update.
      if (ready) queueMicrotask(() => { if (next === hint) prepare(); });
    },
    listen(candidates, started, ended, speaking, coaching) {
      if (line?.audible || line?.directed || !candidates.length) return;
      // Only a new speech start may arm discussion. A later speech stop
      // must not reopen a blocked or interrupted reply on its next fragment.
      if (coaching && !speaking && !line) return;
      // The end of the learner's speech can arrive between two matching
      // fragments of a quick reply. Retain the prefix for this same turn.
      if ((line?.received || line?.discussion) && !speaking) {
        line.speaking = false;
        line.quick?.stopped();
        waitForSilence(line, 3200);
        return;
      }
      clear();
      line = { candidates, directed: false, received: '', audible: false, started, ended, speaking, discussion: coaching };
      if (coaching?.cue && matchesVoice && options.cues?.prepare) {
        const current = line;
        const choose = coaching.cue;
        let meter;
        try {
          const track = options.peer.getSenders?.().find(s => s.track?.kind === 'audio')?.track;
          if (track) meter = options.cues.meter?.(track);
        } catch { /* Wait for the assessor's speech stop when local metering is unavailable. */ }
        current.quick = listenForCue({
          meter, cues: options.cues,
          choose(input) {
            const text = choose(input);
            return text && coaching.allow(text) ? text : undefined;
          },
          started(text, seconds) {
            if (line !== current) return;
            current.playingCue = current.audible = true;
            waitForSilence(current, seconds * 1000 + 500);
            watch(current);
            current.started(text, true);
            if (line === current) options.send({ type: 'session.thinking.append', event_id: `coached_${++sequence}`,
              delegation_id: null, content: 'The app is already answering this turn. Stay silent until the learner speaks again.' });
          },
          ended() {
            if (line !== current) return;
            clear();
            current.ended(true);
          },
        });
      }
      if (!speaking) waitForSilence(line, 3200);
    },
    speak(text, slower, started, ended) {
      clear();
      const current: Line = { candidates: [text], directed: true, received: '', audible: false, started: () => started(), ended };
      line = current;
      watch(current);
      function live() {
        if (line !== current) return;
        current.local?.abort();
        delete current.local;
        waitForSilence(current, 5000);
        append(`Say exactly${slower ? ', slowly and clearly' : ''}: <say>${text}</say>`);
      }
      if (!options.cues || !matchesVoice || slower) return live();
      const controller = new AbortController();
      current.local = controller;
      const result = options.cues.play(text, controller.signal, () => {
        if (line !== current || controller.signal.aborted) return;
        clear();
        ended();
      });
      if (!result) return live();
      // Do not wait on a slow download or a suspended audio device. A late
      // decode cannot start once the line has fallen back or been cancelled.
      quiet = setTimeout(live, 280);
      void result.then(seconds => {
        if (line !== current || controller.signal.aborted) return;
        current.audible = true;
        waitForSilence(current, seconds * 1000 + 500);
        started('local');
        if (line === current && !discussion) options.send({ type: 'session.thinking.append', event_id: `spoken_${++sequence}`,
          delegation_id: null, content: `The app is playing your line “${text}”. Listen silently. Repeat only if asked.` });
      }, () => { if (!controller.signal.aborted) live(); });
    },
    interrupt() {
      if (!line) return;
      const stop = !line.local && !line.playingCue && (line.directed || line.audible);
      clear();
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
          || typeof event.session.model !== 'string' || !event.session.model.startsWith('gpt-live-')) { options.failed(); return; }
        const audio = event.session.audio;
        matchesVoice = isObject(audio) && isObject(audio.output) && audio.output.voice === 'calandria';
        ready = true;
        if (hint) prepare();
        options.started();
        return;
      }
      if (!ready || typeof event.delta !== 'string' || !time(event.start_ms) || !time(event.end_ms)
        || event.end_ms < event.start_ms) return;
      // The audio assessor and the Live data channel have independent clocks.
      // An input fragment binds spontaneous speech to the newly armed turn.
      // Only a reviewed teaching cue may use this transient text.
      if (event.type === 'session.input_transcript.delta') {
        if (event.end_ms <= inputEnd || !event.delta.trim()) return;
        inputEnd = event.end_ms;
        if (line?.discussion && !line.audible) {
          line.firstInput ??= event.start_ms;
          line.quick?.input(event.delta);
        }
        return;
      }
      if (event.type !== 'session.output_transcript.delta' || event.end_ms <= outputEnd) return;
      outputEnd = event.end_ms;
      if (!line || line.local || line.playingCue || !event.delta.trim()) return;
      if (line.discussion) {
        if (line.firstInput === undefined || event.start_ms < line.firstInput) return;
        if (!line.audible && (line.quick?.deferNative() ||
          (line.skippedEnd !== undefined && event.start_ms - line.skippedEnd < 500))) {
          line.skippedEnd = event.end_ms;
          return;
        }
        const spoken = (line.spoken ?? '') + event.delta;
        if (!line.discussion.allow(spoken)) {
          const current = line;
          clear();
          current.ended(false);
          return;
        }
        line.spoken = spoken;
        if (!normalize(spoken) || /^(m+h*m*|aja|ah|eh|bien|muy|claro|bueno|vale|ok|oh|uh)$/u.test(normalize(spoken))) return;
        if (line.audible) {
          waitForSilence(line, 1400);
          line.discussion.update(spoken);
        } else if (!line.checkingMic) {
          line.quick?.cancel();
          void openDiscussion(line);
        }
        return;
      }
      const next = line.received + normalize(event.delta);
      // An append acknowledgement only confirms delivery of context. Open
      // playback on a matching transcript, never on a late ack or stray speech.
      const matches = line.candidates.filter(text => normalize(text).startsWith(next));
      const candidate = matches[0];
      if (!next || !candidate) {
        if (line.audible) {
          const current = line;
          clear();
          current.ended(current.candidates.some(text => normalize(text) === current.received));
        } else line.received = '';
        return;
      }
      line.received = next;
      waitForSilence(line, 1400);
      if (!line.audible) {
        // A hint and a repeat can begin with the same word. Open on the
        // first distinguishing fragment, or immediately for equivalent lines.
        if (matches.some(text => text !== candidate && normalize(text) !== normalize(candidate))) return;
        line.audible = true;
        line.candidates = [candidate];
        if (!line.directed) watch(line);
        line.started(candidate);
      }
    },
    dispose() { clear(); options.cues?.dispose(); ready = false; },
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
