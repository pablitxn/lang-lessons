import { useState } from 'react';
import { Icon } from '../../ui/Icon';
import { ListenButton, SpokenText } from '../../ui/ReadAloud';
import { replyLimit, type SituationLanguage } from '../../content/situation-choices';
import type { Turn } from '../../content/situation-scenes';
import type { RoleAudio } from './use-role-audio';

const icons = {
  listen: <><path d="M3 9h4l5-4v14l-5-4H3z" fill="currentColor" /><path d="M16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14" /></>,
  mic: <><rect x="9" y="2" width="6" height="13" rx="3" /><path d="M5 11a7 7 0 0 0 14 0m-7 7v4m-3 0h6" /></>,
  send: <path d="m2 10 19-7-7 19-2.8-8.8L21 3l-10.7 8.6z" fill="currentColor" />,
  stop: <rect x="5" y="5" width="14" height="14" rx="2" fill="currentColor" />,
  bulb: <><path d="M9 18c0-5-4-4-4-9a7 7 0 1 1 14 0c0 5-4 4-4 9H9Zm1 3h4" /><path d="M12 17v-6m-2-2 2 2 2-2" strokeWidth="1.5" /></>,
  target: <><circle cx="11" cy="13" r="9" /><circle cx="11" cy="13" r="5" /><path d="M11 13 21 3m-4 4V3l3-2v3h3l-2 3z" /></>,
};

export function RoleIcon({ name }: { name: keyof typeof icons }) {
  return <svg className={'role-icon role-glyph-' + name} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" aria-hidden="true">{icons[name]}</svg>;
}

function MeaningOptions({ language, turn, onChoice }: { language: SituationLanguage; turn: Turn; onChoice(id: string): void }) {
  return <div className="role-meanings">
    {turn.choices.map(option => <div key={option.id} className="role-example">
      <button className="role-choice" type="button" onClick={() => onChoice(option.id)}>
        {option.example}<Icon name="arrowRight" size={18} />
      </button>
      <ListenButton language={language} text={option.example} />
    </div>)}
  </div>;
}

function VoiceReply({ language, audio, turn, onChoice }: { language: SituationLanguage; audio: RoleAudio; turn: Turn; onChoice(id: string): void }) {
  const pt = language === 'pt';
  const { phase, hasDictation, hasRecording } = audio;
  const replaying = audio.playing === 'learner';
  return <div className="role-voice">
    {phase === 'choose' ? <>
      {hasDictation && <p>{pt ? 'O ditado do navegador pode processar sua voz on-line. Você poderá conferir o texto antes de enviar.' : 'La dictée de ton navigateur peut traiter ta voix en ligne. Tu pourras vérifier le texte avant de l’envoyer.'}</p>}
      {hasRecording && <p>{pt ? 'Grave sua voz neste dispositivo para ouvir e comparar sua resposta com um exemplo.' : 'Pour t’écouter et comparer ta réponse à un exemple, enregistre-toi sur cet appareil.'}</p>}
      {!hasRecording && !hasDictation && <p>{pt ? 'Seu navegador não oferece ditado nem gravação. Você pode usar o microfone do teclado.' : 'Ton navigateur ne propose ni dictée ni enregistrement. Tu peux utiliser le micro de ton clavier.'}</p>}
      <div className="role-actions">
        {hasDictation && <button className="role-button primary" type="button" onClick={() => audio.begin('dictate')}><RoleIcon name="mic" />{pt ? 'Ditar' : 'Dicter'}</button>}
        {hasRecording && <button className="role-button" type="button" onClick={() => audio.begin('record')}>{pt ? 'Gravar minha voz' : 'M’enregistrer'}</button>}
      </div>
    </> : phase === 'review' ? <>
      <div className="role-actions">
        <button type="button" className="role-button" onClick={audio.replay}><RoleIcon name={replaying ? 'stop' : 'listen'} />{pt ? replaying ? 'Parar' : 'Ouvir minha voz' : replaying ? 'Arrêter' : 'Me réécouter'}</button>
        <button type="button" className="role-button" onClick={() => audio.begin('record')}><RoleIcon name="mic" />{pt ? 'Gravar de novo' : 'Refaire'}</button>
      </div>
      <p>{pt ? (turn.choices.length === 1 ? 'Você expressou essa ideia? Confirme para continuar.' : 'Qual frase mais se aproxima da sua resposta?')
        : turn.choices.length === 1 ? 'Tu as exprimé cette idée ? Confirme pour continuer.' : 'Quelle phrase se rapproche le plus de ta réponse ?'}</p>
      <MeaningOptions language={language} turn={turn} onChoice={onChoice} />
      <small>{pt ? 'Autoavaliação · A gravação é apagada ao sair desta etapa.' : 'Autoévaluation · L’enregistrement est effacé en quittant cette étape.'}</small>
    </> : <>
      <p role="status" className="role-recording">{pt ? (phase === 'waiting' ? 'Permita o acesso ao microfone…' : audio.method === 'dictate' ? 'Pode falar…' : 'Gravando…')
        : phase === 'waiting' ? 'Autorise l’accès au micro…' : audio.method === 'dictate' ? 'Je t’écoute…' : 'Enregistrement en cours…'}</p>
      {audio.interim && <p className="role-interim">{audio.interim}</p>}
      {phase === 'listening' && <button className="role-button primary" type="button" onClick={audio.stop}>
        <RoleIcon name="stop" />{pt ? 'Terminar' : 'Terminer'}
      </button>}
    </>}
    <button className="role-link" type="button" onClick={audio.reset}><Icon name="pencil" size={20} />{pt ? 'Responder por escrito' : 'Répondre par écrit'}</button>
  </div>;
}

