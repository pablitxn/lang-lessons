import { useLayoutEffect, useRef, useState } from 'react';
import { callbackLine, canImprovise, immersive, sceneFor, speakerAt, type Callback } from '../../content/conversations';
import type { Activity, Course, Episode, Line } from '../../content/conversations/types';
import { answerLimit, maxTurns, type ConversationRequest, type Exchange, type Review } from '../../foundation/conversation';
import { copyFor } from '../../ui/course-copy';
import { Icon } from '../../ui/Icon';
import { RoleIcon } from '../situations/RoleControls';
import { ActivityExtras, CaptureControls, Speaker } from './Activities';
import { consultCoach } from './coach';
import { bannedWord, guessed, levelOf, type Mark } from './practice';
import { ReviewPanel } from './Review';
import { useConversationAudio } from './useConversationAudio';

interface SessionProps {
  course: Course;
  activity: Activity;
  id: string;
  variant: number;
  availability: string;
  allowAI: boolean;
  callback: Callback | undefined;
  mark: Mark | undefined;
  remember(value: Callback | undefined): void;
  save(mark: Mark): void;
  shuffle(): void;
  change(scene: Episode): void;
}

export function Session({ course, allowAI, activity, id, variant, callback, mark, save, remember, change, shuffle, availability }: SessionProps) {
  const language = course.language;
  const t = copyFor(language);
  const exercise = course.exercises[activity];
  const scene = sceneFor(course, activity, id, variant)!;
  const deep = immersive(activity);
  const [prior] = useState(() => deep && callback && callback.topic !== id ? callback : undefined);
  const recall = prior && callbackLine(course, prior);
  const audio = useConversationAudio(language, levelOf(activity) === 0);
  const [spoken, setSpoken] = useState(false);
  const [interactive, setInteractive] = useState(false);
  const [history, setHistory] = useState<Exchange[]>([]);
  const [draft, setDraft] = useState('');
  const [improvised, setImprovised] = useState<string>();
  const [reviewing, setReviewing] = useState(false);
  const [tip, setTip] = useState<string>();
  const [feedback, setFeedback] = useState<Review>();
  const [busy, setBusy] = useState<ConversationRequest['kind']>();
  const [failed, setFailed] = useState(false);
  const task = useRef<AbortController>(undefined);
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const retrying = useRef(false);
  const step = history.length;
  const current: Line | undefined = improvised ? [speakerAt(scene, step), improvised] : scene.turns[step];
  const blocked = scene.word && bannedWord(scene.word, draft);
  const canSend = !busy && !audio.capture && !blocked && (!!draft.trim() || !!audio.recording);
  const canContinue = interactive && deep && step + 1 < maxTurns;
  const last = !canContinue && step + 1 >= scene.turns.length;
  const guided = (!deep || !interactive) && step < scene.turns.length;
  const remaining = answerLimit - (draft.trim() ? draft.trim().length + 1 : 0);
  const direct = spoken && !draft.trim() && !last;
  const supportsAI = canImprovise(activity);

  useLayoutEffect(() => () => task.current?.abort(), []);
  useLayoutEffect(() => {
    const body = root.current?.closest('.ll-sheet-body');
    if (!body) return;
    if (reviewing) {
      body.scrollTop = 0;
      root.current?.querySelector<HTMLElement>('.cc-review h4')?.focus({ preventScroll: true });
    } else if (step || retrying.current) {
      root.current?.querySelector('.cc-current')?.scrollIntoView({ block: 'nearest' });
      if (retrying.current) {
        retrying.current = false;
        input.current?.focus();
      }
    }
  }, [reviewing, step]);

  function cancel() {
    task.current?.abort();
    task.current = undefined;
    setBusy(undefined); setFailed(false);
  }

  async function ask(kind: ConversationRequest['kind'], turns: Exchange[]) {
    if (task.current) return;
    const controller = new AbortController();
    task.current = controller;
    setBusy(kind); setFailed(false);
    try {
      const result = await consultCoach({ language, activity, episode: id, variant, history: turns, kind, ...(prior && { callback: prior }) }, controller.signal);
      if (controller.signal.aborted) return;
      if ('line' in result) {
        setHistory(turns); setImprovised(result.line); setTip(result.tip);
        setDraft('');
        if (spoken && !document.hidden) audio.play('prompt-' + turns.length, [[speakerAt(scene, turns.length), result.line]], true);
      } else setFeedback(result);
    } catch {
      if (!controller.signal.aborted) setFailed(true);
    } finally {
      if (task.current === controller) { task.current = undefined; setBusy(undefined); }
    }
  }

  function finish(turns: Exchange[]) {
    cancel(); audio.stop();
    setHistory(turns); setReviewing(true);
  }

  function send(value = draft) {
    if (!current || task.current || (!value.trim() && !audio.recording) || (scene.word && bannedWord(scene.word, value))) return;
    audio.stop();
    const turns = value.trim() ? [...history, { prompt: current[1], answer: value.trim() }] : history;
    if (last || (scene.word && guessed(scene.word, turns.map(item => item.answer)))) return finish(turns);
    if (interactive) { void ask('reply', turns); return; }
    setHistory(turns); setImprovised(undefined); setDraft(''); setTip(undefined);
    if (spoken && !document.hidden) audio.play('prompt-' + turns.length, [scene.turns[turns.length]!], true);
  }

  function toggleSpoken() {
    audio.stop();
    if (!spoken && current) {
      const opening = step === 0 ? scene.opening ?? [] : [];
      const reunion = step === 0 && recall ? [recall] : [];
      audio.play('prompt-' + step, [...reunion, ...opening, current], true);
    }
    setSpoken(!spoken);
  }

  function retry(index: number) {
    cancel(); audio.stop();
    retrying.current = true;
    const turn = history[index]!;
    setDraft(turn.answer);
    setImprovised(scene.turns[index]?.[1] === turn.prompt ? undefined : turn.prompt);
    setHistory(history.slice(0, index));
    setReviewing(false); setFeedback(undefined); setTip(undefined);
  }

  function edit(value: string) {
    cancel();
    setDraft(value);
  }

  const error = failed && <div role="alert" className="cc-warning">
    {t('AI unavailable. Your text is still here.', 'IA indisponible. Ton texte est toujours là.', 'IA indisponível. Seu texto continua aqui.')}
    {!reviewing && <button type="button" className="cc-link" onClick={() => { cancel(); setInteractive(false); }}>
      {t('Switch to guided', 'Passer en mode guidé', 'Usar modo guiado')}
    </button>}
  </div>;

  return <div ref={root} className="cc-session">
    {reviewing ?
      <ReviewPanel allowAI={allowAI} language={language} t={t} activity={activity} scene={scene} history={history} mark={mark} save={save}
        busy={!!busy} error={error} feedback={feedback} ask={() => void ask('review', history)} retry={retry}
        availability={availability} callback={callback} remember={remember} recording={audio.recording} recordingRef={audio.audio}
        repeat={() => change(exercise.episodes.find(item => item.id === id)!)} next={shuffle} />
    : <div className="cc-practice">
      <div className="cc-context">
        <span className="cc-label">{t('Topic', 'Sujet', 'Assunto')}</span>
        <div className="cc-topic-controls">
          <div className="cc-select">
            <select className="cc-topic" aria-label={t('Topic', 'Sujet', 'Assunto')} value={id}
              onChange={event => change(exercise.episodes.find(item => item.id === event.target.value)!)}>
              {exercise.episodes.map(item => <option value={item.id} key={item.id}>{item.title}</option>)}
            </select>
            <span aria-hidden="true">{scene.title}</span>
          </div>
          <button type="button" className="cc-audio" onClick={shuffle} aria-label={t('Random topic', 'Sujet au hasard', 'Assunto aleatório')}>
            <Icon name="shuffle" size={20} />
          </button>
        </div>
        <p className="cc-mission">{scene.mission}</p>
        <ActivityExtras activity={activity} scene={scene} step={step} audio={audio} t={t} />
        {supportsAI && <div className="cc-options">
          {allowAI && <label className="cc-mode">
            <input type="checkbox" role="switch" checked={interactive} disabled={!!audio.capture}
              onChange={event => { cancel(); setInteractive(event.target.checked); }} />
            {t('Improvise with AI', 'Improviser avec l’IA', 'Improvisar com IA')}
          </label>}
          {deep && audio.enabled && <button className="cc-play-scene" type="button" disabled={!!busy || !!audio.capture}
            onClick={toggleSpoken} aria-pressed={spoken}>
            <Icon name="sounds" size={18} />
            {t('Voice mode', 'Mode vocal', 'Modo de voz')}
          </button>}
          {interactive && <small>{t('Sending a turn shares this exchange with OpenAI. Charges may apply.',
            'Chaque envoi partage cet échange avec OpenAI. Des frais sont possibles.',
            'Cada envio compartilha a conversa com a OpenAI. Pode haver cobrança.')}</small>}
          {spoken && <small>{t('Automatic playback on this device', 'Lecture automatique sur cet appareil', 'Leitura automática neste dispositivo')}</small>}
        </div>}
        {audio.remote && audio.enabled && <small className="cc-disclosure">
          {t('Scripted audio uses OpenAI and may incur charges. Improvised lines use your device.',
            'La lecture du scénario via OpenAI peut être facturée. Ton appareil lit les répliques improvisées.',
            'O áudio do roteiro usa OpenAI e pode gerar cobrança. Falas improvisadas usam seu dispositivo.')}
        </small>}
      </div>
      <div className="cc-dialogue">
        <div className="cc-bar">
          <strong>{interactive ? t('AI dialogue', 'Dialogue avec l’IA', 'Diálogo com IA') : t('Guided dialogue', 'Dialogue guidé', 'Diálogo guiado')}</strong>
          {guided && <progress aria-label={t('Turn', 'Tour', 'Rodada')} value={step + 1} max={scene.turns.length} />}
          <span>{guided ? `${step + 1} / ${scene.turns.length}` : t('Turn', 'Tour', 'Rodada') + ' ' + (step + 1)}</span>
        </div>
        {step > 0 && <details className="cc-history" key={step}>
          <summary>{t('Earlier turns', 'Répliques précédentes', 'Falas anteriores')} · {step}</summary>
          {history.map(({ prompt, answer }, i) => <div className="cc-exchange" key={i}>
            <strong>{speakerAt(scene, i)}</strong><p>{prompt}</p><blockquote>{answer}</blockquote>
          </div>)}
        </details>}
        {step > 0 && (tip || scene.versions) && <details className="cc-help" open={activity === 'story'} key={'tip-' + step}>
          <summary>{t('On your last reply', 'Ta dernière réponse', 'Sua última resposta')}</summary>
          {tip ? <p lang="es">{tip}</p> : <blockquote>{scene.versions?.[step - 1]}</blockquote>}
        </details>}
        {step === 0 && recall && <Speaker line={recall} t={t} id="recall" audio={audio} />}
        {step === 0 && activity === 'dinner' && scene.opening?.map((line, i) =>
          <Speaker line={line} key={i} t={t} id={'opening-' + i} audio={audio} />)}
        {current && <form className="cc-current" onSubmit={event => { event.preventDefault(); if (canSend) send(); }}>
          <div aria-live="polite">
            <Speaker key={step} line={current} t={t} id={'prompt-' + step} audio={audio} local={!!improvised} />
          </div>
          <details className="cc-help cc-hint" key={step}>
            <summary><RoleIcon name="bulb" />{t('Hint', 'Indice', 'Dica')}<Icon name="chevronDown" size={15} /></summary>
            <p lang="es">{scene.hint}</p>
          </details>
          <div className="cc-composer">
            <textarea ref={input} rows={3} maxLength={answerLimit} value={draft} readOnly={!!audio.capture}
              placeholder={t('Your reply…', 'Ta réponse…', 'Sua resposta…')}
              aria-label={t('Your reply', 'Ta réponse', 'Sua resposta')}
              onChange={event => edit(event.target.value)} onKeyDown={event => {
                if (event.key === 'Enter' && !event.nativeEvent.isComposing && (event.ctrlKey || event.metaKey)) {
                  event.preventDefault(); if (canSend) send();
                }
              }} />
            {draft.length >= answerLimit - 100 && <small>{draft.length} / {answerLimit}</small>}
            {blocked && <p role="status" className="cc-warning">
              {t('Try a different clue without', 'Essaie un autre indice sans', 'Tente outra pista sem')} “{blocked}”.
            </p>}
            {error}
            {audio.error && <p role="status" className="cc-warning">{audio.error}</p>}
            <div className="cc-actions">
              {!busy && <CaptureControls t={t} audio={audio} direct={direct} remaining={remaining} onText={text => {
                const value = [draft.trim(), text].filter(Boolean).join(' ');
                edit(value);
                if (direct) send(text);
                else input.current?.focus();
              }} />}
              {busy ? <>
                <span role="status">{t('Thinking…', 'Réflexion…', 'Pensando…')}</span>
                <button type="button" className="cc-link" onClick={cancel}>{t('Cancel', 'Annuler', 'Cancelar')}</button>
              </> : !audio.capture && !(direct && audio.canDictate) && <button type="submit" className="cc-primary" disabled={!canSend}>
                {last ? t('Finish & review', 'Terminer et revoir', 'Finalizar e rever') : interactive ? t('Send to AI', 'Envoyer à l’IA', 'Enviar à IA') : t('Continue', 'Continuer', 'Continuar')}
                <Icon name="arrowRight" size={20} />
              </button>}
            </div>
          </div>
          {audio.canDictate && !busy && <small className="cc-disclosure">
            {direct ? t('Your browser may process speech online. “Speak & send” submits your words as soon as you stop speaking.',
              'Ton navigateur peut traiter la voix en ligne. « Parler et envoyer » transmet ton texte dès que tu as fini de parler.',
              'O navegador pode processar a fala online. “Falar e enviar” envia o texto assim que você termina de falar.')
              : t('Your browser may process dictation online. Review the text before sending.',
              'La dictée peut être traitée en ligne par ton navigateur. Relis le texte avant l’envoi.',
              'O navegador pode processar o ditado online. Confira o texto antes de enviar.')}
          </small>}
          {deep && step > 0 && !busy && !audio.capture && !last &&
            <button className="cc-link" type="button" onClick={() => finish(draft.trim() ? [...history, { prompt: current[1], answer: draft.trim() }] : history)}>
              {t('End & review', 'Terminer et revoir', 'Encerrar e rever')}
            </button>}
        </form>}
      </div>
    </div>}
  </div>;
}
