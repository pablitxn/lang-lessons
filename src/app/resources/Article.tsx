import type { ReactNode } from 'react';
import { getFormExamples, getFormGuidance, getVerbForms, type LearningLanguage, type PracticeVerbForm } from '../../contracts';
import type { Library, Resource } from '../../content/resources/library';
import type { LessonArticle } from '../../content/resources/types';
import { frenchPresent } from '../../features/verbs/VerbFormSummary';
import { Icon } from '../../ui/Icon';
import { Timeline } from './Timeline';
import './article.css';

interface ArticleProps {
  library: Library;
  entry: Resource;
  visit(id: string): void;
  answer: number | undefined;
  respond(choice: number): void;
}

/** Only author-marked fragments of Spanish prose switch to the course language. */
function prose(text: string, language: LearningLanguage) {
  return text.split(/\*([^*]+)\*/gu).map((part, index) =>
    index % 2 ? <i key={index} lang={language}>{part}</i> : part);
}

/** The author selects the part under discussion, including stems inside a word. */
function HighlightedExample({ language, text, focus }: { language: LearningLanguage; text: string; focus: string }) {
  const start = text.indexOf(focus);
  return <p lang={language} className="resource-quote">
    {start < 0 ? text : <>{text.slice(0, start)}<mark>{focus}</mark>{text.slice(start + focus.length)}</>}
  </p>;
}

function Correction({ mistake, language }: { mistake: LessonArticle['mistake']; language: LearningLanguage }) {
  const [wrong, right, why] = mistake;
  // These fixed pairs have one edit. Keep the shared context readable on both lines.
  const left = wrong.split(' ');
  const rightWords = right.split(' ');
  let start = 0;
  let end = 0;
  while (start < left.length && left[start] === rightWords[start]) start++;
  while (start + end < Math.min(left.length, rightWords.length) && left.at(-1 - end) === rightWords.at(-1 - end)) end++;
  function line(words: string[], Change: 'del' | 'ins') {
    const from = words.slice(0, start).join(' ');
    const change = words.slice(start, words.length - end).join(' ');
    const rest = words.slice(words.length - end).join(' ');
    return <span>{from}{from && ' '}{change && <Change>{change}</Change>}{change && rest && ' '}{rest}</span>;
  }
  return <>
    <p className="resource-incorrect" lang={language}><Icon name="cross" size={20} />
      <span className="ll-sr-only" lang="es">Incorrecto</span>{line(left, 'del')}</p>
    <p className="resource-correct" lang={language}><Icon name="check" size={20} />
      <span className="ll-sr-only" lang="es">Correcto</span>{line(rightWords, 'ins')}</p>
    <p>{prose(why, language)}</p>
  </>;
}

function Quiz({ quiz, answer, respond, language }: Pick<ArticleProps, 'answer' | 'respond'> & {
  quiz: LessonArticle['quiz']; language: LearningLanguage;
}) {
  const correct = answer === quiz.correct;
  return <section className="resource-quiz">
    <h3><Icon name="pencil" size={26} />Ponete a prueba</h3>
    <p>{prose(quiz.prompt, language)}</p>
    <div role="group" aria-label="Elegí una respuesta">
      {quiz.options.map((option, index) => {
        const selected = answer === index;
        return <button key={option} lang={language} aria-pressed={selected}
          data-state={selected ? correct ? 'correct' : 'mistake' : undefined} onClick={() => respond(index)}>
          <span className="resource-letter">{String.fromCharCode(65 + index)}</span><span>{option}</span>
          {selected && <Icon name={correct ? 'check' : 'cross'} size={21} />}
        </button>;
      })}
    </div>
    <div role="status">{answer !== undefined && <p>
      <strong>{correct ? '¡Correcto!' : 'Revisá la elección.'}</strong> {prose(quiz.why, language)}
    </p>}</div>
  </section>;
}

const formNames: Record<PracticeVerbForm, ReactNode> = {
  base: 'Forma base', past: 'Pasado', participle: 'Participio', infinitive: 'Infinitivo', present: <>Presente con <i lang="fr">je</i></>,
};

