import { useState } from 'react';
import { lineFor, type ConversationDrill } from '../../content/oral-practice';
import { RoleIcon } from '../situations/RoleControls';
import { PitchComparison, RecordingActions, StudioNote, useSignal } from './AudioStudio';
import { useOralAudio } from './use-oral-audio';

type Studio = ReturnType<typeof useOralAudio>;
type Props = { drill: ConversationDrill; audio: Studio };

function Intentions({ drill, audio }: Props) {
  return <div className="oral-intentions">
    {drill.tones.map((tone, index) => <div key={tone} aria-current={index === audio.takes.length ? 'step' : undefined}>
      <strong>{index ? 'B' : 'A'}</strong>{tone}
    </div>)}
  </div>;
}

function CompareTones({ drill, audio }: Props) {
  const [mystery, setMystery] = useState<0 | 1>();
  const [heard, setHeard] = useState(false);
  const [answer, setAnswer] = useState<number>();
  const first = useSignal(audio.takes[1]?.blob);
  const second = useSignal(audio.takes[0]?.blob);
  if (mystery !== undefined) return <>
    <h3>Qual foi a intenção?</h3>
    <p>Passe o aparelho a quem vai ouvir. Uma das duas gravações foi sorteada.</p>
    <button className="oral-primary oral-mystery" type="button" onClick={() => audio.play(mystery ? 'latest' : 'previous', () => setHeard(true))}>
      <RoleIcon name={audio.playback ? 'stop' : 'listen'} />{audio.playback ? 'Parar' : 'Ouvir gravação'}
    </button>
    {heard && <div className="oral-answers">{drill.tones.map((tone, index) =>
      <button key={tone} type="button" disabled={answer !== undefined} aria-pressed={answer === index}
        onClick={() => { audio.silence(); setAnswer(index); }}>{tone}</button>)}</div>}
    {answer !== undefined && <div className="oral-feedback" data-hit={answer === mystery} role="status">
      <strong>{answer === mystery ? 'Vocês perceberam o mesmo tom!' : 'Vocês ouviram nuances diferentes.'}</strong>
      A intenção era “{drill.tones[mystery]}”. Que palavra ou pausa deu essa impressão?
    </div>}
    <div><button className="oral-text" type="button" onClick={() => {
      audio.silence(); setMystery(undefined); setHeard(false); setAnswer(undefined);
    }}>Voltar à comparação</button></div>
  </>;
  return <>
    <h3>O que mudou?</h3>
    <Intentions drill={drill} audio={audio} />
    <div className="oral-controls">
      <button className="oral-primary" type="button" onClick={() => audio.play('both')}>
        <RoleIcon name={audio.playback ? 'stop' : 'listen'} />{audio.playback ? 'Parar' : 'Ouvir A e B'}
      </button>
      <button className="oral-action" type="button" onClick={() => {
        audio.silence(); setMystery(Math.random() < .5 ? 0 : 1);
      }}>Desafio em dupla</button>
      <button className="oral-text" type="button" onClick={audio.clear}>Apagar as duas</button>
    </div>
    <PitchComparison first={first} second={second} names={['Tom A', 'Tom B']} />
    <p className="oral-cue" lang="es">{drill.toneCueEs}</p>
  </>;
}

export function TwoTones({ drill }: { drill: ConversationDrill }) {
  const audio = useOralAudio(undefined);
  const count = audio.takes.length;
  return <>
    {count === 2 ? <CompareTones drill={drill} audio={audio} /> : <>
      <h3>Uma frase, dois tons</h3>
      <p>Diga a mesma frase duas vezes. Mude só a intenção, mantendo as palavras.</p>
      <blockquote>{lineFor(drill)}</blockquote>
      <Intentions drill={drill} audio={audio} />
      {audio.canRecord && <div className="oral-controls">
        {audio.phase !== 'idle' ? <RecordingActions audio={audio} /> : <>
          <button type="button" className="oral-primary" onClick={audio.record}>
            <RoleIcon name="mic" />{count ? 'Gravar tom B' : 'Gravar tom A'}
          </button>
          {count > 0 && <>
            <button type="button" className="oral-action" onClick={() => audio.play('latest')}>{audio.playback ? 'Parar' : 'Ouvir A'}</button>
            <button type="button" className="oral-text" onClick={audio.clear}>Apagar A</button>
          </>}
        </>}
      </div>}
      <p className="oral-cue" lang="es">{drill.toneCueEs}</p>
    </>}
    <StudioNote audio={audio} />
    {audio.error && <p className="oral-error" role="alert">{audio.error}</p>}
  </>;
}
