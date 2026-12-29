import type { SentenceEntry } from '../../contracts';
import { sentenceWords } from './sentence-words';
import { compareWrittenTranslation } from './written-comparison';

import type { PassageNote as FrenchNote } from './passage-note';
export type { PassageNote as FrenchNote } from './passage-note';

const withoutAccents = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '');
const articles = new Map([['un', 'une'], ['une', 'un'], ['le', 'la'], ['la', 'le']]);
const vocabulary = new Map([
  ['ventana', 'fenêtre'], ['mesa', 'table'], ['tren', 'train'], ['estación', 'gare'],
  ['llaves', 'clés'], ['hermana', 'sœur'], ['mañana', 'demain'], ['ayer', 'hier'],
  ['libro', 'livre'], ['trabajo', 'travail'], ['pan', 'pain'], ['jardín', 'jardin'],
  ['puente', 'pont'], ['viaje', 'voyage'], ['mercado', 'marché'], ['lluvia', 'pluie'],
  ['casa', 'maison'], ['agua', 'eau'], ['paquete', 'colis'], ['informe', 'rapport'],
]);
const agreement = new Map([
  ['je voudrait', 'voudrais'], ['je prend', 'prends'], ['je fait', 'fais'],
  ['je est', 'suis'], ['je es', 'suis'], ['je sait', 'sais'], ['je va', 'vais'],
  ['tu va', 'vas'], ['tu vient', 'viens'], ['nous sont', 'sommes'],
]);
// Limit insertions to recognizable constructions. In particular le, la and
// les can also be object pronouns, and a weekday need not have an article.
const articleNouns = new Set(`
  banque bibliothèque certification chapelle chercheuse commission compagnie conception consommation
  coopérative demande directrice facture fenêtre fin fleuriste fuite gare grotte journée lumière maison
  moitié neutralité négociation pièce place plateforme pluie proposition récupération région réponse
  résistance réunion révision semaine société subvention sécheresse table technicienne température télévision
  budget bus bâtiment bébé capteur chat chauffage circuit colis comité conseil courrier coursier délai dîner
  fournisseur jardin laboratoire lit magasin message musée mécanicien pont problème projet prêt quai rapport
  risque réservoir sel système technicien temps train transfert travail voyage vélo week-end
  billets biologistes bureaux chercheurs chercheuses clefs clés conditions contrôles coûts dommages enfants
  formalités fouilles fresques géologues heures lettres paléontologues pannes passagers restaurateurs
  résultats réunions techniciens travaux voisins voyageurs échantillons
  anomalie chambre heure marque omelette solution brevet café fossile manteau potager
`.trim().split(/\s+/u));
const subjects = new Set(['je', 'tu', 'il', 'elle', 'on', 'nous', 'vous', 'ils', 'elles']);
const finiteForms = new Set([
  'suis', 'es', 'est', 'sommes', 'êtes', 'sont', 'as', 'a', 'avons', 'avez', 'ont',
  'avais', 'avait', 'avions', 'aviez', 'avaient', 'étais', 'était', 'étions', 'étiez', 'étaient',
]);

function missingWordHint(before: string, word: string, after: string) {
  if ((articles.has(word) || word === 'les') && articleNouns.has(after)) {
    return 'Falta el artículo «' + word + '» delante de «' + after + '».';
  }
  if (subjects.has(before) && finiteForms.has(word)) {
    return 'Después del sujeto «' + before + '» falta la forma conjugada «' + word + '».';
  }
}

