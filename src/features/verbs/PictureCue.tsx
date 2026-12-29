import { useEffect, useId, useRef, useState, type ReactNode, type Ref } from 'react';
import { languageTags, type LearningLanguage } from '../../contracts';
import { copyFor } from '../../ui/course-copy';
import { Icon } from '../../ui/Icon';
import { LoadingStatus } from '../../ui/LoadingStatus';
import { Notice } from '../../ui/Notice';
import { PictureInfo } from './PictureInfo';
import { useCueNavigation } from './use-cue-navigation';

/** Keeps the complete photograph visible at its natural aspect ratio. */
export function PictureCue({ image, imageRef, information, navigation, onHoldChange, language = 'en' }: {
  language?: LearningLanguage;
  image: { src: string; alt: string };
  imageRef?: Ref<HTMLImageElement>;
  information: string;
  navigation: ReactNode;
  onHoldChange: (id: string, held: boolean) => void;
}) {
  const text = copyFor(language);
  const id = useId();
  const { frameProps, hide } = useCueNavigation<HTMLElement>();
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const latestHold = useRef(onHoldChange);
  latestHold.current = onHoldChange;
  const [photo, setPhoto] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    dialog.current?.showModal();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      dialog.current?.close();
      document.body.style.overflow = previousOverflow;
      latestHold.current(id, false);
    };
  }, [open, id]);
  useEffect(() => () => latestHold.current(id, false), [id]);

  function expand() {
    // Hold synchronously so a ready advancement timer cannot replace this photo.
    latestHold.current(id, true);
    setOpen(true);
    hide();
  }
  function close() {
    dialog.current?.close();
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }

  return <>
    <div className="ll-cue verbs-picture-cue">
      <figure className="verbs-picture-frame" {...(photo === 'failed' ? { 'data-unavailable': true } : frameProps)}>
        {photo === 'loading' && <LoadingStatus>{text('Loading picture…', 'Chargement de l’image…', 'Carregando imagem…')}</LoadingStatus>}
        {photo === 'failed' ? <Notice className="verbs-picture-unavailable" title={text('The picture didn’t load. Use this clue instead.', 'L’image n’a pas pu être chargée. Utilise cet indice.', 'A imagem não carregou. Use esta pista.')}>
          {language !== 'en' ? <span lang={languageTags[language]}>{information}</span> : <span lang="es">{image.alt}</span>}
        </Notice>
          : <img ref={imageRef} className="verbs-picture" fetchPriority="high" src={image.src} alt={image.alt} lang={language === 'en' ? 'en' : 'es'}
              onLoad={() => setPhoto('ready')} onError={() => setPhoto('failed')} />}
        {photo === 'ready' && <button type="button" ref={trigger} className="verbs-photo-button verbs-expand"
          aria-label={text('Expand picture', 'Agrandir l’image', 'Ampliar imagem')} aria-haspopup="dialog" aria-expanded={open} aria-controls={id} onClick={expand}>
          <Icon name="expand" size={20} />
        </button>}
        <figcaption><PictureInfo language={language} label={text('Picture information', 'Informations sur l’image', 'Informações da imagem')} text={information} holdId={`${id}-info`} onHoldChange={onHoldChange} /></figcaption>
        {navigation}
      </figure>
    </div>
    <dialog ref={dialog} id={id} className="verbs-picture-dialog" aria-label={text('Expanded picture', 'Image agrandie', 'Imagem ampliada')}
      onCancel={event => { event.preventDefault(); close(); }}
      onKeyDown={event => {
        if (event.key === 'Tab') {
          // The viewer has one interactive control; keep its keyboard cycle local.
          event.preventDefault();
          event.currentTarget.querySelector('button')?.focus();
        }
      }}
      onClick={event => { if (event.target === event.currentTarget) close(); }}>
      {open && <>
        <button type="button" className="verbs-photo-button verbs-picture-close" aria-label={text('Close expanded picture', 'Fermer l’image agrandie', 'Fechar imagem ampliada')} onClick={close} autoFocus>
          <Icon name="close" size={20} />
        </button>
        <img src={image.src} alt={image.alt} lang={language === 'en' ? 'en' : 'es'} />
      </>}
    </dialog>
  </>;
}
