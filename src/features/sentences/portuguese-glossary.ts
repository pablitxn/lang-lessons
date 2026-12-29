import words from '../../../content/pt/sentence-glossary.json' with { type: 'json' };
import dictionary from '../../../content/pt/sentence-dictionary.json' with { type: 'json' };
import { createGlossary, type WordEntry } from './course-glossary';
import { sentenceWords } from './sentence-words';

const meanings = new Map(Object.entries(words));
const expressions = new Map([
  ['hoje de manhã', 'esta mañana'], ['hoje à tarde', 'esta tarde'], ['hoje à noite', 'esta noche'],
  ['ontem à noite', 'anoche'], ['toda manhã', 'cada mañana'], ['todas as manhãs', 'todas las mañanas'],
  ['fim de semana', 'fin de semana'], ['final de semana', 'fin de semana'], ['semana que vem', 'semana que viene'],
  ['café da manhã', 'desayuno'], ['em cima da', 'encima de la'], ['à mão', 'a mano'], ['sem falta', 'sin falta'],
  ['o senhor', 'usted, al dirigirse con respeto a un hombre'], ['a senhora', 'usted, al dirigirse con respeto a una mujer'],
  ['com a gente', 'con nosotros, con nosotras'], ['no seu lugar', 'en tu lugar'], ['dar início', 'poner en marcha, dar inicio'],
  ['com mais frequência', 'más a menudo'], ['todos os sábados', 'todos los sábados'], ['às segundas-feiras', 'los lunes'],
  ['peça de reposição', 'pieza de repuesto'], ['companhia aérea', 'aerolínea'], ['em prática', 'en práctica'],
  ['até lá', 'para entonces'], ['até então', 'hasta entonces'], ['até amanhã', 'para mañana o hasta mañana'],
  ['ficar em casa', 'quedarse en casa'], ['pegar o trem', 'tomar el tren'], ['com fome', 'con hambre'],
  ['estão chorando', 'están llorando'], ['estávamos vendo', 'estábamos viendo'], ['estavam fazendo', 'estaban haciendo'],
  ['estávamos esperando', 'estábamos esperando'], ['ido embora', 'ido, al expresar que alguien ya se fue'],
  ['a gente', 'nosotros. Se combina con un verbo en tercera persona singular.'],
  ['em casa', 'en casa'], ['perto da', 'cerca de la'], ['perto do', 'cerca del'],
  ['a pé', 'a pie. Se escribe sin acento grave.'], ['de carro', 'en auto'], ['de trem', 'en tren'],
  ['lição de casa', 'tarea escolar'], ['dever de casa', 'tarea escolar'], ['por que', 'por qué, para preguntar el motivo'],
  ['assim que', 'en cuanto'], ['mesmo que', 'aunque, incluso si'], ['ainda que', 'aunque'],
  ['apesar de', 'a pesar de'], ['antes que', 'antes de que'], ['antes de', 'antes de'],
  ['depois que', 'después de que'], ['desde que', 'desde que'], ['até que', 'hasta que'],
  ['todos os dias', 'todos los días'], ['todo dia', 'todos los días'], ['à noite', 'por la noche'],
  ['de noite', 'de noche'], ['a que horas', 'a qué hora'], ['em breve', 'pronto'],
  ['ainda não', 'todavía no'], ['já tinha', 'ya había, delante de un participio'],
  ['já tinham', 'ya habían, delante de un participio'], ['já tinha feito', 'ya había hecho'],
  ['tinha saído', 'había salido'], ['já terei', 'ya habré, delante de un participio'],
  ['acabei de', 'acabo de'], ['acabou de', 'acaba de o acabás de'], ['acabaram de', 'acaban de'],
  ['acabamos de', 'acabamos de'], ['acabaste de', 'acabás de'], ['vou viajar', 'voy a viajar'],
  ['vou ligar', 'voy a llamar'], ['vai vir', 'va a venir o vas a venir'], ['vou ficar', 'me voy a quedar'],
  ['estou lendo', 'estoy leyendo'], ['tô lendo', 'estoy leyendo, en el habla informal'],
  ['estou vendo', 'estoy viendo'], ['está ouvindo', 'está escuchando o estás escuchando'],
  ['vai fazer', 'va a hacer o vas a hacer'], ['gostaria de', 'me gustaría, para pedir con cortesía'],
  ['gosta de', 'te gusta o le gusta'], ['gosto de', 'me gusta'], ['perto da janela', 'cerca de la ventana'],
  ['ao lado da', 'al lado de la'], ['em vigor', 'en vigencia'], ['sem custo', 'sin costo'],
  ['para que', 'para que, indica finalidad'],
  ['quem é que', 'quién, al enfatizar una pregunta'], ['será que', '¿será que…? Introduce una pregunta.'],
  ['o que', 'qué o lo que'], ['é preciso', 'hace falta, es necesario'], ['foi embora', 'se fue'],
  ['se eu fosse', 'si yo fuera'], ['quando o vir', 'cuando lo veas. Vir aquí es una forma de ver.'],
  ['quando vir ele', 'cuando lo veas, en el habla informal'], ['o vir', 'lo veas, forma futura del subjuntivo de ver'],
  ['foi aprovado', 'fue aprobado'], ['assistência técnica', 'servicio técnico'],
  ['quando você for', 'cuando vayas'], ['quando você chegar', 'cuando llegues'],
  ['quando eu tiver', 'cuando tenga'], ['quando tiver', 'cuando tenga o tengas'], ['se chover', 'si llueve'],
  ['assim que souber', 'en cuanto sepa'], ['por favor', 'por favor'], ['rio de janeiro', 'Río de Janeiro'],
]);

