import englishSnapshot from '../features/verbs/dictionary/wiktionary.snapshot.json';
import frenchSnapshot from '../features/verbs/dictionary/french.snapshot.json';
import type { LearningLanguage } from '../contracts';
import englishSnapshotUrl from '../features/verbs/dictionary/wiktionary.snapshot.json?url';
import frenchSnapshotUrl from '../features/verbs/dictionary/french.snapshot.json?url';
import situationPhotos from '../../content/fr/situations/asset-ledger.json';
import { DictionaryCredits } from '../ui/dictionary/DictionaryCredits';

/** Keep the full attribution available without interrupting a learning exercise. */
export function LearningCredits({ language = 'en' }: { language?: LearningLanguage }) {
  const snapshot = language === 'fr' ? frenchSnapshot : englishSnapshot;
  const snapshotUrl = language === 'fr' ? frenchSnapshotUrl : englishSnapshotUrl;
  const french = language === 'fr';
  return <section className="preferences-section learning-credits" aria-labelledby="credits-title">
    <h3 id="credits-title">{french ? 'Crédits' : 'Credits'}</h3>
    <DictionaryCredits language={language} />
    <h4>{french ? 'Sons' : 'Sounds'}</h4>
    <p>{french ? 'Effets sonores originaux de Lang Lessons et sélection de sons adaptés de ' : 'Original effects by Lang Lessons and adapted selections from '}
      <a href="https://kenney.nl/assets/interface-sounds" target="_blank" rel="noreferrer">Kenney Interface Sounds</a>
      {' · '}<a href="https://creativecommons.org/publicdomain/zero/1.0/" target="_blank" rel="noreferrer">CC0 1.0</a>.
    </p>
    <h4>Avatars</h4>
    <p>{french ? 'Nous avons personnalisé les traits, les couleurs et les arrière-plans de ces avatars DiceBear.' : 'We customized the features, colors and backgrounds of these DiceBear designs.'}</p>
    {[
      ['Micah', 'micah', 'Avatar Illustration System', '829741575478342595', 'Micah Lanier', 'CC BY 4.0'],
      ['Big Smile', 'big-smile', 'Custom Avatar', '881358461963645496', 'Ashley Seo', 'CC BY 4.0'],
      ['Lorelei', 'lorelei', 'Lorelei', '1198749693280469639', 'Lisa Wischofsky', 'CC0 1.0'],
    ].map(([style, slug, title, id, artist, license]) => <p key={style}>
      <a href={`https://www.dicebear.com/styles/${slug}/`} target="_blank" rel="noreferrer">DiceBear {style}</a>
      {' · '}<a href={`https://www.figma.com/community/file/${id}`} target="_blank" rel="noreferrer">{title}</a>
      {french ? ' par ' : ' by '}{artist}
      {' · '}<a href={license === 'CC0 1.0' ? 'https://creativecommons.org/publicdomain/zero/1.0/' : 'https://creativecommons.org/licenses/by/4.0/'}
        target="_blank" rel="noreferrer">{license}</a>
    </p>)}
    {french ? <>
      <h4>Voix de la leçon Situations</h4>
      <p>Dialogues originaux synthétisés avec <a href="https://huggingface.co/rhasspy/piper-voices" target="_blank" rel="noreferrer">Piper</a>, puis normalisés et encodés en AAC.</p>
      <p>Gare et hôtel · <a href="https://datashare.ed.ac.uk/handle/10283/2353" target="_blank" rel="noreferrer">SIWIS</a> (J. Yamagishi, P.-E. Honnet, P. Garner et A. Lazaridis, 2017) · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>.</p>
      <p>Boulangerie, café et téléphone · ISIR, UPMC (<a href="https://github.com/marytts/upmc-jessica-data" target="_blank" rel="noreferrer">Jessica</a> et <a href="https://github.com/marytts/upmc-pierre-data" target="_blank" rel="noreferrer">Pierre</a>) · <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA 4.0</a>.</p>
      <h4>Photographies de la leçon Situations</h4>
      <p>{situationPhotos.assets.map((photo, index) => <span key={photo.asset_id}>
        {index > 0 && ' · '}<a href={photo.source_url} target="_blank" rel="noreferrer">{photo.creator}</a>
      </span>)}{' · '}<a href="https://www.pexels.com/license/" rel="noreferrer" target="_blank">Licence Pexels</a></p>
      <h4>Dictionnaire</h4>
      <p>Contributions de la communauté du Wiktionnaire sous licence <a href={snapshot.licenseUrl} target="_blank" rel="noreferrer">{snapshot.license}</a>. Définitions adaptées en espagnol par Lang Lessons.</p>
      <p>Nous avons retenu les sens courants et les transcriptions phonétiques des articles du Wiktionnaire cités ci-dessous. La prononciation est donnée à titre indicatif et peut varier selon les accents. Les exemples sont de Lang Lessons.</p>
      <p>Nous avons écarté les autres sens, les citations littéraires, les étymologies, les enregistrements et les images. Les adaptations conservent la même licence. Le Wiktionnaire et ses contributeurs ne cautionnent pas cette application.</p>
      <p>Articles consultés le {new Date(snapshot.retrievedOn).toLocaleDateString('fr-FR', { dateStyle: 'long', timeZone: 'UTC' })}. Cette sélection de verbes n’est pas exhaustive.</p>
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
      {french ? 'Télécharger la sélection avec les crédits (CC BY-SA 4.0)' : 'Download attributed snapshot (CC BY-SA 4.0)'}</a>
  </section>;
}
