import { useState } from 'react';
import type { OralCourse } from '../../content/oral-practice';
import { browserStorage } from '../../platform/settings-store';
import { Icon } from '../../ui/Icon';
import { Contrast, Conversation, ListeningTest } from './Drills';
import { practiceOrder, readMarks, reviewKey, type Mark } from './review';
import './oral.css';

type Deck = 'conversations' | 'sounds';

export function OralPractice({ course, userId }: { course: OralCourse; userId?: string | undefined }) {
  const [storage] = useState(browserStorage);
  const key = reviewKey(course.locale, userId ?? 'local');
  const ids = [...course.conversations, ...course.sounds].map(item => item.id);
  const [marks, setMarks] = useState(() => readMarks(storage, key, ids));
  const [saved, setSaved] = useState(Boolean(storage));
  const [deck, setDeck] = useState<Deck>('conversations');
  const drills = course[deck];
  const [pending, setPending] = useState(() => practiceOrder(drills, marks));
  const [active, setActive] = useState(pending[0]);
  const [testing, setTesting] = useState(false);
  const [round, setRound] = useState(0);
  const review = drills.filter(item => marks[item.id] === 'again');
  const practiced = drills.filter(item => marks[item.id] === 'practiced').length;
  function start(next: Deck) {
    const order = practiceOrder(course[next], marks);
    setPending(order);
    setActive(order[0]);
  }
  function changeDeck(next: Deck) {
    setTesting(false);
    if (deck === next) return;
    setDeck(next);
    start(next);
  }
  function mark(value: Mark) {
    if (!active) return;
    const updated = { ...(saved ? readMarks(storage, key, ids) : marks), [active]: value };
    setMarks(updated);
    try {
      storage?.setItem(key, JSON.stringify(updated));
      setSaved(Boolean(storage));
    } catch { setSaved(false); }
    const remaining = pending.filter(id => id !== active);
    setPending(remaining);
    setActive(remaining[0]);
  }
  const finish = <>
    <button className="oral-action" type="button" onClick={() => mark('again')}>Rever depois</button>
    <button className="oral-primary" type="button" onClick={() => mark('practiced')}>Pratiquei<Icon name="check" size={18} /></button>
  </>;
  const current = drills.findIndex(item => item.id === active);
  const titles = drills.map((item, i) => `${i + 1}. ${item.title}${marks[item.id] === 'again' ? ' · Rever' : marks[item.id] ? ' · Praticado' : ''}`);
  const attempt = `${active}-${round}`;
  return <div className="oral-body" lang={course.locale}>
    <div className="oral-picker">
      <div className="oral-switch" role="group" aria-label="Pronúncia avançada">
        <span className="cc-label">Pronúncia avançada</span>
        <button type="button" aria-pressed={deck === 'conversations'} onClick={() => changeDeck('conversations')}>
          <Icon name="bubble" size={25} />Indiretas
        </button>
        <button type="button" aria-pressed={deck === 'sounds'} onClick={() => changeDeck('sounds')}>
          <Icon name="sounds" size={25} />Sons parecidos
        </button>
      </div>
      {!testing && <div className="oral-selection">
        <div className="cc-select">
          <select value={active ?? ''} aria-label="Escolher exercício" onChange={event => setActive(event.target.value)}>
            {!active && <option value="" disabled>Escolha um exercício</option>}
            {drills.map((item, i) => <option key={item.id} value={item.id}>{titles[i]}</option>)}
          </select>
          <span aria-hidden="true">{titles[current] ?? 'Escolha um exercício'}</span>
        </div>
        <span className="oral-progress">
          <progress value={practiced} max={drills.length} aria-label="Exercícios praticados" />
          {practiced}/{drills.length} praticados
        </span>
      </div>}
    </div>
    <div className="oral-stage">
      {testing ? <ListeningTest course={course} exit={() => setTesting(false)} /> : active ? deck === 'conversations'
        ? <Conversation key={attempt} course={course} drill={course.conversations[current]!} finish={finish} />
        : <Contrast key={attempt} course={course} drill={course.sounds[current]!} finish={finish} />
        : <section className="oral-step" role="status">
          <h3>{practiced === drills.length ? 'Rodada completa!' : 'Mais uma rodada?'}</h3>
          <p>Você marcou {practiced} de {drills.length} exercícios como praticados.</p>
          <div className="oral-footer"><button className="oral-primary" type="button" onClick={() => start(deck)}>
            {practiced === drills.length ? 'Praticar de novo' : 'Continuar praticando'}
          </button></div>
        </section>}
    </div>
    <div className="oral-bottom">
      {!testing && deck === 'sounds' && <button className="oral-action oral-test" type="button" onClick={() => setTesting(true)}>
        Teste de ouvido · {course.sounds.length} pares<Icon name="arrowRight" size={17} />
      </button>}
      {!testing && <div className="oral-tools">
        {active && <button className="oral-text" type="button" onClick={() => setRound(round + 1)}>Recomeçar</button>}
        {review.length > 0 && <button className="oral-text" type="button" onClick={() => {
          const first = review.find(item => item.id !== active) ?? review[0]!;
          setPending([first.id, ...review.filter(item => item !== first).map(item => item.id)]);
          setActive(first.id);
          setRound(round + 1);
        }}>
          Para rever ({review.length})
        </button>}
      </div>}
      <small>Modelo sintético · {saved ? 'Progresso neste navegador' : 'Progresso temporário'}</small>
    </div>
  </div>;
}
