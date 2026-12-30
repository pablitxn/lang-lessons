import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { entrelinhas as course } from '../src/content/entrelinhas-pt';
import { lineFor } from '../src/content/oral-practice';
import { measureSignal } from '../src/features/oral-practice/signal';
import { intonation } from '../src/features/oral-practice/intonation';
import { listeningRound } from '../src/features/oral-practice/listening-round';
import { practiceOrder, readMarks, reviewKey } from '../src/features/oral-practice/review';

test('every Entrelinhas conversation, response, sound and shadowing chunk has its own local recording', () => {
  const dir = new URL('../public/audio/pt/entrelinhas/', import.meta.url);
  const expected: string[] = [];
  assert.equal(course.locale, 'pt-BR');
  assert.equal(course.conversations.length, 12);
  assert.equal(course.sounds.length, 12);
  for (const drill of course.conversations) {
    const { id, best, interpretations, chunks } = drill;
    assert.ok(interpretations[best]);
    assert.equal(new Set(interpretations.map(([text]) => text)).size, 3);
    assert.ok(interpretations.every(([, hint]) => hint.length > 32));
    assert.ok(lineFor(drill).length > 20);
    assert.ok(drill.replyCueEs && drill.rhythmEs && drill.challenge);
    assert.notEqual(...drill.tones);
    assert.ok(drill.toneCueEs.length > 40);
    assert.ok(chunks.length > 1 && chunks.every(([text, hint]) => text && hint.length > 32));
    expected.push(id, id + '-reply', ...chunks.map((_, i) => id + '-' + i));
  }
  for (const drill of course.sounds) {
    assert.notEqual(...drill.words);
    assert.ok(drill.cueEs && drill.words.every(word => course.carrier(word).includes(word)));
    expected.push(drill.id + '-0', drill.id + '-1');
  }
  assert.ok(expected.every(id => /^pt-[a-z]+(?:-(?:[01]|reply))?$/.test(id)));
  assert.deepEqual(readdirSync(dir).sort(), expected.map(key => key + '.mp3').sort());
  const clips = expected.map(key => readFileSync(new URL('../public' + course.audio(key), import.meta.url)));
  assert.ok(clips.every(bytes => bytes.length > 5000 && bytes.subarray(0, 3).toString() === 'ID3'));
  assert.equal(new Set(clips.map(bytes => bytes.toString('base64'))).size, clips.length);
});

test('review stores only valid self-reports for the selected learner and language, never a take or score', () => {
  const ids = ['one', 'two', 'three'];
  const key = reviewKey('pt-BR', 'student');
  const storage = {
    getItem: (id: string) => id === key ? '{"one":"practiced","two":"again","three":99,"blob":"data:audio","other":"again"}' : null,
    setItem() {}, removeItem() {},
  };
  const marks = readMarks(storage, key, ids);
  assert.deepEqual(marks, { one: 'practiced', two: 'again' } as const);
  assert.deepEqual(readMarks(storage, reviewKey('pt-BR', 'other'), ids), {});
  assert.deepEqual(readMarks(storage, reviewKey('fr', 'student'), ids), {});
  assert.deepEqual(readMarks({ ...storage, getItem() { throw new Error('No storage'); } }, key, ids), {});
  assert.deepEqual(readMarks({ ...storage, getItem: () => '{' }, key, ids), {});
  const drills = ids.map(id => ({ id }));
  assert.deepEqual(practiceOrder(drills, marks), ['three', 'two']);
  assert.deepEqual(practiceOrder(drills, { ...marks, three: 'practiced' }), ['two']);
  assert.deepEqual(practiceOrder(drills, { ...marks, two: 'practiced', three: 'practiced' }), ids);
});

test('a blind listening round samples every pair once and keeps the selected sound stable', () => {
  const before = course.sounds.map(item => item.id);
  for (const sample of [0, .51, .999]) {
    const round = listeningRound(course.sounds, () => sample);
    assert.deepEqual(course.sounds.map(item => item.id), before);
    assert.deepEqual(round.map(item => item.drill.id).sort(), [...before].sort());
    assert.ok(round.every(item => item.target === (sample < .5 ? 0 : 1)));
  }
});

const rate = 16000;
function tone(low: number, high: number) {
  let phase = 0;
  return Float32Array.from({ length: rate }, (_, i) => {
    phase += 2 * Math.PI * (low + (high - low) * i / rate) / rate;
    return i < 1600 || i >= 14400 ? 0 : .3 * Math.sin(phase);
  });
}

test('self-review only measures active span and acoustic movement, including gaps and silence', () => {
  const silent = measureSignal(new Float32Array(rate), rate);
  assert.equal(silent.seconds, 0);
  assert.equal(silent.duration, 1);
  assert.ok(silent.bars.every(bar => bar === 0));
  assert.deepEqual(silent.contour, []);
  const samples = tone(200, 200);
  samples.fill(0, 6400, 9600);
  const steady = measureSignal(samples, rate);
  assert.equal(steady.duration, 1, 'Playback duration includes silence outside the measured speech span');
  assert.equal(steady.seconds, .8);
  assert.equal(steady.bars.length, 64);
  assert.ok(steady.bars.every(level => level >= 0 && level <= 1));
  assert.ok(steady.contour.includes(null));
  assert.ok(steady.contour.every(note => note === null || Math.abs(note) < .2));
  for (const [low, high] of [[100, 150], [200, 300], [300, 180]] as const) {
    const pitch = intonation(tone(low, high), rate);
    const direction = Math.sign(high - low);
    assert.ok(pitch.length > 40);
    assert.ok(pitch[2]! * direction < -1);
    assert.ok(pitch.at(-3)! * direction > 1);
  }
});
