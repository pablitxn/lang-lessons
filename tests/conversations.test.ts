import test from 'node:test';
import assert from 'node:assert/strict';
import { callbackLine, companions, conversationCourse, conversationReadings, sceneFor } from '../src/content/conversations';
import { toneExample } from '../src/content/conversations/nuance';
import { levels } from '../src/content/conversations/types';
import { VERB_PHOTOS } from '../src/content/verb-photos-en';
import { LEARNING_LANGUAGES } from '../src/contracts';
import { bannedWord, guessed, pick, practiceKey, readPractice, startingEpisode, variantFor } from '../src/features/conversations/practice';
import { readingId } from '../src/foundation/reading-lines';
import { readingLines } from '../server/reading-lines';
import { parseConversationRequest } from '../server/conversation';

const english = conversationCourse('en');

test('offline tone contrasts preserve the exact excerpt and count turns, not repetitions in one sentence', () => {
  const contrast = toneExample('en', ['Hello!', 'I think you’re wrong.', 'I think you are wrong about this.']);
  assert.equal(contrast?.quote, 'I think you’re wrong');
  assert.equal(contrast.index, 1);
  assert.equal(contrast.count, 2);
  assert.equal(toneExample('fr', ['À mon avis, tu devrais essayer.'])?.quote, 'tu devrais');
  assert.equal(toneExample('pt', ['Eu acho que sim, acho que sim.'])?.count, 1);
  assert.equal(toneExample('en', ['I liked the movie.']), undefined);
  assert.equal(toneExample('fr', ['I think so.']), undefined);
});

test('each language has three suites of four, with complete, replayable exercises and authored speech', async () => {
  assert.deepEqual(levels.map(group => group.length), [4, 4, 4]);
  assert.equal(new Set(levels.flat()).size, 12);
  for (const language of LEARNING_LANGUAGES) {
    const course = conversationCourse(language);
    const ids = new Set<string>();
    for (const activity of levels.flat()) {
      const exercise = course.exercises[activity];
      assert.ok(exercise.title && exercise.description && exercise.episodes.length >= 2);
      for (const episode of exercise.episodes) {
        assert.match(episode.id, /^[a-z-]+$/);
        assert.equal(ids.has(episode.id), false);
        ids.add(episode.id);
        assert.ok(episode.title && episode.hint && episode.example && episode.takeaway && episode.mission);
        assert.ok(episode.turns.length > 0);
        const first = sceneFor(course, activity, episode.id, 0)!;
        assert.deepEqual(first, episode);
        assert.equal(sceneFor(course, activity, episode.id, -1), undefined);
        assert.equal(sceneFor(course, activity, episode.id, 2), undefined);
        assert.equal(pick(exercise.episodes, episode, () => 0) === episode, false);
        assert.ok(parseConversationRequest({
          language, activity, episode: episode.id, variant: 0, kind: 'review',
          history: episode.turns.map(([, prompt]) => ({ prompt, answer: 'practice' })),
        }));
        if (activity === 'story') {
          assert.equal(new Set(episode.photos).size, 3);
          for (const id of episode.photos!) {
            const photo = VERB_PHOTOS.find(item => item.asset_id === id);
            assert.ok(photo && photo.review_status === 'source-and-visual-reviewed' && photo.nonvisual_cue_es);
          }
        }
        if (activity === 'listen') assert.equal(new Set(episode.opening?.map(line => line[0])).size, 2);
        if (activity === 'register') assert.equal(episode.versions?.length, 4);
        if (activity === 'dinner') assert.equal(new Set([...episode.opening!, ...episode.turns].map(line => line[0])).size, 3);
        if (activity === 'subtext') {
          const second = sceneFor(course, activity, episode.id, variantFor(episode, 0))!;
          assert.deepEqual(second.turns[0], first.turns[0]);
          assert.notDeepEqual(second.turns[1], first.turns[1]);
          assert.notEqual(second.takeaway, first.takeaway);
          assert.equal(variantFor(episode, 1), 0);
        }
      }
    }
    assert.equal(ids.size, 30);
    assert.equal(course.exercises.podcast.episodes.length, 6);
    for (const text of conversationReadings(course)) {
      assert.ok(text.trim().length > 0);
      assert.doesNotMatch(text, /[\u200b-\u200f]/u);
      assert.equal(readingLines.get(await readingId(language, text))?.language, language);
    }
  }
});

test('forbidden words use complete tokens, group related clues, and handle accents and plural forms', () => {
  for (const language of LEARNING_LANGUAGES) {
    for (const episode of conversationCourse(language).exercises.taboo.episodes) {
      const word = episode.word!;
      assert.equal(bannedWord(word, episode.example), undefined);
      assert.equal(guessed(word, [episode.example]), true, episode.example);
      for (const item of [word.word, ...word.forbidden]) {
        assert.equal(bannedWord(word, '…' + item.toUpperCase() + '!'), item);
        assert.equal(bannedWord(word, 'pre' + item), undefined);
      }
    }
  }
  const card = english.exercises.taboo.episodes[0]!.word!;
  assert.equal(bannedWord(card, 'Airplanes and planets'), undefined);
  assert.equal(bannedWord(card, 'many planes'), 'plane');
  assert.equal(guessed(card, ['passport passports', 'passport']), false);
  assert.equal(guessed(card, ['passport', 'security']), true);
  assert.equal(bannedWord(english.exercises.taboo.episodes[1]!.word!, 'libraries'), 'Library');
  assert.equal(bannedWord(english.exercises.taboo.episodes[2]!.word!, 'beaches'), 'Beach');
  const airport = conversationCourse('pt').exercises.taboo.episodes[0]!.word!;
  assert.equal(bannedWord(airport, 'aviões'), 'avião');
  assert.equal(bannedWord(airport, 'viagens'), 'viagem');
});

test('progress only accepts known scene marks and a selected companion from the active course', () => {
  const values = new Map<string, string>();
  const storage = { getItem: (id: string) => values.get(id) ?? null, setItem() {}, removeItem() {} };
  const key = practiceKey(english, 'student');
  values.set(key, JSON.stringify({ marks: { holidays: 'practiced', goodbye: 'again', forged: 'again', home: 'transcript' },
    callback: { friend: 'James', topic: 'holidays', draft: 'private' }, text: 'private' }));
  const state = readPractice(storage, key, english);
  assert.deepEqual(state, { marks: { holidays: 'practiced', goodbye: 'again' }, callback: { friend: 'James', topic: 'holidays' } });
  assert.equal(startingEpisode(english, 'dinner', state).id, 'goodbye');
  for (const friend of companions) assert.equal(callbackLine(english, { friend, topic: 'holidays' })![0], friend);
  assert.equal(callbackLine(english, { friend: 'James', topic: 'party' }), undefined);
  assert.deepEqual(readPractice(storage, practiceKey(english, 'other'), english), { marks: {} });
  assert.deepEqual(readPractice(storage, practiceKey(conversationCourse('fr'), 'student'), english), { marks: {} });
  for (const corrupt of ['{', 'null', '{"callback":{"friend":"Mallory","topic":"love"}}', 'x'.repeat(9000)]) {
    values.set(key, corrupt);
    assert.deepEqual(readPractice(storage, key, english), { marks: {} });
  }
});
