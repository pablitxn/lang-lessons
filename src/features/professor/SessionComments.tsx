import { languageNames, type FeedbackState, type LessonMode } from '../../contracts';
import { Icon } from '../../ui/Icon';
import type { StudentSessionView } from './ProfessorStudents';

type Session = Omit<StudentSessionView, 'feedback'> & { feedback: FeedbackState | null; mode?: LessonMode };
const feedbackLabels: Record<FeedbackState, string> = {
  'not-requested': 'No comment requested', pending: 'Comment pending', running: 'Comment being prepared',
  succeeded: 'Comment available', failed: 'Comment unavailable', 'insufficient-evidence': 'Insufficient evidence for a comment',
};
const modeLabels: Record<LessonMode, string> = { 'verb-image': 'Picture', 'verb-visible': 'Verb', sentence: 'Sentence', situations: 'Situations' };

function sessionTime({ startedAt, endedAt }: Session) {
  const start = startedAt && Number.isFinite(Date.parse(startedAt)) ? new Date(startedAt).toISOString() : null;
  const end = endedAt && Number.isFinite(Date.parse(endedAt)) ? new Date(endedAt).toISOString() : null;
  const stamp = (iso: string) => `${iso.slice(0, 10)} · ${iso.slice(11, 16)}`;
  if (!start) return end ? `Start unavailable · Ended ${stamp(end)} UTC` : 'Session time unavailable';
  if (!end) return `${stamp(start)} UTC · End unavailable`;
  const sameDay = start.slice(0, 10) === end.slice(0, 10);
  return `${stamp(start)} – ${sameDay ? end.slice(11, 16) : stamp(end)} UTC`;
}

export function SessionComments({ sessions }: { sessions: readonly Session[] }) {
  if (!sessions.length) return <p className="teacher-note">No session comments found.</p>;
  return <div className="teacher-sessions">{sessions.map(session => {
    const { sessionId, feedback, comment, mode } = session;
    const verified = feedback === 'succeeded' && comment?.sessionId === sessionId;
    const language = languageNames[session.language ?? 'en'];
    return <article key={sessionId} aria-label={`Session ${sessionId}`}>
      <details>
        <summary>
          <span className="session-icon" data-tone={session.language === 'pt' ? 1 : session.language === 'fr' ? 2 : 0}>
            <svg aria-hidden="true" width="25" height="25" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round">
              <path d="M10 4.5h8a7 7 0 0 1 7 7V14a7 7 0 0 1-7 7h-6l-6.5 4 1.1-5A7 7 0 0 1 3 14v-2.5a7 7 0 0 1 7-7Z" />
              <path d="M9 13h.1m4.9 0h.1m4.9 0h.1" strokeWidth="2.7" strokeLinecap="round" />
            </svg>
          </span>
          <span><strong>{language}{mode && ` · ${modeLabels[mode]}`}</strong><small>{sessionTime(session)}</small></span>
          <Icon name="chevronDown" size={18} />
        </summary>
        <dl className="teacher-metadata">
          <dt>Session</dt><dd>{sessionId}</dd>
          <dt>Started</dt><dd>{session.startedAt ?? 'Unavailable'}</dd>
          <dt>Ended</dt><dd>{session.endedAt ?? 'Unavailable'}</dd>
          {verified && <><dt>Source version</dt><dd>{comment.provenanceVersion}</dd></>}
        </dl>
      </details>
      {verified ? <p className="p3-comment">{comment.text}</p>
        : feedback === 'succeeded' ? <p role="alert">Comment could not be verified.</p>
        : <p className="teacher-note">{feedback === null ? 'Comment status unavailable' : feedbackLabels[feedback]}</p>}
    </article>;
  })}</div>;
}
