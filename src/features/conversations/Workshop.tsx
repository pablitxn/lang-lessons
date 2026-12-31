import { useLayoutEffect, useRef, useState } from 'react';
import { conversationCourse, type Callback } from '../../content/conversations';
import { levels, type Activity, type Episode } from '../../content/conversations/types';
import type { LearningLanguage } from '../../contracts';
import { browserStorage } from '../../platform/settings-store';
import { Icon, type IconName } from '../../ui/Icon';
import { copyFor } from '../../ui/course-copy';
import { Entrelinhas } from '../oral-practice/Entrelinhas';
import { pick, practiceKey, readPractice, startingEpisode, tierCopy, variantFor, type Mark, type Practice } from './practice';
import { Session } from './Session';
import './conversations.css';
import './session.css';

const icons: Record<Activity, IconName> = {
  story: 'camera', listen: 'sounds', taboo: 'dictionary', minute: 'stopwatch',
  debate: 'learning', register: 'pencil', mystery: 'help', deal: 'switch',
  dinner: 'profile', podcast: 'voice', subtext: 'bubble', twist: 'shuffle',
};

export type Visit = 'oral' | { activity: Activity; title: string; scene: Episode; variant: number; revision: number };

interface Props {
  language: LearningLanguage;
  userId: string | undefined;
  visit: Visit | undefined;
  onVisit(next: Visit): void;
}

export function Workshop({ language, userId, visit, onVisit }: Props) {
  const t = copyFor(language);
  const [course] = useState(() => conversationCourse(language));
  const [storage] = useState(browserStorage);
  const key = practiceKey(course, userId);
  const [practice, setPractice] = useState(() => readPractice(storage, key, course));
  const [saved, setSaved] = useState(!!storage);
  const [level, setLevel] = useState(0);
  const anchor = useRef<HTMLDivElement>(null);
  const last = useRef<Activity | 'oral'>(undefined);
  const topicControl = useRef<'select' | 'button'>(undefined);
  const tier = tierCopy(level, t);
  const heading = [
    t('Find your words', 'Trouve tes mots', 'Solte a língua'),
    t('Make your point', 'Fais entendre ta voix', 'Defenda suas ideias'),
    t('Join the conversation', 'Entre dans la discussion', 'Entre na conversa'),
  ][level]!;
  const accent = heading.lastIndexOf(' ') + 1;

  useLayoutEffect(() => {
    const node = anchor.current;
    const sheet = node?.closest('.ll-sheet-body');
    if (!node || !sheet) return;
    if (visit) {
      sheet.scrollTop = 0;
      // Announce the exercise without opening a native selector or the keyboard.
      const focus = topicControl.current ? node.querySelector<HTMLElement>(`.cc-topic-controls ${topicControl.current}`)
        : sheet.closest('dialog')?.querySelector<HTMLElement>('.ll-sheet-heading h3');
      focus?.focus({ preventScroll: true });
      topicControl.current = undefined;
      last.current = visit === 'oral' ? 'oral' : visit.activity;
    } else if (last.current) {
      const button = node.querySelector<HTMLElement>(`[data-activity="${last.current}"]`);
      button?.focus({ preventScroll: true });
      button?.scrollIntoView({ block: 'nearest' });
      last.current = undefined;
    }
  }, [visit]);

  function update(change: (next: Practice) => void) {
    const next = saved ? readPractice(storage, key, course) : { ...practice, marks: { ...practice.marks } };
    change(next);
    setPractice(next);
    try { storage?.setItem(key, JSON.stringify(next)); setSaved(!!storage); } catch { setSaved(false); }
  }
  function remember(value: Callback | undefined) {
    update(next => { if (value) next.callback = value; else delete next.callback; });
  }
  function open(activity: Activity, scene: Episode) {
    const current = visit === 'oral' ? undefined : visit;
    const active = document.activeElement;
    if (active?.closest('.cc-topic-controls')) topicControl.current = active.matches('select') ? 'select' : 'button';
    const previous = current?.scene === scene ? current.variant : undefined;
    onVisit({ activity, title: course.exercises[activity].title, scene, variant: variantFor(scene, previous), revision: (current?.revision ?? 0) + 1 });
  }
  const availability = saved
    ? t('Progress on this device', 'Progression sur cet appareil', 'Progresso neste dispositivo')
    : t('Temporary progress', 'Progression temporaire', 'Progresso temporário');
  return <div ref={anchor} className="cc-workshop">
    {visit === 'oral' ? <Entrelinhas userId={userId} /> : visit ? <Session key={visit.revision} course={course} allowAI={!!userId}
      activity={visit.activity} id={visit.scene.id} variant={visit.variant} mark={practice.marks[visit.scene.id]} callback={practice.callback}
      remember={remember} availability={availability}
      save={(mark: Mark) => update(next => { next.marks[visit.scene.id] = mark; })}
      change={scene => open(visit.activity, scene)}
      shuffle={() => open(visit.activity, pick(course.exercises[visit.activity].episodes, visit.scene))} />
    : <div className="cc-picker">
      <div className="cc-levels" role="group" aria-label={t('Level', 'Niveau', 'Nível')}>
        <span className="cc-label">{t('Level', 'Niveau', 'Nível')}</span>
        {levels.map((_, i) => {
          const label = tierCopy(i, t);
          return <button type="button" key={i} aria-pressed={i === level} onClick={() => setLevel(i)}>
            <span className="cc-bars" aria-hidden="true"><i /><i /><i /></span>
            <strong>{label.name}</strong><span>{label.range}</span>
          </button>;
        })}
      </div>
      <section className="cc-activities">
        <div className="cc-intro">
          <h4 aria-live="polite">{heading.slice(0, accent)}<em key={level}>{heading.slice(accent)}</em></h4>
          <span>
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9.5" /><path d="M12 6.5V12l3.5 2" />
            </svg>
            {tier.time} min
          </span>
        </div>
        <div className="cc-choices">
          {levels[level]!.map(activity => {
            const { title, description, episodes } = course.exercises[activity];
            const count = episodes.filter(scene => practice.marks[scene.id] === 'practiced').length;
            const again = episodes.some(scene => practice.marks[scene.id] === 'again');
            return <button key={activity} type="button" data-activity={activity}
              onClick={() => open(activity, startingEpisode(course, activity, practice))}>
              <span className="cc-emblem"><Icon name={icons[activity]} size={42} /></span>
              <span className="cc-choice-copy"><strong>{title}</strong><span>{description}</span>
                {(again || count > 0) && <small>{again ? t('Review', 'À revoir', 'Rever') : t('Practiced', 'Pratiqué', 'Praticado') + ' · ' + count + '/' + episodes.length}</small>}
              </span>
              <Icon name="arrowRight" size={21} />
            </button>;
          })}
        </div>
      </section>
      {language === 'pt' && <button className="oral-launch" data-activity="oral" type="button" onClick={() => onVisit('oral')}>
        <Icon name="headphones" size={34} />
        <span><strong>Entrelinhas</strong>Pronúncia avançada</span>
        <Icon name="arrowRight" size={19} />
      </button>}
      <div className="cc-note">
        <span>{availability}</span>
        {practice.callback && <button className="cc-link" type="button" onClick={() => remember(undefined)}>
          {t('Forget shared topic', 'Oublier le sujet partagé', 'Esquecer assunto compartilhado')}
        </button>}
      </div>
    </div>}
  </div>;
}
