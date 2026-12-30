import type { Trio } from '../../content/conversations/types';
import { VERB_PHOTOS } from '../../content/verb-photos-en';

export function Photos({ photos, step }: { photos: Trio; step: number }) {
  return <div className="cc-photos">
    {photos.map((id, index) => {
      const shot = VERB_PHOTOS.find(item => item.asset_id === id)!;
      return <figure key={id} aria-current={index === step ? 'step' : undefined}>
        <img src={shot.src} lang="es" alt={shot.nonvisual_cue_es} width={280} height={180} />
        <figcaption>{index + 1}</figcaption>
      </figure>;
    })}
  </div>;
}
