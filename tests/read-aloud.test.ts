import assert from 'node:assert/strict';
import test from 'node:test';
import { frenchPresent } from '../src/content/french-present';
import { FRENCH_VERBS } from '../src/content/verbs-fr';
import { createReadAloud, readingVoice } from '../src/platform/read-aloud';

function voice(name: string, lang: string, localService = true, isDefault = false): SpeechSynthesisVoice {
  return { name, lang, localService, default: isDefault, voiceURI: name };
}
const english = voice('Samantha', 'en-US');
const french = voice('Thomas', 'fr-FR');
const spanish = voice('Mónica', 'es_ES');

function fixture(voices = [english, french, spanish]) {
  const spoken: SpeechSynthesisUtterance[] = [];
  class Engine extends EventTarget {
    cancellations = 0;
    getVoices() { return voices; }
    speak(utterance: SpeechSynthesisUtterance) { spoken.push(utterance); }
    cancel() { this.cancellations++; }
  }
  class Utterance { constructor(readonly text: string) {} }
  const engine = new Engine();
  const player = createReadAloud(() => ({
    speechSynthesis: engine, SpeechSynthesisUtterance: Utterance as unknown as typeof SpeechSynthesisUtterance,
  }));
  return { player, engine, spoken, voices };
}

test('reading chooses a local voice in the requested language even when the default is remote or unrelated', () => {
  const remote = voice('Remote', 'en-US', false, true);
  const other = voice('Other', 'de-DE', true, true);
  const uk = voice('Local', 'en_GB');
  assert.equal(readingVoice([remote, other], 'en'), undefined);
  assert.equal(readingVoice([remote, other, uk], 'en'), uk);
  assert.equal(readingVoice([uk, voice('Bells', 'en-US'), english], 'en'), english);
  assert.equal(readingVoice([other, spanish], 'es'), spanish);
  assert.equal(readingVoice([voice('French', 'fr-CA'), french], 'fr'), french);
});

test('Brazilian Portuguese playback never falls back to a remote voice or a European Portuguese default', () => {
  const portugal = voice('Local', 'pt-PT', true, true);
  const remote = voice('Remote', 'pt-BR', false, true);
  const brazil = voice('Luciana', 'pt_BR');
  assert.equal(readingVoice([portugal, remote, spanish], 'pt'), undefined);
  assert.equal(readingVoice([portugal, remote, brazil], 'pt'), brazil);
  const { player, spoken } = fixture([portugal, brazil]);
  player.toggle('pt', 'Eu estou em casa.', 'pt', 'normal');
  assert.equal(spoken[0]?.voice, brazil);
  assert.equal(spoken[0]?.lang, 'pt-BR');
  player.stop();
});

test('a replaced Live preview cannot mark its successor playing or report a stale failure', async () => {
  const pending: { start(): void; signal: AbortSignal; finish(): void; reject(): void }[] = [];
  let clearCount = 0;
  const player = createReadAloud(() => { throw new Error('No implicit device fallback'); }, {
    play(script, signal, start) {
      assert.deepEqual(script, { language: 'fr', text: 'être', voice: 'sillage', speed: 'slow' });
      return new Promise<void>((finish, reject) => pending.push({ start, signal, finish, reject }));
    },
    clear() { clearCount++; },
  });
  const click = () => player.toggle('preview', 'être', 'fr', 'slow', 'sillage');
  click();
  click();
  assert.ok(pending[0]!.signal.aborted);
  click();
  pending[0]!.start();
  pending[0]!.reject();
  await Promise.resolve();
  assert.equal(player.status('preview'), 'loading');
  pending[1]!.start();
  assert.equal(player.status('preview'), 'playing');
  player.reset();
  assert.equal(clearCount, 1);
  assert.ok(pending[1]!.signal.aborted);
  click();
  pending[1]!.finish();
  await Promise.resolve();
  assert.equal(player.status('preview'), 'loading');
  pending[2]!.reject();
  await Promise.resolve();
  assert.equal(player.status('preview'), 'failed');
  player.stop();
});

test('a button speaks the displayed variants once, with a pause and the selected pace, then becomes replayable', () => {
  const { player, engine, spoken } = fixture();
  const statuses: (string | undefined)[] = [];
  const unsubscribe = player.subscribe(() => statuses.push(player.status('form')));
  assert.equal(spoken.length, 0);
  player.toggle('form', 'was / were', 'en', 'slow');
  const first = spoken[0]!;
  assert.equal(first.text, 'was, were');
  assert.equal(first.voice, english);
  assert.equal(first.rate, 0.75);
  first.onstart!({} as SpeechSynthesisEvent);
  first.onend!({} as SpeechSynthesisEvent);
  assert.deepEqual(statuses, ['loading', 'playing', undefined]);
  assert.equal(engine.cancellations, 0);
  unsubscribe();
  player.toggle('form', 'Él compra pan.', 'es', 'normal');
  assert.equal(spoken[1]!.lang, 'es-ES');
  assert.equal(spoken[1]!.rate, 1);
  player.toggle('form', 'Él compra pan.', 'es', 'normal');
  assert.equal(spoken.length, 2);
  assert.equal(engine.cancellations, 1);
  assert.equal(player.status('form'), undefined);
});

