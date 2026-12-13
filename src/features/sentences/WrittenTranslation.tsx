import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { TIMING, type ExerciseIdentity, type LearningLanguage, type SentenceEntry } from '../../contracts';
import { MAX_WRITTEN_TRANSLATION_LENGTH, reviewedFeedbackSegments, type WrittenComparisonResult } from './written-comparison';
import type { WrittenHintState } from './use-written-hint';
import { Icon } from '../../ui/Icon';
import { WritingLineField } from '../../ui/writing/WritingLineField';
import './written-translation.css';
import { SentenceCueHelp } from './SentenceCueHelp';
import { SentenceDictionaryCard } from './SentenceDictionaryCard';

const questionHint = 'Revisá el signo final para que la frase se lea como pregunta.';
const uncheckedHint = 'Sin comprobar. Activá la ayuda en Preferencias para revisar otras traducciones.';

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
  hint: Omit<WrittenHintState, 'key'> | undefined;
}

/** Written comparison is independent of the lesson's audio evidence. */
export function WrittenTranslation(props: WrittenTranslationProps) {
  const language = props.language ?? props.sentence.language ?? 'en';
  const localize = (english: string, spanish: string) => language === 'fr' ? spanish : english;
  const id = useId();
  const { draft, result, onFinalize } = props;
  const [compositionActive, setCompositionActive] = useState(false);
  const [hintOpen, setHintOpen] = useState(false);
  const [hintAnchor, setHintAnchor] = useState<HTMLElement | null>(null);
  const [dictionaryEnabled, setDictionaryEnabled] = useState(false);
  const [selectedWord, setSelectedWord] = useState<string | null>(null);
  const wordButton = useRef<HTMLButtonElement | null>(null);
  const dictionaryId = `${id}-dictionary`;
  const composing = useRef(false);
  function closeDictionary() {
    setSelectedWord(null);
    wordButton.current?.focus();
  }
  function clearFeedback() {
    setHintOpen(false);
    setHintAnchor(null);
    setSelectedWord(null);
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
  const reviewedAccepted = current?.status === 'different' && props.hint?.review?.status === 'accepted';
  const canHelp = !compositionActive;
  useEffect(() => { setHintOpen(false); }, [props.helpEnabled]);
  const guidance = reviewedAccepted ? 'Tu traducción es válida. Ahora podés identificar su tiempo verbal.' : current?.status === 'matched'
    ? 'La traducción coincide con una opción de referencia. Podés identificar el tiempo verbal y explorar otras maneras de decirlo.'
    : 'Leé la frase completa: ¿quién realiza la acción y cuándo ocurre? Traducí su significado sin copiar el orden de las palabras del español.';
  const hintText = hintAnchor?.dataset.translationHint ?? (current?.missingQuestionMark ? questionHint : props.helpEnabled && current?.status === 'different'
    ? !props.hint || props.hint.status === 'loading' ? 'Preparando una pista…'
      : props.hint.text
    : guidance);

  return <>
    <SentenceCueHelp spanish={props.sentence.spanish} hint={hintText} id={`${id}-hint`} open={hintOpen} setOpen={setHintOpen}
      anchor={hintAnchor} setAnchor={setHintAnchor} disabled={!canHelp} />
    <section className="sentences-written ll-field" data-status={reviewedAccepted ? 'matched' : current?.status ?? 'empty'} aria-label={localize("Written translation", "Traducción escrita")}>
    <label htmlFor={id} className="translation-label">{localize("English translation", "Traducción al francés")}</label>
    <div className="sentences-navigation">
      <WritingLineField containerClassName="sentences-written-controls" id={id} lang={language} enterKeyHint="done" value={draft} maxLength={MAX_WRITTEN_TRANSLATION_LENGTH}
        placeholder={localize("Write your translation…", "Escribí tu traducción…")} autoComplete="off" autoCorrect="off" autoCapitalize="sentences" spellCheck={false}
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
          if (event.key === 'Tab') setHintOpen(false);
          if (canHelp && event.altKey && event.key === 'ArrowDown' && !event.nativeEvent.isComposing && !composing.current) {
            event.preventDefault(); setHintAnchor(event.currentTarget); setHintOpen(previous => !previous);
          }
          if (event.key === 'Escape' && hintOpen) { event.preventDefault(); event.stopPropagation(); setHintOpen(false); }
          if (event.key === 'Enter' && !event.nativeEvent.isComposing && event.nativeEvent.keyCode !== 229 && !composing.current) {
            event.preventDefault();
            if (props.hint?.retry && current) {
              if (!event.repeat) props.hint.retry();
            } else onFinalize();
          }
        }} />
    {props.navigation}
    </div>
    {canHelp && <span id={`${id}-help-shortcut`} className="ll-sr-only">{localize('Press Alt+Down Arrow for a translation hint. Press Escape to close it.', 'Presioná Alt+Flecha abajo para ver una pista. Escape la cierra.')}</span>}
    <WrittenFeedback language={language} feedbackId={`${id}-feedback`} hintId={`${id}-hint`} result={current} helpEnabled={props.helpEnabled} hint={props.hint} open={hintOpen} setOpen={setHintOpen}
      onHintAnchor={setHintAnchor} hintAnchor={hintAnchor}
      dictionaryEnabled={dictionaryEnabled} onDictionaryToggle={() => { setDictionaryEnabled(value => !value); setSelectedWord(null); setHintOpen(false); }}
      dictionaryId={dictionaryId} selectedWord={selectedWord} onCloseDictionary={closeDictionary}
      onSelectWord={(word, button) => {
        wordButton.current = button;
        setSelectedWord(selectedWord === word ? null : word);
        setHintOpen(false);
      }} />
    </section>
    {selectedWord && dictionaryEnabled && current && <SentenceDictionaryCard key={`${current.submittedText}:${selectedWord}`}
      id={dictionaryId} word={selectedWord} draft={current.submittedText} identity={props.identity} sentence={props.sentence} onClose={closeDictionary} />}
  </>;
}

