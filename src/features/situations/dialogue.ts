import { portugueseOutcome, portugueseWritingNote } from './portuguese-dialogue';
import { situationCourses } from '../../content/situation-course';
import type { SceneProgress } from '../progress/written-snapshot';
import { situationIds, type SituationLanguage, type FollowUpId } from '../../content/situation-choices';
import type { Turn } from '../../content/situation-scenes';

const numbers: Record<string, string> = {
  deux: '2', cinq: '5', six: '6', quatorze: '14', quinze: '15', seize: '16',
  'dix sept': '17', 'dix huit': '18', 'quarante deux': '42', 'quarante cinq': '45',
  'quarante huit': '48', cinquante: '50', trente: '30', 'et demie': '30', 'et demi': '30',
};

/** Typing, dictation and the guided recording path use the same local dialogue. */
export function normalizeReply(input: string) {
  return input.toLocaleLowerCase('fr').normalize('NFD').replace(/\p{M}/gu, '').replaceAll('œ', 'oe')
    .replace(/(\d)\s*h\s*(?=\d)/g, '$1 ')
    .replace(/[^a-z0-9]+/g, ' ').trim()
    .replace(/\b(dix sept|dix huit|quarante deux|quarante cinq|quarante huit|cinquante|trente|et demie?|deux|cinq|six|quatorze|quinze|seize)\b/g, key => numbers[key]!)
    .replace(/\b(\d+) (?:h|heures?) (?:moins le quart)\b/g, (_, h: string) => String(Number(h) - 1) + ' 45')
    .replace(/\b(\d+) (?:h|heures?)\b */g, '$1 ').trim();
}

/** Short, local notes for unambiguous written forms. Never apply them to speech. */
export function writingNote(reply: string, language: SituationLanguage = 'fr'): string | undefined {
  if (language === 'pt') return portugueseWritingNote(reply);
  const words = normalizeReply(reply);
  if (/\bquel heure\b/.test(words)) return 'On écrit « à quelle heure ? ». Le mot heure est féminin.';
  if (/\bje prend\b/.test(words)) return 'Avec je, prends se termine par un s. Par exemple, « je prends le direct ».';
  if (/\bje veut\b/.test(words)) return 'Avec je, on écrit « je veux ». La forme « il veut » se termine par un t.';
  if (/\bje voudrait\b/.test(words)) return 'Pour une demande polie, écris « je voudrais » avec un s à la fin.';
  if (/\b2 croissant\b/.test(words)) return 'Après deux, ajoute le s du pluriel à l’écrit. On écrit « deux croissants ».';
  if (/\ben carte\b/.test(words)) return 'Pour régler un achat, on dit « par carte » ou « en espèces ».';
  if (/\bje peux pas\b/.test(words)) return '« Je peux pas » est courant à l’oral. Dans une demande écrite, préfère « je ne peux pas ».';
  return undefined;
}

export function turnFor({ id, answers, followUp }: SceneProgress, language: SituationLanguage = 'fr'): Turn | undefined {
  const { scenes, followUps } = situationCourses[language];
  const turn = scenes[id].turns[answers.length];
  if (!turn || !followUp) return turn;
  const { line, hint, prompt, example } = followUps[followUp];
  // Every follow-up targets a single pending decision with a more specific cue.
  return { ...turn, line, hint, prompt, choices: [{ ...turn.choices[0]!, example }] };
}

export function lineFor(progress: SceneProgress, language: SituationLanguage = 'fr') {
  const line = turnFor(progress, language)?.line ?? situationCourses[language].scenes[progress.id].closing;
  return typeof line === 'function' ? line(progress.answers) : line;
}

export function newScenes(): SceneProgress[] {
  return situationIds.map(id => ({ id, answers: [], draft: '' }));
}

export type Outcome =
  | { kind: 'advance'; answer: string }
  | { kind: 'clarify'; question: FollowUpId }
  | { kind: 'repeat' }
  | { kind: 'retry'; prompt: string };

export function afterReply(progress: SceneProgress, outcome: Exclude<Outcome, { kind: 'retry' }>): SceneProgress {
  if (outcome.kind === 'repeat') return { ...progress, draft: '' };
  if (outcome.kind === 'clarify') return { ...progress, draft: '', followUp: outcome.question };
  const { followUp, ...previous } = progress;
  return { ...previous, draft: '', answers: [...progress.answers, outcome.answer] };
}

function lastPreference(words: string) {
  return words.split(/\b(?:mais|plutot|en fait|finalement)\b/).at(-1)?.trim() || words;
}

function identify(turn: Turn, words: string): Outcome {
  const choiceWords = lastPreference(words);
  const options = turn.choices.filter(({ match }) =>
    typeof match === 'function' ? match(words) : match.test(turn.choices.length === 1 ? words : choiceWords));
  if (options.length === 1) return { kind: 'advance', answer: options[0]!.id };
  const question = turn.clarify?.(words);
  return question ? { kind: 'clarify', question } : { kind: 'retry', prompt: turn.prompt };
}

export function respond(progress: SceneProgress, input: string, language: SituationLanguage = 'fr'): Outcome | null {
  const step = progress.answers.length;
  const turn = turnFor(progress, language);
  if (!turn || !input.trim()) return null;

  if (language === 'pt') return portugueseOutcome(progress, turn, input);
  const words = normalizeReply(input);
  const retry: Outcome = { kind: 'retry', prompt: turn.prompt };
  const { id, followUp } = progress;
  if (/\b(repet\w*|redire|redis|pas compris|plus lentement)\b/.test(words)) return { kind: 'repeat' };
  if (followUp === 'deadline' && /\b(18|6 du soir)\b/.test(words)) return { kind: 'advance', answer: 'arrival' };

  if (id === 'boulangerie' && step === 0) {
    if (/\b(pas de (baguette|croissants?)|ne veux pas|non merci)\b/.test(words)) return retry;
    if (followUp === 'bread' && /^(oui|bien sur|tout a fait)( merci| s il vous plait)?$/.test(words)) {
      return { kind: 'advance', answer: 'order' };
    }
    if (followUp === 'quantity' && /^(?:2|il m en (?:faut|faudrait) 2)(?: merci| s il vous plait)?$/.test(words)) {
      return { kind: 'advance', answer: 'order' };
    }
    const previous = followUp === 'quantity' ? 'baguette ' : followUp === 'bread' ? '2 croissants ' : '';
    return identify(turn, previous + words);
  }

  // A refusal, question about both options or unknown phrasing is never marked wrong.
  const positive = lastPreference(words);
  if (step === 2 || step === 1 && id !== 'hotel' && id !== 'telephone') {
    if (/\b(?:ne (?:veux|peux|prends|souhaite|prefere) (?:pas|plus)|pas (?:de |du |le |la |cote |en |par |a )?(?:direct|fenetre|couloir|carte|especes|samedi|dimanche|brioche|pain|terrasse|maintenant|dehors|dedans|17 30|18 30|5 30|6 30)|ni .+ ni|annuler|refuse)\b/.test(positive)) return retry;
    if (id === 'hotel' && /^(?:non|pas)\b/.test(positive)) return retry;
    if (followUp === 'direct' && /^(?:oui|d accord|je (?:le )?prends|ca me va)(?: merci| s il vous plait)?$/.test(words)) {
      return { kind: 'advance', answer: 'direct' };
    }
  }
  return identify(turn, words);
}
