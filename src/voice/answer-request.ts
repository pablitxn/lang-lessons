import { spokenWords } from './tense-context';

// The player and broker infer intent from the learner's own words. Never
// accept a permission flag from the provider. Re-evaluate the current turn
// as its caption grows, including fragments in the middle of a word.
const withhold = [
  /\b(?:dicas?|pistas?|indicios?|hints?|clues?|indices?)\b/,
  /\bno (?:me |nos |quiero que me |quiero que )?(?:lo |la |las )?(?:dig\w*|des|den|decir\w*|muest\w*|revel\w*|traduz\w*|quiero)\b/,
  /\bsin (?:dar\w*|decir\w*|mostra\w*|revel\w*|traduc\w*|la respuesta)\b/,
  /\b(?:nao (?:me |nos |quero que |quero que me )?(?:diga\w*|de|mostr\w*|revele\w*|traduz\w*|fale\w*|conte\w*|quero)|sem (?:me )?(?:dar|dizer|mostrar|revelar|traduzir|a resposta))\b/,
  /\b(?:don t|do not|without|not the|ne|pas de|pas la|sans)\b/,
];
const request = /\b(?:decime|dime|dame|pasame|mostrame|muestrame|digame|decis|dices|das|dirias|darme|decirme|me digas|me des|me podes dar|me puedes dar|quiero saber|quiero|cual es|cual seria|cuales son|como es|como seria|repeti|repetis|repetime|repite|repiteme)\b/;
const target = /^(?:(?:el|la|los|las|una|un|sus|tres|dos) ){0,2}(?:respuestas?|solucion(?:es)?|traduccion(?:es)?|correcta|participio|infinitivo|pasado|presente|formas?|conjugacion|verbo|frase|oracion|tiempo verbal|significado)\b/;
const direct = [
  /\b(?:me (?:da|diz|diga|mostra|mostre|fala|fale)|qual (?:e|seria)|quais sao|pode (?:me )?(?:dar|dizer|mostrar)|quero saber|repita) (?:a |o |as |os )?(?:respostas?|solucao|traducao|participio|infinitivo|verbo|tempo verbal|presente|formas?|conjugacao)\b/,
  /\b(?:como (?:se (?:diz|escreve|traduz|pronuncia|conjuga)|eu (?:digo|escrevo|traduzo))|traduza (?:a|essa|esta) frase)\b/,
  /\b(?:como (?:se (?:dice|traduce|escribe|conjuga|pronuncia)|lo digo|lo traduzco)|que (?:verbo|tiempo verbal|palabra) es|que (?:pongo|tengo que poner))\b/,
  /\b(?:traduci|traduce|conjuga)(?:me|lo|la)?\b|\b(?:dame|decime|dime|repeti|repetime)l[oa]s?\b/,
  /^(?:y )?(?:el participio|el pasado|el presente|la respuesta|la traduccion)$/,
  /\b(?:give me|tell me|show me|what is|what s|what are|repeat) (?:the )?(?:correct )?(?:answers?|solution|translation|past|participle|infinitive|verb|form|tense)\b/,
  /\b(?:how do (?:you|i) say|translate (?:it|this|the))\b/,
  /\b(?:donne moi|dis moi|montre moi|quelle est|quel est|c est quoi|repete) (?:la |le |l |les )?(?:reponse|solution|traduction|participe|infinitif|verbe|temps)\b/,
  /\b(?:comment (?:dit on|on dit)|traduis)\b/,
];

export function requestsAnswer(text: string): boolean {
  const words = spokenWords(text)
    .replace(/\b(?:por favor|de nuevo|otra vez|nuevamente|directamente|no quiero (?:una )?pistas?|nao quero (?:uma )?dicas?)\b/g, '')
    .replace(/ +/g, ' ').trim();
  if (withhold.some(pattern => pattern.test(words))) return false;
  if (direct.some(pattern => pattern.test(words))) return true;
  return words.split(request).slice(1).some(object => target.test(object.trim()));
}
