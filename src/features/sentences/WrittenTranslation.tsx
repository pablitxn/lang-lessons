import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { TIMING, type ExerciseIdentity, type LearningLanguage, type SentenceEntry } from '../../contracts';
import { readingKey } from '../../foundation/reading-lines';
import { MAX_WRITTEN_TRANSLATION_LENGTH, reviewedFeedbackSegments, type WrittenComparisonResult } from './written-comparison';
import { acceptedTranslationHint, type WrittenHintState } from './use-written-hint';
import { Icon } from '../../ui/Icon';
import { ListenButton } from '../../ui/ReadAloud';
import { PracticeMission } from '../../ui/mobile/PracticeGuide';
import { WritingLineField } from '../../ui/writing/WritingLineField';
import './written-translation.css';
import { SentenceCueHelp } from './SentenceCueHelp';
import { SentenceDictionaryCard } from './SentenceDictionaryCard';
import { FrenchCorrections } from './FrenchCorrections';
import type { FrenchNote } from './french-feedback';
import { DictionaryWords, type SelectedWord, type WordSelection } from './DictionaryWords';
import { promptHints, translationGuidance } from '../../content/translation-hints-fr';

const questionHint = (language: LearningLanguage) => language === 'fr'
  ? 'Vérifie la ponctuation finale de ta question.'
  : 'Revisá el signo final para que la frase se lea como pregunta.';

export interface WrittenTranslationProps {
  sentence: SentenceEntry;
  identity: ExerciseIdentity;
  navigation?: ReactNode;
  language?: LearningLanguage;
  draft: string;
  result: WrittenComparisonResult | undefined;
  onDraftChange: (draft: string) => void;
  onInvalidate: () => void;
  onFinalize: (expectedDraft?: string) => void;
  helpEnabled: boolean;
  onAskTutor(): void;
  hint: Omit<WrittenHintState, 'key'> | undefined;
  localNotes: readonly FrenchNote[];
}