test('a late callback or cleanup cannot stop another reading, even after replay on the same button', () => {
  const { player, spoken, engine } = fixture();
  player.toggle('first', 'be', 'en', 'normal');
  const old = spoken[0]!;
  const lateEnd = old.onend!;
  const lateError = old.onerror!;
  const lateStart = old.onstart!;
  player.toggle('second', 'être', 'fr', 'normal');
  player.stop('first');
  assert.equal(player.status('second'), 'loading');
  assert.equal(engine.cancellations, 1);
  player.toggle('first', 'been', 'en', 'normal');
  lateStart.call(old, {} as SpeechSynthesisEvent);
  assert.equal(player.status('first'), 'loading');
  spoken[2]!.onstart!({} as SpeechSynthesisEvent);
  lateEnd.call(old, {} as SpeechSynthesisEvent);
  lateError.call(old, {} as SpeechSynthesisErrorEvent);
  assert.equal(player.status('first'), 'playing');
  player.stop();
  assert.equal(engine.cancellations, 3);
  assert.equal(player.status('first'), undefined);
});

test('only the last request may use a delayed voice list and stopping pending speech stays silent', () => {
  const { player, engine, spoken, voices } = fixture([]);
  player.toggle('one', 'A word', 'en', 'normal');
  player.toggle('two', 'Une phrase.', 'fr', 'normal');
  voices.push(french, english);
  engine.dispatchEvent(new Event('voiceschanged'));
  engine.dispatchEvent(new Event('voiceschanged'));
  assert.deepEqual(spoken.map(line => line.text), ['Une phrase.']);
  player.stop();
  voices.length = 0;
  player.toggle('one', 'A word', 'en', 'normal');
  player.stop();
  voices.push(english);
  engine.dispatchEvent(new Event('voiceschanged'));
  assert.equal(spoken.length, 1);
  assert.equal(engine.cancellations, 1);
});

test('a missing local voice never sends the text to a nonlocal service and remains retryable', () => {
  const { player, spoken, voices } = fixture([voice('Remote', 'fr-FR', false), english]);
  player.toggle('x', 'Une phrase.', 'fr', 'normal');
  assert.equal(player.status('x'), 'no-voice');
  assert.equal(spoken.length, 0);
  voices.push(french);
  player.toggle('x', 'Une phrase.', 'fr', 'normal');
  assert.equal(spoken[0]!.voice, french);
  spoken[0]!.onerror!({} as SpeechSynthesisErrorEvent);
  assert.equal(player.status('x'), 'failed');
  player.toggle('x', 'Une phrase.', 'fr', 'off');
  player.toggle('x', '   ', 'fr', 'normal');
  assert.equal(spoken.length, 1);
});

test('voice discovery, startup and playback have bounded lifetimes even when the browser drops events', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { engine, player, spoken, voices } = fixture([]);
  player.toggle('x', 'word', 'en', 'normal');
  t.mock.timers.tick(3000);
  assert.equal(player.status('x'), 'no-voice');
  voices.push(english);
  engine.dispatchEvent(new Event('voiceschanged'));
  assert.equal(spoken.length, 0);
  player.toggle('x', 'word', 'en', 'normal');
  t.mock.timers.tick(12000);
  assert.equal(player.status('x'), 'failed');
  assert.equal(engine.cancellations, 1);
  player.toggle('x', 'word', 'en', 'normal');
  spoken[1]!.onstart!({} as SpeechSynthesisEvent);
  t.mock.timers.tick(12000);
  assert.equal(player.status('x'), 'failed');
  t.mock.timers.tick(8000);
  assert.equal(player.status('x'), undefined);
});

test('unavailable browser speech and synchronous playback failures do not break practice', () => {
  const unsupported = createReadAloud(() => ({}));
  unsupported.toggle('x', 'eat', 'en', 'normal');
  assert.equal(unsupported.status('x'), 'unsupported');
  unsupported.stop();
  const unavailable = createReadAloud(() => { throw new Error('Unsupported'); });
  unavailable.toggle('x', 'eat', 'en', 'normal');
  assert.equal(unavailable.status('x'), 'failed');
  unavailable.stop();
  const { engine, player } = fixture();
  engine.speak = () => { throw new Error('Blocked'); };
  engine.cancel = () => { throw new Error('Engine detached'); };
  player.toggle('x', 'word', 'en', 'normal');
  assert.equal(player.status('x'), 'failed');
  player.stop();
});

test('submitted text cannot be interpreted as speech markup and long examples have a separate startup timeout', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { player, spoken } = fixture();
  player.toggle('x', '<speak>My own words.</speak>', 'en', 'normal');
  assert.doesNotMatch(spoken[0]!.text, /[<>]/u);
  player.toggle('y', 'Example. '.repeat(50), 'en', 'slow');
  t.mock.timers.tick(8100);
  assert.equal(player.status('y'), 'failed');
  player.toggle('y', 'Example. '.repeat(50), 'en', 'slow');
  spoken[2]!.onstart!({} as SpeechSynthesisEvent);
  t.mock.timers.tick(20000);
  assert.equal(player.status('y'), 'playing');
  player.stop();
});

test('the spoken French conjugation expands each pronoun with the authored form and retains elisions', () => {
  const avoir = FRENCH_VERBS.find(verb => verb.lemma === 'avoir')!;
  assert.equal(frenchPresent(avoir), 'j’ai · tu as · il / elle / on a · nous avons · vous avez · ils / elles ont');
  assert.equal(frenchPresent(avoir, 'spoken'), 'j’ai, tu as, il a, elle a, on a, nous avons, vous avez, ils ont, elles ont');
});
