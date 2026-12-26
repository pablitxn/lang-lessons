import type { FrenchVerbEntry, LearningLanguage, Tense, VerbEntry } from '../../contracts';
import type { FRENCH_TENSES } from '../../contracts/curriculum';
import { getTenseGuide } from '../tense-guide';
import { VERB_PHOTOS } from '../verb-photos-en';
import { glossary } from './glossary';
import type { LessonArticle, Term } from './types';

const sectionNames = {
  en: { tenses: 'Tiempos', verbs: 'Verbos', terms: 'Glosario' },
  fr: { tenses: 'Temps', verbs: 'Verbes', terms: 'Glossaire' },
};
export type Section = keyof typeof sectionNames.en;
interface Entry { id: string; title: string; group: string; keywords: string; aliases: readonly string[]; normalizedTitle: string }
export type Resource = Entry & (
  | { section: 'tenses'; id: Tense; article: LessonArticle; guidance: string; photo: typeof VERB_PHOTOS[number] }
  | { section: 'verbs'; verb: VerbEntry; examples: readonly { text: string; tense: Tense; translation: string }[] }
  | { section: 'terms'; term: Term }
);

function family(id: Tense) {
  if (id === 'fr-conditionnel-present') return 'conditional';
  if (id.startsWith('present') || id === 'fr-present') return 'present';
  return id.startsWith('futur') || id.startsWith('fr-futur') ? 'future' : 'past';
}
const families = {
  present: { order: 0, es: 'Presente', fr: 'Présent' },
  past: { order: 1, es: 'Pasado', fr: 'Passé' },
  future: { order: 2, es: 'Futuro', fr: 'Futur' },
  conditional: { order: 3, es: 'Condicional', fr: 'Conditionnel' },
};

function normalize(text: string) {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[’‘'ʼ]/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function indexText(title: string, aliases: string[], body: string[]) {
  const keys = [...new Set(aliases.map(normalize))];
  return { normalizedTitle: normalize(title), aliases: keys, keywords: [...keys, normalize(body.join(' '))].join(' ') };
}

// Keep Spanish lookup independent of the language used for navigation.
const frenchAliases: Partial<Record<Tense, string[]>> = {
  'fr-present': ['presente'],
  'fr-passe-compose': ['pasado compuesto'],
  'fr-imparfait': ['imperfecto'],
  'fr-futur-proche': ['ir a + infinitivo', 'futuro próximo'],
  'fr-futur-simple': ['futuro', 'futuro simple'],
  'fr-conditionnel-present': ['condicional', 'condicional presente'],
  'fr-passe-recent': ['pasado reciente'],
  'fr-plus-que-parfait': ['pluscuamperfecto'],
  'fr-futur-anterieur': ['futuro anterior'],
} satisfies Record<(typeof FRENCH_TENSES)[number], string[]>;

function tenseAliases(tense: Tense, label: string) {
  if (frenchAliases[tense]) return frenchAliases[tense];
  const [name = label] = label.split(' · ');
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
  const sections = sectionNames[language];
  const readerLanguage = language === 'fr' ? 'fr' : 'es';
  const guide = [...getTenseGuide(language)].sort((a, b) => families[family(a.tense)].order - families[family(b.tense)].order);
  for (const { tense, label: title, guidance } of guide) {
    const article = articles[tense]!;
    const photo = VERB_PHOTOS.find(item => item.src === '/images/verbs/' + article.photo)!;
    const names = families[family(tense)];
    const group = names[readerLanguage];
    resources.push({
      section: 'tenses', id: tense, title, group, article, guidance, photo,
      ...indexText(title, tenseAliases(tense, title), [title, group, names.es, article.summary, article.scene, article.translation, article.usage,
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
      section: 'verbs', id: verb.id, title, group: sections.verbs, verb, examples,
      ...indexText(title, [...verb.spanishMeanings, ...conjugations, ...forms], [title, ...sentences, ...examples.map(item => item.translation)]),
    });
  }
  for (const term of [...glossary[language]].sort((a, b) => a.title.localeCompare(b.title, readerLanguage))) {
    resources.push({
      section: 'terms', id: term.id, title: term.title, group: sections.terms, term,
      ...indexText(term.title, 'spanishTitle' in term ? [term.spanishTitle] : [], [term.title, term.definition, term.tip, term.example, term.translation]),
    });
  }
  const byId = new Map(resources.map(resource => [resource.id, resource]));
  return { language, readerLanguage, sections, resources, byId };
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
