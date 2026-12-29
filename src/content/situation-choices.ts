/** Only these authored branches may be saved. No recordings or transcripts. */
export const situationChoices = {
  gare: [['arrival'], ['direct'], ['window', 'aisle', 'either']],
  boulangerie: [['order'], ['chocolate', 'brioche'], ['card', 'cash']],
  hotel: [['noise'], ['price'], ['accept']],
  cafe: [['invite'], ['saturday', 'sunday'], ['inside', 'outside']],
  telephone: [['reschedule'], ['friday'], ['early', 'late']],
} as const;
export type SituationId = keyof typeof situationChoices;
export const situationIds = Object.keys(situationChoices) as SituationId[];
/** A follow-up can only be resumed at the decision that prompted it. */
export const followUpSteps = {
  deadline: ['gare', 0], direct: ['gare', 1], quantity: ['boulangerie', 0],
  bread: ['boulangerie', 0], price: ['hotel', 1], day: ['telephone', 1],
} as const satisfies Record<string, readonly [SituationId, number]>;
export type FollowUpId = keyof typeof followUpSteps;
export const replyLimit = 400;
export type SituationLanguage = 'fr' | 'pt';
