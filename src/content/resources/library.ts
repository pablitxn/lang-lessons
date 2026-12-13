import type { FrenchVerbEntry, LearningLanguage, Tense, VerbEntry } from '../../contracts';
import { getTenseGuide } from '../tense-guide';
import { VERB_PHOTOS } from '../verb-photos-en';
import { glossary } from './glossary';
import type { LessonArticle, Term } from './types';

export const sections = { tenses: 'Tiempos', verbs: 'Verbos', terms: 'Glosario' };
export type Section = keyof typeof sections;
interface Entry { id: string; title: string; group: string; keywords: string; aliases: readonly string[]; normalizedTitle: string }
export type Resource = Entry & (
  | { section: 'tenses'; id: Tense; article: LessonArticle; guidance: string; photo: typeof VERB_PHOTOS[number] }
  | { section: 'verbs'; verb: VerbEntry; examples: readonly { text: string; tense: Tense; translation: string }[] }
  | { section: 'terms'; term: Term }
);

function family(id: Tense) {
  if (id === 'fr-conditionnel-present') return 'Condicional';
  if (id.startsWith('present') || id === 'fr-present') return 'Presente';
  return id.startsWith('futur') || id.startsWith('fr-futur') ? 'Futuro' : 'Pasado';
}

function normalize(text: string) {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[’‘'ʼ]/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function indexText(title: string, aliases: string[], body: string[]) {
  const keys = [...new Set(aliases.map(normalize))];
  return { normalizedTitle: normalize(title), aliases: keys, keywords: [...keys, normalize(body.join(' '))].join(' ') };
}

const extraTenseNames: Partial<Record<Tense, string>> = {
  'fr-futur-proche': 'futuro próximo', 'fr-futur-simple': 'futuro simple', 'fr-conditionnel-present': 'condicional presente',
};

function tenseAliases(tense: Tense, label: string) {
  const [name = label, translation] = label.split(' · ');
  if (tense.startsWith('fr-')) {
    return [translation, extraTenseNames[tense]].filter((alias): alias is string => Boolean(alias));
  }
  const spanish = name.replace('Present', 'Presente').replace('Past', 'Pasado').replace('Future', 'Futuro')
    .replace('perfect', 'perfecto').replace('continuous', 'continuo');
  return [name, spanish];
}

function frenchForms(verb: FrenchVerbEntry) {
  return verb.presentConjugation.flatMap(({ pronoun, form }) => {
    const variants = pronoun === 'je' ? verb.forms.present.accepted : [form];
    // Index both the complete displayed row and individual readings of "il / elle / on".
    const subjects = pronoun.includes('/') ? [pronoun, ...pronoun.split(/\s*\/\s*/u)] : [pronoun];
    return variants.flatMap(value => [value, ...subjects.map(subject => {
      if (subject === 'je' && /^[aeiouyœ]/u.test(normalize(value))) return 'j’' + value;
      return subject + ' ' + value;
    })]);
  });
}

function englishForms(lemma: string, examples: string[]) {
  // The present-simple guide explicitly lists these forms. Other spellings
  // come directly from authored examples, never from a generated paradigm.
  if (lemma === 'be') return ['am', 'is', 'are'];
  const stem = lemma.replace(/e$/u, '');
  return normalize(examples.join(' ')).split(' ').filter(word =>
    word === lemma + 's' || word === lemma + 'es' || word === stem + 'ing' || word === stem + stem.at(-1) + 'ing');
}

export function buildLibrary(
  language: LearningLanguage, articles: Partial<Record<Tense, LessonArticle>>, verbs: readonly VerbEntry[],
  translate: (example: { text: string; explanation: string }) => string | undefined,
) {
  const resources: Resource[] = [];
  const order = ['Presente', 'Pasado', 'Futuro', 'Condicional'];
  const guide = [...getTenseGuide(language)].sort((a, b) => order.indexOf(family(a.tense)) - order.indexOf(family(b.tense)));
  for (const { tense, label, guidance } of guide) {
    const article = articles[tense]!;
    const photo = VERB_PHOTOS.find(item => item.src === '/images/verbs/' + article.photo)!;
    const group = family(tense);
    const title = language === 'fr' ? label.split(' · ')[0]! : label;
    resources.push({
      section: 'tenses', id: tense, title, group, article, guidance, photo,
      ...indexText(title, tenseAliases(tense, label), [label, group, article.summary, article.scene, article.translation, article.usage,
        article.explanation, ...article.examples.flat(), ...article.formula.flatMap(([role, phrase]) => [role, phrase]),
        article.contrast.example, article.contrast.translation, article.contrast.why]),
    });
  }
  const lemma = (verb: VerbEntry) => verb.language === 'fr' ? verb.lemma : verb.id;
  const contrasts = guide.map(({ tense }) => articles[tense]!.contrast.focus);
  for (const verb of [...verbs].sort((a, b) => lemma(a).localeCompare(lemma(b), language))) {
    const title = lemma(verb);
    const examples = (verb.tenseExamples ?? []).map(example => ({
      text: example.text, tense: example.tense, translation: translate(example) ?? '',
    }));
    const sentences = [...Object.values(verb.examples).flat(), ...examples.map(item => item.text)];
    const conjugations = verb.language === 'fr' ? frenchForms(verb) : englishForms(title, [...sentences, ...contrasts]);
    const forms = Object.values(verb.forms).flatMap(form => form.accepted);
    resources.push({
      section: 'verbs', id: verb.id, title, group: 'Verbos', verb, examples,
      ...indexText(title, [...verb.spanishMeanings, ...conjugations, ...forms], [title, ...sentences, ...examples.map(item => item.translation)]),
    });
  }
  for (const term of [...glossary[language]].sort((a, b) => a.title.localeCompare(b.title, 'es'))) {
    resources.push({
      section: 'terms', id: term.id, title: term.title, group: 'Glosario', term,
      ...indexText(term.title, [], [term.title, term.definition, term.tip, term.example, term.translation]),
    });
  }
  const byId = new Map(resources.map(resource => [resource.id, resource]));
  return { language, resources, byId };
}

export type Library = ReturnType<typeof buildLibrary>;

export function findResources(library: Library, section: Section, query: string) {
  const search = normalize(query);
  if (!search) return query.trim() ? [] : library.resources.filter(item => item.section === section);
  const words = search.split(' ');
  function rank(resource: Resource) {
    const title = resource.normalizedTitle;
    if (title === search) return 0;
    if (resource.aliases.includes(search)) return 1;
    if (title.startsWith(search)) return 2;
    if (title.includes(search)) return 3;
    if (resource.keywords.includes(search)) return 4;
    return 5;
  }
  // Rank each match once. Within a rank, retain the original reading order.
  const groups: Resource[][] = [[], [], [], [], [], []];
  for (const item of library.resources) {
    if (words.every(word => item.keywords.includes(word))) groups[rank(item)]!.push(item);
  }
  return groups.flat();
}
