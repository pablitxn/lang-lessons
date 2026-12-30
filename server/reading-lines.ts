import { conversationCourse, conversationReadings } from '../src/content/conversations';
import { createHash } from 'node:crypto';
import { library as portuguese } from '../src/content/resources/pt';
import { portugueseGlossaryTerms } from '../src/features/sentences/portuguese-glossary';
import { portugueseGuidance, portugueseHints } from '../src/content/translation-hints-pt';
import { entries as ptEntries } from '../src/features/verbs/dictionary/portuguese';
import { LEARNING_LANGUAGES, getFormExamples, getFormGuidance, getVerbForms, type LearningLanguage } from '../src/contracts';
import { plainReading, readingKey, voiceSamples } from '../src/foundation/reading-lines';
import { promptHints, translationGuidance } from '../src/content/translation-hints-fr';
import { presentConjugation } from '../src/content/present-conjugation';
import { library as english } from '../src/content/resources/en';
import { library as french } from '../src/content/resources/fr';
import { sentencesForLanguage } from '../src/content/sentences';
import { situationCourses } from '../src/content/situation-course';
import { photosForLanguage } from '../src/content/verbs';
import { frenchGlossaryTerms } from '../src/features/sentences/french-glossary';
import { sentenceWords } from '../src/features/sentences/sentence-words';
import { entries as enEntries } from '../src/features/verbs/dictionary/english';
import { entries as frEntries } from '../src/features/verbs/dictionary/french';
import { VERB_HINTS } from '../src/features/verbs/verb-hints';

export interface ReadingLine { language: LearningLanguage; text: string }

/** Only server-owned scripts can reach Live. The browser never supplies a prompt. */
function indexCourse() {
  const lines = new Map<string, ReadingLine>();
  for (const language of LEARNING_LANGUAGES) {
    function add(value: string) {
      const text = plainReading(value);
      const id = createHash('sha256').update(readingKey(language, text)).digest('hex');
      if (!lines.has(id)) lines.set(id, { language, text });
    }
    add(voiceSamples[language]);
    for (const text of conversationReadings(conversationCourse(language))) add(text);
    for (const resource of { en: english, fr: french, pt: portuguese }[language].resources) {
      if (resource.section === 'terms') add(resource.term.example);
      else if (resource.section === 'tenses') {
        const { scene, examples, contrast, mistake } = resource.article;
        add(scene); add(contrast.example); add(mistake[1]);
        for (const [example] of examples) add(example);
      } else {
        const { verb } = resource;
        add(resource.title);
        for (const form of getVerbForms(verb)) {
          const answers = getFormGuidance(verb, form)!.accepted;
          add(answers.join(' / '));
          answers.forEach(add);
          getFormExamples(verb, form).forEach(add);
        }
        if ('lemma' in verb) { add(verb.auxiliary); add(presentConjugation(verb, 'spoken')); }
        else add(VERB_HINTS[verb.id]);
        for (const example of resource.examples) add(example.text);
      }
    }
    for (const photo of photosForLanguage(language)) add('tooltip_pt' in photo ? photo.tooltip_pt : 'tooltip_fr' in photo ? photo.tooltip_fr : photo.tooltip_en);
    for (const entry of { en: enEntries, fr: frEntries, pt: ptEntries }[language].values()) {
      add(entry.lemma);
      for (const sense of entry.senses) {
        if (language !== 'fr') add(sense.definition.text);
        for (const example of sense.examples) add(example.text);
      }
    }
    for (const sentence of sentencesForLanguage(language)) {
      for (const answer of sentence.alternatives) {
        add(answer.text);
        for (const word of sentenceWords(answer.text)) add(word.text);
      }
    }
    if (language === 'pt') {
      portugueseGlossaryTerms().forEach(add);
      portugueseHints.forEach(({ hint }) => add(hint));
      Object.values(portugueseGuidance).forEach(add);
    }
    if (language === 'fr') {
      frenchGlossaryTerms().forEach(add);
      promptHints.forEach(add);
      Object.values(translationGuidance).forEach(add);
    }
    if (language !== 'en') {
      const { scenes, followUps } = situationCourses[language];
      for (const scene of Object.values(scenes)) {
        for (const turn of scene.turns) for (const choice of turn.choices) add(choice.example);
      }
      for (const followUp of Object.values(followUps)) add(followUp.example);
    }
  }
  return lines;
}
export const readingLines: ReadonlyMap<string, ReadingLine> = indexCourse();
