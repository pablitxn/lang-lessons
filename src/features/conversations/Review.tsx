import type { ReactNode, Ref } from 'react';
import { toneExample } from '../../content/conversations/nuance';
import type { LearningLanguage } from '../../contracts';
import { companions, immersive, speakerAt, type Callback } from '../../content/conversations';
import type { Activity, Copy, Episode } from '../../content/conversations/types';
import type { Exchange, Review } from '../../foundation/conversation';
import { Icon } from '../../ui/Icon';
import { guessed, type Mark } from './practice';

interface ReviewProps {
  language: LearningLanguage;
  t: Copy;
  scene: Episode;
  activity: Activity;
  history: Exchange[];
  mark: Mark | undefined;
  feedback: Review | undefined;
  busy: boolean;
  error: ReactNode;
  callback: Callback | undefined;
  availability: string;
  allowAI: boolean;
  recording: string | undefined;
  recordingRef: Ref<HTMLAudioElement>;
  ask(): void;
  retry(index: number): void;
  save(mark: Mark): void;
  remember(value: Callback | undefined): void;
  repeat(): void;
  next(): void;
}

export function ReviewPanel({ language, allowAI, t, scene, activity, history, feedback, busy, error, ask, retry, mark, save, callback,
  remember, repeat, next, availability, recording, recordingRef }: ReviewProps) {
  const contrast = !feedback && !scene.word ? toneExample(language, history.map(turn => turn.answer)) : undefined;
  const match = scene.word && guessed(scene.word, history.map(item => item.answer));
  return <section className="cc-review">
    <div className="cc-review-summary">
      <h4 tabIndex={-1}>{t('Conversation review', 'Retour sur la conversation', 'Revisão da conversa')}</h4>
      {scene.word && <strong>{match
        ? t('My guess', 'Ma réponse', 'Meu palpite') + ' · ' + scene.word.word
        : t('I couldn’t work it out from those clues.', 'Je n’ai pas deviné avec ces indices.', 'Não consegui adivinhar com essas pistas.')}</strong>}
      {recording && <audio src={recording} ref={recordingRef} controls />}
      <div className="cc-sample">
        <strong>{scene.versions ? t('Tone check', 'Le ton', 'O tom') : t('One way to say it', 'Une façon de le dire', 'Uma forma de dizer')}</strong>
        {!scene.versions && <blockquote>{scene.example}</blockquote>}
        <p lang="es">{scene.takeaway}</p>
      </div>
      <div className="cc-actions">
        <button type="button" className="cc-action" aria-pressed={mark === 'again'} onClick={() => save('again')}>
          {t('Review later', 'À revoir', 'Rever depois')}
        </button>
        <button type="button" className="cc-action" aria-pressed={mark === 'practiced'} onClick={() => save('practiced')}>
          <Icon name="check" size={18} />{t('Practiced', 'Pratiqué', 'Praticado')}
        </button>
        <small role="status">{availability}</small>
      </div>
      {immersive(activity) && <label className="cc-memory">
        {t('Who should bring up this topic next time?', 'Qui en reparlera la prochaine fois ?', 'Quem deve retomar o assunto depois?')}
        <select value={callback?.topic === scene.id ? callback.friend : ''} onChange={event => {
          const friend = companions.find(name => name === event.target.value);
          remember(friend ? { topic: scene.id, friend } : undefined);
        }}>
          <option value="">{t('Nobody', 'Personne', 'Ninguém')}</option>
          {companions.map(friend => <option key={friend}>{friend}</option>)}
        </select>
        <small>{t('Only the topic and character are saved. No recordings or transcripts.',
          'Seuls le sujet et le personnage sont gardés. Aucun son ni texte de la conversation.',
          'Só o assunto e o personagem ficam salvos. Sem gravações nem transcrições.')}</small>
      </label>}
      <div className="cc-actions">
        <button type="button" className="cc-link" onClick={repeat}>{t('Play again', 'Rejouer', 'Jogar de novo')}</button>
        <button type="button" className="cc-primary" onClick={next}>
          {t('New topic', 'Autre sujet', 'Outro assunto')}<Icon name="shuffle" size={19} />
        </button>
      </div>
    </div>
    {!!history.length && <div className="cc-turns">
      {contrast && <div className="cc-contrast">
        <h5>{t('Try a different tone', 'Un autre ton', 'Experimente outro tom')}</h5>
        <blockquote>“{contrast.quote}” <Icon name="arrowRight" size={18} /> {contrast.alternative}</blockquote>
        <p lang="es">{contrast.count > 1 && `La usaste en ${contrast.count} turnos. `}{contrast.note}</p>
        <button type="button" className="cc-link" onClick={() => retry(contrast.index)}>
          {t('Rephrase my reply', 'Reformuler ma réponse', 'Reformular minha resposta')}
        </button>
      </div>}
      {allowAI && (feedback ?
        <div className="cc-feedback" role="status">
          <h5>{t('Your words', 'Tes mots', 'Suas palavras')}</h5>
          <blockquote>{feedback.quote}</blockquote>
          <p lang="es">{feedback.strength}</p>
          <h5>{t('Another option', 'Une autre possibilité', 'Outra opção')}</h5>
          <blockquote>{feedback.alternative}</blockquote>
          <p lang="es">{feedback.coaching}</p><p lang="es">{feedback.nuance}</p>
        </div>
        : <div className="cc-coach">
          <button type="button" className="cc-action" disabled={busy} onClick={ask}>
            {busy ? t('Reviewing…', 'Analyse…', 'Analisando…') : t('Ask for AI feedback', 'Demander un avis à l’IA', 'Pedir feedback à IA')}
          </button>
          <small>{t('Sends the text of this exchange to OpenAI. Charges may apply.',
            'Le texte de cet échange sera envoyé à OpenAI. Des frais sont possibles.',
            'Envia o texto desta conversa à OpenAI. Pode haver cobrança.')}</small>
          {error}
        </div>)}
      <h5>{t('Try a turn again', 'Reprendre à partir d’une réplique', 'Refazer uma fala')}</h5>
      {history.map(({ answer, prompt }, i) => <div key={i} className="cc-exchange">
        <strong>{speakerAt(scene, i)}</strong><p>{prompt}</p>
        <blockquote>{answer}</blockquote>
        {scene.versions && <p className="cc-model">{scene.versions[i]}</p>}
        <button type="button" className="cc-link" onClick={() => retry(i)}>
          {t('Retry from here', 'Reprendre ici', 'Retomar daqui')}
        </button>
      </div>)}
    </div>}
  </section>;
}
