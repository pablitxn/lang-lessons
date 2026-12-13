import { FRENCH_VERBS } from '../verbs-fr';
import { french } from './french';
import { buildLibrary } from './library';

// The French curriculum stores the Spanish rendering at the end of each tense note.
export const library = buildLibrary('fr', french, FRENCH_VERBS,
  ({ explanation }) => explanation.split('Traducción: ')[1]?.trim());
