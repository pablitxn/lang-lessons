import type { ReactNode } from 'react';
import type { LearningLanguage } from '../../contracts';
import { Icon } from '../Icon';
import './practice-guide.css';

/** Only the written tasks in the current exercise contribute to this count. */
export function PracticeHeading({ title, language, completed, total, unit }: {
  title: string; language: LearningLanguage; completed: number; total: number; unit: 'forms' | 'steps';
}) {
  const french = language === 'fr';
  const label = unit === 'forms'
    ? french ? 'Formes' : 'Forms'
    : french ? 'Étapes' : 'Steps';
  return <div className="practice-heading">
    <h2>{title}</h2>
    <div className="practice-progress" role="status" aria-atomic="true">
      <span>
        {completed === total && <Icon name="check" size={18} />}
        {label}
        <span>{completed}<span aria-hidden="true">/</span><span className="ll-sr-only">{french ? ' sur ' : ' of '}</span>{total}</span>
      </span>
      <div aria-hidden="true">
        {Array.from({ length: total }, (_, index) => <i key={index} data-filled={index < completed} />)}
      </div>
    </div>
  </div>;
}

export function PracticeMission({ language, children }: { language: LearningLanguage; children: ReactNode }) {
  return <div className="practice-mission">
    <h3>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" aria-hidden="true">
        <circle cx="11" cy="13" r="9" /><circle cx="11" cy="13" r="5" /><path d="M11 13 21 3m-4 4V3l3-2v3h3l-2 3z" />
      </svg>
      <span>{language === 'fr' ? 'Ta mission' : 'Your mission'}</span>
    </h3>
    <p>{children}</p>
  </div>;
}

export function PracticeHint({ language }: { language: LearningLanguage }) {
  return <>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" aria-hidden="true">
      <path d="M9 18c0-5-4-4-4-9a7 7 0 1 1 14 0c0 5-4 4-4 9H9Zm1 3h4" /><path d="M12 17v-6m-2-2 2 2 2-2" strokeWidth="1.5" />
    </svg>
    <span>{language === 'fr' ? 'Un indice' : 'Hint'}</span>
  </>;
}
