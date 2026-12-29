import type { ReactNode } from 'react';
import { languageTags, type DictionaryEntry, type DictionarySense, type LearningLanguage } from '../../contracts';
import { Icon } from '../Icon';
import { ListenButton, SpokenText } from '../ReadAloud';
import './dictionary-entry.css';

export function DictionaryLemma({ language, lemma }: { language: LearningLanguage; lemma: string }) {
  return <div className="dictionary-lemma">
    <h2 lang={languageTags[language]}>{lemma}</h2>
    <ListenButton language={language} text={lemma} />
  </div>;
}

/** Shared dictionary presentation; supplied source wording is never generated here. */
export function DictionaryEntryCard({ entry, language, definitionLanguage = language, lemma = entry?.lemma ?? '', meaning, forms, title = language === 'pt' ? 'Dicionário' : language === 'fr' ? 'Dictionnaire' : 'Diccionario' }: {
  entry: DictionaryEntry | null; language: LearningLanguage; definitionLanguage?: LearningLanguage | 'es';
  lemma?: string; meaning?: string; forms?: ReactNode; title?: string;
}) {
  return <article className="dictionary-entry">
    <div className="dictionary-eyebrow" lang={language === 'en' ? 'es' : languageTags[language]}>
      <Icon name="dictionary" size={16} />
      {title}
    </div>
    <header className="dictionary-heading">
      <div className="dictionary-word">
        <div className="dictionary-word-line">
          <DictionaryLemma language={language} lemma={lemma} />
          {entry && <div className="dictionary-pronunciations">{entry.pronunciations.map((item, index) => <div key={index} className="dictionary-pronunciation">
            <span className="dictionary-ipa">{item.notation.text}</span>
            {!item.dialect.includes('not specified') && <span className="dictionary-dialect">{language === 'fr' && item.dialect === 'Francés · pronunciación de referencia' ? 'Français · prononciation de référence' : item.dialect}</span>}
          </div>)}</div>}
        </div>
        {meaning && <p className="dictionary-meaning" lang="es">{meaning}</p>}
      </div>
      {entry?.senses[0] && <PartOfSpeech sense={entry.senses[0]} language={definitionLanguage} className="dictionary-part-of-speech" />}
    </header>
    {forms}
    {entry ? <div className="dictionary-senses">{entry.senses.map((sense, index) => <DictionarySenseContent key={sense.id} sense={sense} language={language} definitionLanguage={definitionLanguage}
      showPartOfSpeech={index > 0 && sense.partOfSpeech.text !== entry.senses[index - 1]?.partOfSpeech.text} />)}</div>
      : <p className="dictionary-unavailable" lang={language === 'en' ? 'es' : languageTags[language]}>{language === 'pt' ? 'A definição está indisponível.' : language === 'fr' ? 'La définition est indisponible.' : 'La definición del diccionario no está disponible.'}</p>}
  </article>;
}

const frenchGroups = new Map([
  ['Verbo francés · primer grupo', 'Verbe du premier groupe'],
  ['Verbo francés · segundo grupo', 'Verbe du deuxième groupe'],
  ['Verbo francés · tercer grupo', 'Verbe du troisième groupe'],
]);

function PartOfSpeech({ sense, className, language }: { sense: DictionarySense; className: string; language: LearningLanguage | 'es' }) {
  const localFrenchVerb = language === 'es' ? frenchGroups.get(sense.partOfSpeech.text) : undefined;
  return <span className={className} lang={localFrenchVerb ? 'fr' : language === 'es' ? 'es' : languageTags[language]}>
    {localFrenchVerb ?? sense.partOfSpeech.text}
  </span>;
}

function DictionarySenseContent({ sense, language, definitionLanguage, showPartOfSpeech }: { sense: DictionarySense; language: LearningLanguage; definitionLanguage: LearningLanguage | 'es'; showPartOfSpeech: boolean }) {
  return <section className="dictionary-sense">
    {showPartOfSpeech && <PartOfSpeech sense={sense} language={definitionLanguage} className="dictionary-sense-label" />}
    <p className="dictionary-definition" lang={definitionLanguage === 'es' ? 'es' : languageTags[definitionLanguage]}>{definitionLanguage === 'es'
      ? sense.definition.text : <SpokenText language={definitionLanguage} text={sense.definition.text} />}</p>
    {sense.examples.length > 0 && <div className="dictionary-examples">
      <span className="dictionary-example-label" lang={language === 'en' ? 'es' : languageTags[language]}>{language === 'pt' ? 'Em contexto' : language === 'fr' ? 'En contexte' : 'En contexto'}</span>
      {sense.examples.map((example, index) => <blockquote key={index} lang={languageTags[language]}><p><SpokenText language={language} text={example.text} /></p></blockquote>)}
    </div>}
  </section>;
}
