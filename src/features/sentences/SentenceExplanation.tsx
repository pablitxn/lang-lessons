import { useId } from 'react';
import { languageTags, type SentenceEntry, type TranslationAlternative } from '../../contracts';
import { copyFor } from '../../ui/course-copy';
import { getSentenceExplanationDetails } from '../../content/sentence-explanations';
import { getTenseGuide } from '../../content/tense-guide';
import { SpokenText } from '../../ui/ReadAloud';
import './sentence-explanation.css';

/** Authored learning feedback; it does not assess or create oral evidence. */
export function SentenceExplanation({ sentence, alternative, reference = false }: {
  sentence: SentenceEntry; alternative: TranslationAlternative; reference?: boolean;
}) {
  const id = useId();
  const explanation = getSentenceExplanationDetails(sentence, alternative);
  const language = sentence.language ?? 'en';
  const tense = getTenseGuide(language).find(item => item.tense === alternative.tense);
  if (!explanation) return null;
  return <section className="sentences-explanation" aria-labelledby={id} lang={language === 'en' ? 'es' : languageTags[language]}>
    <header className="sentences-explanation-heading">
      <h2 id={id}>{copyFor(language)('La gramática de esta frase', 'Grammaire de la phrase', 'Gramática da frase')}</h2>
      {tense && <span className="sentences-explanation-tense" lang={languageTags[language]}>{tense.label}</span>}
    </header>
    {reference && <p className="sentences-explanation-reference">{copyFor(language)('Ejemplo de referencia', 'Exemple de référence', 'Exemplo de referência')}</p>}
    <blockquote className="sentences-explanation-example" lang={languageTags[language]}><SpokenText language={language} text={alternative.text} /></blockquote>
    <div className="sentences-explanation-details">
      <div className="sentences-explanation-structure">
        <h3>{copyFor(language)('Estructura', 'Structure', 'Estrutura')}</h3>
        <p className="sentences-explanation-formula" lang="es">{explanation.formula.map((part, index) =>
          <span className="sentences-explanation-formula-part" key={part}>{index > 0 && <span className="sentences-explanation-plus"> + </span>}<span>{part}</span></span>)}</p>
        {explanation.structure && <p lang="es">{explanation.structure}</p>}
      </div>
      <div className="sentences-explanation-context">
        <h3>{copyFor(language)('En esta frase', 'Dans cette phrase', 'Nesta frase')}</h3>
        {explanation.context.map((paragraph, index) => <p lang="es" key={index}>{paragraph}</p>)}
      </div>
    </div>
    {explanation.notes.length > 0 && <ul className="sentences-explanation-notes" lang="es">
      {explanation.notes.map(note => <li key={note}>{note}</li>)}
    </ul>}
  </section>;
}
