import type { ReactNode } from 'react';
import { languageTags, getFormExamples, getFormGuidance, getVerbForms, type LearningLanguage, type PracticeVerbForm } from '../../contracts';
import { copyFor } from '../../ui/course-copy';
import type { Library, Resource } from '../../content/resources/library';
import type { LessonArticle } from '../../content/resources/types';
import { presentConjugation } from '../../content/present-conjugation';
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
    index % 2 ? <i key={index} lang={languageTags[language]}>{part}</i> : part);
}

/** The author selects the part under discussion, including stems inside a word. */
function HighlightedExample({ language, text, focus }: { language: LearningLanguage; text: string; focus: string }) {
  const start = text.indexOf(focus);
  return <p lang={languageTags[language]} className="resource-quote">
    <SpokenText language={language} text={text}>
      {start < 0 ? text : <>{text.slice(0, start)}<mark>{focus}</mark>{text.slice(start + focus.length)}</>}
    </SpokenText>
  </p>;
}

function Correction({ mistake, language }: { mistake: LessonArticle['mistake']; language: LearningLanguage }) {
  const label = copyFor(language);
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
    <p className="resource-incorrect" lang={languageTags[language]}><Icon name="cross" size={20} />
      <span className="ll-sr-only" lang={language === 'en' ? 'es' : languageTags[language]}>{label('Incorrecto', 'Incorrect', 'Incorreto')}</span>{line(left, 'del')}</p>
    <p className="resource-correct" lang={languageTags[language]}><Icon name="check" size={20} />
      <span className="ll-sr-only" lang={language === 'en' ? 'es' : languageTags[language]}>{label('Correcto', 'Correct', 'Correto')}</span>{line(rightWords, 'ins')}
      <ListenButton language={language} text={right} /></p>
    <p lang="es">{prose(why, language)}</p>
  </>;
}

