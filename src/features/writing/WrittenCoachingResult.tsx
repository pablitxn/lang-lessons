import { languageTags, type LearningLanguage, type WrittenCoachingFeedback } from '../../contracts';
import { writingCorrection } from './writing-correction';
import { ListenButton } from '../../ui/ReadAloud';
import './written-coaching-result.css';

/** Shared written feedback; differences explain the correction and never grade oral work. */
export function WrittenCoachingResult({ feedback, draft, language }: {
  feedback: WrittenCoachingFeedback; draft: string; language: LearningLanguage;
}) {
  return <div className="verb-practice-result writing-result" data-status={feedback.status} role="status" aria-live="polite">
    {feedback.correctedSentence && <div className="writing-corrected-line">
      <p className="writing-correction" lang={languageTags[language]} aria-hidden="true">
        {writingCorrection(draft, feedback.correctedSentence, language).map((part, index) => part.kind === 'unchanged'
          ? <span key={index}>{part.text}</span>
          : <span className="writing-correction-change" key={index}>
            {part.removed && <del>{part.removed}</del>}{part.added && <ins>{part.added}</ins>}
          </span>)}
      </p>
      <span className="writing-result-sr-only">{language === 'pt' ? 'Correção: ' : language === 'fr' ? 'Correction : ' : 'Corrección: '}<span lang={languageTags[language]}>{feedback.correctedSentence}</span></span>
      <ListenButton localOnly language={language} text={feedback.correctedSentence} />
    </div>}
    <p className="writing-result-explanation" lang="es">{feedback.explanation}</p>
  </div>;
}
