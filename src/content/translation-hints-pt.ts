import hints from '../../content/pt/sentence-hints.json' with { type: 'json' };

export const portugueseHints = new Map<string, { hint: string; focus?: string }>(Object.entries(hints));
export const portugueseGuidance = {
  accepted: 'Sua tradução está correta. Agora identifique o tempo verbal.',
  matched: 'Sua tradução está correta. Identifique o tempo verbal e explore outras formas de dizer a mesma coisa.',
  general: 'Leia a frase inteira. Quem realiza a ação e em que momento? Pense no sentido antes de traduzir.',
};
