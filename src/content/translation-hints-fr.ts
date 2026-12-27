import hints from '../../content/fr/sentence-hints.json' with { type: 'json' };

export const promptHints = new Map(Object.entries(hints));
export const translationGuidance = {
  accepted: 'Ta traduction est correcte. Identifie maintenant le temps du verbe.',
  matched: 'Ta traduction correspond à un exemple. Identifie le temps du verbe et explore d’autres formulations.',
  general: 'Lis toute la phrase. Qui fait l’action et quand ? Traduis le sens sans reprendre mot à mot l’ordre de l’espagnol.',
};