const entries: WordEntry[] = Object.entries(dictionary).map(([lemma, entry]) => ({ lemma, ...entry }));
const byForm = new Map<string, WordEntry>();
for (const entry of entries) {
  for (const form of [entry.lemma, ...(entry.forms ?? []), ...(entry.plural ? [entry.plural] : [])]) {
    byForm.set(form.toLowerCase(), entry);
  }
}

// These homographs change part of speech. Index the distinct readings for playback too.
const contextualEntries: Record<string, WordEntry> = {
  passive: { lemma: 'ser', kind: 'verbo', senses: [{
    definition: 'Na voz passiva, liga o sujeito que recebe a ação a um particípio que concorda com ele.',
    example: 'Quando a escola for inaugurada, vamos visitar as salas.', spanish: 'Cuando se inaugure la escuela, vamos a visitar las aulas.',
  }] },
  compound: { lemma: 'ter', kind: 'verbo', senses: [{
    definition: 'Forma um tempo composto com o particípio do verbo principal. O particípio não varia.',
    example: 'Quando cheguei, as meninas já tinham saído.', spanish: 'Cuando llegué, las chicas ya habían salido.',
  }] },
  obligation: { lemma: 'dever', kind: 'verbo', senses: [{
    definition: 'Ter a obrigação ou a necessidade de fazer algo.', example: 'Devemos revisar o contrato.', spanish: 'Debemos revisar el contrato.',
  }] },
  guarantee: { lemma: 'garantir', kind: 'verbo', senses: [{
    definition: 'Assegurar que algo aconteça ou esteja disponível.', example: 'O ingresso garantia a entrada.', spanish: 'El boleto garantizaba la entrada.',
  }] },
  us: { lemma: 'nos', kind: 'pronome', senses: [{
    definition: 'Indica que a ação afeta quem fala e outras pessoas.', example: 'O guia nos mostrou a cidade.', spanish: 'El guía nos mostró la ciudad.',
  }] },
  them: { lemma: 'as', kind: 'pronome', senses: [{
    definition: 'Retoma um objeto direto feminino plural.', example: 'Peguei as cartas e as li.', spanish: 'Tomé las cartas y las leí.',
  }] },
  reflexive: { lemma: 'se', kind: 'pronome', senses: [{
    definition: 'Acompanha certos verbos ou retoma o próprio sujeito.', example: 'Ela se esqueceu do horário.', spanish: 'Se olvidó del horario.',
  }] },
  leaving: { lemma: 'embora', kind: 'advérbio', senses: [{
    definition: 'Com o verbo ir, indica que alguém deixa um lugar.', example: 'Vou embora agora.', spanish: 'Me voy ahora.',
  }] },
  dining: { lemma: 'jantar', kind: 'verbo', senses: [{
    definition: 'Fazer a refeição da noite.', example: 'Nós já tínhamos jantado.', spanish: 'Ya habíamos cenado.',
  }] },
  technical: { lemma: 'técnico', kind: 'adjetivo', senses: [{
    definition: 'Relativo aos conhecimentos e métodos de uma atividade especializada.',
    example: 'A loja oferece assistência técnica.', spanish: 'La tienda ofrece servicio técnico.',
  }] },
  preposition: { lemma: 'a', kind: 'preposição', senses: [{
    definition: 'Indica, entre outros usos, o modo de fazer algo ou a hora de um acontecimento.',
    example: 'Vou a pé.', spanish: 'Voy a pie.',
  }] },
  object: { lemma: 'o', kind: 'pronome', senses: [{
    definition: 'Substitui o objeto direto masculino singular.', example: 'Quando o vir, vou avisar.', spanish: 'Cuando lo vea, voy a avisar.',
  }] },
};

