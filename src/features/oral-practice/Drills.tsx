import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { lineFor, type ConversationDrill, type OralCourse, type SoundDrill } from '../../content/oral-practice';
import { Icon } from '../../ui/Icon';
import { AudioStudio } from './AudioStudio';
import { TwoTones } from './TwoTones';
import { listeningRound } from './listening-round';

type DrillProps<T> = { course: OralCourse; drill: T; finish: ReactNode };

function FocusStep({ children }: { children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const scroller = panel.current?.closest('.ll-sheet-body');
    if (scroller) scroller.scrollTop = 0;
    panel.current?.focus({ preventScroll: true });
  }, []);
  return <div className="oral-step" ref={panel} tabIndex={-1}>{children}</div>;
}

function Feedback({ hit, title, explanation, children }: {
  hit: boolean; title: string; explanation: string; children?: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { panel.current?.scrollIntoView({ block: 'nearest' }); }, [explanation]);
  return <div ref={panel} className="oral-outcome">
    <div role="status" className="oral-feedback" data-hit={hit}>
      <strong>{title}</strong><span lang="es">{explanation}</span>
    </div>
    {children && <div className="oral-footer">{children}</div>}
  </div>;
}

function Next({ label, go }: { label: string; go(): void }) {
  return <button type="button" className="oral-primary" onClick={go}>{label}<Icon name="arrowRight" size={18} /></button>;
}

function Back({ go }: { go(): void }) {
  return <button type="button" className="oral-text" onClick={go}><Icon name="arrowLeft" size={16} />Voltar</button>;
}

function Cue({ children }: { children: string }) {
  return <p className="oral-cue" lang="es">{children}</p>;
}

export function Conversation({ course, drill, finish }: DrillProps<ConversationDrill>) {
  const [step, setStep] = useState(0);
  const [unlocked, setUnlocked] = useState(false);
  const [read, setRead] = useState(false);
  const [choice, setChoice] = useState<number>();
  const [part, setPart] = useState(-1);
  const [example, setExample] = useState(false);
  const correct = choice === drill.best;
  const [blind, setBlind] = useState(false);
  const [tones, setTones] = useState(false);
  const full = lineFor(drill);
  const selected = drill.chunks[part];
  return <>
    <ol className="oral-steps" aria-label="Etapas">
      {['Ouvir', 'Imitar', 'Responder'].map((name, i) => <li key={name} aria-current={step === i ? 'step' : undefined}
        data-done={step > i}>
        <span aria-hidden="true">{i < step ? <Icon name="check" size={15} /> : i + 1}</span>{name}
      </li>)}
    </ol>
    {step === 0 && <FocusStep>
      <h3>O que ficou implícito?</h3>
      <p>{drill.situation}</p>
      <AudioStudio src={course.audio(drill.id)} listenOnly onHeard={() => setUnlocked(true)} />
      <button className="oral-text oral-transcript" type="button" aria-expanded={read} onClick={() => { setRead(!read); setUnlocked(true); }}>
        {read ? 'Ocultar transcrição' : 'Mostrar transcrição'}<Icon name="chevronDown" size={17} />
      </button>
      {read && <blockquote>{full}</blockquote>}
      {unlocked ? <div className="oral-answers">
        {drill.interpretations.map(([label], i) => <button key={label} type="button"
          aria-pressed={choice === i} data-result={choice === i ? correct ? 'hit' : 'retry' : undefined}
          onClick={() => setChoice(i)}>
          <span>{String.fromCharCode(65 + i)}</span>{label}
          {choice === i && <Icon name={correct ? 'check' : 'cross'} size={19} />}
        </button>)}
      </div> : <p className="oral-listen-hint">Ouça até o fim ou leia a transcrição para ver as opções.</p>}
      {choice !== undefined && <Feedback hit={correct} title={correct ? 'Boa leitura!' : 'Tente outra interpretação'}
        explanation={drill.interpretations[choice]![1]}>
        {correct && <Next label="Treinar pronúncia" go={() => setStep(1)} />}
      </Feedback>}
    </FocusStep>}
    {step === 1 && (tones ? <FocusStep key="tones">
      <TwoTones drill={drill} />
      <div className="oral-footer"><Back go={() => setTones(false)} /><Next label="Responder" go={() => setStep(2)} /></div>
    </FocusStep> : <FocusStep key="imitate">
      <h3>Imite o ritmo</h3>
      <p>Ouça e repita na pausa do eco. Depois, grave e compare.</p>
      <div className="oral-parts">
        <button type="button" aria-pressed={part === -1} onClick={() => setPart(-1)}>Frase inteira</button>
        {drill.chunks.map(([phrase], i) => <button type="button" key={phrase} aria-pressed={part === i}
          onClick={() => setPart(i)}>Trecho {i + 1}</button>)}
      </div>
      <label className="oral-blind"><input type="checkbox" role="switch" checked={blind} onChange={event => setBlind(event.target.checked)} />Imitar sem ler</label>
      {!blind && <blockquote>{selected?.[0] ?? full}</blockquote>}
      <AudioStudio key={part} src={course.audio(drill.id + (selected ? '-' + part : ''))} />
      {!blind && <Cue>{selected?.[1] ?? drill.rhythmEs}</Cue>}
      <div className="oral-footer">
        <Back go={() => setStep(0)} />
        <button type="button" className="oral-action" onClick={() => setTones(true)}>Dois tons</button>
        <Next label="Responder" go={() => setStep(2)} />
      </div>
    </FocusStep>)}
    {step === 2 && <FocusStep>
      <h3>Agora é com você</h3>
      <p>{drill.challenge}</p>
      <blockquote>{full}</blockquote>
      <p>Responda com suas palavras antes de ouvir uma sugestão.</p>
      <button type="button" className="oral-text" aria-expanded={example} onClick={() => setExample(!example)}>
        {example ? 'Ocultar sugestão' : 'Ver uma resposta natural'}
      </button>
      {example && <blockquote className="oral-reply">{drill.reply}</blockquote>}
      <AudioStudio src={example ? course.audio(drill.id + '-reply') : undefined} />
      {example && <Cue>{drill.replyCueEs}</Cue>}
      <div className="oral-footer"><Back go={() => setStep(1)} />{finish}</div>
    </FocusStep>}
  </>;
}

