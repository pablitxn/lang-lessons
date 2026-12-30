/** The transcript and the pronunciation cues are separate from assessment evidence. */
export interface ConversationDrill {
  id: string;
  title: string;
  situation: string;
  chunks: readonly [phrase: string, cueEs: string][];
  rhythmEs: string;
  tones: readonly [first: string, second: string];
  toneCueEs: string;
  interpretations: readonly [reading: string, feedbackEs: string][];
  best: number;
  challenge: string;
  reply: string;
  replyCueEs: string;
}

export interface SoundDrill {
  id: string;
  title: string;
  words: readonly [string, string];
  cueEs: string;
}

export interface OralCourse {
  locale: string;
  audio(id: string): string;
  conversations: readonly ConversationDrill[];
  sounds: readonly SoundDrill[];
  carrier(word: string): string;
}

export function lineFor(drill: ConversationDrill) {
  return drill.chunks.map(([phrase]) => phrase).join(' ');
}
