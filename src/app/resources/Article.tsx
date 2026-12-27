import type { ReactNode } from 'react';
import { getFormExamples, getFormGuidance, getVerbForms, type LearningLanguage, type PracticeVerbForm } from '../../contracts';
import type { Library, Resource } from '../../content/resources/library';
import type { LessonArticle } from '../../content/resources/types';
import { frenchPresent } from '../../content/french-present';
import { Icon } from '../../ui/Icon';
import { ListenButton, SpokenText } from '../../ui/ReadAloud';
import { LevelRetry, VerbLevelBadge, type LoadedLevels } from '../../features/verbs/VerbLevels';
import { Timeline } from './Timeline';
import './article.css';

interface ArticleProps {
  library: Library;
  levels: LoadedLevels | null;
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
    <SpokenText language={language} text={text}>
      {start < 0 ? text : <>{text.slice(0, start)}<mark>{focus}</mark>{text.slice(start + focus.length)}</>}
    </SpokenText>
  </p>;
}

function Correction({ mistake, language }: { mistake: LessonArticle['mistake']; language: LearningLanguage }) {
  const fr = language === 'fr';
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
      <span className="ll-sr-only" lang={fr ? 'fr' : 'es'}>{fr ? 'Incorrect' : 'Incorrecto'}</span>{line(left, 'del')}</p>
    <p className="resource-correct" lang={language}><Icon name="check" size={20} />
      <span className="ll-sr-only" lang={fr ? 'fr' : 'es'}>{fr ? 'Correct' : 'Correcto'}</span>{line(rightWords, 'ins')}
      <ListenButton language={language} text={right} /></p>
    <p lang="es">{prose(why, language)}</p>
  </>;
}

function Quiz({ quiz, answer, respond, language }: Pick<ArticleProps, 'answer' | 'respond'> & {
  quiz: LessonArticle['quiz']; language: LearningLanguage;
}) {
  const correct = answer === quiz.correct;
  const fr = language === 'fr';
  const feedback = fr ? correct ? 'Bravo !' : 'Essaie encore.' : correct ? '¡Correcto!' : 'Revisá la elección.';
  return <section className="resource-quiz">
    <h3><Icon name="pencil" size={26} />{fr ? 'Teste tes connaissances' : 'Ponete a prueba'}</h3>
    <p lang="es">{prose(quiz.prompt, language)}</p>
    <div role="group" aria-label={fr ? 'Choisis une réponse' : 'Elegí una respuesta'}>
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
      <strong>{feedback}</strong> <span lang="es">{prose(quiz.why, language)}</span>
    </p>}</div>
  </section>;
}

const formNames: Record<PracticeVerbForm, ReactNode> = {
  base: 'Forma base', past: 'Pasado', participle: 'Participio', infinitive: 'Infinitif', present: <>Présent avec <i>je</i></>,
};

function VerbGuide({ entry, link }: { entry: Extract<Resource, { section: 'verbs' }>; link(id: string): ReactNode }) {
  const { verb, examples } = entry;
  const language = verb.language ?? 'en';
  const fr = language === 'fr';
  return <>
    <div className="resource-scene">
      <img lang="es" src={verb.image.src} alt={verb.image.alt} />
      <div>
        <p lang="es" className="resource-meaning">{verb.spanishMeanings.join(' · ')}</p>
        <p lang="es">{verb.id === 'fr-sortir' ? <>Para salir, usá <i lang="fr">être</i> como en <i lang="fr">elle est sortie</i> (ella salió).
          Para sacar algo, usá <i lang="fr">avoir</i> como en <i lang="fr">elle a sorti les clés</i> (sacó las llaves).</>
          : verb.language === 'fr' ? <>El auxiliar del <i lang="fr">passé composé</i> es <strong lang="fr">{verb.auxiliary}</strong>.</>
          : 'Compará la forma base, el pasado y el participio en oraciones completas.'}</p>
      </div>
    </div>
    <h3>{fr ? 'Formes et prononciation' : 'Formas y pronunciación'}</h3>
    <p>{fr ? 'La transcription phonétique apparaît entre barres obliques. Une aide à la prononciation en espagnol figure juste en dessous.'
      : 'Entre barras vas a ver la transcripción fonética. Debajo aparece una guía aproximada en español.'}</p>
    <dl className="resource-forms">{getVerbForms(verb).map(form => {
      const guidance = getFormGuidance(verb, form)!;
      return <div key={form}>
        <dt>{fr && form === 'participle' ? 'Participe passé' : formNames[form]}</dt>
        <dd>
          <div className="resource-sounds">
            <strong lang={language}><SpokenText language={language} text={guidance.accepted.join(' / ')} /></strong>
            <span className="resource-ipa" lang={language + '-fonipa'}>{guidance.ipa}</span>
          </div>
          <p lang="es" className="resource-pronunciation">{guidance.spanishSoundGuide}</p>
          {getFormExamples(verb, form).map(example => <p className="resource-example" key={example} lang={language}>
            <SpokenText language={language} text={example} />
          </p>)}
        </dd>
      </div>;
    })}</dl>
    {verb.language === 'fr' && <>
      <h3>Conjugaison au présent</h3>
      <p lang="fr" className="resource-example"><SpokenText language="fr" text={frenchPresent(verb, 'spoken')}>{frenchPresent(verb)}</SpokenText></p>
    </>}
    <h3>{fr ? 'Le verbe à différents temps' : 'El verbo en distintos tiempos'}</h3>
    <ul className="resource-examples">{examples.map(({ text, tense, translation }) =>
      <li key={text}>{link(tense)}
        <p className="resource-example" lang={language}><SpokenText language={language} text={text} /></p>
        <p lang="es" className="resource-translation">{translation}</p>
      </li>)}</ul>
  </>;
}

