import { PORTUGUESE_TENSES, type PortugueseTense } from '../contracts';

interface Guide {
  label: string;
  formula: readonly string[];
  guidance: string;
  practice: string;
  aliases: string[];
}

// Verb help intentionally omits concrete examples and auxiliaries that may be the current answer.
export const portugueseTenses: Record<PortugueseTense, Guide> = {
  'pt-presente': {
    label: 'Presente do indicativo', formula: ['sujeto', 'verbo conjugado'], aliases: ['presente', 'indicativo'],
    guidance: 'Para estados, hábitos y hechos actuales. Eu leio todos os dias significa que leo todos los días. Você y a gente usan la tercera persona del singular.',
    practice: 'Usá el presente de primera persona singular sin el pronombre. Revisá los cambios de raíz.',
  },
  'pt-progressivo': {
    label: 'Presente progressivo', formula: ['estar en presente', 'gerundio'], aliases: ['presente continuo', 'gerúndio', 'gerundio', 'estar + gerúndio'],
    guidance: 'Estar en presente y gerundio en -ando, -endo o -indo. Estou lendo destaca una acción en curso. El auxiliar cambia con el sujeto.',
    practice: 'Un auxiliar en presente y el gerundio muestran una actividad en curso.',
  },
  'pt-perfeito': {
    label: 'Pretérito perfeito', formula: ['verbo en pretérito perfecto simple'], aliases: ['pretérito perfecto simple', 'pasado', 'indefinido'],
    guidance: 'Hecho terminado. Ontem li um livro presenta la lectura como completa. Tenho lido suele indicar una actividad repetida o prolongada hasta ahora.',
    practice: 'Expresá un hecho terminado con una forma simple de pasado. Revisá las raíces irregulares.',
  },
  'pt-imperfeito': {
    label: 'Pretérito imperfeito', formula: ['raíz', '-ava o -ia y marca de persona'], aliases: ['imperfecto', 'pasado habitual'],
    guidance: 'Usá -ava para los verbos en -ar e -ia para la mayoría de los demás. Eu lia antes de dormir describe un hábito pasado. Era y tinha son irregulares.',
    practice: 'Para hábitos o situaciones de fondo en el pasado, elegí la terminación según la conjugación.',
  },
  'pt-recente': {
    label: 'Passado recente', formula: ['acabar en pretérito perfeito', 'de', 'infinitivo'], aliases: ['pasado reciente', 'acabar de'],
    guidance: 'Acabei de chegar expresa una llegada de hace instantes. El verbo que nombra la acción queda en infinitivo y de es indispensable.',
    practice: 'Una forma conjugada, la preposición de y un infinitivo sitúan un hecho justo antes de ahora.',
  },
  'pt-mais-que-perfeito': {
    label: 'Mais-que-perfeito composto', formula: ['ter o haver en imperfecto', 'participio'], aliases: ['pluscuamperfecto', 'pretérito mais-que-perfeito composto'],
    guidance: 'Algo que ya había pasado en otro momento pasado. Ela já tinha saído. También es posible havia saído. El participio queda invariable.',
    practice: 'Usá el auxiliar en imperfecto y un participio invariable para indicar anterioridad en el pasado.',
  },
  'pt-futuro-proximo': {
    label: 'Futuro com ir', formula: ['ir en presente', 'infinitivo'], aliases: ['futuro próximo', 'futuro imediato', 'ir a', 'ir + infinitivo'],
    guidance: 'Un plan o una previsión. Voy a viajar mañana se expresa como vou viajar amanhã. No agregues a entre el auxiliar y el infinitivo.',
    practice: 'Usá el auxiliar de movimiento en presente seguido directamente de un infinitivo.',
  },
  'pt-futuro': {
    label: 'Futuro do presente', formula: ['radical de futuro', 'terminación de persona'], aliases: ['futuro simple', 'futuro simples'],
    guidance: 'Predicciones, promesas y anuncios. Al infinitivo se añaden -ei, -ás, -á, -emos, -eis o -ão. Hacen excepción farei, direi y trarei.',
    practice: 'Uní la raíz de futuro con la terminación de la persona. Hay verbos que acortan el infinitivo.',
  },
  'pt-futuro-composto': {
    label: 'Futuro do presente composto', formula: ['ter o haver en futuro', 'participio'], aliases: ['futuro anterior', 'futuro perfecto', 'futuro composto'],
    guidance: 'Para entonces ya habrá terminado. Até sexta, terei acabado. El auxiliar marca el futuro y el participio designa la acción completa.',
    practice: 'Combiná un auxiliar en futuro y un participio para situar una acción antes de un punto futuro.',
  },
  'pt-condicional': {
    label: 'Futuro do pretérito', formula: ['radical de futuro', '-ia y marca de persona'], aliases: ['condicional', 'hipótesis', 'cortesía'],
    guidance: 'Hipótesis, cortesía o futuro desde el pasado. Eu viajaria se pudesse. La consecuencia va en -ia y la condición usa el imperfecto del subjuntivo.',
    practice: 'Usá el radical de futuro con las terminaciones en -ia para expresar una posibilidad o un pedido cortés.',
  },
  'pt-subjuntivo-presente': {
    label: 'Presente do subjuntivo', formula: ['expresión de deseo, duda o finalidad', 'verbo en subjuntivo'], aliases: ['presente de subjuntivo', 'deseos'],
    guidance: 'Espero que você venha. Para muchos verbos, partí del presente de eu sin -o, usá -e con los verbos en -ar y -a con los de -er e -ir. Hay formas irregulares.',
    practice: 'Después de un deseo, una duda o una finalidad, ajustá la vocal de la raíz y la terminación al nuevo sujeto.',
  },
  'pt-subjuntivo-imperfeito': {
    label: 'Imperfeito do subjuntivo', formula: ['raíz del pasado plural', '-sse y marca de persona'], aliases: ['imperfecto de subjuntivo', 'condición hipotética'],
    guidance: 'Se eu tivesse tempo, viajaria. Para formar la condición, de tiveram quitá -ram y agregá -sse. También se usa para deseos situados en el pasado.',
    practice: 'Una condición imaginada o un deseo pasado pueden pedir la terminación en -sse.',
  },
  'pt-subjuntivo-futuro': {
    label: 'Futuro do subjuntivo', formula: ['quando, se o assim que', 'raíz del pasado plural sin -am', 'marca de persona'], aliases: ['futuro de subjuntivo', 'condición futura'],
    guidance: 'Para una condición o un momento futuro. Quando eu tiver tempo. Partí de tiveram sin -am. Distinguí quando eu vir, cuando vea, de quando eu vier, cuando venga.',
    practice: 'Para una condición futura posible, partí de la tercera persona plural del pasado sin -am. Las formas regulares coinciden con el infinitivo personal.',
  },
};

export const PORTUGUESE_TENSE_GUIDE = PORTUGUESE_TENSES.map(tense => ({
  tense, label: portugueseTenses[tense].label, guidance: portugueseTenses[tense].guidance,
}));
