import type { FormGuidance, EnglishVerbEntry, EnglishVerbId, VerbForm } from '../contracts';
import { authoredTense } from './authored-tense';
import verbReference from '../../content/en-wp-03/verbs.json' with { type: 'json' };

type ReferenceForm = (typeof verbReference.verbs)[number]['forms']['base'][number];

function guidance(variants: readonly ReferenceForm[]): FormGuidance {
  const sound = (key: 'ipa' | 'sound_spelling_es') => variants.map((form, index) =>
    variants.length > 1 ? `${index + 1}. ${form[key]}` : form[key]
  ).join(' · ');
  return {
    accepted: variants.map(form => form.text),
    ipa: sound('ipa'),
    spanishSoundGuide: sound('sound_spelling_es'),
  };
}

/** Real local photographs; ambiguous meanings retain their Spanish context. */
export const VERBS: readonly EnglishVerbEntry[] = verbReference.verbs.map(verb => ({
  // Exact membership is pinned by the independent content check and contract tests.
  id: verb.lemma as EnglishVerbId,
  forms: {
    base: guidance(verb.forms.base),
    past: guidance(verb.forms.past),
    participle: guidance(verb.forms.participle),
  },
  spanishMeanings: verb.meanings_es,
  image: {
    src: verb.image_cue.src,
    alt: `${verb.image_cue.nonvisual_cue_es} ${verb.image_cue.context_es}`,
    attribution: verb.image_cue.attribution,
  },
  examples: {
    base: examplesFor(verb.sentence_examples, 'base'),
    past: examplesFor(verb.sentence_examples, 'past'),
    participle: examplesFor(verb.sentence_examples, 'participle'),
  },
  tenseExamples: verb.tense_examples.map(example => ({ ...example, tense: authoredTense(example.tense), family: example.family as VerbForm })),
  notes: [...verb.notes, `Cue sense: ${verb.cue_sense}.`,
    'Reference IPA is guidance, not an accent whitelist. Pronunciation needs audio evidence.'],
}));

function examplesFor(examples: readonly { family: string; text: string }[], family: VerbForm): readonly string[] {
  return examples.filter(example => example.family === family).map(example => example.text);
}

/** Context/ambiguity metadata for visual and nonvisual cue presentation. */
export const VERB_CUE_BRIEFS = verbReference.verbs.map(verb => ({
  id: verb.lemma as EnglishVerbId,
  ...verb.image_cue,
}));