export function Article({ library, levels, entry, visit, answer, respond }: ArticleProps) {
  const { language, readerLanguage, byId, resources } = library;
  const fr = language === 'fr';
  function link(id: string) {
    const target = byId.get(id)!;
    return <button className="resource-link" key={id} onClick={() => visit(id)}>
      <span lang={target.section === 'terms' ? readerLanguage : language}>{target.title}</span><Icon name="arrowRight" size={16} />
    </button>;
  }
  const title = <h2 id="resource-title" lang={entry.section === 'terms' ? readerLanguage : language}>{entry.title}</h2>;
  if (entry.section === 'verbs') return <>
    <div className="resource-verb-heading">
      <div className="resource-lemma">{title}<ListenButton language={language} text={entry.title} /></div>
      {levels && (levels.snapshot.readFailed ? <LevelRetry language={language} retry={levels.store.refresh} />
        : <VerbLevelBadge verbId={entry.id} lemma={entry.title} language={language} levels={levels} />)}
    </div>
    <VerbGuide entry={entry} link={link} />
  </>;
  if (entry.section === 'terms') {
    const { term } = entry;
    return <>
      {title}
      <p lang="es" className="resource-lead">{prose(term.definition, language)}</p>
      <div className="resource-term">
        <HighlightedExample language={language} text={term.example} focus={term.focus} />
        <p lang="es" className="resource-translation">{term.translation}</p>
      </div>
      <p lang="es">{prose(term.tip, language)}</p>
      <h3>{fr ? 'Où retrouver cette notion ?' : 'Dónde lo vas a encontrar'}</h3>
      <div className="resource-links">{term.related.map(link)}</div>
    </>;
  }
  const { article, photo } = entry;
  const { contrast, mistake } = article;
  const related = resources.filter(item => item.section === 'terms' && item.term.related.includes(entry.id));
  return <>
    {title}
    <p lang="es" className="resource-lead">{article.summary}</p>
    <div className="resource-scene">
      <img lang="es" src={photo.src} alt={photo.nonvisual_cue_es} />
      <div>
        <HighlightedExample language={language} text={article.scene} focus={article.focus} />
        <p lang="es" className="resource-translation">{article.translation}</p>
        <p lang="es">{prose(article.explanation, language)}</p>
      </div>
    </div>
    <Timeline tense={entry.id} caption={article.timeline} />
    <h3>{fr ? 'Formation' : 'Cómo se forma'}</h3>
    <ol className="resource-formula" aria-label={fr ? 'Les éléments de la phrase' : 'La oración por partes'}>
      {article.formula.map(([role, phrase, target], index) => {
        const part = <><strong lang={language}>{phrase}</strong><span>{role}</span></>;
        return <li key={index}>{target
          ? <button onClick={() => visit(target)} title={(fr ? 'Voir ' : 'Ver ') + byId.get(target)!.title}>{part}</button>
          : <div>{part}</div>}</li>;
      })}
    </ol>
    <p lang="es">{prose(article.usage, language)}</p>
    <h3>{fr ? 'Exemples en contexte' : 'Ejemplos en contexto'}</h3>
    <ul className="resource-examples">{article.examples.map(([example, translation, note]) =>
      <li key={example}><p className="resource-example" lang={language}><SpokenText language={language} text={example} /></p>
        <p lang="es" className="resource-translation">{translation}</p><p lang="es">{prose(note, language)}</p>
      </li>)}
    </ul>
    <section className="resource-contrast">
      <h3>{fr ? 'Et si on changeait de temps ?' : '¿Qué cambia con otra forma?'}</h3>
      {link(contrast.id)}
      <HighlightedExample language={language} text={contrast.example} focus={contrast.focus} />
      <p lang="es" className="resource-translation">{contrast.translation}</p>
      <p lang="es">{prose(contrast.why, language)}</p>
    </section>
    <h3>{fr ? 'Une erreur fréquente' : 'Un error frecuente'}</h3>
    <Correction mistake={mistake} language={language} />
    <Quiz quiz={article.quiz} answer={answer} respond={respond} language={language} />
    <h3>{fr ? 'Pour aller plus loin' : 'Para seguir explorando'}</h3>
    <div className="resource-links">
      {related.map(item => link(item.id))}
      {language === 'en' && <span>Verbo de la foto · {link(photo.verbId)}</span>}
    </div>
    {!fr && <small className="resource-credit">Foto de <a href={photo.source_url} target="_blank" rel="noreferrer">{photo.creator}</a> · <a lang="en" href={photo.license_url} target="_blank" rel="noreferrer">{photo.license}</a></small>}
  </>;
}
