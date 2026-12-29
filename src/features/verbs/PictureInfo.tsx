import { languageTags, type LearningLanguage } from '../../contracts';
import { InfoTooltip } from '../../ui/mobile/InfoTooltip';
import { PracticeHint } from '../../ui/mobile/PracticeGuide';
import { ListenButton } from '../../ui/ReadAloud';

const protectedSurfaces = ['.verbs-answers', '.ll-dock'] as const;

/** A hover/focus tooltip with tap support; reading it holds the current exercise. */
export function PictureInfo({ text, holdId, onHoldChange, label = 'Picture information', language = 'en' }: {
  text: string; holdId: string; onHoldChange: (id: string, held: boolean) => void; label?: string; language?: LearningLanguage;
}) {
  return <InfoTooltip text={text} label={label} language={languageTags[language]} action={<ListenButton text={text} language={language} />}
    holdId={holdId} onHoldChange={onHoldChange} className="verbs-picture-info"
    placement="below" hintSlotSelector=".practice-mission" avoidSelectors={protectedSurfaces} triggerContent={<PracticeHint language={language} />}
    buttonClassName="verbs-info-button practice-hint" tooltipClassName="verbs-info-tooltip" />;
}
