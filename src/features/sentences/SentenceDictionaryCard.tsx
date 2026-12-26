import { useEffect, useRef, useState } from 'react';
import { parseWordDictionaryResponse, type DictionaryEntry, type VerbEntry, type ExerciseIdentity, type SentenceEntry, type WordDictionaryResponse } from '../../contracts';
import { DictionaryEntryCard } from '../../ui/dictionary/DictionaryEntryCard';
import { Icon } from '../../ui/Icon';
import { Notice } from '../../ui/Notice';
import { LoadingStatus } from '../../ui/LoadingStatus';
import { rememberDictionarySources } from '../../ui/dictionary/dictionary-credits';
import { VerbFormSummary } from '../verbs/VerbFormSummary';
import { loadVerbPractice } from '../verbs/load-practice';
import { lookupVerbInPractice } from '../verbs/dictionary/lookup';

type LookupState =
  | { status: 'loading' | 'error' }
  | { status: 'local'; verb: VerbEntry; entry: DictionaryEntry; usage: string | undefined }
  | { status: 'ready'; result: WordDictionaryResponse };

/** Fetch only an explicitly selected word. Exercise/draft changes unmount and cancel this view. */
export function SentenceDictionaryCard({ id, word, draft, sentence, identity, onClose }: {
  id: string; word: string; draft: string; sentence: SentenceEntry; identity: ExerciseIdentity; onClose(): void;
}) {
  const language = sentence.language ?? 'en';
  const normalized = word.normalize('NFC').toLocaleLowerCase(language);
  const [state, setState] = useState<LookupState>({ status: 'loading' });
  const [retry, setRetry] = useState(0);
  const [otherSenses, setOtherSenses] = useState(false);
  const closeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    setState({ status: 'loading' });
    void (async () => {
      try {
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
  }, [word, draft, sentence.id, language, identity.sessionId, identity.exerciseId, identity.generation, normalized, retry, otherSenses]);

  const french = language === 'fr';
  return <section id={id} className="sentence-dictionary" aria-label={french ? `Dictionnaire : ${word}` : `Diccionario: ${word}`} lang={french ? 'fr' : 'es'}
    onKeyDown={event => {
      if (event.key !== 'Escape') return;
      event.preventDefault(); event.stopPropagation(); onClose();
    }}>
    <div className="sentence-dictionary-heading">
      <span>{french ? 'Ton mot : ' : 'Tu palabra: '}<strong lang={language}>{word}</strong></span>
      <button type="button" ref={closeButton} className="sentence-dictionary-close" aria-label={french ? 'Fermer le dictionnaire' : 'Cerrar diccionario'} onClick={onClose}>
        <Icon name="close" size={20} />
      </button>
    </div>
    {state.status === 'local' ? <>
      {state.usage ? <article className="dictionary-entry">
        <div className="dictionary-eyebrow">{french ? 'Emploi dans ta phrase' : 'Uso en tu frase'}</div>
        <h2 lang={language}>{state.entry.lemma}</h2>
        <p className="dictionary-meaning" lang="es">{state.usage}</p>
        <VerbFormSummary verb={state.verb} />
      </article> : <DictionaryEntryCard entry={state.entry} language={language} definitionLanguage={language === 'fr' ? 'es' : 'en'}
        title={french ? 'Sens général du verbe' : 'Acepción general del verbo'} meaning={state.verb.spanishMeanings.join(' · ')} forms={<VerbFormSummary verb={state.verb} />} />}
      <button type="button" className="quiet-button" onClick={() => { closeButton.current?.focus(); setOtherSenses(true); }}>{french ? 'Voir les autres sens' : 'Consultar otras acepciones'}</button>
    </>
      : state.status === 'ready' && state.result.entry ? <>
        <DictionaryEntryCard entry={state.result.entry} language={language} definitionLanguage="en" title={french ? 'Dictionnaire · définitions en anglais' : 'Diccionario'} />
      </> : state.status === 'loading' ? <LoadingStatus>{french ? 'Recherche du mot…' : 'Buscando la palabra…'}</LoadingStatus>
        : state.status === 'error' ? <Notice tone="warning" actions={<button type="button" className="ll-button"
          onClick={() => { closeButton.current?.focus(); setRetry(value => value + 1); }}>{french ? 'Réessayer' : 'Reintentar'}</button>}>
          {french ? 'Impossible d’ouvrir le dictionnaire. Ta phrase est conservée.' : 'No se pudo abrir el diccionario. Tu frase sigue acá.'}
        </Notice> : <Notice>{french ? 'Ce mot ne figure pas dans le dictionnaire. Tu peux en choisir un autre dans ta phrase.' : 'No encontramos una entrada para esta palabra. Podés consultar otra palabra de tu frase.'}</Notice>}
    {otherSenses && <button type="button" className="quiet-button" onClick={() => { closeButton.current?.focus(); setOtherSenses(false); }}>{french ? 'Revenir au verbe' : 'Volver al verbo'}</button>}
  </section>;
}
