import { CredentialRedemption } from './app/CredentialLinks';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { LearningApplication } from './app/LearningApplication';
import type { LessonRenderer } from './app/LessonSession';
import { supportsSituations, type LearningLanguage, type LessonMode } from './contracts';
import { loadSentences } from './content/load-sentences';
import { loadVerbPractice } from './features/verbs/load-practice';
import { networkHints } from './app/lesson-assets';

async function loadLesson(mode: LessonMode, language: LearningLanguage, preparePicture: boolean): Promise<LessonRenderer> {
  if (mode === 'situations') {
    if (!supportsSituations(language)) throw new Error('Conversation practice is not available for this course.');
    const { SituationsLesson } = await import('./features/situations/SituationsLesson');
    return (_, props) => <SituationsLesson {...props} language={language} key={language} />;
  }
  if (mode === 'sentence') {
    const [{ SentenceLesson }, sentences] = await Promise.all([import('./features/sentences'), loadSentences(language)]);
    return (_, props) => <SentenceLesson {...props} sentences={sentences} />;
  }
  const [{ VerbLesson, preparePictureOpening, createPicturePreload }, practice] = await Promise.all([import('./features/verbs'), loadVerbPractice(language, mode)]);
  const opening = preparePicture && !networkHints()?.saveData ? preparePictureOpening(practice) : undefined;
  if (opening) {
    const { src, verbId } = opening.firstPhotos[0]!;
    createPicturePreload().setNext({ key: verbId, src });
  }
  return (_, props) => <VerbLesson {...props} mode={mode} practice={practice} opening={opening} />;
}

const credentialPage = location.pathname === '/account/credentials';
let credentialToken: string | null = null;
if (credentialPage) {
  const token = new URLSearchParams(location.hash.slice(1)).get('token');
  credentialToken = token && /^[A-Za-z0-9_-]{43}$/.test(token) ? token : null;
  history.replaceState(null, '', location.pathname);
}
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {credentialPage ? <CredentialRedemption token={credentialToken} /> : <LearningApplication loadLesson={loadLesson} />}
  </StrictMode>
);
