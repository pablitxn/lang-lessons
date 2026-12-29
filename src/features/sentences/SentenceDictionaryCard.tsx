import {
  languageTags, parseWordDictionaryResponse, type DictionaryEntry, type VerbEntry, type ExerciseIdentity,
  type SentenceEntry, type WordDictionaryResponse,
} from '../../contracts';
import { copyFor } from '../../ui/course-copy';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { DictionaryEntryCard, DictionaryLemma } from '../../ui/dictionary/DictionaryEntryCard';
import { sentenceWords } from './sentence-words';
import { DictionaryWords, type SelectedWord } from './DictionaryWords';
import { DeviceReading, SpokenText } from '../../ui/ReadAloud';
import { Icon } from '../../ui/Icon';
import { Notice } from '../../ui/Notice';
import { LoadingStatus } from '../../ui/LoadingStatus';
import { rememberDictionarySources } from '../../ui/dictionary/dictionary-credits';
import { VerbFormSummary } from '../verbs/VerbFormSummary';
import { loadVerbPractice } from '../verbs/load-practice';
import { lookupVerbInPractice } from '../verbs/dictionary/lookup';
import type { WordGloss, WordEntry, createGlossary } from './course-glossary';

type LookupState =
  | { status: 'loading' | 'error' }
  | { status: 'overview'; entries: ReturnType<ReturnType<typeof createGlossary>['overview']> }
  | { status: 'course'; gloss: WordGloss | undefined; entry: WordEntry | undefined; local: ReturnType<typeof lookupVerbInPractice> }
  | { status: 'local'; verb: VerbEntry; entry: DictionaryEntry; usage: string | undefined }
  | { status: 'ready'; result: WordDictionaryResponse };

