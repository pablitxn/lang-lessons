import { useId, useState } from 'react';
import type { Copy, Trio } from '../../content/conversations/types';
import { VERB_PHOTOS } from '../../content/verb-photos-en';
import { Icon } from '../../ui/Icon';

export function Photos({ photos, step, t }: { photos: Trio; step: number; t: Copy }) {
  const [detail, setDetail] = useState<number>();
  const prefix = useId();
  return <div className="cc-photos">
    {photos.map((id, index) => {
      const shot = VERB_PHOTOS.find(item => item.asset_id === id)!;
      const enlarged = detail === index;
      const label = enlarged ? t('Show all photos', 'Afficher toutes les photos', 'Mostrar todas as fotos')
        : t('Enlarge photo', 'Agrandir la photo', 'Ampliar foto') + ' ' + (index + 1);
      return <button key={id} type="button" aria-current={index === step ? 'step' : undefined}
        aria-expanded={enlarged} title={label} aria-label={label} aria-describedby={prefix + index}
        hidden={detail !== undefined && !enlarged} onClick={() => setDetail(enlarged ? undefined : index)}>
        <img id={prefix + index} src={shot.src} lang="es" alt={shot.nonvisual_cue_es} width={280} height={180} />
        <span>{index + 1}</span><Icon name={enlarged ? 'close' : 'expand'} size={15} />
      </button>;
    })}
  </div>;
}
