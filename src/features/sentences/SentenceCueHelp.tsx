import { useRef } from 'react';
import { languageTags, type LearningLanguage } from '../../contracts';
import { Icon } from '../../ui/Icon';
import { ListenButton } from '../../ui/ReadAloud';
import { InfoTooltip } from '../../ui/mobile/InfoTooltip';
import { PracticeHint } from '../../ui/mobile/PracticeGuide';

const protectedSurfaces = ['.sentence-cue-help', '.sentences-written-controls', '.sentences-written .ll-spelling', '.ll-dock'] as const;

/** A target-language hint stays attached to its own prompt, even on a short screen. */
export function SentenceCueHelp({ language, spanish, hint, id, open, setOpen, anchor, setAnchor, disabled = false }: {
  language: LearningLanguage;
  spanish: string; hint: string; id: string; open: boolean; setOpen(open: boolean): void;
  anchor?: HTMLElement | null; setAnchor?: (anchor: HTMLElement | null) => void; disabled?: boolean;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  if (language !== 'en') return <div className="ll-cue sentence-cue-help sentence-french-cue"
    onKeyDown={event => {
      if (event.key !== 'Escape' || !open) return;
      event.preventDefault(); event.stopPropagation();
      trigger.current?.focus({ preventScroll: true });
      setOpen(false);
    }}>
    <div className="sentence-cue-question">
      <p className="ll-spanish" lang="es">{spanish}</p>
      <button ref={trigger} type="button" className="ll-button ll-info-button sentences-help-button practice-hint"
        data-skip-written-check aria-label={language === 'pt' ? 'Ajuda com a tradução' : 'Aide à la traduction'} aria-expanded={open} aria-controls={open ? id : undefined}
        aria-describedby={open ? id : undefined} disabled={disabled} onClick={() => setOpen(!open)}>
        {open ? <><Icon name="close" size={18} />{language === 'pt' ? 'Fechar' : 'Fermer'}</> : <PracticeHint language={language} />}
      </button>
    </div>
    {open && <div className="sentence-hint-tooltip" lang={languageTags[language]}>
      <span role="tooltip" lang={languageTags[language]} id={id}>{hint}</span>
      <ListenButton language={language} text={hint} />
    </div>}
  </div>;
  return <div className="ll-cue sentence-cue-help">
    <p className="ll-spanish" lang="es">{spanish}</p>
    <div className="sentence-cue-information" onPointerMove={event => { if (event.currentTarget.contains(event.target as Node)) setAnchor?.(null); }}
      onFocusCapture={event => { if (event.currentTarget.contains(event.target as Node)) setAnchor?.(null); }}
      onClickCapture={event => { if (event.currentTarget.contains(event.target as Node)) setAnchor?.(null); }}>
      <InfoTooltip text={hint} label="Ayuda para traducir" language="es" id={id} open={open} onOpenChange={setOpen}
        triggerContent={<PracticeHint language={language} />}
        buttonClassName="sentences-help-button practice-hint" relatedTriggerSelector=".sentences-error-trigger"
        externalAnchor={anchor ?? null} portal placement={anchor ? 'below' : 'above'} anchorBoundarySelector=".sentence-cue-help"
        avoidSelectors={protectedSurfaces} disabled={disabled} />
    </div>
  </div>;
}