export function Contrast({ course, drill, finish }: DrillProps<SoundDrill>) {
  const [target] = useState(() => Math.random() < .5 ? 0 : 1);
  const [heard, setHeard] = useState(false);
  const [choice, setChoice] = useState<number>();
  const [part, setPart] = useState<number>();
  const source = (i: number) => course.audio(drill.id + '-' + i);
  if (part === undefined) return <FocusStep key="listen">
    <h3>Qual palavra você ouviu?</h3>
    <p>Ouça até o fim e identifique a última palavra.</p>
    <AudioStudio src={source(target)} listenOnly onHeard={() => setHeard(true)} />
    <div className="oral-answers oral-pair">
      {drill.words.map((word, i) => <button type="button" key={word} disabled={!heard} aria-pressed={choice === i}
        data-result={choice === i ? i === target ? 'hit' : 'retry' : undefined} onClick={() => setChoice(i)}>{word}</button>)}
    </div>
    {choice !== undefined && <Feedback hit={choice === target} title={choice === target ? 'Isso mesmo!' : 'Ouça de novo e compare.'}
      explanation={drill.cueEs}>
      {choice === target && <Next label="Praticar os dois sons" go={() => setPart(target)} />}
    </Feedback>}
    {choice !== target && <div className="oral-footer">
      <button type="button" className="oral-text" onClick={() => setPart(0)}>Pular para a pronúncia</button>
    </div>}
  </FocusStep>;
  return <SoundPractice course={course} drill={drill} start={part} finish={finish}
    back={() => setPart(undefined)} />;
}

function SoundPractice({ course, drill, start, finish, back }: DrillProps<SoundDrill> & { start: number; back?(): void }) {
  const [part, setPart] = useState(start);
  return <FocusStep>
    <h3>Alterne os dois sons</h3>
    <p>Mantenha a mesma frase e troque só a última palavra.</p>
    <div className="oral-parts">{drill.words.map((word, i) =>
      <button type="button" key={word} aria-pressed={part === i} onClick={() => setPart(i)}>{word}</button>)}</div>
    <blockquote>{course.carrier(drill.words[part]!)}</blockquote>
    <AudioStudio key={part} src={course.audio(drill.id + '-' + part)} />
    <Cue>{drill.cueEs}</Cue>
    <div className="oral-footer">{back && <Back go={back} />}{finish}</div>
  </FocusStep>;
}

export function ListeningTest({ course, exit }: { course: OralCourse; exit(): void }) {
  const [round] = useState(() => listeningRound(course.sounds));
  const [answers, setAnswers] = useState<number[]>([]);
  const [heard, setHeard] = useState(false);
  const [review, setReview] = useState<number>();
  const current = round[answers.length];
  if (current) return <FocusStep key={current.drill.id}>
    <h3>Teste de ouvido</h3>
    <p>{answers.length + 1} de {round.length} · Ouça e escolha a última palavra. A primeira resposta vale.</p>
    <AudioStudio src={course.audio(current.drill.id + '-' + current.target)} listenOnly onHeard={() => setHeard(true)} />
    {heard && <div className="oral-answers oral-pair">
      {current.drill.words.map((word, i) => <button key={word} type="button" onClick={() => {
        setHeard(false);
        setAnswers([...answers, i]);
      }}>{word}</button>)}
    </div>}
    <div className="oral-footer"><button type="button" className="oral-text" onClick={exit}>Sair do teste</button></div>
  </FocusStep>;
  const missed = round.filter(({ target }, i) => answers[i] !== target);
  if (review !== undefined) {
    const { drill, target } = missed[review]!;
    return <SoundPractice course={course} drill={drill} start={target}
      finish={<Next label="Voltar ao resultado" go={() => setReview(undefined)} />} />;
  }
  return <FocusStep key="result">
    <h3>{round.length - missed.length} de {round.length} sons identificados</h3>
    <p>Este resultado mede só a compreensão oral nesta rodada.</p>
    {missed.length > 0 && <>
      <p>Escolha um par para treinar a pronúncia.</p>
      <div className="oral-answers">{missed.map(({ drill, target }, i) => <button key={drill.id}
        type="button" onClick={() => setReview(i)}>
        Você marcou “{drill.words[1 - target]}”. O áudio dizia “{drill.words[target]}”.
        <Icon name="arrowRight" size={18} />
      </button>)}</div>
    </>}
    <div className="oral-footer"><Next label="Voltar aos pares" go={exit} /></div>
  </FocusStep>;
}