// Correct a whole location expression, including a missing de and any
// misplaced accents. Both nouns must belong to this use in the prompt.
function locationEdit(draft: string, tokens: ReturnType<typeof sentenceWords>, i: number,
  hasPhrase: (phrase: string) => boolean, accentForms: ReadonlyMap<string, string>) {
  const previous = tokens[i - 1];
  if (!previous) return;
  const word = tokens[i]!.value;
  const plain = withoutAccents(word);
  const beside = plain === 'a' && withoutAccents(tokens[i + 1]?.value ?? '') === 'cote';
  if (!beside && plain !== 'pres' && plain !== 'pre' && word !== 'on' && word !== 'sur') return;
  const last = beside ? i + 1 : i;
  const hasDe = tokens[last + 1]?.value === 'de';
  const article = last + (hasDe ? 2 : 1);
  const noun = tokens[article + 1];
  if (!noun || /[^\p{L}\p{M}\s]/u.test(draft.slice(previous.end, noun.start))) return;
  const head = vocabulary.get(previous.value) ?? previous.value;
  const place = vocabulary.get(noun.value) ?? accentForms.get(withoutAccents(noun.value)) ?? noun.value;
  const expression = beside ? 'à côté' : 'près';
  if (!hasPhrase([head, expression, 'de', tokens[article]!.value, place].join(' '))) return;
  if (word === 'on' || word === 'sur') {
    const why = word === 'on' ? '«On» es un pronombre («se» o «nosotros»).' : '«Sur» indica que algo está encima.';
    return { last, correction: hasDe ? 'près' : 'près de', hint: why + ' Para «junto a», usá «près de» o «à côté de».' };
  }
  const written = tokens.slice(i, last + 1).map(token => token.value).join(' ');
  if (hasDe && written === expression) return;
  const correction = hasDe ? expression : expression + ' de';
  if (written === expression) {
    return { last, correction, hint: 'Después de «' + expression + '» necesitás «de» para introducir el lugar.' };
  }
  const spelling = beside ? 'Para decir «al lado de», fijate en los tres acentos de «à côté» (à, ô y é).'
    : 'Para decir «cerca de», escribí «près» con acento grave (è)' + (plain === 'pre' ? ' y una «s» final.' : '.');
  return { last, correction, hint: spelling + (hasDe ? '' : ' Agregá «de» antes del lugar.') };
}

/**
 * Local coaching only. Look for specific constructions in this prompt's vocabulary.
 * Never grade by distance, mutate the draft or mark an unlisted synonym as wrong.
 */