/** Written comparison is independent of the lesson's audio evidence. */
export function WrittenTranslation(props: WrittenTranslationProps) {
  const language = props.language ?? props.sentence.language ?? 'en';
  const localize = (english: string, french: string) => language === 'fr' ? french : english;
  const id = useId();
  const { draft, result, onFinalize } = props;
  const field = useRef<HTMLTextAreaElement>(null);
  const [compositionActive, setCompositionActive] = useState(false);
  const [hintOpen, setHintOpen] = useState(false);
  const [hintAnchor, setHintAnchor] = useState<HTMLElement | null>(null);
  const [dictionaryExpanded, setDictionaryExpanded] = useState(false);
  const [selectedWord, setSelectedWord] = useState<SelectedWord | null>(null);
  const [overviewOffset, setOverviewOffset] = useState<number>();
  const wordButton = useRef<HTMLButtonElement | null>(null);
  const dictionaryId = `${id}-dictionary`;
  const composing = useRef(false);
  function closeDictionary() {
    setSelectedWord(null);
    if (language === 'fr') setDictionaryExpanded(false);
    wordButton.current?.focus();
  }
  function clearFeedback() {
    if (language !== 'fr') setHintOpen(false);
    setHintAnchor(null);
    setSelectedWord(null);
    setDictionaryExpanded(false);
    wordButton.current = null;
  }

  // The session owns the draft and comparison, including restored answers.
  useEffect(() => {
    if (result || !draft.trim() || compositionActive) return;
    const timer = setTimeout(() => {
      if (!composing.current) onFinalize(draft);
    }, TIMING.typingDebounceMs);
    return () => clearTimeout(timer);
  }, [draft, result, compositionActive, onFinalize]);

  const current = compositionActive ? undefined : result;
  const french = language === 'fr';
  const reviewedAccepted = current?.status === 'different' && props.hint?.review?.status === 'accepted';
  const matched = current?.status === 'matched' || reviewedAccepted;
  const review = props.hint?.review;
  const starter = props.localNotes.find(note => note.starter);
  // A pending or inconclusive review stays neutral. Local notes can still help
  // during an outage without taking away the learner's explicit retry.
  const notes: readonly FrenchNote[] = !french || current?.status !== 'different' ? []
    : review?.status === 'needs-revision'
      ? review.issues.map(issue => starter && review.issues.length === 1 && issue.text.endsWith(starter.text)
        ? { ...starter, hint: issue.hint }
        : { ...issue, start: draft.indexOf(issue.text) }).sort((a, b) => a.start - b.start)
      : review?.status === 'uncertain' && starter ? [{ ...starter, hint: review.hint }]
      : !props.hint || props.hint.status === 'unavailable' ? props.localNotes : [];
  function editPassage(note: FrenchNote) {
    setHintOpen(false);
    field.current?.focus();
    field.current?.setSelectionRange(note.start, note.start + note.text.length);
  }
  const canHelp = !compositionActive;
  useEffect(() => { setHintOpen(false); }, [props.helpEnabled]);
  useEffect(() => { if (matched) setHintOpen(false); }, [matched]);
  const guidance = reviewedAccepted ? acceptedTranslationHint(language) : current?.status === 'matched'
    ? localize('La traducción coincide con una opción de referencia. Podés identificar el tiempo verbal y explorar otras maneras de decirlo.',
      translationGuidance.matched)
    : localize('Leé la frase completa: ¿quién realiza la acción y cuándo ocurre? Traducí su significado sin copiar el orden de las palabras del español.',
      translationGuidance.general);
  const reviewing = current?.status === 'different' && !current.missingQuestionMark ? props.hint : undefined;
  // The French cue is available from the start. Keep Spanish corrections
  // separate so the French reader never speaks them as part of the hint.
  const hintText = french ? (matched ? guidance : promptHints.get(props.sentence.id) ?? guidance)
    : hintAnchor?.dataset.translationHint ?? (current?.missingQuestionMark ? questionHint(language)
    : reviewing?.status === 'loading' ? 'Preparando una pista…'
    : reviewing?.text ?? guidance);

  return <>
    <div className="sentence-context">
      <SentenceCueHelp language={language} spanish={props.sentence.spanish} hint={hintText} id={`${id}-hint`} open={hintOpen} setOpen={setHintOpen}
        anchor={hintAnchor} setAnchor={setHintAnchor} disabled={!canHelp} />
      <PracticeMission language={language}>
        {localize('Express the same idea in English, then identify the verb tense.', 'Exprime la même idée en français, puis identifie le temps du verbe.')}
      </PracticeMission>
    </div>
    <section className="sentences-written ll-field" data-status={reviewedAccepted ? 'matched' : current?.status ?? 'empty'} aria-label={localize("Written translation", "Traduction écrite")}>
    <div className="sentences-label-row practice-response-heading">
      <div className="translation-heading">
        <label htmlFor={id} className="translation-label">{localize("English translation", "Traduction en français")}</label>
        {matched && current && <ListenButton language={language} text={current.submittedText}
          localOnly={!current.matchedAlternative || readingKey(language, current.matchedAlternative.text) !== readingKey(language, current.submittedText)} />}
      </div>
    </div>
    <div className="sentences-navigation">
      <WritingLineField textareaRef={field} containerClassName="sentences-written-controls" id={id} lang={language} enterKeyHint="done" value={draft} maxLength={MAX_WRITTEN_TRANSLATION_LENGTH}
        placeholder={localize("Write your translation…", "Écris ta traduction…")} autoComplete="off" autoCorrect="off" autoCapitalize="sentences" spellCheck={false}
        aria-describedby={[current ? `${id}-feedback` : '', canHelp ? `${id}-help-shortcut` : '', hintOpen ? `${id}-hint` : ''].filter(Boolean).join(' ') || undefined}
        aria-keyshortcuts={canHelp ? 'Alt+ArrowDown' : undefined}
        onChange={event => {
          clearFeedback();
          props.onDraftChange(event.target.value.replace(/[\r\n]+/gu, ' '));
        }}
        onCompositionStart={() => {
          composing.current = true;
          setCompositionActive(true);
          clearFeedback();
          props.onInvalidate();
        }}
        onCompositionEnd={() => { composing.current = false; setCompositionActive(false); }}
        onBlur={event => {
          if (event.relatedTarget instanceof Element && event.relatedTarget.closest('[data-skip-written-check]')) return;
          if (!composing.current) onFinalize();
        }}
        onKeyDown={event => {
          if (event.key === 'Tab' && !french) setHintOpen(false);
          if (canHelp && event.altKey && event.key === 'ArrowDown' && !event.nativeEvent.isComposing && !composing.current) {
            event.preventDefault();
            // The input shortcut is independent of hover help on the cue.
            setHintOpen(!hintOpen || (!french && hintAnchor !== event.currentTarget));
            setHintAnchor(event.currentTarget);
          }
          if (event.key === 'Escape' && hintOpen) { event.preventDefault(); event.stopPropagation(); setHintOpen(false); }
          if (event.key === 'Enter' && !event.nativeEvent.isComposing && event.nativeEvent.keyCode !== 229 && !composing.current) {
            event.preventDefault();
            if (props.hint?.retry && current) {
              if (!event.repeat) props.hint.retry();
            } else onFinalize();
          }
        }} />
    </div>
    {props.navigation}
    {french && !current && <button className="ll-button ll-primary sentences-check" type="button" data-skip-written-check
      disabled={!draft.trim() || compositionActive} onClick={() => {
        field.current?.focus({ preventScroll: true });
        if (!composing.current) onFinalize(draft);
      }}><Icon name="check" size={17} />Vérifier</button>}
    {canHelp && <span id={`${id}-help-shortcut`} className="ll-sr-only">{localize('Press Alt+Down Arrow for a translation hint. Press Escape to close it.', 'Appuie sur Alt+Flèche bas pour afficher un indice et sur Échap pour le fermer.')}</span>}
    {notes.length ? <div id={`${id}-feedback`} className="sentences-revision-summary" role="status">
      {notes[0]?.starter ? <strong>Une piste pour continuer</strong> : <>
        <strong>{notes.length === 1 ? '1 point à revoir' : `${notes.length} points à revoir`}</strong>
        <span>Choisis un passage pour le corriger.</span>
        {!props.helpEnabled && notes.length > 1 && <span>Le tuteur IA ne reçoit ton essai que si tu demandes un exemple.</span>}
      </>}
      {reviewing?.retry && <button className="quiet-button" type="button" onClick={reviewing.retry}>Réessayer avec le tuteur</button>}
    </div> : <WrittenFeedback language={language} feedbackId={`${id}-feedback`} hintId={`${id}-hint`} result={current} helpEnabled={props.helpEnabled} hint={props.hint} open={hintOpen} setOpen={setHintOpen}
      onAskTutor={props.onAskTutor}
      onHintAnchor={setHintAnchor} hintAnchor={hintAnchor}
      dictionaryExpanded={dictionaryExpanded} onDictionaryToggle={button => {
        wordButton.current = button;
        setDictionaryExpanded(value => !value);
        setOverviewOffset(undefined);
        setSelectedWord(null);
        setHintOpen(false);
      }}
      dictionaryId={dictionaryId} selectedWord={selectedWord} onCloseDictionary={closeDictionary}
      onSelectWord={(word, button) => {
        wordButton.current = button;
        if (french) setDictionaryExpanded(false);
        setSelectedWord(selectedWord?.offset === word.offset ? null : word);
        setHintOpen(false);
      }} />}
    </section>
    {notes.length > 0 && <FrenchCorrections notes={notes} onEdit={editPassage} draft={draft}
      key={JSON.stringify([draft, props.helpEnabled, notes.map(note => note.text)])}
      sentence={props.sentence} sessionId={props.identity.sessionId} helpEnabled={props.helpEnabled} />}
    {(selectedWord || (french && dictionaryExpanded)) && matched && current && <SentenceDictionaryCard key={selectedWord?.offset ?? 'overview'}
      overviewOffset={dictionaryExpanded ? overviewOffset : undefined} onBrowse={word => {
        if (word) setOverviewOffset(word.offset);
        setSelectedWord(word);
      }}
      id={dictionaryId} selection={selectedWord} draft={current.submittedText} identity={props.identity} sentence={props.sentence} onClose={closeDictionary} />}
  </>;
}

