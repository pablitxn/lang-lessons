import { useLayoutEffect, useRef, useState } from 'react';
import { conversationCourse, type Callback } from '../../content/conversations';
import { levels, type Activity, type Episode } from '../../content/conversations/types';
import type { LearningLanguage } from '../../contracts';
import { browserStorage } from '../../platform/settings-store';
import { Icon, type IconName } from '../../ui/Icon';
import { copyFor } from '../../ui/course-copy';
import { pick, practiceKey, readPractice, startingEpisode, tierCopy, variantFor, type Mark, type Practice } from './practice';
import { Session } from './Session';
import './conversations.css';

const icons: Record<Activity, IconName> = {
  story: 'camera', listen: 'sounds', taboo: 'dictionary', minute: 'voice',
  debate: 'learning', register: 'pencil', mystery: 'info', deal: 'switch',
  dinner: 'profile', podcast: 'voice', subtext: 'bubble', twist: 'shuffle',
};
interface Visit { activity: Activity; scene: Episode; variant: number; revision: number }

export function Workshop({ language, userId }: { language: LearningLanguage; userId: string | undefined }) {
  const t = copyFor(language);
  const [course] = useState(() => conversationCourse(language));
  const [storage] = useState(browserStorage);
  const key = practiceKey(course, userId);
  const [practice, setPractice] = useState(() => readPractice(storage, key, course));
  const [saved, setSaved] = useState(!!storage);
  const [level, setLevel] = useState(0);
  const [visit, setVisit] = useState<Visit>();
  const anchor = useRef<HTMLDivElement>(null);
  const last = useRef<Activity>(undefined);
  const tier = tierCopy(level, t);

  useLayoutEffect(() => {
    const node = anchor.current;
    const sheet = node?.closest('.ll-sheet-body');
    if (sheet) sheet.scrollTop = 0;
    if (visit) {
      last.current = visit.activity;
      node?.querySelector<HTMLElement>('.cc-topic')?.focus({ preventScroll: true });
    } else if (last.current) {
      node?.querySelector<HTMLElement>(`[data-activity="${last.current}"]`)?.focus({ preventScroll: true });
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
    const previous = visit?.scene === scene ? visit.variant : undefined;
    setVisit({ activity, scene, variant: variantFor(scene, previous), revision: (visit?.revision ?? 0) + 1 });
  }
  const availability = saved
    ? t('Progress on this device', 'Progression sur cet appareil', 'Progresso neste dispositivo')
    : t('Temporary progress', 'Progression temporaire', 'Progresso temporário');
  return <div ref={anchor} className="cc-workshop">
    {visit ? <Session key={visit.revision} course={course} allowAI={!!userId} activity={visit.activity} id={visit.scene.id}
      variant={visit.variant} mark={practice.marks[visit.scene.id]} callback={practice.callback}
      back={() => setVisit(undefined)} remember={remember} availability={availability}
      save={(mark: Mark) => update(next => { next.marks[visit.scene.id] = mark; })}
      change={scene => open(visit.activity, scene)}
      shuffle={() => open(visit.activity, pick(course.exercises[visit.activity].episodes, visit.scene))} />
    : <>
      <div className="cc-levels" role="group" aria-label={t('Level', 'Niveau', 'Nível')}>
        {levels.map((_, i) => {
          const label = tierCopy(i, t);
          return <button type="button" key={i} aria-pressed={i === level} onClick={() => setLevel(i)}>
            <strong>{label.name}</strong><span>{label.range}</span>
          </button>;
        })}
      </div>
      <div className="cc-intro">
        <h4>{[
          t('Find your words', 'Trouve tes mots', 'Solte a língua'),
          t('Make your point', 'Fais entendre ta voix', 'Defenda suas ideias'),
          t('Join the conversation', 'Entre dans la discussion', 'Entre na conversa'),
        ][level]}</h4>
        <span>{tier.time} min</span>
      </div>
      <div className="cc-choices">
        {levels[level]!.map(activity => {
          const { title, description, episodes } = course.exercises[activity];
          const count = episodes.filter(scene => practice.marks[scene.id] === 'practiced').length;
          const again = episodes.some(scene => practice.marks[scene.id] === 'again');
          return <button key={activity} type="button" data-activity={activity}
            onClick={() => open(activity, startingEpisode(course, activity, practice))}>
            <span className="cc-emblem"><Icon name={icons[activity]} size={36} /></span>
            <span className="cc-choice-copy"><strong>{title}</strong><span>{description}</span>
              {(again || count > 0) && <small>{again ? t('Review', 'À revoir', 'Rever') : t('Practiced', 'Pratiqué', 'Praticado') + ' · ' + count + '/' + episodes.length}</small>}
            </span>
            <Icon name="arrowRight" size={20} />
          </button>;
        })}
      </div>
      <div className="cc-note">
        <span>{availability}</span>
        {practice.callback && <button className="cc-link" type="button" onClick={() => remember(undefined)}>
          {t('Forget shared topic', 'Oublier le sujet partagé', 'Esquecer assunto compartilhado')}
        </button>}
      </div>
    </>}
  </div>;
}
