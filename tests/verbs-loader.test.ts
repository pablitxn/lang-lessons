import assert from 'node:assert/strict';
import test from 'node:test';
import { findPhoto, pictureInformation, type VerbPhoto } from '../src/content/verb-photo';
import { photosForLanguage, verbPictureInformation, verbsForLanguage } from '../src/content/verbs';
import { getPictureDictionaryEntry } from '../src/features/verbs/dictionary';
import { lookupVerbInPractice } from '../src/features/verbs/dictionary/lookup';
import { loadVerbPractice } from '../src/features/verbs/load-practice';
import { createVerbSession, preparePictureOpening } from '../src/features/verbs/practice-session';
import { VerbFixtureAdapter } from '../src/features/verbs/__fixtures__/adapter';

test('dictionary index distinguishes repeated forms, ambiguous entries and separate collections', async () => {
  const practice = await loadVerbPractice('en', 'verb-visible');
  const verb = practice.verbs.find(item => item.id === 'cut')!;
  const unique = { ...practice, verbs: [verb] };
  const ambiguous = { ...practice, verbs: [verb, { ...verb }] };
  assert.equal(lookupVerbInPractice(unique, 'en', 'cut', '')?.verb, verb);
  assert.equal(lookupVerbInPractice(ambiguous, 'en', 'cut', ''), null);
  assert.equal(lookupVerbInPractice({ ...unique, dictionary: new Map() }, 'en', 'cut', ''), null);
  assert.equal(lookupVerbInPractice(practice, 'en', 'cut', '')?.verb, verb);
});

test('French sentence lookup leaves suis ambiguous while recognizing both participles', async () => {
  const practice = await loadVerbPractice('fr', 'verb-visible');
  assert.equal(lookupVerbInPractice(practice, 'fr', 'suis', 'Je suis le guide.'), null);
  assert.equal(lookupVerbInPractice(practice, 'fr', 'été', 'J’ai été guide.')?.verb.id, 'fr-etre');
  assert.equal(lookupVerbInPractice(practice, 'fr', 'suivi', 'J’ai suivi le guide.')?.verb.id, 'fr-suivre');
});

for (const language of ['en', 'fr', 'pt'] as const) {
  test(`${language} preparing a picture preserves the verb order and photo rotations across rounds`, async () => {
    const practice = await loadVerbPractice(language, 'verb-image');
    const open = (prepare: boolean) => {
      let seed = 733;
      const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
      const opening = prepare ? preparePictureOpening(practice, random) : undefined;
      const session = createVerbSession({
        mode: 'verb-image', language, practice, random, ...(opening && { opening }),
        voice: new VerbFixtureAdapter('pictures', true), sessionId: 'pictures', writtenPracticeUserId: 'student',
        onComplete: () => assert.fail('Unexpected oral completion'),
      });
      if (opening) assert.equal(session.snapshotWrittenPractice()!.photoSrc, opening.firstPhotos[0]!.src);
      return session;
    };
    const ordinary = open(false);
    const prepared = open(true);
    try {
      for (let i = 0; i < practice.verbs.length * 4; i++) {
        const { verbId, photoSrc } = ordinary.snapshotWrittenPractice()!;
        const candidate = prepared.snapshotWrittenPractice()!;
        assert.equal(candidate.verbId, verbId);
        assert.equal(candidate.photoSrc, photoSrc);
        assert.ok(ordinary.skip());
        assert.ok(prepared.skip());
      }
    } finally { ordinary.dispose(); prepared.dispose(); }
  });

  test(`${language} verb practice shares the reviewed dictionary and loads photographs only in picture mode`, async () => {
    const request = loadVerbPractice(language, 'verb-visible');
    assert.equal(loadVerbPractice(language, 'verb-visible'), request);
    const visible = await request;
    assert.equal(visible.verbs, verbsForLanguage(language));
    assert.equal(visible.photos.length, 0);
    assert.equal(visible.dictionary.size, visible.verbs.length);
    const pictures = await loadVerbPractice(language, 'verb-image');
    assert.equal(pictures.verbs, visible.verbs);
    assert.equal(pictures.dictionary, visible.dictionary);
    assert.equal(pictures.photos, photosForLanguage(language));
    for (const verb of visible.verbs) {
      assert.equal(visible.dictionary.get(verb.id), getPictureDictionaryEntry(verb.id));
      const photo: VerbPhoto | undefined = findPhoto(pictures.photos, verb.id, verb.image.src);
      assert.ok(photo);
      assert.deepEqual({ src: photo.src, alt: photo.alt, attribution: photo.attribution }, verb.image);
      assert.equal(pictureInformation(pictures.photos, verb), verbPictureInformation(verb));
    }
    const { word, draft, expected } = {
      en: { word: 'been', draft: 'I have been drawing.', expected: /auxiliar/ },
      fr: { word: 'prends', draft: 'Je prends le train.', expected: /transporte/ },
      pt: { word: 'vou', draft: 'Vou pegar o trem.', expected: /infinitivo/ },
    }[language];
    assert.match(lookupVerbInPractice(visible, language, word, draft)?.usage ?? '', expected);
    assert.equal(lookupVerbInPractice(visible, language, language === 'fr' ? 'been' : 'prends', draft), null);
  });

  test(`${language} visible verbs can recover a saved draft without the photo collection`, async () => {
    const practice = await loadVerbPractice(language, 'verb-visible');
    const open = () => createVerbSession({
      mode: 'verb-visible', language, practice, voice: new VerbFixtureAdapter('visible', true), sessionId: 'visible',
      writtenPracticeUserId: 'student', random: () => 0, onComplete: () => assert.fail('Unexpected oral completion'),
    });
    const first = open();
    const second = open();
    try {
      first.edit('participle', 'draft');
      const saved = first.snapshotWrittenPractice()!;
      assert.equal(second.restoreWrittenPractice({ ...saved, photoSrc: 'wrong-photo' }), false);
      assert.equal(second.restoreWrittenPractice(saved), true);
      assert.deepEqual(second.snapshotWrittenPractice(), saved);
      assert.deepEqual(second.getSnapshot().assessment.context, first.getSnapshot().assessment.context);
    } finally { first.dispose(); second.dispose(); }
  });
}
