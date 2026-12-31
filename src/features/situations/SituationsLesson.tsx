import { useLayoutEffect, useRef, useState } from 'react';
import { situationIds, replyLimit, situationChoices, type SituationLanguage, type SituationId } from '../../content/situation-choices';
import photos from '../../../content/fr/situations/asset-ledger.json';
import { Icon } from '../../ui/Icon';
import { useInterfaceSounds } from '../../ui/interface-sounds-context';
import { useWrittenActivity, type WrittenActivityBinding } from '../progress/use-written-activity';
import type { SceneProgress, SituationsSnapshot, WrittenPracticeBinding } from '../progress/written-snapshot';
import { parseWrittenSnapshot } from '../progress/written-snapshot-store';
import { afterReply, newScenes, lineFor, respond, turnFor, writingNote } from './dialogue';
import { situationCourses } from '../../content/situation-course';
import { portuguesePhotoDescriptions } from '../../content/situation-scenes-pt';
import { ReplyForm, RoleIcon } from './RoleControls';
import { useRoleAudio } from './use-role-audio';
import './situations.css';

type Exchange = { line: string; reply: string; note: string | undefined };
const photoFor = (id: SituationId) => photos.assets.find(photo => photo.content_id === id)!;
const finished = (progress: SceneProgress) => progress.answers.length === situationChoices[progress.id].length;

function SceneMenu({ language, current, all, select, onOpen }: {
  language: SituationLanguage; current: SituationId; all: readonly SceneProgress[]; select(id: SituationId): void; onOpen(): void;
}) {
  const pt = language === 'pt';
  const { scenes } = situationCourses[language];
  const dialog = useRef<HTMLDialogElement>(null);
  return <>
    <h2><button type="button" className="role-picker" aria-haspopup="dialog"
      aria-label={scenes[current].title + (pt ? ' · Mudar de situação' : ' · Changer de situation')}
      onClick={() => { onOpen(); dialog.current?.showModal(); }}>
      {scenes[current].title}<Icon name="chevronDown" size={24} />
    </button></h2>
    <dialog className="role-menu" aria-labelledby="role-menu-title" ref={dialog} onClick={event => {
      if (event.target === dialog.current) dialog.current.close();
    }}>
      <div>
        <div className="role-row">
          <h3 id="role-menu-title">{pt ? 'Escolha uma situação' : 'Choisis une situation'}</h3>
          <button type="button" aria-label={pt ? 'Fechar' : 'Fermer'} className="preferences-close" onClick={() => dialog.current?.close()}><Icon name="close" /></button>
        </div>
        {all.map(item => <button key={item.id} type="button" className="role-item" aria-current={current === item.id ? 'true' : undefined}
          onClick={() => { dialog.current?.close(); select(item.id); }}>
          <img alt="" src={photoFor(item.id).thumbnail.src} width="76" height="58" fetchPriority="low" />
          <span>{scenes[item.id].title}
            <small>{finished(item) ? pt ? 'Concluída' : 'Terminée'
              : item.completedBefore ? pt ? 'Já concluída · Em revisão' : 'Déjà terminée · En révision'
              : item.answers.length || item.followUp || item.draft ? (pt ? 'Continuar · Etapa ' : 'À reprendre · Étape ') + (item.answers.length + 1)
              : scenes[item.id].partner}</small>
          </span>
          <Icon name={finished(item) || item.completedBefore ? 'check' : 'arrowRight'} size={20} />
        </button>)}
      </div>
    </dialog>
  </>;
}

function Summary({ language, progress, next, restart, dialogue }: {
  language: SituationLanguage; progress: SceneProgress; next: (() => void) | null; restart(): void; dialogue: Exchange[];
}) {
  const pt = language === 'pt';
  const scene = situationCourses[language].scenes[progress.id];
  const notes = [...new Set(dialogue.flatMap(item => item.note ? [item.note] : []))];
  return <section className="role-summary">
    <h3><Icon name="check" size={22} />{pt ? 'Missão cumprida!' : 'Mission accomplie !'}</h3>
    <div className="role-actions">
      <button className="role-button" type="button" onClick={restart}>{pt ? 'Praticar de novo' : 'Rejouer'}</button>
      {next ? <button className="role-button primary" type="button" onClick={next}>{pt ? 'Próxima cena' : 'Autre scène'}<Icon name="arrowRight" size={19} /></button>
        : <a className="role-button primary" href="#/">{pt ? 'Todas as lições' : 'Toutes les leçons'}<Icon name="arrowRight" size={19} /></a>}
    </div>
    {notes.length > 0 && <div className="role-notes"><h4>{pt ? 'Nas suas respostas' : 'Dans tes réponses'}</h4>
      {notes.map(note => <p key={note}>{note}</p>)}
    </div>}
    <h4>{pt ? 'Para lembrar' : 'À retenir'}</h4>
    <dl>{[[pt ? 'Gramática' : 'Grammaire', scene.grammar], [pt ? 'Vocabulário' : 'Vocabulaire', scene.vocabulary], [pt ? 'Para falar com naturalidade' : 'Pour parler naturellement', scene.natural]].map(([label, explanation]) =>
      <div key={label}><dt>{label}</dt><dd>{explanation}</dd></div>)}</dl>
  </section>;
}

