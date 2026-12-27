import { createContext, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import type { LearningLanguage } from '../../contracts';
import { verbLevels, type VerbFilter } from '../../foundation/verb-levels';
import { createVerbLevels, levelCounts } from '../../platform/verb-levels';
import { Icon } from '../../ui/Icon';
import './levels.css';

export const filters = [...verbLevels, 'unrated'] as const;
export const levelLabels = {
  fr: { learn: 'À apprendre', review: 'À revoir', known: 'Acquis', unrated: 'Non évalués', all: 'Tous les verbes', title: 'Mon niveau' },
  en: { learn: 'To learn', review: 'Review', known: 'Got it', unrated: 'Not rated', all: 'All verbs', title: 'My level' },
};
const LevelsContext = createContext<ReturnType<typeof createVerbLevels> | null>(null);
const noop = () => () => {};
const empty = () => undefined;

export function VerbLevelsProvider({ accountId, json, children }: {
  accountId: string; json: Parameters<typeof createVerbLevels>[1]; children: ReactNode;
}) {
  const store = useMemo(() => createVerbLevels(accountId, json), [accountId, json]);
  useEffect(() => {
    function refresh() {
      if (document.visibilityState === 'visible' && store.getSnapshot().totals) void store.refresh();
    }
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [store]);
  return <LevelsContext.Provider value={store}>{children}</LevelsContext.Provider>;
}

export function useVerbLevels() {
  const store = useContext(LevelsContext);
  const snapshot = useSyncExternalStore(store?.subscribe ?? noop, store?.getSnapshot ?? empty, empty);
  useEffect(() => { void store?.load(); }, [store]);
  return store && snapshot ? { store, snapshot } : null;
}

export function LevelRetry({ language, retry }: { language: LearningLanguage; retry(): void }) {
  const fr = language === 'fr';
  return <div role="alert" className="verb-level-error">
    {fr ? 'Impossible de charger tes niveaux.' : 'Couldn’t load your levels.'}
    <button type="button" onClick={retry}>{fr ? 'Réessayer' : 'Try again'}</button>
  </div>;
}

export type LoadedLevels = NonNullable<ReturnType<typeof useVerbLevels>>;

export function VerbLevelBadge({ verbId, lemma, language, levels }: {
  verbId: string; lemma: string; language: LearningLanguage; levels: LoadedLevels;
}) {
  const { snapshot, store } = levels;
  const labels = levelLabels[language];
  const fr = language === 'fr';
  const selected = snapshot.ratings.get(verbId)?.level ?? 'unrated';
  const status = snapshot.changes.get(verbId);
  const busy = !snapshot.totals || status === 'saving';
  const unrated = fr ? 'Non évalué' : labels.unrated;
  return <div className="verb-level-control" lang={language}>
    <label className="verb-level-badge" data-level={selected} aria-busy={busy}
      title={fr ? 'Modifier mon niveau' : 'Change my level'}>
      <span className="verb-level-face" aria-hidden="true">
        <span className="verb-level-dot" />
        {selected === 'unrated' ? unrated : labels[selected]}
        <Icon name="chevronDown" size={14} />
      </span>
      <select aria-label={`${labels.title} · ${lemma}`} value={selected} disabled={busy || snapshot.readFailed}
        onChange={event => {
          const value = event.currentTarget.value;
          const level = verbLevels.find(item => item === value);
          if (level || value === 'unrated') void store.set(verbId, level ?? null);
        }}>
        <option value="unrated">{unrated}</option>
        {verbLevels.map(level => <option key={level} value={level}>{labels[level]}</option>)}
      </select>
    </label>
    {status === 'failed' && <span role="alert">{fr ? 'Enregistrement non confirmé. Vérifie ton choix.' : 'Save not confirmed. Check your choice.'}</span>}
    {status === 'conflict' && <span role="status">{fr ? 'Niveau modifié ailleurs. Le dernier choix est affiché.' : 'Level changed elsewhere. Showing your latest choice.'}</span>}
  </div>;
}

export function VerbOverview({ language, onFilter }: { language: LearningLanguage; onFilter(filter: VerbFilter): void }) {
  const levels = useVerbLevels();
  if (!levels) return null;
  const { snapshot, store } = levels;
  if (snapshot.readFailed) return <LevelRetry language={language} retry={store.refresh} />;
  const total = snapshot.totals?.[language];
  if (!total) return null;
  const counts = levelCounts(snapshot, language);
  const rated = total - counts.unrated;
  const labels = levelLabels[language];
  return <section className="verb-overview" lang={language}>
    <div className="verb-overview-title">
      <h4>{language === 'fr' ? 'Mes verbes' : 'My verbs'}</h4>
      <span>{language === 'fr' ? `${rated} évalué${rated > 1 ? 's' : ''} sur ${total}` : `${rated} of ${total} rated`}</span>
    </div>
    {!rated && <p>{language === 'fr' ? 'Choisis ton niveau sur la fiche d’un verbe dans Ressources.'
      : 'Choose your level on a verb page in Resources.'}</p>}
    <div className="verb-meter" aria-hidden="true">
      {filters.map(level => counts[level] > 0 && <span key={level} data-level={level} style={{ flex: counts[level] }} />)}
    </div>
    {filters.map(level => <button key={level} data-level={level} disabled={!counts[level]} type="button" aria-haspopup="dialog"
      onClick={event => {
        event.currentTarget.closest('dialog')?.close();
        onFilter(level);
      }}>
      <span className="verb-level-dot" aria-hidden="true" />
      {labels[level]}<strong>{counts[level]}</strong><Icon name="arrowRight" size={17} />
    </button>)}
  </section>;
}
