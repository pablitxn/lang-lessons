import { createContext, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { languageTags, type LearningLanguage } from '../../contracts';
import { copyFor } from '../../ui/course-copy';
import { verbLevels, type VerbFilter } from '../../foundation/verb-levels';
import { createVerbLevels, levelCounts } from '../../platform/verb-levels';
import { Icon } from '../../ui/Icon';
import './levels.css';

export const filters = [...verbLevels, 'unrated'] as const;
export const levelLabels = {
  pt: { learn: 'Aprender', review: 'Revisar', known: 'Já sei', unrated: 'Sem avaliação', all: 'Todos os verbos', title: 'Meu nível' },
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
  const text = copyFor(language);
  return <div role="alert" className="verb-level-error">
    {text('Couldn’t load your levels.', 'Impossible de charger tes niveaux.', 'Não foi possível carregar seus níveis.')}
    <button type="button" onClick={retry}>{text('Try again', 'Réessayer', 'Tentar novamente')}</button>
  </div>;
}

export type LoadedLevels = NonNullable<ReturnType<typeof useVerbLevels>>;

export function VerbLevelBadge({ verbId, lemma, language, levels }: {
  verbId: string; lemma: string; language: LearningLanguage; levels: LoadedLevels;
}) {
  const { snapshot, store } = levels;
  const labels = levelLabels[language];
  const text = copyFor(language);
  const selected = snapshot.ratings.get(verbId)?.level ?? 'unrated';
  const status = snapshot.changes.get(verbId);
  const busy = !snapshot.totals || status === 'saving';
  const unrated = language === 'fr' ? 'Non évalué' : labels.unrated;
  return <div className="verb-level-control" lang={languageTags[language]}>
    <label className="verb-level-badge" data-level={selected} aria-busy={busy}
      title={text('Change my level', 'Modifier mon niveau', 'Alterar meu nível')}>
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
    {status === 'failed' && <span role="alert">{text('Save not confirmed. Check your choice.', 'Enregistrement non confirmé. Vérifie ton choix.', 'Não foi possível confirmar a gravação. Confira sua escolha.')}</span>}
    {status === 'conflict' && <span role="status">{text('Level changed elsewhere. Showing your latest choice.', 'Niveau modifié ailleurs. Le dernier choix est affiché.', 'O nível mudou em outro dispositivo. Você está vendo a opção mais recente.')}</span>}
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
  return <section className="verb-overview" lang={languageTags[language]}>
    <div className="verb-overview-title">
      <h4>{copyFor(language)('My verbs', 'Mes verbes', 'Meus verbos')}</h4>
      <span>{language === 'pt' ? `${rated} de ${total} com avaliação` : language === 'fr' ? `${rated} évalué${rated > 1 ? 's' : ''} sur ${total}` : `${rated} of ${total} rated`}</span>
    </div>
    {!rated && <p>{copyFor(language)('Choose your level on a verb page in Resources.', 'Choisis ton niveau sur la fiche d’un verbe dans Ressources.', 'Escolha seu nível na ficha de um verbo em Recursos.')}</p>}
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