function Conversation({ language, sessionId, progress, all, select, paused, update, activity }: {
  language: SituationLanguage; sessionId: string; progress: SceneProgress; all: readonly SceneProgress[]; select(id: SituationId): void;
  paused: boolean; update(next: SceneProgress): void; activity: WrittenActivityBinding | undefined;
}) {
  const { id, answers, draft } = progress;
  const pt = language === 'pt';
  const scene = situationCourses[language].scenes[id];
  const photo = photoFor(id);
  const step = answers.length;
  const turn = turnFor(progress, language);
  const [dialogue, setDialogue] = useState<Exchange[]>([]);
  const [hint, setHint] = useState('');
  const [dictated, setDictated] = useState<string>();
  const [revision, setRevision] = useState(0);
  const area = useRef<HTMLDivElement>(null);
  const continueTyping = useRef(false);
  const speaking = dictated !== undefined;
  const reply = dictated ?? draft;
  const line = lineFor(progress, language);
  const sounds = useInterfaceSounds();
  const audio = useRoleAudio(sessionId, language, paused, text => {
    if (activity && !activity.canWrite()) return;
    const combined = draft.trim() ? draft.trimEnd() + ' ' + text : text;
    if (combined.length > replyLimit) {
      setHint(pt ? 'O texto e o ditado ultrapassam o limite. Encurte o rascunho e tente novamente.' : 'Le texte et la dictée dépassent la limite. Raccourcis ton brouillon et réessaie.');
      return;
    }
    setDictated(combined);
    setHint('');
  });
  const listening = audio.playing === 'partner';

  // Keep the new line in view, including when a phone keyboard was open.
  useLayoutEffect(() => {
    const panel = area.current?.closest('.lesson-panel');
    if (panel) panel.scrollTop = 0;
    if (continueTyping.current) {
      const field = area.current?.querySelector('textarea');
      field?.focus({ preventScroll: true });
      field?.scrollIntoView({ block: 'nearest' });
      continueTyping.current = false;
    }
  }, [revision, id]);

  function change(next: SceneProgress) {
    if (paused || activity && !activity.canWrite()) return;
    update(next);
  }
  function send(choice?: string) {
    if (!turn || paused || activity && !activity.canWrite()) return;
    const outcome = choice ? { kind: 'advance' as const, answer: choice } : respond(progress, reply, language);
    if (!outcome) return;
    if (outcome.kind === 'retry') {
      setHint((pt ? 'Tente dizer de outra forma. ' : 'Essaie de le dire autrement. ') + outcome.prompt);
      return;
    }
    const recorded = audio.phase === 'review';
    const example = turn.choices.find(item => item.id === choice)?.example;
    const answer = recorded ? pt ? 'Resposta oral · autoavaliação' : 'Réponse orale · autoévaluation'
      : example ? (pt ? 'Resposta guiada · ' : 'Réponse guidée · ') + example : reply.trim();
    continueTyping.current = document.activeElement?.id === 'situation-reply';
    const note = speaking || choice ? undefined : writingNote(answer, language);
    setDialogue(previous => [...previous.slice(-11), { line, reply: answer, note }]);
    const next = afterReply(progress, outcome);
    setHint('');
    setDictated(undefined);
    audio.reset();
    change(next);
    setRevision(value => value + 1);
    if (speaking || recorded) audio.listen(lineFor(next, language));
    else void sounds?.play(finished(next) ? 'success' : 'select');
  }
  function restart() {
    audio.reset();
    setHint('');
    setDialogue([]);
    setDictated(undefined);
    change({ id, answers: [], draft: '', ...((finished(progress) || progress.completedBefore) && { completedBefore: true as const }) });
    setRevision(value => value + 1);
  }
  const start = all.findIndex(item => item.id === id);
  const next = [...all.slice(start + 1), ...all.slice(0, start)].find(item => !finished(item));

  return <div ref={area} className="situations" data-scene={id}>
    <header className="role-heading">
      <SceneMenu language={language} current={id} all={all} select={select} onOpen={audio.reset} />
      <div className="role-progress" role="status">
        <span>{pt ? (turn ? `Etapa ${step + 1} de ${scene.turns.length}` : 'Concluída') : turn ? 'Étape ' + (step + 1) + ' sur ' + scene.turns.length : 'Terminée'}</span>
        <div aria-hidden="true">{scene.turns.map((_, index) => <i key={index} data-current={step >= index} />)}</div>
      </div>
    </header>
    <div className="role-layout">
      <div className="role-context">
        <img className="role-photo" src={photo.src} alt={pt ? portuguesePhotoDescriptions[id] : photo.alt_fr} width="480" height="360"
          srcSet={photo.thumbnail.src + ' 240w, ' + photo.src + ' 960w'}
          sizes="(max-width: 430px) 140px, (max-width: 800px) 210px, 410px" />
        <div>
          <h3><RoleIcon name="target" />{pt ? 'Sua missão' : 'Ta mission'}</h3>
          <p>{scene.mission}</p>
        </div>
      </div>
      <div className="role-conversation">
        <div className="role-row role-partner">
          <h3><img src={'/avatars/' + scene.avatar + '.svg'} width="58" height="58" alt="" />{scene.partner}</h3>
          <button type="button" className="role-listen" disabled={audio.capturing} aria-busy={audio.preparing} aria-label={listening ? pt ? 'Parar' : 'Arrêter' : pt ? 'Ouvir' : 'Écouter'}
            onClick={() => listening ? audio.silence() : audio.listen(line)}>
            <RoleIcon name={listening ? 'stop' : 'listen'} /><span>{audio.preparing ? pt ? 'Preparando…' : 'Préparation…' : listening ? pt ? 'Parar' : 'Arrêter' : pt ? 'Ouvir' : 'Écouter'}</span>
          </button>
        </div>
        <p className="role-bubble" aria-live="polite" aria-atomic="true"><span key={revision}>{line}</span></p>
        {audio.error && <p className="role-guidance" role="alert">{audio.error}</p>}
        {turn ? <ReplyForm language={language} key={revision} turn={turn} reply={reply} audio={audio} prompt={hint} transcript={speaking}
          onEdit={value => {
            setHint('');
            if (speaking) setDictated(value);
            else change({ ...progress, draft: value });
          }}
          onSend={() => send()} onChoice={send} discardDictation={() => { setDictated(undefined); setHint(''); }} />
          : <Summary language={language} progress={progress} dialogue={dialogue} next={next ? () => select(next.id) : null} restart={restart} />}
      </div>
      {(dialogue.length > 0 || step > 0 || progress.followUp) && <div className="role-recap">
        {dialogue.length > 0 && <details>
          <summary>{pt ? 'Reler a conversa' : 'Relire l’échange'}</summary>
          {dialogue.map((exchange, index) => <div key={index}>
            <p><b>{scene.partner}</b> {exchange.line}</p>
            <p><b>{pt ? 'Você' : 'Toi'}</b> {exchange.reply}</p>
          </div>)}
        </details>}
        {turn && <button className="role-link" type="button" onClick={restart}>{pt ? 'Recomeçar' : 'Recommencer'}</button>}
      </div>}
    </div>
  </div>;
}

