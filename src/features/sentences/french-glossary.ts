import words from '../../../content/fr/sentence-glossary.json' with { type: 'json' };
import { sentenceWords } from './sentence-words';
import { dictionaryReadings } from './french-dictionary';

// Short Spanish glosses for this curriculum. An expression supplements the
// selected word only when it surrounds that occurrence in the accepted draft.
const meanings = new Map(Object.entries(words));
const expressions = new Map([
  ['je voudrais', 'quisiera o me gustaría, para pedir algo con cortesía'],
  ['je souhaiterais', 'desearía, una manera formal de pedir algo'],
  ['une table', 'una mesa. «Table» es femenino, por eso lleva «une».'],
  ['la fenêtre', 'la ventana. Fijate en el acento circunflejo de «ê».'],
  ['près de', 'cerca de o junto a. «De» introduce el lugar de referencia.'],
  ['à côté de', 'al lado de'],
  ['le bébé', 'el bebé. En francés «bébé» es un sustantivo masculino.'],
  ['se réveiller', 'despertarse. «Se» indica que quien realiza la acción también la recibe.'],
  ['hier à', 'ayer a… Antes de la hora, «à» lleva acento grave.'],
  ['huit heures', 'las ocho, cuando se habla de la hora del día'],
  ['les enfants', 'los niños. El artículo «les» marca el plural.'],
  ['avaient déjà dîné', 'ya habían cenado. La cena terminó antes del momento que se menciona.'],
  ['chez moi', 'en mi casa'],
  ['à la maison', 'en casa'],
  ['au marché', 'al mercado. Acá «marché» es un lugar.'],
  ['ce marché', 'este mercado'],
  ['chaque demande', 'cada solicitud'],
  ['la demande', 'la solicitud'],
  ['prends le train', 'tomo el tren'],
  ['je suis', 'yo soy o estoy, cuando «suis» viene de «être»'],
  ['j’ai faim', 'tengo hambre'],
  ['qu’il fait chaud', 'que hace calor'],
  ['s’il fait beau', 'si hace buen tiempo'],
  ['est-ce que', 'introduce una pregunta sin invertir el sujeto y el verbo'],
  ['qu’est-ce que', 'qué, al preguntar por algo'],
  ['même si', 'aunque o incluso si'],
  ['pendant que', 'mientras'],
  ['parce qu’il', 'porque él o porque, en una expresión impersonal'],
  ['dès que', 'en cuanto'],
  ['alors que', 'mientras que o aunque'],
  ['en train de', 'indica que una acción está en curso'],
  ['en train', 'en tren'],
  ['en panne', 'averiado o fuera de servicio'],
  ['en route', 'en marcha o en camino'],
  ['à ta place', 'en tu lugar'],
  ['s’il vous plaît', 'por favor, de manera formal o al hablar con varias personas'],
  ['s’il vous plait', 'por favor, de manera formal o al hablar con varias personas'],
  ['s’il te plaît', 'por favor, al hablar con alguien de confianza'],
  ['s’il te plait', 'por favor, al hablar con alguien de confianza'],
  ['ce matin', 'esta mañana'],
  ['cet après-midi', 'esta tarde'],
  ['ce soir', 'esta noche'],
  ['hier soir', 'anoche'],
  ['le lundi', 'los lunes, si se habla de una costumbre'],
  ['pommes de terre', 'papas o patatas'],
  ['sans faute', 'sin falta'],
  ['de nouveau', 'de nuevo'],
  ['pas encore', 'todavía no'],
  ['petit déjeuner', 'desayuno'],
  ['mis à jour', 'actualizado'],
  ['pièce de rechange', 'repuesto o pieza de recambio'],
  ['viens de', 'acabo de o acabás de, delante de un infinitivo'],
  ['vient de', 'acaba de, delante de un infinitivo'],
  ['venons de', 'acabamos de, delante de un infinitivo'],
  ['venez de', 'acaba de, acaban de o acabáis de, delante de un infinitivo'],
  ['viennent de', 'acaban de, delante de un infinitivo'],
  ['vient-on de', 'se acaba de, en una pregunta'],
  ['d’ici la fin', 'de aquí al final o para el final'],
]);

export function frenchGlossaryTerms() { return [...meanings.keys(), ...expressions.keys(), ...dictionaryReadings()]; }

export interface FrenchGloss {
  meaning: string;
  expression?: { text: string; meaning: string };
}

function expressionAt(draft: string, tokens: ReturnType<typeof sentenceWords>, start: number, length: number) {
  const last = tokens[start + length - 1];
  if (!last) return;
  const text = draft.slice(tokens[start]!.start, last.end);
  if (/[^\p{L}\p{M}'‘’\-\s]/u.test(text)) return;
  const meaning = expressions.get(tokens.slice(start, start + length).map(token => token.value).join(' '));
  if (meaning) return { text, meaning };
}

/** Read the accepted sentence in order. A phrase replaces its individual
 * words in the overview, but those words remain directly selectable. */
export function frenchGlossaryEntries(draft: string) {
  const tokens = sentenceWords(draft);
  const entries: { text: string; meaning: string | undefined; start: number }[] = [];
  for (let i = 0; i < tokens.length;) {
    const token = tokens[i]!;
    const three = expressionAt(draft, tokens, i, 3);
    const phrase = three ?? expressionAt(draft, tokens, i, 2);
    entries.push({ start: token.start, text: phrase?.text ?? token.text, meaning: phrase?.meaning ?? meanings.get(token.value) });
    i += three ? 3 : phrase ? 2 : 1;
  }
  return entries;
}

export function frenchGloss(draft: string, offset: number): FrenchGloss | undefined {
  const tokens = sentenceWords(draft);
  const selected = tokens.findIndex(token => token.start === offset);
  if (selected < 0) return;
  const meaning = meanings.get(tokens[selected]!.value);
  if (!meaning) return;
  // Look for the longest contiguous expression. A comma or a repeated word
  // elsewhere in the sentence must not change the selected meaning.
  for (let length = 3; length >= 2; length--) {
    for (let start = Math.max(0, selected - length + 1); start <= selected; start++) {
      const expression = expressionAt(draft, tokens, start, length);
      if (expression) return { meaning, expression };
    }
  }
  return { meaning };
}
