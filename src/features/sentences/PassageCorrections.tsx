import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { SentenceEntry } from '../../contracts';
import { Icon } from '../../ui/Icon';
import { SpokenText } from '../../ui/ReadAloud';
import type { PassageNote } from './passage-note';
import { parseTeachingExample, selectedPassage, type TeachingExample } from './teaching-example';
import { requestSentenceHelp } from './use-written-hint';

interface Props {
  notes: readonly PassageNote[];
  onEdit(note: PassageNote): void;
  sentence: SentenceEntry;
  sessionId: string;
  draft: string;
  helpEnabled: boolean;
}

/** This component is scoped to one draft. A new passage cancels a pending
 * example, while reopening a completed example makes no second request. */
export function PassageCorrections({ notes, onEdit, sentence, sessionId, draft, helpEnabled }: Props) {
  const id = useId();
  const language = sentence.language ?? 'fr';
  const pt = language === 'pt';
  const [active, setActive] = useState<number>();
  const [error, setError] = useState('');
  const [examples, setExamples] = useState<Map<number, TeachingExample>>(() => new Map());
  const request = useRef<AbortController | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const activeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => () => request.current?.abort(), []);
  useLayoutEffect(() => {
    const node = panel.current;
    // A slow response must not pull the learner away from the editor.
    if (node && active !== undefined && examples.has(active) && node.closest('li')?.contains(document.activeElement)) {
      node.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }, [active, examples]);

  function showExample(note: PassageNote) {
    request.current?.abort();
    setError('');
    setActive(note.start);
    if (examples.has(note.start)) return;
    const controller = new AbortController();
    request.current = controller;
    const exampleFor = { start: note.start, end: note.start + note.text.length };
    void requestSentenceHelp({ sentenceId: sentence.id, sessionId, draft, exampleFor }, language, controller.signal,
      data => parseTeachingExample(data, sentence.alternatives)).then(result => {
      if (controller.signal.aborted) return;
      if ('error' in result) setError(result.error);
      else setExamples(previous => new Map(previous).set(note.start, result.data));
    });
  }

  function close() {
    request.current?.abort();
    setActive(undefined);
  }

  return <ul className="sentences-corrections" aria-label={pt ? 'Trechos para revisar' : 'Passages à revoir'}>
    {notes.map(note => {
      const open = active === note.start;
      const lesson = examples.get(note.start);
      const panelId = id + '-example-' + note.start;
      const range = { start: note.start, end: note.start + note.text.length };
      return <li key={note.start} onKeyDown={event => {
        if (!open || event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        activeButton.current?.focus();
        close();
      }}>
        <button className="sentences-edit-passage" type="button" onClick={() => onEdit(note)}>
          <span className="sentences-change">
            <span className="ll-sr-only">{pt ? 'Editar ' : 'Modifier '}</span>
            <span className="sentences-passage" data-starter={note.starter}>{note.text}</span>
            {note.correction && <><Icon name="arrowRight" size={16} /><span className="ll-sr-only">{pt ? 'Sugestão ' : 'Suggestion '}</span>
              <strong>{note.correction}</strong></>}
          </span>
          <span className="sentences-reason" lang="es">{note.hint}</span>
          <Icon name="pencil" size={18} />
        </button>
        {selectedPassage(draft, range) === note.text && <div className="sentences-example-control">
          <button type="button" className="sentences-ask-tutor" ref={open ? activeButton : null}
            aria-expanded={open} aria-controls={open ? panelId : undefined}
            onClick={() => open ? close() : showExample(note)}>
            <Icon name="learning" size={18} />
            {pt ? (open ? lesson || error ? 'Ocultar exemplo do tutor de IA' : 'Cancelar'
              : lesson ? 'Rever exemplo' : notes.length > 1 ? 'Exemplo do tutor de IA' : 'Pedir um exemplo ao tutor de IA')
              : open ? lesson || error ? 'Masquer l’exemple du tuteur IA' : 'Annuler'
              : lesson ? 'Revoir l’exemple' : notes.length > 1 ? 'Un exemple du tuteur IA' : 'Demander un exemple au tuteur IA'}
            <span className="ll-sr-only">{pt ? ` para “${note.text}”` : ` pour « ${note.text} »`}</span>
          </button>
          {!helpEnabled && notes.length === 1 && !lesson && !open && <span>{pt ? 'Só esta tentativa será enviada.' : 'Seul cet essai sera envoyé.'}</span>}
        </div>}
        {open && <div id={panelId} ref={panel} className="sentences-tutor-example" aria-live="polite">
          {lesson ? <>
            <p lang="es">{lesson.explanation}</p>
            <div className="sentences-example-pair">
              <SpokenText language={language} text={lesson.example} localOnly />
              <span lang="es">{lesson.translation}</span>
            </div>
            <p lang="es" className="sentences-try-next">{lesson.question}</p>
          </> : error ? <div role="status">{error} <button type="button" className="sentences-ask-tutor"
            onClick={() => showExample(note)}>{pt ? 'Tentar de novo' : 'Réessayer'}</button></div>
            : <span role="status">{pt ? 'O tutor está preparando um exemplo…' : 'Le tuteur prépare un exemple…'}</span>}
        </div>}
      </li>;
    })}
  </ul>;
}
