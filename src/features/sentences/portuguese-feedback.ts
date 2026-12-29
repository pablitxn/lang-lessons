import type { SentenceEntry } from '../../contracts';
import type { PassageNote } from './passage-note';
import { sentenceWords } from './sentence-words';
import { compareWrittenTranslation, MAX_WRITTEN_TRANSLATION_LENGTH } from './written-comparison';

const plain = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '');
const contractions = new Map([
  ['em o', 'no'], ['em a', 'na'], ['em os', 'nos'], ['em as', 'nas'],
  ['de o', 'do'], ['de a', 'da'], ['de os', 'dos'], ['de as', 'das'],
  ['a o', 'ao'], ['a a', 'à'], ['a os', 'aos'], ['a as', 'às'],
  ['por o', 'pelo'], ['por a', 'pela'], ['por os', 'pelos'], ['por as', 'pelas'],
]);
const spanish = new Map([
  ['yo', 'eu'], ['ella', 'ela'], ['ellos', 'eles'], ['nosotros', 'nós'], ['usted', 'você'],
  ['hoy', 'hoje'], ['ayer', 'ontem'], ['mañana', 'amanhã'], ['siempre', 'sempre'], ['ahora', 'agora'],
  ['gracias', 'obrigado'], ['tengo', 'tenho'], ['soy', 'sou'], ['estoy', 'estou'], ['voy', 'vou'],
  ['ventana', 'janela'], ['hermana', 'irmã'], ['madre', 'mãe'], ['calle', 'rua'], ['colectivo', 'ônibus'],
  ['informe', 'relatório'], ['tren', 'trem'], ['libro', 'livro'], ['leche', 'leite'], ['trabajo', 'trabalho'],
  ['donde', 'onde'], ['cuando', 'quando'], ['tiempo', 'tempo'], ['lluvia', 'chuva'], ['muy', 'muito'],
]);
const conjugations = [
  'vou vais vai vamos vão', 'sou és é somos são', 'estou estás está estamos estão',
  'tenho tens tem temos têm', 'gosto gostas gosta gostamos gostam', 'faço fazes faz fazemos fazem',
  'falo falas fala falamos falam', 'moro moras mora moramos moram', 'pego pegas pega pegamos pegam',
  'quero queres quer queremos querem', 'trabalho trabalhas trabalha trabalhamos trabalham',
  'posso podes pode podemos podem', 'sei sabes sabe sabemos sabem', 'venho vens vem vimos vêm',
  'leio lês lê lemos leem', 'vejo vês vê vemos veem', 'bebo bebes bebe bebemos bebem',
].map(row => new Set(row.split(' ')));

function accentHint(word: string) {
  if (word === 'não') return 'La negación se escribe con una tilde nasal sobre la a. Va delante del verbo.';
  if (word === 'você' || word === 'vocês') return 'La última sílaba es tónica y la e es cerrada. Marcala con un circunflejo.';
  if (word === 'à' || word === 'às') return 'La preposición a se une al artículo femenino. Marcá esa unión con el acento grave.';
  if (word === 'nos' || word === 'nós') return 'Distinguí el pronombre sujeto nós de nos, que puede ser un pronombre átono o la unión de em y os.';
  if (word === 'têm' || word === 'vêm') return 'El circunflejo distingue la forma plural de la singular en presente.';
  if (word.includes('ç')) return 'Delante de a, o y u, la cedilla permite que la c suene como una s. Revisá también las marcas sobre las vocales.';
  if (/[ãõ]/u.test(word)) return 'La tilde nasal marca una vocal nasal. Revisá cuál de las vocales lleva esa marca.';
  return 'Revisá la sílaba tónica y la escritura de las vocales. En portugués, una tilde puede cambiar el significado.';
}

