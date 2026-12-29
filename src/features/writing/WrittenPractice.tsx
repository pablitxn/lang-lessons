import { useEffect, useId, useRef, useState } from 'react';
import { languageTags, MAX_WRITTEN_COACHING_LENGTH, type ExerciseIdentity, type LearningLanguage } from '../../contracts';
import { CharacterCount } from '../../ui/writing/CharacterCount';
import { Icon } from '../../ui/Icon';
import { LoadingStatus } from '../../ui/LoadingStatus';
import { Notice } from '../../ui/Notice';
import { WritingLineField } from '../../ui/writing/WritingLineField';
import { useWrittenCoaching } from './use-written-coaching';
import { WrittenCoachingResult } from './WrittenCoachingResult';
import { ListenButton, SpokenText } from '../../ui/ReadAloud';
import './written-practice.css';

interface WrittenPracticeCommonProps {
  identity: ExerciseIdentity;
  /** Changes when the accepted answer or other local writing context is replaced. */
  scope: string;
  language: LearningLanguage;
  title: string;
  fieldLabel: string;
  placeholder: string;
  pendingMessage: string;
  reference: { label: string; text: string; inline?: boolean; className?: string; localOnly?: boolean };
  className?: string;
}
export type WrittenPracticeProps = WrittenPracticeCommonProps & (
  | { endpoint: '/api/realtime/verb-writing'; context: { verbId: string } }
  | { endpoint: '/api/realtime/sentence-rewrite'; context: { sentenceId: string } }
);

/** The same optional composer owns draft and request lifetime in every lesson. */
export function WrittenPractice(props: WrittenPracticeProps) {
  const { identity, endpoint, context, scope } = props;
  const key = JSON.stringify([identity.sessionId, identity.exerciseId, identity.generation, endpoint, context, scope]);
  return <WrittenPracticeForm key={key} {...props} />;
}

function WrittenPracticeForm(props: WrittenPracticeProps) {
  const { identity, language, title, fieldLabel, placeholder, pendingMessage, reference } = props;
  const id = useId();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [composing, setComposing] = useState(false);
  const composition = useRef(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const { state, reset, submit } = useWrittenCoaching(props.endpoint, { identity, ...props.context }, language);
  const pending = state.status === 'pending';
  const checked = state.status === 'ready' && state.draft === draft;
  const canSubmit = Boolean(draft.trim()) && draft.length <= MAX_WRITTEN_COACHING_LENGTH && !pending && !checked && !composing;
  useEffect(() => { if (open) field.current?.focus(); }, [open]);

  function check() {
    if (composition.current || !canSubmit) return;
    void submit(draft);
  }

  return <section className={`writing-practice verb-sentence-practice${props.className ? ` ${props.className}` : ''}`} lang={language === 'en' ? 'es' : languageTags[language]} aria-label={title}>
    <button type="button" className="writing-practice-toggle verb-practice-toggle" aria-expanded={open} aria-controls={open ? `${id}-body` : undefined}
      onClick={() => { if (open) reset(); setOpen(previous => !previous); }}>
      <span className="writing-practice-icon verb-practice-icon" aria-hidden="true"><Icon name="pencil" size={19} /></span>
      <span className="writing-practice-title verb-practice-title">{title}</span>
      <Icon name="chevronDown" className="writing-practice-chevron verb-practice-chevron" size={18} />
    </button>
    {open && <div id={`${id}-body`} className="writing-practice-body verb-practice-body">
      <div className={`writing-practice-reference${reference.inline ? ' writing-practice-reference-inline' : ''}${reference.className ? ` ${reference.className}` : ''}`}>
        <span>{reference.label}</span>
        <blockquote lang={languageTags[language]}><SpokenText language={language} text={reference.text} localOnly={reference.localOnly ?? false} /></blockquote>
      </div>
      <form aria-busy={pending} onSubmit={event => { event.preventDefault(); check(); }}>
        <label className="writing-practice-sr-only" htmlFor={`${id}-draft`}>{fieldLabel}</label>
        <WritingLineField textareaRef={field} id={`${id}-draft`} lang={languageTags[language]} value={draft} maxLength={MAX_WRITTEN_COACHING_LENGTH}
          placeholder={placeholder} aria-describedby={state.status === 'error' ? `${id}-error` : undefined}
          aria-keyshortcuts="Control+Enter Meta+Enter" autoComplete="off" spellCheck={false}
          onChange={event => { reset(); setDraft(event.target.value); }}
          onCompositionStart={() => { composition.current = true; setComposing(true); reset(); }}
          onCompositionEnd={() => { composition.current = false; setComposing(false); }}
          onKeyDown={event => {
            if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && !event.nativeEvent.isComposing && event.nativeEvent.keyCode !== 229) {
              event.preventDefault(); check();
            }
          }} />
        <div className="writing-practice-actions verb-practice-actions">
          <CharacterCount language={language} count={draft.length} maxLength={MAX_WRITTEN_COACHING_LENGTH} />
          {checked && state.feedback.status === 'correct' && <ListenButton localOnly language={language} text={draft} />}
          <button type="submit" className="writing-practice-submit verb-practice-submit" disabled={!canSubmit}>
            {language === 'pt' ? pending ? 'Corrigindo…' : 'Corrigir' : language === 'fr' ? pending ? 'Correction…' : 'Corriger' : pending ? 'Corrigiendo…' : 'Corregir'}
          </button>
        </div>
      </form>
      {pending && <div className="writing-practice-announcement verb-practice-announcement"><LoadingStatus>{pendingMessage}</LoadingStatus></div>}
      {state.status === 'error' && <Notice id={`${id}-error`} tone="warning" className="writing-practice-error verb-practice-error" role="alert">{state.message}</Notice>}
      {checked && <WrittenCoachingResult feedback={state.feedback} draft={draft} language={language} />}
    </div>}
  </section>;
}
