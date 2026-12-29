import { library as portuguese } from '../src/content/resources/pt';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { tensesForLanguage } from '../src/contracts';
import { library as english } from '../src/content/resources/en';
import { library as french } from '../src/content/resources/fr';
import { findResources } from '../src/content/resources/library';
import { verbsForLanguage } from '../src/content/verbs';

for (const library of [english, french, portuguese]) {
  const { language, resources, byId } = library;
  test(`${language} marks target-language fragments only in explanatory prose`, () => {
    for (const entry of resources) {
      if (entry.section === 'verbs') continue;
      const text = entry.section === 'terms' ? [entry.term.definition, entry.term.tip] : [
        entry.article.explanation, entry.article.usage, entry.article.contrast.why, entry.article.mistake[2],
        entry.article.quiz.prompt, entry.article.quiz.why, ...entry.article.examples.map(example => example[2]),
      ];
      const raw = JSON.stringify(entry.section === 'terms' ? entry.term : entry.article);
      assert.equal(text.join('').split('*').length, raw.split('*').length, entry.title);
      for (const fragment of text) {
        assert.doesNotMatch(fragment.replace(/\*[^*]+\*/gu, ''), /\*/u);
      }
    }
  });
  test(`${language} resources cover the curriculum and every internal link stays in the same language`, () => {
    assert.equal(byId.size, resources.length);
    const tenses = tensesForLanguage(language);
    const ids = (section: string) => new Set(resources.filter(item => item.section === section).map(item => item.id));
    assert.deepEqual(ids('tenses'), new Set(tenses));
    assert.deepEqual(ids('verbs'), new Set(verbsForLanguage(language).map(verb => verb.id)));
    const linked = new Set<string>();
    for (const item of resources) {
      if (item.section === 'terms') {
        assert.ok(item.term.example.includes(item.term.focus), item.title);
        for (const id of item.term.related) {
          linked.add(id);
          assert.equal(byId.get(id)?.section, 'tenses', item.id);
        }
      } else if (item.section === 'verbs') {
        assert.ok(item.verb.tenseExamples?.length);
        assert.equal(item.examples.length, item.verb.tenseExamples.length);
        for (const example of item.examples) {
          assert.equal(byId.get(example.tense)?.section, 'tenses', item.id);
          assert.ok(example.translation.trim() && example.translation !== example.text, example.text);
          assert.ok(findResources(library, 'terms', example.translation).includes(item), example.translation);
        }
      } else {
        assert.notEqual(item.id, item.article.contrast.id);
        assert.equal(byId.get(item.article.contrast.id)?.section, 'tenses', item.id);
        for (const [, , id] of item.article.formula) if (id) assert.ok(byId.has(id), id);
        if (language === 'en') assert.equal(byId.get(item.photo.verbId)?.section, 'verbs');
      }
    }
    assert.deepEqual(linked, new Set(tenses));
  });

  test(`${language} tense diagrams reconstruct the scene and the photo, examples and quiz are complete`, () => {
    for (const item of resources) {
      if (item.section !== 'tenses') continue;
      const { article, photo } = item;
      assert.ok(article.focus && article.scene.includes(article.focus), item.id);
      assert.ok(article.contrast.focus && article.contrast.example.includes(article.contrast.focus), item.id);
      assert.equal(photo.review_status, 'source-and-visual-reviewed');
      assert.equal(photo.media_type, 'photograph');
      assert.ok(photo.creator && photo.nonvisual_cue_es && photo.source_url && photo.license_url);
      const file = readFileSync(new URL('../public' + photo.src, import.meta.url));
      assert.equal(createHash('sha256').update(file).digest('hex'), photo.sha256);
      assert.equal(article.formula.map(([, phrase]) => phrase).join(' '), article.scene, item.id);
      assert.ok(article.timeline && article.usage && article.summary && article.explanation);
      assert.ok(article.examples.length >= 3 && article.examples.flat().every(text => text.trim()));
      assert.notEqual(article.mistake[0], article.mistake[1]);
      assert.equal(new Set(article.quiz.options).size, 3);
      assert.ok(article.quiz.options[article.quiz.correct] && article.quiz.why);
    }
  });
}

test('resource search ranks exact titles and inflections and tolerates accents and apostrophes', () => {
  for (const [query, expected] of [
    ['  past perfect  ', 'past-perfect'], ['pasado perfecto continuo', 'past-perfect-continuous'],
    ['bought', 'buy'], ['concordancia', 'en-agreement'], ['Luna chases', 'present-simple'],
  ] as const) assert.equal(findResources(english, 'terms', query)[0]?.id, expected);
  assert.equal(findResources(french, 'verbs', 'PASSE COMPOSE')[0]?.id, 'fr-passe-compose');
  assert.equal(findResources(french, 'terms', 'etes')[0]?.id, 'fr-etre');
  assert.equal(findResources(french, 'verbs', "l’assiette vient")[0]?.id, 'fr-passe-recent');
  assert.equal(findResources(french, 'verbs', "l'assiette vient")[0]?.id, 'fr-passe-recent');
  assert.deepEqual(findResources(english, 'terms', 'mxyzptlk'), []);
  assert.equal(findResources(english, 'verbs', '  ').length, 25);
});