interface WordSelection {
  dictionaryId: string;
  selectedWord: string | null;
  onSelectWord(word: string, button: HTMLButtonElement): void;
}

/** Annotation retains the submitted wording; dictionary mode turns whole words into controls. */
function WrittenFeedback({ result, feedbackId, hintId: id, helpEnabled, hint, open, setOpen, onHintAnchor, hintAnchor, language = 'en', dictionaryEnabled, onDictionaryToggle, dictionaryId, selectedWord, onSelectWord, onCloseDictionary }: Pick<WrittenTranslationProps, 'helpEnabled' | 'hint' | 'language'> & WordSelection & {
  result: WrittenComparisonResult | undefined; feedbackId: string; hintId: string; open: boolean; setOpen(open: boolean): void;
  onHintAnchor(anchor: HTMLElement): void;
  hintAnchor: HTMLElement | null;
  dictionaryEnabled: boolean; onDictionaryToggle(): void; onCloseDictionary(): void;
}) {
  const localize = (english: string, spanish: string) => language === 'fr' ? spanish : english;
  const review = result?.status === 'different' && hint?.status === 'ready' ? hint.review : undefined;
  const matched = result?.status === 'matched' || review?.status === 'accepted';
  const different = result?.status === 'different';
  const canHelp = helpEnabled && review?.status === 'needs-revision';
  const confirmed = result?.status === 'matched' && !dictionaryEnabled;
  const segments = !confirmed && result ? reviewedFeedbackSegments(result, review) : [];
  return <div className="sentences-written-feedback"
    onKeyDown={event => {
      if (event.key !== 'Escape' || !(open || selectedWord)) return;
      event.preventDefault(); event.stopPropagation();
      if (open) setOpen(false); else onCloseDictionary();
    }}>
    {(matched || different) && <div className="sentences-feedback-heading">
      <button type="button" className="sentences-dictionary-toggle" lang="es" aria-label="Diccionario" title="Diccionario" aria-pressed={dictionaryEnabled} onClick={onDictionaryToggle}>
        <Icon name="dictionary" size={20} />
      </button>
    </div>}
    {result && <div id={feedbackId} role="status" aria-label={localize('Written translation feedback', 'Resultado de la traducción escrita')} tabIndex={-1}>
      {(matched || different) && <div className={`ll-spelling${matched ? ' ll-correct' : ''}`} tabIndex={-1}>
        {matched && <span className="ll-outcome-icon" aria-hidden="true"><Icon name="check" size={16} /></span>}
        {confirmed && localize('Translation checked', 'Traducción comprobada')}
        {segments.map((segment, index) => {
          const content = segment.gap ? <span className="sentences-missing-text" data-gap lang="es"><span aria-hidden="true">Falta</span><span className="ll-sr-only">Falta texto</span></span> : segment.text;
          if (dictionaryEnabled && !segment.gap) return <span key={index} className={different && segment.different ? 'll-incorrect' : undefined}>
            <DictionaryWords text={segment.text} dictionaryId={dictionaryId} selectedWord={selectedWord} onSelectWord={onSelectWord} />
          </span>;
          return canHelp && segment.different
            ? <button key={index} type="button" className={`sentences-error-trigger${segment.gap ? '' : ' ll-incorrect'}`} aria-label={localize('Translation hint', 'Pista para la traducción')}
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
      {matched && !confirmed && <span className="ll-sr-only">{localize('Translation checked.', 'Traducción comprobada.')}</span>}
      {different && !matched && !canHelp && <div className="sentences-review-status" lang="es" data-review={hint?.status}>
        {result.missingQuestionMark ? questionHint : !helpEnabled ? uncheckedHint
          : hint?.status === 'unavailable' ? <><span>No se pudo revisar esta traducción. Tu texto sigue acá.</span>{hint.retry &&
            <button type="button" className="quiet-button" onClick={event => {
              if (!event.detail) event.currentTarget.closest('.sentences-written')?.querySelector('textarea')?.focus({ preventScroll: true });
              hint.retry?.();
            }}>Reintentar</button>}</>
          : review?.status === 'uncertain' ? 'Sin comprobar. Consultá la pista para revisar la frase.'
          : 'Revisando la traducción…'}
      </div>}
      {result.status === 'too-long' && <p className="ll-field-status">{localize(`Use ${MAX_WRITTEN_TRANSLATION_LENGTH.toLocaleString('en')} characters or fewer.`, `Usá ${MAX_WRITTEN_TRANSLATION_LENGTH.toLocaleString('es')} caracteres o menos.`)}</p>}
    </div>}
  </div>;
}

function DictionaryWords({ text, dictionaryId, selectedWord, onSelectWord }: WordSelection & { text: string }) {
  const parts: ReactNode[] = []; let offset = 0;
  for (const match of text.matchAll(/[\p{L}\p{M}]+(?:['’\-][\p{L}\p{M}]+)*/gu)) {
    const index = match.index!; const word = match[0];
    parts.push(text.slice(offset, index));
    parts.push(word.length <= 80 ? <button type="button" key={index} className="sentence-dictionary-word" aria-label={`Consultar ${word}`}
      aria-expanded={selectedWord === word} aria-controls={selectedWord === word ? dictionaryId : undefined}
      onClick={event => onSelectWord(word, event.currentTarget)}>{word}</button> : word);
    offset = index + word.length;
  }
  parts.push(text.slice(offset));
  return <>{parts}</>;
}