export function frenchFeedback(sentence: SentenceEntry, draft: string): { notes: FrenchNote[]; resolved: boolean } {
  const tokens = sentenceWords(draft);
  const references = sentence.alternatives.map(({ text }) => sentenceWords(text).map(word => word.value));
  // A subject and an auxiliary can still lead to several valid translations.
  // Offer a next step, without declaring the subject wrong or filling the gap.
  const last = tokens.at(-1);
  if (last && tokens.length >= 2 && /^(?:est|sont|sommes|suis|es|êtes)$/u.test(last.value)
    && references.some(ref => tokens.slice(0, -1).every((token, i) => token.value === ref[i])
      && /^(?:vient|viens|venons|venez|viennent)$/u.test(ref[tokens.length - 1] ?? '')
      && /^(?:de$|d’)/u.test(ref[tokens.length] ?? ''))) {
    const subject = draft.slice(tokens[0]!.start, last.start).trim();
    return { resolved: false, notes: [{ start: last.start, text: last.text, starter: true,
      hint: 'Conservá «' + subject + '». Con «' + last.text + '» podés describir un estado. Para contar lo que acaba de pasar, ¿qué verbo de movimiento usarías?' }] };
  }
  if (tokens.length === 2 && /^(?:yer|ayer|hier)\s+[aà]$/iu.test(draft.trim())
    && references.some(ref => ref[0] === 'hier' && ref[1] === 'à') && (tokens[0]!.value !== 'hier' || tokens[1]!.value !== 'à')) {
    return { resolved: false, notes: [{ start: tokens[0]!.start, text: draft.trim(), correction: 'Hier à',
      hint: '«Ayer» se dice «hier». Para indicar a qué hora, usá «à» con acento grave. ¿Cómo seguirías con la hora?' }] };
  }
  const targets = new Set(references.flat());
  const phrases = references.map(ref => ' ' + ref.join(' ') + ' ');
  const hasPhrase = (phrase: string) => phrases.some(ref => ref.includes(' ' + phrase + ' '));
  const accentForms = new Map([...targets].map(word => [withoutAccents(word), word]));
  const insertions = new Map<string, { word: string; hint: string } | null>();
  for (const ref of references) {
    for (let i = 1; i < ref.length - 1; i++) {
      const before = ref[i - 1]!, word = ref[i]!, after = ref[i + 1]!;
      const hint = missingWordHint(before, word, after);
      if (!hint) continue;
      const pair = before + ' ' + after;
      if (!insertions.has(pair)) insertions.set(pair, { word, hint });
      else if (insertions.get(pair)?.word !== word) insertions.set(pair, null);
    }
  }
  const notes: (FrenchNote & { correction: string; needsContext: boolean })[] = [];
  for (let i = 0; i < tokens.length && notes.length < 3; i++) {
    const { start, end, value } = tokens[i]!;
    const next = tokens[i + 1];
    const previous = tokens[i - 1];
    const adjacent = next && /^\s+$/u.test(draft.slice(end, next.start)) ? next.value : undefined;
    function suggest(correction: string, hint: string, through = end, needsContext = false) {
      notes.push({ start, text: draft.slice(start, through), correction, hint, needsContext });
    }
    const article = articles.get(value);
    if (article && adjacent && articleNouns.has(adjacent) && hasPhrase(article + ' ' + adjacent) && !hasPhrase(value + ' ' + adjacent)) {
      const gender = article === 'une' || article === 'la' ? 'femenino' : 'masculino';
      suggest(article + ' ' + adjacent, 'El sustantivo «' + adjacent + '» es ' + gender + '. Usá el artículo «' + article + '».', next!.end);
      i++;
      continue;
    }
    const location = locationEdit(draft, tokens, i, hasPhrase, accentForms);
    if (location) {
      suggest(location.correction, location.hint, tokens[location.last]!.end);
      i = location.last;
      continue;
    }
    const translation = vocabulary.get(value);
    if (translation && targets.has(translation)) {
      suggest(translation, value === 'ventana' ? '«Ventana» está en español. En «fenêtre», la segunda e lleva circunflejo.'
        : 'Esta palabra está en español. En francés se escribe «' + translation + '».');
      continue;
    }
    if (adjacent && (['je', 'le', 'la', 'de', 'ne', 'que', 'ce'].includes(value)
      || (value === 'si' && (adjacent === 'il' || adjacent === 'ils')))) {
      const elision = value.slice(0, -1) + '’' + adjacent;
      if (targets.has(elision)) {
        suggest(elision, 'Delante de esta vocal, «' + value + '» pierde su última letra y se une con un apóstrofo.', next!.end);
        i++;
        continue;
      }
    }
    if (adjacent === 'le' && (value === 'à' || value === 'de')) {
      const contraction = value === 'à' ? 'au' : 'du';
      if (targets.has(contraction)) {
        suggest(contraction, 'La preposición «' + value + '» y el artículo «le» se escriben en una sola palabra.', next!.end, true);
        i++;
        continue;
      }
    }
    const verb = previous && agreement.get(previous.value + ' ' + value);
    if (previous && verb && hasPhrase(previous.value + ' ' + verb)) {
      suggest(verb, 'Con el sujeto «' + previous.value + '», el verbo va en la forma «' + verb + '».', end, true);
      continue;
    }
    // Both neighbors and the complete hypothetical repair must match.
    const insertion = previous && insertions.get(previous.value + ' ' + value);
    if (previous && insertion && /^\s+$/u.test(draft.slice(previous.end, start))) {
      suggest(insertion.word + ' ' + tokens[i]!.text, insertion.hint, end, true);
      continue;
    }
    if (targets.has(value)) continue;
    const accented = accentForms.get(withoutAccents(value));
    if (accented) {
      const hint = accented === 'à' ? 'Acá necesitás la preposición «à». Sin acento, «a» es una forma de «avoir».'
        : accented === 'près' ? 'En «près de», la palabra «près» lleva acento grave (è).'
        : 'Revisá los acentos de esta palabra. En francés forman parte de la ortografía.';
      suggest(accented, hint, end, true);
    }
  }

  // Homographs such as a/à and marche/marché need the full construction.
  // Never send this hypothetical repair or apply it to the learner's answer.
  let edited = draft;
  for (const note of [...notes].reverse()) {
    edited = edited.slice(0, note.start) + note.correction + edited.slice(note.start + note.text.length);
  }
  const resolved = notes.length > 0 && compareWrittenTranslation(edited, sentence.alternatives, 'fr', 'verdict').status === 'matched';
  return { notes: notes.filter(note => resolved || !note.needsContext), resolved };
}
