const { chromium } = require('playwright');
const assert = require('node:assert/strict');
// Run against Vite dev. The RTP connection and browser audio are real.
// Both sources, the Live captions and the assessment events are fixtures.
// No microphone, account, application session or provider is involved.
const port = process.argv[2] || '5174';
assert.match(port, /^\d{4,5}$/);
const origin = 'http://127.0.0.1:' + port;
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || '/usr/bin/chromium',
    headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
  try {
    const page = await browser.newPage();
    await page.route(origin + '/exercise-probe', route => route.fulfill({ contentType: 'text/html', body: '<button>Start</button>' }));
    await page.goto(origin + '/exercise-probe');
    await page.getByRole('button').click();
    const result = await page.evaluate(async () => {
      const { createLivePlayback } = await import('/src/voice/live.ts');
      const { createRealtimeProtocol } = await import('/src/voice/protocol.ts');
      const { holdSpeech } = await import('/src/voice/live-audio.ts');
      const { verbContext } = await import('/tests/helpers/assessment-fixtures.ts');
      const { ALL_VERBS } = await import('/src/content/index.ts');
      const a = new AudioContext();
      await a.resume();
      const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
      const local = new RTCPeerConnection(), remote = new RTCPeerConnection();
      const speaker = new Audio();
      speaker.muted = true;
      speaker.autoplay = true;
      function source(peer, hz) {
        const node = a.createOscillator(), gain = a.createGain();
        const dest = a.createMediaStreamDestination();
        node.frequency.value = hz;
        gain.gain.value = 0;
        node.connect(gain).connect(dest);
        node.start();
        peer.addTrack(dest.stream.getAudioTracks()[0], dest.stream);
        return gain.gain;
      }
      const mic = source(local, 310), answer = source(remote, 560);
      const connections = [[local, remote], [remote, local]];
      for (const [peer, other] of connections) peer.onicecandidate = async ({ candidate }) => {
        if (candidate) await other.addIceCandidate(candidate);
      };
      const meter = a.createAnalyser();
      meter.fftSize = 1024;
      const samples = new Float32Array(meter.fftSize);
      local.ontrack = ({ streams }) => {
        speaker.srcObject = streams[0];
        a.createMediaStreamSource(streams[0]).connect(meter);
      };
      await local.setLocalDescription(await local.createOffer());
      await remote.setRemoteDescription(local.localDescription);
      await remote.setLocalDescription(await remote.createAnswer());
      await local.setRemoteDescription(remote.localDescription);
      for (let i = 0; i < 80 && local.connectionState !== 'connected'; i++) await sleep(50);
      if (local.connectionState !== 'connected') throw Error('Loopback failed');
      await sleep(350);
      // A buffered reply uses Web Audio while the HTML element is muted.
      // Verify its own meter sees the released signal and stops on discard.
      const buffered = holdSpeech(a, speaker.srcObject.getAudioTracks()[0]);
      answer.value = 0.28;
      await sleep(180);
      if (buffered.hasSignal() || !buffered.release()) throw Error('Invalid initial audio hold');
      await sleep(400);
      if (!buffered.hasSignal()) throw Error('No signal after Web Audio release');
      buffered.discard();
      answer.value = 0;
      await sleep(230);
      if (buffered.hasSignal()) throw Error('Audio still connected after discard');

      const records = [];
      for (const scenario of ['answer', 'pt-pronunciation', 'backchannel', 'hint', 'mic', 'pause', 'vad', 'burstWithVad', 'speech']) {
        const begin = performance.now(), clock = () => Math.round(performance.now() - begin);
        const events = [], frames = [], reasons = [];
        const live = createLivePlayback({ peer: local, started() {}, send() {}, failed() { throw Error('Live failed'); },
          observePlayback() { return event => { if (event !== 'signal') reasons.push(event); }; },
          interrupted() { protocol.interrupt(); } });
        const portuguese = scenario === 'pt-pronunciation';
        const task = portuguese || ['answer', 'backchannel', 'hint'].includes(scenario)
          ? { ...verbContext(), mode: 'verb-visible', language: portuguese ? 'pt' : 'fr',
            verb: ALL_VERBS.find(v => v.id === (portuguese ? 'pt-voltar' : 'fr-manger')) }
          : verbContext();
        const protocol = createRealtimeProtocol({ sessionId: task.sessionId, playback: live.playback,
          send() {}, emit() {}, setAudioAllowed(open) {
            events.push([open, clock()]);
            speaker.muted = !open;
            if (open) void speaker.play();
          } });
        protocol.setContext(task);
        const send = msg => live.receive(JSON.stringify(msg));
        const vad = (phase, item_id) => protocol.receive(JSON.stringify({ type: 'input_audio_buffer.speech_' + phase, item_id }));
        const output = (delta, start_ms) => send({ type: 'session.output_transcript.delta', delta, start_ms, end_ms: start_ms + 200 });
        send({ type: 'session.started', session: { id: 'live_test', model: 'gpt-live-1.2' } });
        vad('started', 'first');
        const question = portuguese ? '¿Cómo se pronuncia este verbo en portugués de Brasil? Decilo una vez, por favor.'
          : scenario === 'answer' ? 'Decime el participio' : 'Una pista';
        send({ type: 'session.input_transcript.delta', delta: question, start_ms: 0, end_ms: 200 });
        vad('stopped', 'first');
        output(portuguese ? 'Vol' : 'Para este verbo,', 400);
        const poll = setInterval(() => {
          meter.getFloatTimeDomainData(samples);
          if (samples.some(x => Math.abs(x) > 0.02)) frames.push([clock(), !speaker.muted && !speaker.paused]);
        }, 10);
        answer.value = 0.28;
        await sleep(300);
        output(portuguese ? 'tar' : scenario === 'answer' || scenario === 'hint' ? ' el participio es mangé.' : ' fijate', 700);
        if (['mic', 'burstWithVad', 'speech'].includes(scenario)) mic.value = 0.25;
        if (scenario === 'pause') answer.value = 0;
        if (scenario === 'vad') vad('started', 'second');
        await sleep(180);
        if (scenario !== 'speech') mic.value = 0;
        if (['burstWithVad', 'speech'].includes(scenario)) {
          await sleep(220);
          vad('started', 'second');
          await sleep(260);
          mic.value = 0;
          vad('stopped', 'second');
        }
        if (scenario === 'vad') vad('stopped', 'second');
        if (scenario === 'pause') await sleep(1500);
        if (scenario === 'backchannel') {
          await sleep(650);
          send({ type: 'session.input_transcript.delta', delta: 'Ajá.', start_ms: 1400, end_ms: 1550 });
        }
        const resume = clock();
        output(portuguese ? '.' : ' Escuchá el final.', resume + 500);
        answer.value = 0.28;
        await sleep(650);
        answer.value = 0;
        clearInterval(poll);
        const finalPart = frames.filter(([ms]) => ms > resume + 230);
        records.push({ scenario, events: events.slice(), reasons: reasons.slice(),
          finalFrames: finalPart.length, unmuted: finalPart.filter(([, active]) => active).length });
        protocol.dispose(); live.dispose();
        await sleep(220);
      }
      local.close(); remote.close(); speaker.pause(); await a.close();
      return records;
    });
    for (const { scenario, events, reasons, finalFrames, unmuted } of result) {
      const interrupted = scenario === 'speech' || scenario === 'hint';
      console.log(scenario, { events, reasons, finalFrames, unmuted });
      assert.ok(finalFrames > 12, scenario + ' needs incoming audio through the end');
      assert.deepEqual(events.map(([open]) => open), interrupted ? [true, false] : [true], scenario);
      assert.deepEqual(reasons, interrupted ? [scenario === 'hint' ? 'content' : 'speech'] : [], scenario);
      assert.equal(unmuted, interrupted ? 0 : finalFrames, scenario);
    }
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
