import assert from 'node:assert/strict';
import test from 'node:test';
import { createAssessmentController } from '../src/assessment';
import { createSessionRuntime } from '../src/app/session-runtime';
import { createSentenceSession } from '../src/features/sentences/session';
import { createRealtimeVoiceAdapter } from '../src/voice/realtime';
import { sentenceContext, verbContext } from './helpers/assessment-fixtures';

function mockedTransport() {
  const track = Object.assign(new EventTarget(), { stop() {} });
  const channel = {
    readyState: 'open', onopen() {}, onmessage(_event: { data: string }) {}, close() {},
    send(data: string) {
      const { response } = JSON.parse(data);
      if (!response) return;
      this.requestId = response.metadata.request_id;
      this.instructions = response.instructions;
      this.operation = response.tool_choice === 'none' ? 'speech' : 'result';
    },
    requestId: '', instructions: '', operation: '',
  };
  const voice = createRealtimeVoiceAdapter({ dependencies: {
    getUserMedia: async () => ({ getTracks: () => [track], getAudioTracks: () => [track] }) as unknown as MediaStream,
    createAudio: () => ({ pause() {} }) as HTMLAudioElement,
    createPeer: () => ({
      addTrack() {}, close() {}, createDataChannel: () => channel,
      async createOffer() { return { type: 'offer', sdp: 'v=0' }; },
      async setLocalDescription() {}, async setRemoteDescription() { channel.onopen(); },
    }) as unknown as RTCPeerConnection,
    fetch: async url => Response.json(String(url).endsWith('/end') ? { ended: true }
      : { sdp: 'v=0', maxDurationSeconds: 600, releaseToken: 'fixture-release-token-00000000000000' }),
  } });
  return { voice, channel, receive: (event: object) => channel.onmessage({ data: JSON.stringify(event) }) };
}

test('a resumed explanation uses the accepted translation until the learner revises it', async t => {
  const { voice, channel, receive } = mockedTransport();
  const context = sentenceContext();
  assert.equal(context.mode, 'sentence');
  const { sessionId, sentence } = context;
  const runtime = createSessionRuntime(voice, sessionId);
  const session = createSentenceSession({ voice: runtime.voice, sessionId, difficulty: sentence.difficulty,
    sentences: [sentence], onComplete() {} });
  t.after(() => { session.dispose(); runtime.stop(); });
  const speak = (item_id: string, transcript: string) => {
    receive({ type: 'input_audio_buffer.speech_started', item_id });
    receive({ type: 'input_audio_buffer.speech_stopped', item_id });
    receive({ type: 'conversation.item.input_audio_transcription.completed', item_id, transcript });
  };
  const translation = 'We have been living here since 2020.';
  await runtime.start();
  speak('translation', translation);
  const requestId = channel.requestId;
  const response = { id: 'translation-response', metadata: { request_id: requestId } };
  receive({ type: 'response.created', response });
  receive({ type: 'response.done', response: { ...response, status: 'completed', usage: { input_token_details: { audio_tokens: 10 } }, output: [{
    type: 'function_call', name: 'report_lesson_result', arguments: JSON.stringify({
      requestId, intent: 'practice', coachText: 'What message do you want to express?',
      results: [{ obligation: 'translation', status: 'accepted', audioClear: true, feedback: 'Correct.' }],
    }),
  }] } });
  assert.equal(session.getSnapshot().assessment.sentenceStage, 'explanation');
  assert.equal(channel.operation, 'speech');
  assert.doesNotMatch(session.getSnapshot().coachText, /What message/);
  runtime.stop(); await runtime.start();
  speak('explanation', 'I am explaining the tense.');
  assert.equal(channel.operation, 'result');
  assert.ok(channel.instructions.includes(translation));
  const explanationId = channel.requestId;
  receive({ type: 'response.done', response: { id: 'explanation', metadata: { request_id: explanationId },
    status: 'completed', usage: { input_token_details: { audio_tokens: 10 } }, output: [{
      type: 'function_call', name: 'report_lesson_result', arguments: JSON.stringify({
        requestId: explanationId, intent: 'practice', coachText: 'Please explain again.',
        results: ['tense', 'structure', 'meaning-fit'].map(obligation => ({ obligation, status: 'accepted', audioClear: true, feedback: 'Correct.' })),
      }),
    }] } });
  assert.equal(session.getSnapshot().assessment.sentenceStage, 'complete');
  assert.equal(channel.operation, 'speech');
  assert.match(session.getSnapshot().coachText, /Completaste/);
  runtime.stop(); session.reviseTranslation(); await runtime.start();
  speak('revised', 'I will try again.');
  assert.ok(channel.instructions.includes('"acceptedLearnerTranslation":null'));
  assert.ok(!channel.instructions.includes(translation));
});

for (const kind of ['utterance', 'typed'] as const) {
  test(`a second mocked WebRTC call can correct the same ${kind} obligation in one exercise`, async t => {
    const { voice, channel, receive } = mockedTransport();
    const context = verbContext();
    const controller = createAssessmentController({ context });
    voice.setContext(context);
    const events: string[] = [];
    voice.subscribe(event => {
      if (event.type === 'assessment') events.push(event.batch.eventId);
      controller.handleVoiceEvent(event);
    });
    t.after(() => { voice.disconnect(); controller.dispose(); });
    const obligation = kind === 'utterance' ? 'pronunciation:past' : 'spelling:past';
    for (const status of ['incorrect', 'accepted']) {
      await voice.connect({ sessionId: context.sessionId, signal: new AbortController().signal });
      const inputId = `input-${status}`;
      const text = status === 'incorrect' ? 'buyed' : 'bought';
      const attempts = controller.beginAttempt([obligation]);
      if (kind === 'utterance') {
        receive({ type: 'input_audio_buffer.speech_started', item_id: inputId });
        receive({ type: 'input_audio_buffer.speech_stopped', item_id: inputId });
        receive({ type: 'conversation.item.input_audio_transcription.completed', item_id: inputId, transcript: text });
        await voice.submit({ ...context, inputId, kind, text, attempts, utteranceId: inputId });
        const requestId = channel.requestId;
        const response = { id: `response-${status}`, metadata: { request_id: requestId } };
        receive({ type: 'response.created', response });
        const results = [{ obligation, status, audioClear: true, feedback: 'Mock feedback.' }];
        receive({ type: 'response.done', response: { ...response, status: 'completed', usage: { input_token_details: { audio_tokens: 10 } }, output: [{
          type: 'function_call', name: 'report_lesson_result',
          arguments: JSON.stringify({ requestId, results, intent: 'practice', coachText: '' }),
        }] } });
        // The local cue for an empty spoken line holds completion through playback.
        assert.equal(channel.operation, 'speech');
        const speech = { id: `cue-${status}`, metadata: { request_id: channel.requestId } };
        receive({ type: 'response.created', response: speech });
        receive({ type: 'response.done', response: { ...speech, status: 'completed' } });
        receive({ type: 'output_audio_buffer.stopped', response_id: speech.id });
      } else await voice.submit({ ...context, inputId, kind, text, attempts });
      const snapshot = controller.getSnapshot();
      assert.equal(snapshot.evidence[obligation]?.status, status, `Assessment events: ${events.join(', ')}`);
      assert.equal(snapshot.interaction.processingCount, 0);
      voice.disconnect();
    }
    assert.equal(new Set(events).size, 2);
  });
}
