import { useId, type ReactNode } from 'react';
import { languageTags, type LearningLanguage } from '../../contracts';
import { copyFor } from '../../ui/course-copy';
import { PictureInfo } from './PictureInfo';
import { ListenButton } from '../../ui/ReadAloud';
import { useCueNavigation } from './use-cue-navigation';

/** Reveals navigation on interaction while keeping the supplied word in view. */
export function WordCue({ base, information, navigation, onHoldChange, language = 'en' }: {
  language?: LearningLanguage;
  base: string;
  information: string;
  navigation: ReactNode;
  onHoldChange: (id: string, held: boolean) => void;
}) {
  const id = useId();
  const { frameProps } = useCueNavigation<HTMLDivElement>();

  return <div className="ll-cue verbs-word-cue" {...frameProps}>
    <p className="ll-kicker">{copyFor(language)('Base form', 'Infinitif', 'Infinitivo')}</p>
    <div className="verbs-base-line">
      <p className="ll-base" lang={languageTags[language]} data-long={base.length > 8}>{base}</p>
      <ListenButton text={base} language={language} />
    </div>
    {navigation}
    <div className="verbs-word-information">
      <PictureInfo language={language} label={copyFor(language)('Verb information', 'Informations sur le verbe', 'Informações sobre o verbo')} text={information} holdId={`${id}-info`} onHoldChange={onHoldChange} />
    </div>
  </div>;
}