function Quiz({ quiz, answer, respond, language }: Pick<ArticleProps, 'answer' | 'respond'> & {
  quiz: LessonArticle['quiz']; language: LearningLanguage;
}) {
  const correct = answer === quiz.correct;
  const label = copyFor(language);
  const feedback = correct ? label('¡Correcto!', 'Bravo !', 'Acertou!') : label('Revisá la elección.', 'Essaie encore.', 'Tente outra vez.');
  return <section className="resource-quiz">
    <h3><Icon name="pencil" size={26} />{label('Ponete a prueba', 'Teste tes connaissances', 'Teste seus conhecimentos')}</h3>
    <p lang="es">{prose(quiz.prompt, language)}</p>
    <div role="group" aria-label={label('Elegí una respuesta', 'Choisis une réponse', 'Escolha uma resposta')}>
      {quiz.options.map((option, index) => {
        const selected = answer === index;
        return <button key={option} lang={languageTags[language]} aria-pressed={selected}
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
  const label = copyFor(language);
  return <>
    <div className="resource-scene">
      <img lang="es" src={verb.image.src} alt={verb.image.alt} />
      <div>
        <p lang="es" className="resource-meaning">{verb.spanishMeanings.join(' · ')}</p>
        <p lang="es">{verb.id === 'fr-sortir' ? <>Para salir, usá <i lang="fr">être</i> como en <i lang="fr">elle est sortie</i> (ella salió).
          Para sacar algo, usá <i lang="fr">avoir</i> como en <i lang="fr">elle a sorti les clés</i> (sacó las llaves).</>
          : verb.language === 'fr' ? <>El auxiliar del <i lang="fr">passé composé</i> es <strong lang="fr">{verb.auxiliary}</strong>.</>
          : verb.language === 'pt' ? <>Para formar los tiempos compuestos practicá <i lang={languageTags.pt}>ter</i> con un participio invariable.</>
          : 'Compará la forma base, el pasado y el participio en oraciones completas.'}</p>
      </div>
    </div>
    <h3>{label('Formas y pronunciación', 'Formes et prononciation', 'Formas e pronúncia')}</h3>
    <p>{label('Entre barras vas a ver la transcripción fonética. Debajo aparece una guía aproximada en español.', 'La transcription phonétique apparaît entre barres obliques. Une aide à la prononciation en espagnol figure juste en dessous.', 'A transcrição fonética aparece entre barras. Abaixo há uma orientação de pronúncia em espanhol.')}</p>
    <dl className="resource-forms">{getVerbForms(verb).map(form => {
      const guidance = getFormGuidance(verb, form)!;
      return <div key={form}>
        <dt>{language === 'pt' && form === 'infinitive' ? 'Infinitivo'
          : language === 'pt' && form === 'present' ? 'Presente com eu'
          : form === 'participle' ? label('Participio', 'Participe passé', 'Particípio') : formNames[form]}</dt>
        <dd>
          <div className="resource-sounds">
            <strong lang={languageTags[language]}><SpokenText language={language} text={guidance.accepted.join(' / ')} /></strong>
            <span className="resource-ipa" lang={languageTags[language] + '-fonipa'}>{guidance.ipa}</span>
          </div>
          <p lang="es" className="resource-pronunciation">{guidance.spanishSoundGuide}</p>
          {getFormExamples(verb, form).map(example => <p className="resource-example" key={example} lang={languageTags[language]}>
            <SpokenText language={language} text={example} />
          </p>)}
        </dd>
      </div>;
    })}</dl>
    {'lemma' in verb && <>
      <h3>{language === 'pt' ? 'Conjugação no presente' : 'Conjugaison au présent'}</h3>
      <p lang={languageTags[language]} className="resource-example"><SpokenText language={language} text={presentConjugation(verb, 'spoken')}>{presentConjugation(verb)}</SpokenText></p>
      {verb.language === 'pt' && <ul lang="es">{verb.notes.map(note => <li key={note}>{note}</li>)}</ul>}
    </>}
    <h3>{label('El verbo en distintos tiempos', 'Le verbe à différents temps', 'O verbo em diferentes tempos')}</h3>
    <ul className="resource-examples">{examples.map(({ text, tense, translation }) =>
      <li key={text}>{link(tense)}
        <p className="resource-example" lang={languageTags[language]}><SpokenText language={language} text={text} /></p>
        <p lang="es" className="resource-translation">{translation}</p>
      </li>)}</ul>
  </>;
}

export function Article({ library, levels, entry, visit, answer, respond }: ArticleProps) {
  const { language, readerLanguage, byId, resources } = library;
  const label = copyFor(language);
  function link(id: string) {
    const target = byId.get(id)!;
    return <button className="resource-link" key={id} onClick={() => visit(id)}>
      <span lang={target.section === 'terms' ? readerLanguage : languageTags[language]}>{target.title}</span><Icon name="arrowRight" size={16} />
    </button>;
  }
  const title = <h2 id="resource-title" lang={entry.section === 'terms' ? readerLanguage : languageTags[language]}>{entry.title}</h2>;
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
      <h3>{label('Dónde lo vas a encontrar', 'Où retrouver cette notion ?', 'Onde ver este conceito')}</h3>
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
    <h3>{label('Cómo se forma', 'Formation', 'Como se forma')}</h3>
    <ol className="resource-formula" aria-label={label('La oración por partes', 'Les éléments de la phrase', 'Partes da frase')}>
      {article.formula.map(([role, phrase, target], index) => {
        const part = <><strong lang={languageTags[language]}>{phrase}</strong><span>{role}</span></>;
        return <li key={index}>{target
          ? <button onClick={() => visit(target)} title={(label('Ver ', 'Voir ', 'Ver ')) + byId.get(target)!.title}>{part}</button>
          : <div>{part}</div>}</li>;
      })}
    </ol>
    <p lang="es">{prose(article.usage, language)}</p>
    <h3>{label('Ejemplos en contexto', 'Exemples en contexte', 'Exemplos em contexto')}</h3>
    <ul className="resource-examples">{article.examples.map(([example, translation, note]) =>
      <li key={example}><p className="resource-example" lang={languageTags[language]}><SpokenText language={language} text={example} /></p>
        <p lang="es" className="resource-translation">{translation}</p><p lang="es">{prose(note, language)}</p>
      </li>)}
    </ul>
    <section className="resource-contrast">
      <h3>{label('¿Qué cambia con otra forma?', 'Et si on changeait de temps ?', 'E se mudarmos o tempo verbal?')}</h3>
      {link(contrast.id)}
      <HighlightedExample language={language} text={contrast.example} focus={contrast.focus} />
      <p lang="es" className="resource-translation">{contrast.translation}</p>
      <p lang="es">{prose(contrast.why, language)}</p>
    </section>
    <h3>{label('Un error frecuente', 'Une erreur fréquente', 'Um erro comum')}</h3>
    <Correction mistake={mistake} language={language} />
    <Quiz quiz={article.quiz} answer={answer} respond={respond} language={language} />
    <h3>{label('Para seguir explorando', 'Pour aller plus loin', 'Para continuar explorando')}</h3>
    <div className="resource-links">
      {related.map(item => link(item.id))}
      {language === 'en' && <span>Verbo de la foto · {link(photo.verbId)}</span>}
    </div>
    {language !== 'fr' && <small className="resource-credit">Foto de <a href={photo.source_url} target="_blank" rel="noreferrer">{photo.creator}</a> · <a lang="en" href={photo.license_url} target="_blank" rel="noreferrer">{photo.license}</a></small>}
  </>;
}
