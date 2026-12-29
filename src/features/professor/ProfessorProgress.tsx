import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { languageNames, type DailyProgressPage, type DailyResult, type DailySession } from '../../contracts';
import { Icon } from '../../ui/Icon';
import { ReadPanel } from '../accounts/ReadPanel';
import { SessionComments } from './SessionComments';
import { Paging, type CursorStack } from './Paging';
import type { ProfessorApi } from './ProfessorStudents';

function PageFocus({ label }: { label: string }) {
  const target = useRef<HTMLParagraphElement>(null);
  useEffect(() => { target.current?.focus(); }, []);
  return <p tabIndex={-1} ref={target} className="teacher-page-status">{label}</p>;
}

export function ProfessorProgress({ studentId, api }: { studentId: string; api: ProfessorApi }) {
  const [request, setRequest] = useState({ day: '', visit: 0 });
  function selectDay(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const day = String(new FormData(event.currentTarget).get('day'));
    if (/^\d{4}-\d{2}-\d{2}$/.test(day)) setRequest(previous => ({ day, visit: previous.visit + 1 }));
  }
  return <>
    <section aria-label="Daily progress">
      <div className="teacher-day-bar">
        <h2><Icon name="progress" size={32} />Daily progress</h2>
        {api.readDaily && <form className="p3-day-picker" onSubmit={selectDay}>
          <input name="day" type="date" aria-label="Progress day" required />
          <button className="p3-primary-button" type="submit">Show day</button>
        </form>}
      </div>
      {!api.readDaily ? <p>Daily progress is not available yet.</p> : request.day
        ? <DailyPage key={request.visit} studentId={studentId} day={request.day} api={api} />
        : <p className="teacher-note">Choose a date in the student’s timezone to see practice time, written results and tutor sessions.</p>}
    </section>
    <SessionHistory key={studentId} studentId={studentId} api={api} />
  </>;
}

function SessionHistory({ studentId, api }: { studentId: string; api: ProfessorApi }) {
  const [cursors, setCursors] = useState<CursorStack>([null]);
  const cursor = cursors.at(-1) ?? null;
  const load = useCallback((signal: AbortSignal) => api.readSessionPage!(studentId, cursor, signal), [api, studentId, cursor]);
  return <section className="teacher-history" aria-label="Session history">
    <h2>Session history</h2>
    <ReadPanel load={load}>{page => page.studentId !== studentId ? <p role="alert">Student data could not be verified.</p> : <>
      {cursor !== null && <PageFocus label="Session history page loaded" />}
      <SessionComments sessions={page.sessions.items} />
      <Paging name="history sessions" cursors={cursors} next={page.sessions.nextCursor} onChange={setCursors} />
    </>}</ReadPanel>
  </section>;
}

function DailyPage({ studentId, day, api }: { studentId: string; day: string; api: ProfessorApi }) {
  const [events, setEvents] = useState<CursorStack>([null]);
  const [sessions, setSessions] = useState<CursorStack>([null]);
  const eventCursor = events.at(-1) ?? null;
  const sessionCursor = sessions.at(-1) ?? null;
  const load = useCallback(async (signal: AbortSignal) => {
    const result = await api.readDaily!(studentId, { day, eventCursor, sessionCursor }, signal);
    return result.status === 'policy-unresolved' ? { status: 'ok' as const, value: null } : result;
  }, [api, studentId, day, eventCursor, sessionCursor]);
  return <ReadPanel<DailyProgressPage | null> load={load}>{page => page === null
    ? <p role="status">Daily grouping is unavailable because the student’s timezone is not configured. Session history remains available below.</p>
    : page.studentId !== studentId || page.day !== day ? <p role="alert">Daily data could not be verified.</p> : <>
      <PageFocus label={`Daily page loaded for ${page.day}`} />
      <AttributionZones page={page} />
      <UsageTime page={page} />
      {page.hasUnattributedLegacyRecords && <p role="status">Some older records cannot be assigned to a day and are excluded from this daily view.</p>}
      <div className="teacher-day-columns">
        <section aria-label="Written results">
          <h3>Written results</h3>
          {page.writtenEvents.items.length ? <ul>{page.writtenEvents.items.map(result =>
            <WrittenResult key={JSON.stringify([result.event.ref.sessionId, result.event.eventId])} result={result} />
          )}</ul> : <p className="teacher-note">No written results for this page.</p>}
          <Paging name="written results" cursors={events} next={page.writtenEvents.nextCursor} onChange={setEvents} />
        </section>
        <section aria-label="Daily tutor sessions">
          <h3>Tutor sessions and comments</h3>
          <DailySessions sessions={page.sessions.items} />
          <Paging name="daily sessions" cursors={sessions} next={page.sessions.nextCursor} onChange={setSessions} />
        </section>
      </div>
    </>}</ReadPanel>;
}

