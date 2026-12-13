import englishSnapshot from '../features/verbs/dictionary/wiktionary.snapshot.json';
import frenchSnapshot from '../features/verbs/dictionary/french.snapshot.json';
import type { LearningLanguage } from '../contracts';
import englishSnapshotUrl from '../features/verbs/dictionary/wiktionary.snapshot.json?url';
import frenchSnapshotUrl from '../features/verbs/dictionary/french.snapshot.json?url';
import { DictionaryCredits } from '../ui/dictionary/DictionaryCredits';

/** Keep the full attribution available without interrupting a learning exercise. */
export function LearningCredits({ language = 'en' }: { language?: LearningLanguage }) {
  const snapshot = language === 'fr' ? frenchSnapshot : englishSnapshot;
  const snapshotUrl = language === 'fr' ? frenchSnapshotUrl : englishSnapshotUrl;
  const french = language === 'fr';
  return <section className="preferences-section learning-credits" aria-labelledby="credits-title">
    <h3 id="credits-title">{french ? 'Créditos' : 'Credits'}</h3>
    <DictionaryCredits language={language} />
    <h4>{french ? 'Sonidos' : 'Sounds'}</h4>
    <p>{french ? 'Efectos originales de Lang Lessons y una selección adaptada de ' : 'Original effects by Lang Lessons and adapted selections from '}
      <a href="https://kenney.nl/assets/interface-sounds" target="_blank" rel="noreferrer">Kenney Interface Sounds</a>
      {' · '}<a href="https://creativecommons.org/publicdomain/zero/1.0/" target="_blank" rel="noreferrer">CC0 1.0</a>.
    </p>
    <h4>{french ? 'Avatares' : 'Avatars'}</h4>
    <p>{french ? 'Adaptamos los rasgos, los colores y los fondos de estos diseños de DiceBear.' : 'We customized the features, colors and backgrounds of these DiceBear designs.'}</p>
    {[
      ['Micah', 'micah', 'Avatar Illustration System', '829741575478342595', 'Micah Lanier', 'CC BY 4.0'],
      ['Big Smile', 'big-smile', 'Custom Avatar', '881358461963645496', 'Ashley Seo', 'CC BY 4.0'],
      ['Lorelei', 'lorelei', 'Lorelei', '1198749693280469639', 'Lisa Wischofsky', 'CC0 1.0'],
    ].map(([style, slug, title, id, artist, license]) => <p key={style}>
      <a href={`https://www.dicebear.com/styles/${slug}/`} target="_blank" rel="noreferrer">DiceBear {style}</a>
      {' · '}<a href={`https://www.figma.com/community/file/${id}`} target="_blank" rel="noreferrer">{title}</a>
      {french ? ' de ' : ' by '}{artist}
      {' · '}<a href={license === 'CC0 1.0' ? 'https://creativecommons.org/publicdomain/zero/1.0/' : 'https://creativecommons.org/licenses/by/4.0/'}
        target="_blank" rel="noreferrer">{license}</a>
    </p>)}
    {french ? <>
      <h4>Diccionario</h4>
      <p>{snapshot.attribution}. Licencia <a href={snapshot.licenseUrl} target="_blank" rel="noreferrer">{snapshot.license}</a>.</p>
      <p>Seleccionamos acepciones cotidianas y transcripciones fonéticas de las versiones enlazadas del Wiktionnaire. Adaptamos las definiciones al español. La pronunciación es orientativa y admite otros acentos. Los ejemplos son originales de Lang Lessons.</p>
      <p>Omitimos otras acepciones, citas literarias, etimologías, audios e imágenes. El contenido adaptado conserva la misma licencia. El Wiktionnaire y sus colaboradores no avalan esta aplicación.</p>
      <p>Consulta del {snapshot.retrievedOn}. Esta selección de verbos es una referencia parcial.</p>
    </> : <>
    <h4>Dictionary</h4>
    <p>Definitions, pronunciations and examples by {snapshot.attribution}, under <a href={snapshot.licenseUrl} target="_blank" rel="noreferrer">{snapshot.license}</a>.</p>
    <p>Selected English verb senses. {snapshot.modifications}</p>
    <p>Adapted dictionary content is offered under the same license. Wiktionary and its contributors do not endorse this application.</p>
    <p>Retrieved {snapshot.retrievedOn}. These entries are a selected learning reference, not a complete dictionary.</p>
    </>}
    <ul className="learning-credit-entries">{snapshot.entries.map(entry => <li key={entry.content.lemma}>
      <a href={entry.sourceUrl} target="_blank" rel="noreferrer">{entry.content.lemma}</a>
    </li>)}</ul>
    <a className="learning-credits-download" href={snapshotUrl} download={french ? 'french.snapshot.json' : 'wiktionary.snapshot.json'}>
      {french ? 'Descargar selección con créditos (CC BY-SA 4.0)' : 'Download attributed snapshot (CC BY-SA 4.0)'}</a>
  </section>;
}