const compoundAuxiliaries = new Map([
  ['tinha', 'había, habías'], ['tinhas', 'habías'], ['tínhamos', 'habíamos'], ['tinham', 'habían'],
  ['terei', 'habré'], ['terá', 'habrá, habrás'], ['teremos', 'habremos'], ['terão', 'habrán'],
]);

// Only disambiguate known constructions at the selected occurrence.
function sense(tokens: ReturnType<typeof sentenceWords>, index: number) {
  const word = tokens[index]?.value;
  const previous = tokens[index - 1]?.value;
  const next = tokens[index + 1]?.value;
  const auxiliary = word && compoundAuxiliaries.get(word);
  if (auxiliary) {
    const participle = next === 'me' || next === 'nos' ? tokens[index + 2]?.value : next;
    if (participle && (participle === 'jantado' || (byForm.get(participle)?.kind === 'verbo'
      && /(?:ado|ido|ído|feito|aberto|visto|proposto)$/u.test(participle)))) {
      return ['compound', auxiliary] as const;
    }
  }
  if (word === 'deveremos' || word === 'devíamos') return ['obligation', word === 'deveremos' ? 'deberemos' : 'debíamos'] as const;
  if (word === 'garantia' && previous === 'não' && next === 'a') return ['guarantee', 'garantizaba'] as const;
  if (word === 'nos' && next && ['permitiu', 'enviado', 'tinha', 'havia'].includes(next)) return ['us', 'nos, a nosotros'] as const;
  if (word === 'as' && (next === 'coloquei' || next === 'pus')) return ['them', 'las, en referencia a un objeto femenino plural'] as const;
  if (word === 'se' && next && ['esqueceu', 'esquecerá', 'concentrar', 'apagou'].includes(next)) return ['reflexive', 'se, pronombre'] as const;
  if (word === 'embora' && (previous === 'foi' || previous === 'ido')) return ['leaving', 'indica que alguien se fue'] as const;
  if (word === 'a' && ((next && ['pé', 'cada', 'tempo', 'este', 'esse', 'usar'].includes(next)) || (next === 'que' && tokens[index + 2]?.value === 'horas'))) {
    return ['preposition', 'a, preposición'] as const;
  }
  if (word === 'o' && next === 'vir') return ['object', 'lo, pronombre de objeto directo'] as const;
  if (word === 'vir' && (previous === 'o' || (previous === 'quando' && next === 'ele'))) return ['ver', 'veas, al hablar de un encuentro futuro'] as const;
  if (word === 'vir' && previous && ['vai', 'puder'].includes(previous)) return ['vir', 'venir'] as const;
  if (word === 'fosse' && next === 'você') return ['ser', 'fuera, en una situación imaginada'] as const;
  if (word === 'for' && next === 'inaugurada') return ['passive', 'sea, auxiliar de la voz pasiva'] as const;
  if (word === 'foi' && next === 'aprovado') return ['passive', 'fue, auxiliar de la voz pasiva'] as const;
  if (word === 'foi' && (next === 'que' || next === 'ela')) return ['ser', 'fue, para dar énfasis'] as const;
  if (word === 'foi' && next === 'embora') return ['ir', 'se fue'] as const;
  if (word === 'trabalho' && next === 'aqui') return ['trabalhar', 'trabajo, primera persona de trabalhar'] as const;
  if (word === 'preciso' && previous !== 'é' && previous !== 'era') return ['precisar', 'necesito'] as const;
  if (word === 'jantado') return ['dining', 'cenado'] as const;
  if (word === 'jantar' && (previous === 'vão' || previous === 'de')) return ['dining', 'cenar'] as const;
  if (word === 'jantar' && (previous === 'o' || previous === 'do')) return ['jantar', 'cena'] as const;
  if (word === 'técnica' && previous === 'assistência') return ['technical', 'técnica, como adjetivo'] as const;
}

export const { overview: portugueseGlossaryEntries, gloss: portugueseGloss } = createGlossary(meanings, expressions,
  (tokens, index) => sense(tokens, index)?.[1] ?? meanings.get(tokens[index]!.value));

export function portugueseEntry(word: string, draft = word, offset = 0) {
  const tokens = sentenceWords(draft);
  const value = word.normalize('NFC').toLowerCase().replace(/['‘]/gu, '’');
  const index = tokens.findIndex(token => token.start === offset && token.value === value);
  const contextual = sense(tokens, index);
  if (!contextual) return byForm.get(value);
  return contextualEntries[contextual[0]] ?? byForm.get(contextual[0]);
}

export function portugueseGlossaryTerms() {
  const allEntries = [...entries, ...Object.values(contextualEntries)];
  return [...meanings.keys(), ...expressions.keys(), ...allEntries.flatMap(entry =>
    [entry.lemma, ...entry.senses.flatMap(item => [item.definition, item.example])])];
}