type Tokens = ReturnType<typeof sentenceWords>;
function suggestion(tokens: Tokens, i: number, ref: Tokens, j: number) {
  const word = tokens[i]!.value;
  const target = ref[j]!.value;
  const pair = word + ' ' + tokens[i + 1]?.value;
  const before = ref[j - 1]?.value;
  const next = ref[j + 1]?.value;
  if (contractions.get(pair) === target) return { count: 2, hint: 'En esta frase la preposición y el artículo se escriben juntos. Fijate en el género y el número del sustantivo.' };
  if (word === 'a' && /^(?:vou|vai|vais|vamos|vão)$/u.test(before ?? '') && tokens[i + 1]?.value === target && /[aei]r$/u.test(target)) {
    return { count: 2, hint: 'Para expresar un plan, uní ir en presente directamente con el infinitivo. La a del español sobra acá.' };
  }
  if (word === 'no' && target === 'não') return { hint: 'En portugués, «no» significa «en el». Para negar una acción, usá la palabra con la vocal nasal antes del verbo.' };
  if (plain(word) === plain(target)) return { hint: accentHint(target) };
  if (spanish.get(word) === target) return { hint: 'Se te mezcló una palabra en español. Probá con su equivalente en portugués en esta frase.' };
  if (word === 'y' && target === 'e') return { hint: 'Para sumar dos ideas se usa la conjunción e, sin acento.' };
  if (conjugations.some(forms => forms.has(word) && forms.has(target))) {
    return { hint: before === 'você' || before === 'gente'
      ? 'Você y a gente usan la tercera persona del singular, igual que ele y ela.'
      : 'Revisá la persona y el número del sujeto. La terminación del presente tiene que concordar con él.' };
  }
  if (word === 'ver' && target === 'vir' && ref.some(t => t.value === 'quando')) return { hint: 'Después de quando, para un encuentro futuro, usá el futuro del subjuntivo de ver. Partí de viram y quitá -am.' };
  if (word === 'vir' && target === 'vier') return { hint: 'Para hablar de venir en una condición futura, partí de vieram y quitá -am.' };
  if (word.endsWith('r') && target === word.slice(0, -1) + 'ndo' && /^est/u.test(before ?? '')) {
    return { hint: 'En Brasil, para una acción en curso, después de estar se usa el gerundio. Cambiá la r final del infinitivo por -ndo.' };
  }
  if (word === 'a' && tokens[i + 1]?.value?.endsWith('r') && target === tokens[i + 1]!.value.slice(0, -1) + 'ndo' && /^est/u.test(before ?? '')) {
    return { count: 2, hint: 'La construcción con a e infinitivo se usa en Portugal. Para practicar la variante de Brasil, probá con el gerundio.' };
  }
  if (next && tokens[i + 1]?.value === next && (
    /^(?:o|a|os|as)$/u.test(word) && /^(?:o|a|os|as)$/u.test(target)
    || /^(?:um|uma|uns|umas)$/u.test(word) && /^(?:um|uma|uns|umas)$/u.test(target)
  )) {
    return { hint: 'Revisá el artículo delante del sustantivo. El género y el número en portugués pueden diferir del español.' };
  }
  if (target === 'de' && /^(?:gost|acab)/u.test(before ?? '') && word === next) {
    return { span: 2, hint: before?.startsWith('gost') ? 'Gostar introduce con de aquello que te gusta.' : 'Para hablar de lo que acaba de pasar, poné de entre acabar y el infinitivo.' };
  }
}

/** Only offer edits if together they recover a whole authored alternative.
 * A novel translation is not an error. A known prefix can receive a nudge
 * without settling its verdict or disclosing the missing part. */
export function portugueseFeedback(sentence: SentenceEntry, draft: string): { notes: PassageNote[]; resolved: boolean } {
  const tokens = sentenceWords(draft);
  const none = { notes: [], resolved: false };
  if (!tokens.length || draft.length > MAX_WRITTEN_TRANSLATION_LENGTH || sentence.language !== 'pt') return none;
  const references = sentence.alternatives.map(({ text }) => sentenceWords(text));
  let best: PassageNote[] | undefined;
  for (const ref of references) {
    const notes: PassageNote[] = [];
    let i = 0, j = 0, end = 0, edited = '';
    while (i < tokens.length && j < ref.length) {
      const current = tokens[i]!;
      if (current.value === ref[j]!.value) { i++; j++; continue; }
      const edit = suggestion(tokens, i, ref, j);
      if (!edit || notes.length === 4) break;
      const through = tokens[i + (edit.count ?? 1) - 1]!.end;
      const text = draft.slice(current.start, through);
      if (/[^\p{L}\p{M}\s-]/u.test(text)) break;
      const correction = ref.slice(j, j + (edit.span ?? 1)).map(token => token.text).join(' ');
      notes.push({ start: current.start, text, correction, hint: edit.hint });
      edited += draft.slice(end, current.start) + correction;
      end = through;
      i += edit.count ?? 1;
      j += edit.span ?? 1;
    }
    if (i !== tokens.length || j !== ref.length || !notes.length || (best && notes.length >= best.length)) continue;
    if (compareWrittenTranslation(edited + draft.slice(end), sentence.alternatives, 'pt', 'verdict').status === 'matched') best = notes;
  }
  if (best) return { notes: best, resolved: true };
  const last = tokens.at(-1)!;
  if (references.some(ref => tokens.length < ref.length && tokens.every((token, i) => token.value === ref[i]?.value))) {
    const hint = /^(?:vou|vai|vamos|vão)$/u.test(last.value)
      ? 'Para expresar un plan, pensá qué infinitivo puede seguir al verbo de movimiento.'
      : 'Es un comienzo posible. Volvé a leer el mensaje en español. ¿Qué información te falta expresar?';
    return { notes: [{ start: last.start, text: last.text, starter: true, hint }], resolved: false };
  }
  return none;
}
