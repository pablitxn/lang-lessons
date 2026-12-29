import { glossary } from './glossary';
import { VERBS } from '../verbs-en';
import { english } from './english';
import { englishVerbTranslations } from './english-verb-translations';
import { buildLibrary } from './library';

export const library = buildLibrary('en', english, VERBS, glossary.en, ({ text }) => englishVerbTranslations[text]);
