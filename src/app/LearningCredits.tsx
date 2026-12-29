import { copyFor } from '../ui/course-copy';
import portugueseSnapshotUrl from '../../content/pt/verbs.json?url';
import englishSnapshot from '../features/verbs/dictionary/wiktionary.snapshot.json';
import frenchSnapshot from '../features/verbs/dictionary/french.snapshot.json';
import type { LearningLanguage } from '../contracts';
import englishSnapshotUrl from '../features/verbs/dictionary/wiktionary.snapshot.json?url';
import frenchSnapshotUrl from '../features/verbs/dictionary/french.snapshot.json?url';
import situationPhotos from '../../content/fr/situations/asset-ledger.json';
import { VERB_PHOTOS } from '../content/verb-photos-en';
import { DictionaryCredits } from '../ui/dictionary/DictionaryCredits';

/** Keep the full attribution available without interrupting a learning exercise. */
export function LearningCredits({ language = 'en' }: { language?: LearningLanguage }) {
  const text = copyFor(language);
  const french = language === 'fr';
  return <section className="preferences-section learning-credits" aria-labelledby="credits-title">
    <h3 id="credits-title">{text('Credits', 'Crédits', 'Créditos')}</h3>
    <DictionaryCredits language={language} />
    <h4>{text('Sounds', 'Sons', 'Sons')}</h4>
    <p>{text('Original effects by Lang Lessons and adapted selections from ', 'Effets sonores originaux de Lang Lessons et sélection de sons adaptés de ', 'Efeitos sonoros originais do Lang Lessons e seleção de sons adaptados de ')}
      <a href="https://kenney.nl/assets/interface-sounds" target="_blank" rel="noreferrer">Kenney Interface Sounds</a>
      {' · '}<a href="https://creativecommons.org/publicdomain/zero/1.0/" target="_blank" rel="noreferrer">CC0 1.0</a>.
    </p>
    <details className="verb-photo-credits">
      <summary>{text('Portuguese, French and English verb photographs', 'Photographies des verbes en portugais, en français et en anglais', 'Fotografias dos verbos em português, francês e inglês')}</summary>
      <ul className="learning-credit-entries">{VERB_PHOTOS.map(photo => <li key={photo.asset_id}>
        <a href={photo.source_url} target="_blank" rel="noreferrer">{photo.creator} / {photo.provider}</a>
        {' · '}<a href={photo.license_url} target="_blank" rel="noreferrer">{photo.license}</a>
      </li>)}</ul>
    </details>
    <h4>Avatars</h4>
    <p>{text('We customized the features, colors and backgrounds of these DiceBear designs.', 'Nous avons personnalisé les traits, les couleurs et les arrière-plans de ces avatars DiceBear.', 'Personalizamos os traços, as cores e os fundos destes avatares do DiceBear.')}</p>
    {[
      ['Micah', 'micah', 'Avatar Illustration System', '829741575478342595', 'Micah Lanier', 'CC BY 4.0'],
      ['Big Smile', 'big-smile', 'Custom Avatar', '881358461963645496', 'Ashley Seo', 'CC BY 4.0'],
      ['Lorelei', 'lorelei', 'Lorelei', '1198749693280469639', 'Lisa Wischofsky', 'CC0 1.0'],
    ].map(([style, slug, title, id, artist, license]) => <p key={style}>
      <a href={`https://www.dicebear.com/styles/${slug}/`} target="_blank" rel="noreferrer">DiceBear {style}</a>
      {' · '}<a href={`https://www.figma.com/community/file/${id}`} target="_blank" rel="noreferrer">{title}</a>
      {text(' by ', ' par ', ' por ')}{artist}
      {' · '}<a href={license === 'CC0 1.0' ? 'https://creativecommons.org/publicdomain/zero/1.0/' : 'https://creativecommons.org/licenses/by/4.0/'}
        target="_blank" rel="noreferrer">{license}</a>
    </p>)}
    {language !== 'en' && <>
      <h4>{french ? 'Voix de la leçon Situations' : 'Vozes da lição Situações'}</h4>
      <p>{french ? 'Les voix sont générées en direct par GPT-Live 1.2 d’OpenAI à partir des dialogues de la leçon.' : 'As vozes são geradas ao vivo pelo GPT-Live 1.2 da OpenAI a partir dos diálogos da lição.'}</p>
      <h4>{french ? 'Photographies de la leçon Situations' : 'Fotografias da lição Situações'}</h4>
      <p>{situationPhotos.assets.map((photo, index) => <span key={photo.asset_id}>
        {index > 0 && ' · '}<a href={photo.source_url} target="_blank" rel="noreferrer">{photo.creator}</a>
      </span>)}{' · '}<a href="https://www.pexels.com/license/" rel="noreferrer" target="_blank">{french ? 'Licence Pexels' : 'Licença da Pexels'}</a></p>
    </>}
    <DictionaryAttribution language={language} />
  </section>;
}

function DictionaryAttribution({ language }: { language: LearningLanguage }) {
  if (language === 'pt') return <>
    <h4>Dicionário</h4>
    <p>As definições, as notas e os exemplos de português do Brasil foram preparados para o Lang Lessons. As transcrições servem de referência e podem variar de acordo com a região.</p>
    <a className="learning-credits-download" href={portugueseSnapshotUrl} download="portugues-brasil.json">Baixar o material dos verbos</a>
  </>;
  const french = language === 'fr';
  const snapshot = french ? frenchSnapshot : englishSnapshot;
  const snapshotUrl = french ? frenchSnapshotUrl : englishSnapshotUrl;
  return <>
    {french ? <>
      <h4>Dictionnaire</h4>
      <p>Contributions de la communauté du Wiktionnaire sous licence <a href={snapshot.licenseUrl} target="_blank" rel="noreferrer">{snapshot.license}</a>. Définitions adaptées en espagnol par Lang Lessons.</p>
      <p>Nous avons retenu les sens courants et les transcriptions phonétiques des articles du Wiktionnaire cités ci-dessous. La prononciation est donnée à titre indicatif et peut varier selon les accents. Les exemples sont de Lang Lessons.</p>
      <p>Nous avons écarté les autres sens, les citations littéraires, les étymologies, les enregistrements et les images. Les adaptations conservent la même licence. Le Wiktionnaire et ses contributeurs ne cautionnent pas cette application.</p>
      <p>Dernière consultation des sources le {new Date(snapshot.retrievedOn).toLocaleDateString('fr-FR', { dateStyle: 'long', timeZone: 'UTC' })}. Les dates de consultation de chaque article figurent dans le fichier à télécharger.</p>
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
  </>;
}