export function SituationsLesson({ language = 'fr', sessionId, practicePaused, writtenPractice, writtenActivity }: {
  language?: SituationLanguage; sessionId: string; practicePaused: boolean; writtenPractice?: WrittenPracticeBinding; writtenActivity?: WrittenActivityBinding;
}) {
  const activity = useWrittenActivity(sessionId, writtenActivity);
  const userId = writtenPractice?.userId ?? 'local';
  const [snapshot, setSnapshot] = useState<SituationsSnapshot>(() => {
    const initial = parseWrittenSnapshot({ userId, sessionId }, writtenPractice?.initialSnapshot);
    if (initial?.kind === 'situations' && (initial.language ?? 'fr') === language) return initial;
    return { schemaVersion: 1, kind: 'situations', ...(language === 'pt' && { language }), identity: { sessionId, exerciseId: crypto.randomUUID(), generation: 1 },
      userId, current: situationIds[0]!, scenes: newScenes() };
  });
  const latest = useRef(snapshot);
  useLayoutEffect(() => writtenPractice?.register({
    snapshotWrittenPractice: () => latest.current,
    restoreWrittenPractice(value) {
      const loaded = parseWrittenSnapshot({ userId, sessionId }, value);
      if (loaded?.kind !== 'situations' || (loaded.language ?? 'fr') !== language) return false;
      latest.current = loaded;
      setSnapshot(loaded);
      return true;
    },
  }), [sessionId, userId, writtenPractice, language]);
  function save(next: SituationsSnapshot) {
    if (practicePaused || writtenActivity && !writtenActivity.canWrite()) return;
    latest.current = next;
    setSnapshot(next);
    writtenPractice?.onSnapshot?.(next);
  }
  const current = snapshot.scenes.find(item => item.id === snapshot.current)!;
  return <div ref={activity}>
    <Conversation language={language} key={current.id} sessionId={sessionId} progress={current} all={snapshot.scenes} paused={practicePaused} activity={writtenActivity}
      select={id => { if (id !== current.id) save({ ...snapshot, current: id }); }}
      update={next => save({ ...snapshot, scenes: snapshot.scenes.map(item => item.id === next.id ? next : item) })} />
  </div>;
}
