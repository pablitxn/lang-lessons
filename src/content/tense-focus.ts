import { portugueseHints } from './translation-hints-pt';

/** Identify the intended action without revealing its target-language form. */
const actions = new Map([
  ['sentence-expand-past-perfect-continuous-why-tired', 'mover los muebles'],
  ['fr-sentence-conditionnel-present-exp-g2-v1', 'comer la fruta'],
  ['fr-sentence-passe-recent-exp-g2-v2', 'leer el mensaje'],
  ['fr-sentence-passe-recent-exp-g2-v3', 'rechazar la solicitud'],
]);

export function tenseFocus(sentenceId: string) {
  return actions.get(sentenceId) ?? portugueseHints.get(sentenceId)?.focus;
}