/** Fetch only an explicitly selected word. Exercise/draft changes unmount and cancel this view. */
export function SentenceDictionaryCard({ id, selection, draft, sentence, identity, onClose, onBrowse, overviewOffset }: {
  id: string; selection: SelectedWord | null; draft: string; sentence: SentenceEntry; identity: ExerciseIdentity; onClose(): void;
  overviewOffset: number | undefined; onBrowse(word: SelectedWord | null): void;
}) {
  const language = sentence.language ?? 'en';
  const word = selection?.text ?? '';
  const offset = selection?.offset;
  const normalized = word.normalize('NFC').toLocaleLowerCase(language);
  const [state, setState] = useState<LookupState>({ status: 'loading' });
  const [retry, setRetry] = useState(0);
  const [otherSenses, setOtherSenses] = useState(false);
  const closeButton = useRef<HTMLButtonElement>(null);
  const card = useRef<HTMLElement>(null);
  const backButton = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (state.status !== 'course' && state.status !== 'overview') return;
    if (overviewOffset !== undefined && state.status === 'overview') {
      const previous = card.current?.querySelector<HTMLButtonElement>(`[data-offset="${overviewOffset}"]`);
      previous?.focus({ preventScroll: true });
      previous?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    } else {
      backButton.current?.focus({ preventScroll: true });
      const node = card.current;
      if (!node) return;
      // Keep the exercise still when only the card's bottom padding is clipped.
      const viewport = node.closest('.lesson-panel')?.getBoundingClientRect();
      const content = node.lastElementChild?.getBoundingClientRect();
      if (viewport && content && node.getBoundingClientRect().top >= viewport.top && content.bottom <= viewport.bottom) return;
      node.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }, [state.status, overviewOffset]);
  useEffect(() => {
    const controller = new AbortController();
    setState({ status: 'loading' });
    void (async () => {
      try {
        if (offset === undefined) {
          if (language === 'en') throw new Error('Select a word first');
          const overview = language === 'pt'
            ? (await import('./portuguese-glossary')).portugueseGlossaryEntries
            : (await import('./french-glossary')).frenchGlossaryEntries;
          if (!controller.signal.aborted) setState({ status: 'overview', entries: overview(draft) });
          return;
        }
        // The remote dictionary supplies English definitions. Courses with
        // their own glossary keep even out-of-vocabulary lookups on the device.
        if (language === 'pt') {
          const [{ portugueseGloss, portugueseEntry }, practice] = await Promise.all([
            import('./portuguese-glossary'), loadVerbPractice('pt', 'verb-visible'),
          ]);
          if (controller.signal.aborted) return;
          const entry = portugueseEntry(word, draft, offset);
          const gloss = portugueseGloss(draft, offset);
          // A selected form can belong to a different verb in context, as in "quando o vir" (ver).
          let local = entry && entry.kind !== 'verbo' ? null : lookupVerbInPractice(practice, 'pt', normalized, draft);
          if (entry?.kind === 'verbo' && local?.entry.lemma !== entry.lemma) {
            local = lookupVerbInPractice(practice, 'pt', entry.lemma, draft);
          }
          setState({ status: 'course', entry, gloss, local });
          return;
        }
        if (language === 'fr') {
          const [{ frenchGloss }, { frenchEntry }, practice] = await Promise.all([
            import('./french-glossary'), import('./french-dictionary'), loadVerbPractice('fr', 'verb-visible'),
          ]);
          if (controller.signal.aborted) return;
          const gloss = frenchGloss(draft, offset);
          const local = normalized === 'marché' || normalized === 'demande' ? null : lookupVerbInPractice(practice, 'fr', normalized, draft);
          setState({ status: 'course', entry: frenchEntry(word), gloss, local });
          return;
        }
        // Defer verb data until a word is selected. Keep module failures on
        // the same cancel/retry path as a failed dictionary request.
        if (!otherSenses) {
          const practice = await loadVerbPractice(language, 'verb-visible');
          if (controller.signal.aborted) return;
          const local = lookupVerbInPractice(practice, language, normalized, draft);
          if (local) { setState({ status: 'local', ...local }); return; }
        }
        const response = await fetch('/api/realtime/word-dictionary', {
          method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
          body: JSON.stringify({ identity: { sessionId: identity.sessionId, exerciseId: identity.exerciseId, generation: identity.generation }, sentenceId: sentence.id, word }),
        });
        if (!response.ok) throw new Error('Dictionary unavailable');
        const result = parseWordDictionaryResponse(await response.json());
        if (!result || result.language !== language || result.word.normalize('NFC').replaceAll('’', "'").toLocaleLowerCase(language) !== normalized.replaceAll('’', "'")) throw new Error('Invalid dictionary response');
        if (!controller.signal.aborted) {
          if (result.entry) rememberDictionarySources(result.entry, language);
          setState({ status: 'ready', result });
        }
      } catch { if (!controller.signal.aborted) setState({ status: 'error' }); }
    })();
    return () => controller.abort();
  }, [word, offset, draft, sentence.id, language, identity.sessionId, identity.exerciseId, identity.generation, normalized, retry, otherSenses]);

  const pt = language === 'pt';
  const guided = language !== 'en';
  const text = copyFor(language);
  const title = pt ? 'Dicionário da frase' : 'Dictionnaire de la phrase';
  const courseWord = sentence.alternatives.some(option => sentenceWords(option.text).some(token => token.value === normalized));
  const translation = state.status === 'course' && state.gloss
    ? state.entry?.kind.startsWith('nom ') ? state.gloss.meaning.split(' · ')[0] : state.gloss.meaning
    : undefined;
  return <section id={id} ref={card} className="sentence-dictionary" aria-label={!selection ? title : pt ? `Dicionário de “${word}”` : guided ? `Dictionnaire : ${word}` : `Diccionario: ${word}`} lang={guided ? languageTags[language] : 'es'}
    onKeyDown={event => {
      if (event.key !== 'Escape') return;
      event.preventDefault(); event.stopPropagation(); onClose();
    }}>
    <div className="sentence-dictionary-heading">
      {guided && selection && overviewOffset !== undefined
        ? <button type="button" ref={backButton} className="sentences-glossary-title" onClick={() => onBrowse(null)}>
          <Icon name="arrowLeft" size={18} /> {title}
        </button>
        : guided ? <span className="sentences-glossary-title"><Icon name="dictionary" size={18} /> {pt ? 'Dicionário português–espanhol' : 'Dictionnaire français–espagnol'}</span>
        : <span>Tu palabra: <strong lang={languageTags[language]}><SpokenText language={language} text={word} localOnly={!courseWord} /></strong></span>}
      <button type="button" ref={closeButton} className="sentence-dictionary-close" aria-label={text('Cerrar diccionario', 'Fermer le dictionnaire', 'Fechar dicionário')} onClick={onClose}>
        <Icon name="close" size={20} />
      </button>
    </div>
    {state.status === 'overview' ? <dl className="sentences-glossary-list" aria-live="polite">
      {state.entries.map(entry => <div key={entry.start}>
        <dt><SpokenText language={language} text={entry.text} localOnly={!entry.meaning}>
          <DictionaryWords language={language} text={entry.text} start={entry.start} onBrowse={onBrowse} />
        </SpokenText></dt>
        <dd lang={entry.meaning ? 'es' : languageTags[language]}>{entry.meaning ?? (pt ? 'Sem tradução no glossário da lição.' : 'Pas de traduction dans le glossaire de la leçon.')}</dd>
      </div>)}
    </dl> : state.status === 'course' ? <div className="sentences-glossary" aria-live="polite">
      <div className="french-word-context">
        {state.gloss && <span className="french-dictionary-label">{pt ? 'Na sua frase' : 'Dans ta phrase'}</span>}
        {state.gloss?.expression ? <>
          <div className="sentences-expression">
            <DictionaryLemma language={language} lemma={state.gloss.expression.text} />
            <p lang="es">{state.gloss.expression.meaning}</p>
          </div>
          <div className="sentences-word-meaning">
            <strong><SpokenText language={language} text={word} /></strong>
            <span lang="es">{translation}</span>
          </div>
        </> : <>
          {state.gloss || courseWord ? <DictionaryLemma language={language} lemma={word} />
            : <DeviceReading><DictionaryLemma language={language} lemma={word} /></DeviceReading>}
          {state.gloss ? <p lang="es">{translation}</p>
            : !state.entry && !state.local && <p>{pt ? 'Essa palavra ainda não aparece no glossário da lição.' : 'Ce mot ne figure pas encore dans le lexique de la leçon.'}</p>}
        </>}
        {state.entry && <div className="french-word-forms">
          <span>{state.entry.kind}</span>
          {state.entry.lemma.toLowerCase() !== normalized.replace(/['‘]/gu, '’') && <span>
            {pt ? state.entry.kind === 'verbo' ? 'Infinitivo' : 'Verbete' : state.entry.kind.startsWith('verbe') ? 'Infinitif' : 'Entrée'} <SpokenText language={language} text={state.entry.lemma} />
          </span>}
          {state.entry.plural && <span>{pt ? 'Plural' : 'Pluriel'} <b>{state.entry.plural}</b></span>}
        </div>}
      </div>
      {state.entry && <div className="french-word-senses">
        <span className="french-dictionary-label">{pt ? state.entry.senses.length > 1 ? 'Sentidos e exemplos' : 'Definição e exemplo' : state.entry.senses.length > 1 ? 'Sens et exemples' : 'Définition et exemple'}</span>
        <ol className="french-senses">
          {state.entry.senses.map(sense => <li key={sense.definition}>
            <p className="french-definition">{sense.domain && <strong>{sense.domain} · </strong>}{sense.definition}</p>
            <SpokenText language={language} text={sense.example} />
            <span lang="es">{sense.spanish}</span>
          </li>)}
        </ol>
      </div>}
      {state.local && <details open={!state.gloss}>
        <summary>{pt ? 'Verbo' : 'Verbe'} · {state.local.entry.lemma}</summary>
        <DictionaryEntryCard entry={state.local.entry} language={language} definitionLanguage={pt ? 'pt' : 'es'}
          title={pt ? 'Sentido geral do verbo' : 'Sens général du verbe'} meaning={state.local.usage ?? state.local.verb.spanishMeanings.join(' · ')} forms={<VerbFormSummary verb={state.local.verb} />} />
      </details>}
    </div> : state.status === 'local' ? <>
      {state.usage ? <article className="dictionary-entry">
        <div className="dictionary-eyebrow">Uso en tu frase</div>
        <DictionaryLemma language={language} lemma={state.entry.lemma} />
        <p className="dictionary-meaning" lang="es">{state.usage}</p>
        <VerbFormSummary verb={state.verb} />
      </article> : <DictionaryEntryCard entry={state.entry} language="en"
        title="Acepción general del verbo" meaning={state.verb.spanishMeanings.join(' · ')} forms={<VerbFormSummary verb={state.verb} />} />}
      <button type="button" className="quiet-button" onClick={() => { closeButton.current?.focus(); setOtherSenses(true); }}>Consultar otras acepciones</button>
    </>
      : state.status === 'ready' && state.result.entry ? <DeviceReading>
        <DictionaryEntryCard entry={state.result.entry} language="en" />
      </DeviceReading> : state.status === 'loading' ? <LoadingStatus>{text('Buscando la palabra…', 'Recherche du mot…', 'Buscando palavra…')}</LoadingStatus>
        : state.status === 'error' ? <Notice tone="warning" actions={<button type="button" className="ll-button"
          onClick={() => { closeButton.current?.focus(); setRetry(value => value + 1); }}>{text('Reintentar', 'Réessayer', 'Tentar novamente')}</button>}>
          {text('No se pudo abrir el diccionario. Tu frase sigue acá.', 'Impossible d’ouvrir le dictionnaire. Ta phrase est conservée.', 'Não foi possível abrir o dicionário. Sua frase foi preservada.')}
        </Notice> : <Notice>No encontramos una entrada para esta palabra. Podés consultar otra palabra de tu frase.</Notice>}
    {otherSenses && <button type="button" className="quiet-button" onClick={() => { closeButton.current?.focus(); setOtherSenses(false); }}>Volver al verbo</button>}
  </section>;
}