/** Never add written and tutor values. Their intervals can overlap. */
export function durationLabel(milliseconds: number): string {
  const hours = Math.floor(milliseconds / 3_600_000);
  const minutes = Math.floor(milliseconds / 60_000) % 60;
  const seconds = (milliseconds % 60_000) / 1000;
  return [hours && `${hours} h`, minutes && `${minutes} min`, seconds && `${seconds} s`].filter(Boolean).join(' ') || '0 s';
}

function UsageTime({ page }: { page: DailyProgressPage }) {
  const usage = page.usageTime;
  const orientative = usage.orientativeTutorMs !== undefined || usage.orientativeTotalMs !== undefined;
  const label = (value: number | null | undefined) => value == null
    ? <span className="teacher-unavailable">Unavailable</span> : durationLabel(value);
  return <>
    <dl className="p3-daily-totals">
      <div data-tone="0"><dt><Icon name="pencil" size={46} />Written activity</dt><dd>{durationLabel(usage.writtenMs)}</dd></div>
      <div data-tone="1"><dt><Icon name="voice" size={46} />Tutor time</dt><dd>{label(orientative ? usage.orientativeTutorMs : usage.tutorConnectedMs)}</dd></div>
      <div data-tone="2"><dt><Icon name="progress" size={46} />Combined time</dt><dd>{label(orientative ? usage.orientativeTotalMs : usage.totalMs)}</dd></div>
    </dl>
    <p className="teacher-note">Written activity is reported by the student’s browser. {orientative
      ? 'Tutor and combined times are browser estimates.' : 'Tutor time is measured by the server.'} Daily totals count overlapping time once.</p>
  </>;
}

function AttributionZones({ page }: { page: DailyProgressPage }) {
  const zones = page.attributionTimeZones;
  return <div className="teacher-note">
    <time dateTime={page.day}>{page.day}</time> · Student timezone: {page.timeZone}
    {!zones.length ? <p>No configured timezone periods contribute to this date.</p>
      : (zones.length > 1 || zones[0] !== page.timeZone) && <p>Historical attribution timezones for this date: {zones.join(', ')}.</p>}
  </div>;
}

const writtenLabels: Partial<Record<DailyResult['event']['ref']['obligation'], string>> = {
  'written:translation': 'Translation', 'written:tense': 'Tense choice', 'spelling:base': 'Base form',
  'spelling:past': 'Past tense', 'spelling:participle': 'Participle', 'spelling:infinitive': 'Infinitive',
  'spelling:present': 'Present tense',
};

function WrittenResult({ result }: { result: DailyResult }) {
  const { event, receivedAt } = result;
  const outcome = event.kind === 'attempt-result' ? event.result : 'Result invalidated';
  return <li><details>
    <summary>
      <span><strong>{writtenLabels[event.ref.obligation] ?? event.ref.obligation}</strong>
        <small>{languageNames[result.language ?? 'en']} · <time dateTime={receivedAt}>{new Date(receivedAt).toISOString().slice(11, 16)} UTC</time></small>
      </span>
      <span className="teacher-outcome" data-result={outcome}>{outcome}</span>
      <Icon name="chevronDown" size={18} />
    </summary>
    <dl className="teacher-metadata">
      <dt>Exercise</dt><dd>{event.ref.exerciseId}</dd><dt>Session</dt><dd>{event.ref.sessionId}</dd>
      <dt>Received by server</dt><dd>{receivedAt}</dd><dt>Attribution timezone</dt><dd>{result.timeZone}</dd>
      <dt>Attempt</dt><dd>{event.ref.attemptId} · revision {event.ref.revision}</dd>
      <dt>Source / trust</dt><dd>{event.source} / {event.trust}</dd>
    </dl>
  </details></li>;
}

function DailySessions({ sessions }: { sessions: readonly DailySession[] }) {
  return <SessionComments sessions={sessions.map(session => ({ sessionId: session.sessionId, mode: session.mode,
    language: session.language ?? 'en', startedAt: session.startedAt, endedAt: session.closedAt,
    feedback: session.feedback, comment: session.comment }))} />;
}
