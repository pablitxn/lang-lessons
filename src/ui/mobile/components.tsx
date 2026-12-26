import { useContext, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { EvidenceLedger, ExerciseIdentity, LessonMode, SentenceStage, LearningLanguage } from '../../contracts';
import { Icon } from '../Icon';
import { useInterfaceSounds } from '../interface-sounds-context';
import { LessonToolsVisible } from './lesson-tools-context';
import { progressItems, STATUS_TEXT } from './presentation';

type ExerciseDirection = 'previous' | 'next';

/** Keep a navigation intent only until the replacement exercise commits. */
export function useExerciseNavigation() {
  const previousButton = useRef<HTMLButtonElement>(null);
  const nextButton = useRef<HTMLButtonElement>(null);
  const pending = useRef<{ direction: ExerciseDirection; focus: boolean } | null>(null);
  function move(action: () => boolean, direction: ExerciseDirection = 'next') {
    pending.current = { direction, focus: document.activeElement instanceof HTMLButtonElement };
    if (!action()) pending.current = null;
  }
  return { previousButton, nextButton, pending, move };
}

export function PracticeLayout({ children, controls, exerciseId, navigation, language = 'en' }: {
  language?: LearningLanguage; children: ReactNode; controls?: ReactNode; exerciseId?: string; navigation?: ReturnType<typeof useExerciseNavigation>;
}) {
  const showTools = useContext(LessonToolsVisible);
  const sounds = useInterfaceSounds();
  const exercise = useRef<HTMLDivElement>(null);
  const previous = useRef(exerciseId);
  const { pending, previousButton, nextButton } = navigation ?? {};
  useLayoutEffect(() => {
    const changed = previous.current !== exerciseId;
    previous.current = exerciseId;
    const element = exercise.current;
    if (!changed || !exerciseId || !element) return;
    element.closest('.lesson-panel')?.scrollTo(0, 0);
    if (!pending?.current) return;
    const intent = pending.current;
    pending.current = null;
    const back = intent.direction === 'previous';
    void sounds?.play(back ? 'back' : 'navigate');
    if (intent.focus && document.activeElement === document.body) {
      const prior = previousButton?.current;
      const target = back && prior && !prior.disabled ? prior : nextButton?.current;
      target?.focus({ preventScroll: true });
    }
    if (!element.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const arrival = element.animate([
      { transform: `translateX(${back ? -8 : 8}px)`, opacity: .72 },
      { transform: 'none', opacity: 1 },
    ], { duration: 145, easing: 'cubic-bezier(.2,.8,.2,1)' });
    return () => arrival.cancel();
  }, [exerciseId, pending, previousButton, nextButton, sounds]);
  return <div className="ll-mobile">
    <div className="ll-exercise" ref={exercise}>{children}</div>
    {showTools && controls && <footer className="ll-dock" aria-label={language === 'fr' ? 'Outils de la leçon' : 'Lesson tools'}>{controls}</footer>}
  </div>;
}

export function ExerciseCue({ image, base, spanish, imageInfo }: {
  image?: { src: string; alt: string; attribution?: string };
  base?: string; spanish?: string; imageInfo?: ReactNode;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [image?.src]);
  return <div className="ll-cue">
    {image && <figure>{!failed ? <img src={image.src} alt={image.alt} onError={() => setFailed(true)} />
      : <p role="status">The picture is unavailable. Your progress is safe.</p>}
      {imageInfo && <figcaption>{imageInfo}</figcaption>}</figure>}
    {base !== undefined && <><p className="ll-kicker">Supplied base form</p><p className="ll-base">{base}</p></>}
    {spanish !== undefined && <p className="ll-spanish" lang="es">{spanish}</p>}
  </div>;
}

const statusIcons = {
  accepted: 'check',
  incorrect: 'alert',
  uncertain: 'help',
  processing: 'pending',
  'not-attempted': 'pending',
} as const;

export function ObligationProgress({ mode, identity, evidence, language = 'en' }: { mode: LessonMode; identity: ExerciseIdentity; evidence: EvidenceLedger; language?: LearningLanguage }) {
  const text = (en: string, fr: string) => language === 'fr' ? fr : en;
  const statuses = language === 'fr' ? { 'not-attempted': 'À faire', processing: 'Vérification en cours', uncertain: 'À préciser', incorrect: 'Réessaie', accepted: 'Validé' } : STATUS_TEXT;
  const items = progressItems(mode, identity, evidence, language);
  const accepted = items.filter(item => item.status === 'accepted').length;
  const groups = mode === 'sentence' ? [{ title: text('Translation and explanation', 'Traduction et explication'), items }]
    : [
      { title: text('Meaning', 'Sens'), items: items.filter(item => item.obligation === 'meaning') },
      { title: text('Pronunciation', 'Prononciation'), items: items.filter(item => item.obligation.startsWith('pronunciation:')) },
      { title: text('Original sentences', 'Tes phrases'), items: items.filter(item => item.obligation.startsWith('sentence:')) },
      { title: text('Spelling', 'Orthographe'), items: items.filter(item => item.obligation.startsWith('spelling:')) },
    ];
  return <section className="ll-progress" aria-label={text('Your progress', 'Ta progression')}>
    <h3>{text('Your progress', 'Ta progression')}</h3>
    <p className="ll-progress-count">{accepted} <span>{text('of', 'sur')} {items.length} {text('requirements accepted', 'objectifs atteints')}</span></p>
    <progress value={accepted} max={items.length} aria-label={text('Accepted requirements', 'Objectifs atteints')} />
    {groups.map(group => <details key={group.title} className="ll-obligations"><summary>{group.title}
      <span>{group.items.filter(item => item.status === 'accepted').length} / {group.items.length}</span></summary>
      <ul>{group.items.map(item => <li key={item.obligation}>
        <span className={item.status === 'accepted' ? 'll-correct' : undefined} aria-hidden="true">
          <Icon name={statusIcons[item.status]} size={16} />
        </span>
        <div>{item.label}<span className="ll-obligation-state">{statuses[item.status]}</span>
          {item.feedback && <p>{item.feedback}</p>}</div>
      </li>)}</ul>
    </details>)}
  </section>;
}

export interface ReferenceTableProps {
  language?: LearningLanguage;
  title: string;
  caption: string;
  columns: readonly string[];
  rows: readonly (readonly ReactNode[])[];
  onHoldChange: (id: string, held: boolean) => void;
  /** Passed session controls remain reachable inside the modal sheet. */
  controls?: ReactNode;
}

export interface LessonDialogProps {
  title: string;
  triggerLabel: string;
  closeLabel: string;
  children: ReactNode;
  onHoldChange: (id: string, held: boolean) => void;
  controls?: ReactNode;
  triggerIcon?: 'progress' | 'reference';
  triggerText?: string;
}

export function LessonDialog({ title, triggerLabel, closeLabel, children, onHoldChange, controls, triggerIcon, triggerText }: LessonDialogProps) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const sounds = useInterfaceSounds();
  const latestHold = useRef(onHoldChange);
  latestHold.current = onHoldChange;
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    latestHold.current(id, true);
    dialog.current?.showModal();
    return () => { dialog.current?.close(); latestHold.current(id, false); };
  }, [open, id]);
  function close() {
    void sounds?.play('back');
    dialog.current?.close();
    setOpen(false);
    // The native close event is queued. A second focus there would steal the
    // learner's next keyboard action, or even close a newly reopened sheet.
    trigger.current?.focus();
  }
  return <div className="ll-reference">
    <button ref={trigger} type="button" className={triggerIcon ? 'll-button ll-tool-button' : 'll-button'} aria-label={triggerLabel}
      aria-haspopup="dialog" aria-expanded={open} aria-controls={id}
      onClick={() => { void sounds?.play('navigate'); latestHold.current(id, true); setOpen(true); }}>
      {triggerIcon && <span className="ll-tool-icon"><Icon name={triggerIcon} size={26} /></span>}
      <span>{triggerText ?? triggerLabel}</span>
    </button>
    <dialog className="ll-sheet" ref={dialog} id={id} aria-labelledby={`${id}-title`} onCancel={event => { event.preventDefault(); close(); }}
      onClose={event => { if (!event.currentTarget.open) setOpen(false); }}>
      <div className="ll-sheet-heading">
        <h3 id={`${id}-title`}>{title}</h3>
        <button type="button" className="ll-button ll-sheet-close" aria-label={closeLabel} title={closeLabel} onClick={close}>
          <Icon name="close" size={20} />
        </button>
      </div>
      {open && <div className="ll-sheet-body">
        {children}
        {controls && <div className="ll-sheet-controls">{controls}</div>}
      </div>}
    </dialog>
  </div>;
}

