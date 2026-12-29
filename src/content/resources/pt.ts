import { PORTUGUESE_VERBS } from '../verbs-pt';
import { buildLibrary } from './library';
import { portuguese } from './portuguese';
import { portugueseTerms } from './portuguese-terms';

export const library = buildLibrary('pt', portuguese, PORTUGUESE_VERBS, portugueseTerms);