function VerbGuide({ entry, link }: { entry: Extract<Resource, { section: 'verbs' }>; link(id: string): ReactNode }) {
  const { verb, examples } = entry;
  const language = verb.language ?? 'en';
  return <>
    <div className="resource-scene">
      <img src={verb.image.src} alt={verb.image.alt} />
      <div>
        <p className="resource-meaning">{verb.spanishMeanings.join(' · ')}</p>
        <p>{verb.id === 'fr-sortir' ? <>Para salir, usá <i lang="fr">être</i> como en <i lang="fr">elle est sortie</i> (ella salió).
          Para sacar algo, usá <i lang="fr">avoir</i> como en <i lang="fr">elle a sorti les clés</i> (sacó las llaves).</>
          : verb.language === 'fr' ? <>El auxiliar del <i lang="fr">passé composé</i> es <strong lang="fr">{verb.auxiliary}</strong>.</>
          : 'Compará la forma base, el pasado y el participio en oraciones completas.'}</p>
        <small lang="en">{verb.image.attribution}</small>
      </div>
    </div>
    <h3>Formas y pronunciación</h3>
    <p>Entre barras vas a ver la transcripción fonética. Debajo aparece una guía aproximada en español.</p>
    <dl className="resource-forms">{getVerbForms(verb).map(form => {
      const guidance = getFormGuidance(verb, form)!;
      return <div key={form}>
        <dt>{formNames[form]}</dt>
        <dd>
          <div className="resource-sounds">
            <strong lang={language}>{guidance.accepted.join(' / ')}</strong>
            <span className="resource-ipa" lang={language + '-fonipa'}>{guidance.ipa}</span>
          </div>
          <p className="resource-pronunciation">{guidance.spanishSoundGuide}</p>
          {getFormExamples(verb, form).map(example => <p className="resource-example" key={example} lang={language}>{example}</p>)}
        </dd>
      </div>;
    })}</dl>
    {verb.language === 'fr' && <>
      <h3>Presente completo</h3>
      <p lang="fr" className="resource-example">{frenchPresent(verb)}</p>
    </>}
    <h3>El verbo en distintos tiempos</h3>
    <ul className="resource-examples">{examples.map(({ text, tense, translation }) =>
      <li key={text}>{link(tense)}
        <p className="resource-example" lang={language}>{text}</p>
        <p className="resource-translation">{translation}</p>
      </li>)}</ul>
  </>;
}

export function Article({ library, entry, visit, answer, respond }: ArticleProps) {
  const { language, byId, resources } = library;
  function link(id: string) {
    const target = byId.get(id)!;
    return <button className="resource-link" key={id} onClick={() => visit(id)}>
      <span lang={target.section === 'terms' ? 'es' : language}>{target.title}</span><Icon name="arrowRight" size={16} />
    </button>;
  }
  const title = <h2 id="resource-title" lang={entry.section === 'terms' ? 'es' : language}>{entry.title}</h2>;
  if (entry.section === 'verbs') return <>{title}<VerbGuide entry={entry} link={link} /></>;
  if (entry.section === 'terms') {
    const { term } = entry;
    return <>
      {title}
      <p className="resource-lead">{prose(term.definition, language)}</p>
      <div className="resource-term">
        <HighlightedExample language={language} text={term.example} focus={term.focus} />
        <p className="resource-translation">{term.translation}</p>
      </div>
      <p>{prose(term.tip, language)}</p>
      <h3>Dónde lo vas a encontrar</h3>
      <div className="resource-links">{term.related.map(link)}</div>
    </>;
  }
  const { article, photo } = entry;
  const { contrast, mistake } = article;
  const related = resources.filter(item => item.section === 'terms' && item.term.related.includes(entry.id));
  return <>
    {title}
    <p className="resource-lead">{article.summary}</p>
    <div className="resource-scene">
      <img src={photo.src} alt={photo.nonvisual_cue_es} />
      <div>
        <HighlightedExample language={language} text={article.scene} focus={article.focus} />
        <p className="resource-translation">{article.translation}</p>
        <p>{prose(article.explanation, language)}</p>
      </div>
    </div>
    <Timeline tense={entry.id} caption={article.timeline} />
    <h3>Cómo se forma</h3>
    <ol className="resource-formula" aria-label="La oración por partes">
      {article.formula.map(([role, phrase, target], index) => {
        const part = <><strong lang={language}>{phrase}</strong><span>{role}</span></>;
        return <li key={index}>{target
          ? <button onClick={() => visit(target)} title={'Ver ' + byId.get(target)!.title}>{part}</button>
          : <div>{part}</div>}</li>;
      })}
    </ol>
    <p>{prose(article.usage, language)}</p>
    <h3>Ejemplos en contexto</h3>
    <ul className="resource-examples">{article.examples.map(([example, translation, note]) =>
      <li key={example}><p className="resource-example" lang={language}>{example}</p>
        <p className="resource-translation">{translation}</p><p>{prose(note, language)}</p>
      </li>)}
    </ul>
    <section className="resource-contrast">
      <h3>¿Qué cambia con otra forma?</h3>
      {link(contrast.id)}
      <HighlightedExample language={language} text={contrast.example} focus={contrast.focus} />
      <p className="resource-translation">{contrast.translation}</p>
      <p>{prose(contrast.why, language)}</p>
    </section>
    <h3>Un error frecuente</h3>
    <Correction mistake={mistake} language={language} />
    <Quiz quiz={article.quiz} answer={answer} respond={respond} language={language} />
    <h3>Para seguir explorando</h3>
    <div className="resource-links">
      {related.map(item => link(item.id))}
      {language === 'en' && <span>Verbo de la foto · {link(photo.verbId)}</span>}
    </div>
    <small className="resource-credit">Foto de <a href={photo.source_url} target="_blank" rel="noreferrer">{photo.creator}</a> · <a lang="en" href={photo.license_url} target="_blank" rel="noreferrer">{photo.license}</a></small>
  </>;
}
