import type { SceneProgress } from '../progress/written-snapshot';
import type { Turn } from '../../content/situation-scenes';
import type { Outcome } from './dialogue';

const numbers = new Map([
  ['dois', '2'], ['duas', '2'], ['tres', '3'], ['quatro', '4'], ['cinco', '5'], ['seis', '6'],
  ['quatorze', '14'], ['catorze', '14'], ['quinze', '15'], ['dezesseis', '16'], ['dezessete', '17'], ['dezoito', '18'],
  ['quarenta e dois', '42'], ['quarenta e cinco', '45'], ['quarenta e oito', '48'], ['cinquenta', '50'], ['trinta', '30'],
]);

export function portugueseReply(input: string) {
  return input.toLocaleLowerCase('pt-BR').normalize('NFD').replace(/\p{M}/gu, '')
    .replace(/(\d)\s*h(?:\b|\s*(?=\d))/g, '$1 ')
    .replace(/[^a-z0-9]+/g, ' ').trim()
    .replace(/\b(quarenta e (?:dois|cinco|oito)|dois|duas|tres|quatro|cinco|seis|quatorze|catorze|quinze|dezesseis|dezessete|dezoito|cinquenta|trinta)\b/g, key => numbers.get(key)!)
    .replace(/\b(\d+) (?:h|horas?)\b */g, '$1 ')
    .replace(/\b(\d+) e meia\b/g, '$1 30')
    .replace(/\b(\d+) e (15|30|45|50)\b/g, '$1 $2').trim();
}

export function portugueseWritingNote(reply: string) {
  const words = portugueseReply(reply);
  if (/\bque hora (?:ele |o trem )?chega\b/.test(words)) return 'Para perguntar o horário, uma forma comum é “Que horas o trem chega?”.';
  if (/\b2 croissant\b/.test(words)) return 'Ao escrever o pedido no plural, use “dois croissants”, com s no final.';
  if (/\b(?:eu )?gostaria (?:um|uma|2|trocar|remarcar|mudar|reservar)\b/.test(words)) return 'Depois de “gostaria”, use “de”. Por exemplo, “Gostaria de remarcar meu horário”.';
  if (/\bem o (?:cartao|credito|debito|corredor)\b/.test(words)) return 'Junte “em” e “o”. Por exemplo, “no cartão” ou “no corredor”.';
  if (/\b(?:vou|vamos) a (?:levar|pegar|pagar|tomar|sentar|escolher)\b/.test(words)) return 'Para falar de um plano, junte os verbos sem “a”. Por exemplo, “Vou pagar em dinheiro”.';
  if (/\b(?:as|a) (?:5|6|17|18) 30\b/.test(words) && !/às\s/iu.test(reply)) return 'Ao marcar um horário, escreva “às cinco e meia”, com acento grave.';
  if (/\ba gente vamos\b/.test(words)) return 'Use “a gente vai” ou “nós vamos”. Com “a gente”, o verbo fica no singular.';
}

/** Resolve one decision at a time. Unknown wording never counts as a graded error. */
export function portugueseOutcome({ id, followUp, answers }: SceneProgress, turn: Turn, input: string): Outcome {
  const all = portugueseReply(input);
  const retry: Outcome = { kind: 'retry', prompt: turn.prompt };
  const step = answers.length;
  if (/\b(repita|repetir|repete|pode falar de novo|nao (entendi|ouvi)|mais devagar|como assim)\b/.test(all)) return { kind: 'repeat' };
  const words = all.split(/\b(?:mas|na verdade|pensando bem|quer dizer|melhor dizendo)\b/).at(-1)?.trim() || all;
  if (id === 'telephone' && step === 0 && /\bnao vou poder (ir|comparecer|na terca|terca)\b/.test(words)) {
    return { kind: 'advance', answer: 'reschedule' };
  }
  if (id === 'cafe' && step === 0 && /\bnao (posso|podemos|consigo|vamos|da)\b/.test(words)) return retry;
  if (/\b(nem .+ nem|nao quero|nao prefiro|desisti|deixa pra la|nao obrigado|nao obrigada|nao aceito|nao preciso|nao gosto|nao vou|cancele|esquece)\b/.test(words)) return retry;
  if (id === 'gare' && followUp === 'deadline' && /\b(?:18|6(?: da tarde)?)\b/.test(words) && !/\b(depois|apos|nao|15|30|45)\b/.test(words)) {
    return { kind: 'advance', answer: 'arrival' };
  }
  if (id === 'boulangerie' && step === 0) {
    if (/\b(sem pao|sem croissants?|nao|(?:[2-9]|\d{2,}) (?:paes|paezinhos)|(?:[3-9]|\d{2,}) croissants?)\b/.test(words)) return retry;
    if (followUp === 'bread' && /^(sim|claro|pode ser|isso|tambem)( por favor| obrigad[oa])?$/.test(words)) return { kind: 'advance', answer: 'order' };
    if (followUp === 'quantity' && /^(?:eu quero |quero |vou levar |sao )?2(?: por favor| obrigad[oa]| mesmo)?$/.test(words)) return { kind: 'advance', answer: 'order' };
  }
  if (id === 'telephone' && step === 2 && /\b(?:da manha|de manha|de madrugada|amanha|quinta|sabado|domingo)\b/.test(words)) return retry;
  const selecting = step === 2 || step === 1 && (id === 'cafe' || id === 'boulangerie' || id === 'gare');
  if (selecting) {
    if (/\bou\b/.test(words)) return retry;
    const positive = words.replace(/\bnao (tenho preferencia|importa)\b/g, '');
    if (/\b(nao|nunca|cancelar|nenhum\w*|sem (chocolate|cartao|dinheiro)|mais tarde hoje)\b/.test(positive)) return retry;
    if (followUp === 'direct' && /^(sim|claro|pode ser|isso|prefiro)( por favor| obrigad[oa])?$/.test(words)) {
      return { kind: 'advance', answer: 'direct' };
    }
  }
  const previous = followUp === 'quantity' ? 'pao ' : followUp === 'bread' ? '2 croissants ' : '';
  const reply = previous + words;
  const matches = turn.choices.filter(({ match }) => typeof match === 'function' ? match(reply) : match.test(reply));
  if (matches.length === 1) return { kind: 'advance', answer: matches[0]!.id };
  const question = turn.clarify?.(reply);
  return question && question !== followUp ? { kind: 'clarify', question } : retry;
}
