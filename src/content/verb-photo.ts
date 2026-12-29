import type { VerbEntry, VerbId } from '../contracts';
import type { VERB_PHOTOS } from './verb-photos-en';
import type { FRENCH_VERB_PHOTOS } from './verb-photos-fr';
import type { PORTUGUESE_VERB_PHOTOS } from './verb-photos-pt';

export type VerbPhoto = (typeof PORTUGUESE_VERB_PHOTOS)[number] | (typeof VERB_PHOTOS)[number] | (typeof FRENCH_VERB_PHOTOS)[number];

/** Some photographs illustrate multiple verbs, each with a different context. */
export function findPhoto(photos: readonly VerbPhoto[], id: VerbId, src: string) {
  return photos.find(photo => photo.verbId === id && photo.src === src);
}

export function pictureInformation(photos: readonly VerbPhoto[], verb: VerbEntry): string {
  const photo = findPhoto(photos, verb.id, verb.image.src);
  if (verb.language === 'pt') {
    return photo && 'tooltip_pt' in photo ? photo.tooltip_pt : 'Observe a cena. Que ação você consegue imaginar?';
  }
  if (verb.language === 'fr') {
    return photo && 'tooltip_fr' in photo ? photo.tooltip_fr : 'Observe la scène. Quelle action peux-tu imaginer ?';
  }
  return photo?.tooltip_en ?? 'A small moment holds a story.';
}
