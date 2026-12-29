import { PORTUGUESE_TENSES, type PortugueseTense } from '../src/contracts';
import { portugueseTenses } from '../src/content/portuguese-tenses';
import { spokenWords } from '../src/voice/tense-context';

// Keep this narrower than the search index. A word like "courtesy" may find
// the conditional in Resources, but it does not identify a tense in speech.
const aliases: Partial<Record<PortugueseTense, string[]>> = {
  'pt-presente': ['presente de indicativo', 'presente del indicativo', 'presente simple', 'presente'],
  'pt-progressivo': ['presente progresivo', 'presente continuo'],
  'pt-perfeito': ['pretérito perfecto simple', 'pretérito indefinido', 'pretérito perfeito simples'],
  'pt-imperfeito': ['pretérito imperfecto', 'imperfecto de indicativo', 'imperfeito do indicativo', 'imperfecto'],
  'pt-recente': ['pasado reciente'],
  'pt-mais-que-perfeito': ['pluscuamperfecto', 'pretérito pluscuamperfecto', 'pretérito mais-que-perfeito composto'],
  'pt-futuro-proximo': ['futuro próximo', 'futuro con ir', 'futuro imediato'],
  'pt-futuro': ['futuro simple', 'futuro simples', 'futuro do presente simples'],
  'pt-futuro-composto': ['futuro compuesto', 'futuro composto', 'futuro perfecto', 'futuro anterior'],
  'pt-condicional': ['condicional', 'condicional simple', 'futuro do pretérito simples'],
  'pt-subjuntivo-presente': ['presente de subjuntivo', 'presente del subjuntivo'],
  'pt-subjuntivo-imperfeito': ['imperfecto de subjuntivo', 'pretérito imperfecto de subjuntivo', 'pretérito imperfeito do subjuntivo'],
  'pt-subjuntivo-futuro': ['futuro de subjuntivo', 'futuro del subjuntivo'],
};
const labels = PORTUGUESE_TENSES.flatMap(tense => [portugueseTenses[tense].label, ...(aliases[tense] ?? [])]
  .map(label => ({ tense, label: spokenWords(label) }))).sort((a, b) => b.label.length - a.label.length);

/** Only identify a clear label at the start of the explanation. Ambiguous
 * comparisons and corrections are left to the assessor. Never grant credit. */
export function portugueseTenseClaim(text: string) {
  const phrase = spokenWords(text).replace(/^(?:(?:yo|eu) )?(?:(?:use|usei|elegi|escolhi|utilice|utilizei|estou usando|es|e|esta en|esta no|o tempo verbal e|el tiempo verbal es) )?(?:(?:el|o|en|no) )?/, '');
  const match = labels.find(({ label }) => phrase === label || phrase.startsWith(label + ' '));
  if (!match) return;
  const rest = phrase.slice(match.label.length).trim();
  if (rest && (/^(?:de|do|del|con|com|simple|compost\w*|compuest\w*)\b/.test(rest)
    || /\b(?:presente|pasado|passado|preterito|futuro|subjuntivo|imperfecto|imperfeito|condicional|perdon|desculpa|corrijo|digo|mejor|melhor|pero|mas|sino)\b/.test(rest))) return;
  return { tense: match.tense, rest };
}
