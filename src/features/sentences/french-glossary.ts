import words from '../../../content/fr/sentence-glossary.json' with { type: 'json' };
import { createGlossary } from './course-glossary';
export type { WordGloss as FrenchGloss } from './course-glossary';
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

export const { overview: frenchGlossaryEntries, gloss: frenchGloss } = createGlossary(meanings, expressions);
