import { useEffect, useId, useRef, useState } from 'react';
import { copyFor } from '../course-copy';
import { languageTags, TIMING, type AttemptRef, type EvidenceResult, type FormGuidance, type LearningLanguage } from '../../contracts';
import { Icon } from '../Icon';
import { attemptKey, currentSpellingResult, spellingSegments } from './presentation';

export interface SpellingFieldProps {
  language?: LearningLanguage;
  label: string;
  value: string;
  /** Allocate a new current attempt on every draft change, before assessment. */
  attempt?: AttemptRef;
  result?: EvidenceResult;
  processing?: boolean;
  inlineSuccess?: boolean;
  helpEnabled?: boolean;
  untimedHelp?: boolean;
  guidance?: Pick<FormGuidance, 'ipa' | 'spanishSoundGuide'> | undefined;
  onChange: (value: string) => void;
  onFinalize: (value: string) => void;
  onActivity?: (activity: { inputFocused: boolean; compositionActive: boolean }) => void;
  onHoldChange?: (id: string, held: boolean) => void;
}

export function SpellingField(props: SpellingFieldProps) {
  const { label, value, attempt, result, processing = false, helpEnabled = false, untimedHelp = false, guidance } = props;
  const text = copyFor(props.language);
  const id = useId();
  const group = useRef<HTMLDivElement>(null);
  const help = useRef<HTMLSpanElement>(null);
  const composing = useRef(false);
  const focused = useRef(false);
  const [compositionActive, setCompositionActive] = useState(false);
  const [engaged, setEngaged] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [offered, setOffered] = useState(false);
  const remaining = useRef<number>(TIMING.helpOfferMs);
  const finalized = useRef('');
  const latest = useRef(props);
  latest.current = props;
  const key = `${attemptKey(attempt)}:${value}`;
  const current = !processing && !compositionActive ? currentSpellingResult(attempt, result, value) : undefined;
  const error = current?.status === 'incorrect';
  const accepted = current?.status === 'accepted';
  const inlineSuccess = accepted && props.inlineSuccess;
  const eligible = helpEnabled && error;
  const offerKey = eligible ? `${attemptKey(current.ref)}:${current.spelling?.submittedText}` : '';

  function finalize() {
    if (`${attemptKey(latest.current.attempt)}:${latest.current.value}` !== key) return;
    if (composing.current || !value.trim() || finalized.current === key) return;
    finalized.current = key;
    latest.current.onFinalize(value);
  }

  function offerHelp() {
    if (eligible && !offered) {
      remaining.current = TIMING.helpOfferMs;
      setOffered(true);
    }
  }

  useEffect(() => {
    if (!value.trim() || compositionActive) return;
    const timer = setTimeout(finalize, TIMING.typingDebounceMs);
    return () => clearTimeout(timer);
    // Callback identity changes do not restart the typing clock.
  }, [key, compositionActive]);

  useEffect(() => {
    remaining.current = TIMING.helpOfferMs;
    setOffered(Boolean(offerKey));
    setGuideOpen(false);
  }, [offerKey]);

  useEffect(() => {
    if (untimedHelp && eligible) setOffered(true);
  }, [untimedHelp, offerKey]);

  useEffect(() => {
    const update = () => setHidden(document.hidden);
    update();
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);

  useEffect(() => {
    if (!eligible || !offered || untimedHelp || guideOpen || engaged || hovered || hidden) return;
    const start = performance.now();
    const timer = setTimeout(() => setOffered(false), remaining.current);
    return () => {
      clearTimeout(timer);
      remaining.current = Math.max(0, remaining.current - (performance.now() - start));
    };
  }, [offerKey, eligible, offered, untimedHelp, guideOpen, engaged, hovered, hidden]);

  useEffect(() => {
    if (!guideOpen || !eligible) return;
    const hold = `${id}-sound-guide`;
    latest.current.onHoldChange?.(hold, true);
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !help.current?.contains(event.target)) closeGuide();
    };
    document.addEventListener('pointerdown', dismiss);
    return () => {
      latest.current.onHoldChange?.(hold, false);
      document.removeEventListener('pointerdown', dismiss);
    };
  }, [id, guideOpen, eligible]);

  useEffect(() => () => latest.current.onActivity?.({ inputFocused: false, compositionActive: false }), []);

  function showGuide() {
    latest.current.onHoldChange?.(`${id}-sound-guide`, true);
    setGuideOpen(true);
  }

  function closeGuide() {
    latest.current.onHoldChange?.(`${id}-sound-guide`, false);
    setGuideOpen(false);
  }

  const status = processing ? text('Checking…', 'Vérification…', 'Verificando…') : accepted ? text('Correct form', 'Forme correcte', 'Forma correta') : error ? props.language === 'pt' ? 'Confira as letras destacadas e as marcas de letras que faltam.' : props.language === 'fr' ? 'Vérifie les lettres surlignées et les marques signalant les lettres manquantes.' : current?.feedback || 'Check the highlighted letters or gap markers.'
    : current?.status === 'uncertain' ? text('Needs clarification. Try checking again.', 'La réponse doit être précisée. Vérifie à nouveau.', 'É preciso esclarecer. Tente verificar novamente.') : '';

  return <div className="ll-field" ref={group}
    onFocusCapture={event => {
      focused.current = true;
      setEngaged(Boolean((event.target as HTMLElement).closest('.ll-sound-help')));
      latest.current.onActivity?.({ inputFocused: true, compositionActive: composing.current });
    }}
    onBlurCapture={event => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
        focused.current = false; setEngaged(false);
        closeGuide();
        latest.current.onActivity?.({ inputFocused: false, compositionActive: composing.current });
      }
    }} onKeyDown={event => {
      if (event.key === 'Escape' && guideOpen) { event.preventDefault(); event.stopPropagation(); closeGuide(); }
    }}>
    <label htmlFor={id}>{label}</label>
    <div className="ll-field-controls">
      {inlineSuccess && <span className="ll-spelling ll-correct ll-field-check" aria-hidden="true">
        <Icon name="check" size={18} />
      </span>}
      {!value && <Icon name="pencil" size={18} className="ll-writing-icon" />}
      <input id={id} lang={languageTags[props.language ?? 'en']} value={value} autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false}
        aria-invalid={error || undefined} aria-describedby={`${id}-status${eligible ? ` ${id}-help-shortcut` : ''}${guideOpen && eligible ? ` ${id}-guide` : ''}`}
        aria-keyshortcuts={eligible ? 'Alt+ArrowDown' : undefined}
        onFocus={offerHelp}
        onChange={event => { finalized.current = ''; props.onChange(event.target.value); }}
        onCompositionStart={() => {
          composing.current = true; setCompositionActive(true);
          latest.current.onActivity?.({ inputFocused: focused.current, compositionActive: true });
        }}
        onCompositionEnd={() => {
          composing.current = false; setCompositionActive(false);
          latest.current.onActivity?.({ inputFocused: focused.current, compositionActive: false });
        }}
        onBlur={event => {
          if (event.relatedTarget instanceof Element && event.relatedTarget.closest('[data-skip-written-check]')) return;
          finalize();
        }}
        onKeyDown={event => {
          if (eligible && event.altKey && event.key === 'ArrowDown' && !event.nativeEvent.isComposing && !composing.current) {
            event.preventDefault(); setOffered(true); if (guideOpen) closeGuide(); else showGuide();
          }
          if (event.key === 'Enter' && !event.nativeEvent.isComposing && !composing.current) { event.preventDefault(); offerHelp(); finalize(); }
        }} />
    </div>
    {current && !inlineSuccess && (accepted || error) && <div className="ll-spelling-feedback">
      <div className={`ll-spelling ${accepted ? 'll-correct' : ''}`} aria-hidden="true" tabIndex={-1}>
        <span className="ll-outcome-icon"><Icon name={accepted ? 'check' : 'alert'} size={16} /></span>
        {spellingSegments(current).map((segment, index) => <span key={index} className={!accepted && segment.incorrect ? 'll-incorrect' : undefined}
          data-gap={segment.gap || undefined}>{segment.text}</span>)}
      </div>
      {eligible && (offered || guideOpen) && <span ref={help} className="ll-sound-help"
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => { setHovered(false); if (!help.current?.contains(document.activeElement)) closeGuide(); }}
        onFocus={showGuide} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) closeGuide(); }}>
        <button className="ll-sound-help-trigger" type="button" aria-label={`${text('Sound help for', 'Aide à la prononciation pour', 'Ajuda de pronúncia para')} ${label}`} tabIndex={-1} title={text('Sound help (Alt+↓ from the answer)', 'Aide à la prononciation (Alt+↓ dans le champ de réponse)', 'Ajuda de pronúncia (Alt + ↓ na resposta)')}
          aria-describedby={guideOpen ? `${id}-guide` : undefined} onMouseEnter={showGuide} onClick={showGuide}>
          <Icon name="help" size={18} />
        </button>
        {guideOpen && <span id={`${id}-guide`} className="ll-guide ll-sound-tooltip" role="tooltip">
          {guidance ? <><span className="ll-sound-tooltip-line"><span className="ll-muted">{text('Phonetics', 'Phonétique', 'Fonética')}</span><span className="ll-sound-quote">{guidance.ipa}</span></span>
            <span className="ll-sound-tooltip-line"><span className="ll-muted">{text('Pronunciation (approx.)', 'Prononciation approximative', 'Pronúncia aproximada')}</span><span className="ll-sound-quote" lang="es">{guidance.spanishSoundGuide}</span></span></>
            : <span>{text('Sound guidance is unavailable. You can ask your coach.', 'Le guide de prononciation est indisponible. Tu peux demander de l’aide au tuteur.', 'A ajuda de pronúncia está indisponível. Você pode perguntar ao tutor.')}</span>}
        </span>}
      </span>}
    </div>}
    {eligible && <span id={`${id}-help-shortcut`} className="ll-sr-only">{text('Press Alt+Down Arrow for sound help. Press Escape to close it.', 'Appuie sur Alt+Flèche bas pour afficher la prononciation et sur Échap pour fermer.', 'Pressione Alt + seta para baixo para ver a ajuda de pronúncia. Pressione Esc para fechar.')}</span>}
    <p className={`ll-field-status${error || accepted || !status ? ' ll-sr-only' : ''}`} id={`${id}-status`} role="status" tabIndex={-1}>{status}{(props.language ?? 'en') === 'en' && !error && current?.feedback ? ` ${current.feedback}` : ''}</p>
  </div>;
}