/** French words are selectable as soon as the translation is accepted.
 * The book opens a phrase glossary in French and enables word mode in English. */
function WrittenFeedback({ result, feedbackId, hintId: id, helpEnabled, hint, open, setOpen, onHintAnchor, hintAnchor, language = 'en', dictionaryExpanded, onDictionaryToggle, dictionaryId, selectedWord, onSelectWord, onCloseDictionary, onAskTutor }: Pick<WrittenTranslationProps, 'helpEnabled' | 'hint' | 'language' | 'onAskTutor'> & WordSelection & {
  result: WrittenComparisonResult | undefined; feedbackId: string; hintId: string; open: boolean; setOpen(open: boolean): void;
  onHintAnchor(anchor: HTMLElement): void;
  hintAnchor: HTMLElement | null;
  dictionaryExpanded: boolean; onDictionaryToggle(button: HTMLButtonElement): void; onCloseDictionary(): void;
}) {
  const localize = (english: string, french: string) => language === 'fr' ? french : english;
  const dictionaryLabel = localize('Diccionario', 'Dictionnaire');
  const review = result?.status === 'different' && hint?.status === 'ready' ? hint.review : undefined;
  const matched = result?.status === 'matched' || review?.status === 'accepted';
  const different = result?.status === 'different';
  const canHelp = helpEnabled && review?.status === 'needs-revision';
  const french = language === 'fr';
  const dictionaryEnabled = french || dictionaryExpanded;
  const confirmed = result?.status === 'matched' && !dictionaryEnabled;
  const segments = !confirmed && result ? reviewedFeedbackSegments(result, review) : [];
  return <div className="sentences-written-feedback"
    onKeyDown={event => {
      if (event.key !== 'Escape' || !(open || selectedWord || (french && dictionaryExpanded))) return;
      event.preventDefault(); event.stopPropagation();
      if (open) setOpen(false); else onCloseDictionary();
    }}>
    {matched && <div className="sentences-feedback-heading">
      {french && <strong>Traduction correcte</strong>}
      <button type="button" className="sentences-dictionary-toggle" lang={localize('es', 'fr')} aria-label={dictionaryLabel}
        title={french ? 'Dictionnaire de la phrase' : dictionaryLabel}
        aria-pressed={french ? undefined : dictionaryExpanded} aria-expanded={french ? dictionaryExpanded : undefined}
        aria-controls={french && dictionaryExpanded ? dictionaryId : undefined} onClick={event => onDictionaryToggle(event.currentTarget)}>
        <Icon name="dictionary" size={20} />{french && dictionaryLabel}
      </button>
    </div>}
    {result && <div id={feedbackId} role="status" aria-label={localize('Written translation feedback', 'Résultat de la traduction écrite')} tabIndex={-1}>
      {(matched || different && language !== 'fr') && <div className={`ll-spelling${matched ? ' ll-correct' : ''}`} tabIndex={-1}>
        {matched && <span className="ll-outcome-icon" aria-hidden="true"><Icon name="check" size={16} /></span>}
        {confirmed && localize('Translation checked', 'Traduction vérifiée')}
        {segments.map((segment, index) => {
          const content = segment.gap ? <span className="sentences-missing-text" data-gap lang={localize('es', 'fr')}><span aria-hidden="true">{localize('Falta', 'Manque')}</span><span className="ll-sr-only">{localize('Falta texto', 'Texte manquant')}</span></span> : segment.text;
          if (matched && dictionaryEnabled && !segment.gap) return <span key={index}>
            <DictionaryWords language={language} text={segment.text} dictionaryId={dictionaryId} selectedWord={selectedWord} onSelectWord={onSelectWord} />
          </span>;
          return canHelp && segment.different
            ? <button key={index} type="button" className={`sentences-error-trigger${segment.gap ? '' : ' ll-incorrect'}`} aria-label={localize('Translation hint', 'Indice de traduction')}
              data-translation-hint={segment.hint}
              data-translation-issue={index}
              aria-describedby={open && hintAnchor?.dataset.translationIssue === String(index) ? id : undefined}
              aria-expanded={open && hintAnchor?.dataset.translationIssue === String(index)}
              onPointerEnter={event => { if (event.pointerType === 'mouse') { onHintAnchor(event.currentTarget); setOpen(true); } }}
              onFocus={event => { onHintAnchor(event.currentTarget); setOpen(true); }}
              onClick={event => { onHintAnchor(event.currentTarget); setOpen(true); }}>{content}</button>
            : <span key={index} className={different && segment.different && !segment.gap ? 'll-incorrect' : undefined}>{content}</span>;
        })}
      </div>}
      {matched && !confirmed && <span className="ll-sr-only">{localize('Translation checked.', 'Traduction vérifiée.')}</span>}
      {different && !matched && !canHelp && <div className="sentences-review-status" lang={localize('es', 'fr')} data-review={hint?.status}>
        {result.missingQuestionMark ? questionHint(language) : !helpEnabled
          ? language === 'fr' ? <><span>Cette formulation ne figure pas dans les exemples.</span>
            <button type="button" className="sentences-ask-tutor" onClick={onAskTutor}>
              <Icon name="learning" size={18} />Envoyer cet essai au tuteur IA
            </button></>
            : 'Sin comprobar. Activá la ayuda en Preferencias para revisar otras traducciones.'
          : hint?.status === 'unavailable' ? <><span>{localize('No se pudo revisar esta traducción. Tu texto sigue acá.', 'Impossible de vérifier cette traduction. Ton texte est conservé.')}</span>{hint.retry &&
            <button type="button" className="quiet-button" onClick={event => {
              if (!event.detail) event.currentTarget.closest('.sentences-written')?.querySelector('textarea')?.focus({ preventScroll: true });
              hint.retry?.();
            }}>{localize('Reintentar', 'Réessayer')}</button>}</>
          : review?.status === 'uncertain' ? <span lang="es">{review.hint}</span>
          : localize('Revisando la traducción…', 'Vérification de la traduction…')}
      </div>}
      {result.status === 'too-long' && <p className="ll-field-status">{localize(`Use ${MAX_WRITTEN_TRANSLATION_LENGTH.toLocaleString('en')} characters or fewer.`, `Utilise au maximum ${MAX_WRITTEN_TRANSLATION_LENGTH.toLocaleString('fr')} caractères.`)}</p>}
    </div>}
  </div>;
}