export function ProgressDialog({ mode, identity, evidence, onHoldChange, controls, children, language = 'en' }: {
  mode: LessonMode; identity: ExerciseIdentity; evidence: EvidenceLedger; language?: LearningLanguage;
  onHoldChange: LessonDialogProps['onHoldChange']; controls?: ReactNode; children?: ReactNode;
}) {
  return <LessonDialog title={language === 'fr' ? 'Progression dans la leçon' : 'Lesson progress'} triggerLabel={language === 'fr' ? 'Ta progression' : 'Your progress'} triggerText={language === 'fr' ? 'Progression' : 'Progress'} triggerIcon="progress"
    closeLabel={language === 'fr' ? 'Fermer la progression' : 'Close progress'} onHoldChange={onHoldChange} controls={controls}>
    {children}
    <ObligationProgress language={language} mode={mode} identity={identity} evidence={evidence} />
  </LessonDialog>;
}

export function ReferenceTable({ title, caption, columns, rows, onHoldChange, controls, language = 'en' }: ReferenceTableProps) {
  return <LessonDialog title={title} triggerLabel={language === 'fr' ? 'Tableau de référence' : 'Reference table'} triggerText={language === 'fr' ? 'Référence' : 'Reference'} triggerIcon="reference"
    closeLabel={language === 'fr' ? 'Fermer le tableau' : 'Close table'} onHoldChange={onHoldChange} controls={controls}>
      <div className="ll-table-scroll" role="region" aria-label={caption} tabIndex={0}>
        <table><caption>{caption}</caption><thead><tr>{columns.map((column, index) => <th scope="col" key={index}>{column}</th>)}</tr></thead>
          <tbody>{rows.map((row, index) => <tr key={index}>{row.map((cell, column) => column === 0
            ? <th scope="row" key={column}>{cell}</th> : <td key={column}>{cell}</td>)}</tr>)}</tbody></table>
      </div>
  </LessonDialog>;
}

export function SentencePrompt({ stage, onHint, onNext, showHint = true, language = 'en' }: { stage: SentenceStage; onHint: () => void; onNext: () => void; showHint?: boolean; language?: LearningLanguage }) {
  const text = (en: string, fr: string) => language === 'fr' ? fr : en;
  if (stage === 'translation' && !showHint) return null;
  return <section className="ll-sentence-stage" aria-label={text('Current sentence stage', 'Étape de l’exercice')}>
    {stage !== 'translation' && <p role="status">{stage === 'explanation'
      ? text('Translation accepted. Name the tense and explain its structure, meaning, and why it fits.', 'Traduction validée. Nomme le temps employé, explique sa formation, son sens et pourquoi il convient ici.') : text('Translation and explanation accepted.', 'Traduction et explication validées.')}</p>}
    {stage === 'complete' ? <button type="button" className="ll-button ll-primary ll-next" aria-label={text('Next exercise', 'Exercice suivant')} title={text('Next exercise', 'Exercice suivant')} onClick={onNext}><Icon name="arrowRight" /></button>
      : showHint && <button type="button" className="ll-button" onClick={onHint}>{text('Ask voice coach for a hint', 'Demander un indice au tuteur')}</button>}
  </section>;
}