export function ReplyForm({ language, turn, audio, reply, transcript, prompt, onEdit, onSend, onChoice, discardDictation }: {
  language: SituationLanguage; turn: Turn; audio: RoleAudio; reply: string; transcript: boolean; prompt: string;
  onEdit(value: string): void; onSend(): void; onChoice(id: string): void; discardDictation(): void;
}) {
  const pt = language === 'pt';
  const [hint, setHint] = useState(false);
  const writing = audio.phase === 'writing';
  return <form className="role-form" onSubmit={event => {
    event.preventDefault();
    if (writing && reply.trim()) onSend();
  }}>
    <div className="role-row">
      {writing ? <label htmlFor="situation-reply">{pt ? 'Sua resposta' : 'Ta réponse'}</label> : <strong>{pt ? 'Sua vez de falar' : 'À toi de parler'}</strong>}
      <button className="role-link" type="button" aria-expanded={hint} aria-controls="situation-hint" onClick={() => setHint(!hint)}>
        <RoleIcon name="bulb" />{pt ? hint ? 'Ocultar dica' : 'Dica' : hint ? 'Masquer l’indice' : 'Un indice'}
      </button>
    </div>
    <div id="situation-hint" className="role-hint" hidden={!hint}>
      <p lang="es">{turn.hint}</p>
      {hint && <details><summary>{pt ? 'Ver exemplo' : 'Voir un exemple'}</summary><p><SpokenText language={language} text={turn.choices[0]!.example} /></p></details>}
    </div>
    {writing ? <>
      {prompt && <div className="role-guidance">
        <p role="status">{prompt}</p>
        <details><summary>{pt ? 'Escolher uma resposta para continuar' : 'Choisir une formulation pour continuer'}</summary>
          <MeaningOptions language={language} turn={turn} onChoice={onChoice} />
        </details>
      </div>}
      {transcript && <div className="role-row">
        <p className="role-info" role="status">{pt ? 'Confira a transcrição antes de enviar.' : 'Vérifie la transcription avant de l’envoyer.'}</p>
        <button type="button" className="role-link" onClick={discardDictation}>{pt ? 'Cancelar ditado' : 'Annuler la dictée'}</button>
      </div>}
      <textarea id="situation-reply" name="situation" lang={pt ? 'pt-BR' : 'fr'} autoComplete="off" autoCapitalize="sentences"
        placeholder={pt ? 'Escreva sua resposta…' : 'Écris ta réponse…'} value={reply} maxLength={replyLimit} rows={3}
        onChange={event => onEdit(event.currentTarget.value)}
        onKeyDown={event => {
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && event.keyCode !== 229) {
            event.preventDefault();
            if (!event.repeat && reply.trim()) onSend();
          }
        }} />
      {reply.length >= replyLimit - 40 && <small className="role-counter">{reply.length} / {replyLimit}</small>}
      <div className="role-actions">
        <button className="role-button" type="button" onClick={audio.choose}><RoleIcon name="mic" />{pt ? 'Falar' : 'Parler'}</button>
        <button className="role-button primary" type="submit" disabled={!reply.trim()}><RoleIcon name="send" />{pt ? 'Enviar' : 'Envoyer'}</button>
      </div>
    </> : <VoiceReply language={language} audio={audio} turn={turn} onChoice={onChoice} />}
  </form>;
}
