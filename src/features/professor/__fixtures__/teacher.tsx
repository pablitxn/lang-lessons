import { createRoot } from 'react-dom/client';
import '../../../app/global.css';
import type { CurrentUser, DailyResult, DailySession, LearningLanguage, LessonMode } from '../../../contracts';
import { AccountShell } from '../../accounts/AccountShell';
import { ProfessorStudents, type ProfessorApi } from '../index';

// This Vite-only entry uses in-memory responses and never opens an account session.
const teacher: CurrentUser = {
  id: 'demo-teacher', name: 'Elena', image: '/avatars/ada.svg', role: 'professor',
  capabilities: { granted: ['students:list', 'students:feedback:read', 'students:daily-progress:read'] },
};
const day = '2026-12-12';
const timeZone = 'Europe/Madrid';
const students = ['LL-1048', 'LL-1052', 'LL-1063', 'LL-1071', 'LL-1085', 'LL-1094'];

function visit(studentId: string, start: string, end: string, language: LearningLanguage, mode: LessonMode, text?: string) {
  const sessionId = `${studentId}-${start.replace(':', '')}`;
  return {
    sessionId, language, mode, startedAt: `${day}T${start}:00Z`, closedAt: `${day}T${end}:00Z`,
    feedback: text ? 'succeeded' : 'not-requested',
    comment: text ? { sessionId, text, provenanceVersion: 'mock-v1' } : null,
  } as const satisfies DailySession;
}

const visits = [
  visit('LL-1048', '08:15', '08:36', 'en', 'sentence',
    'Used the present perfect with “since” correctly. Next, try contrasting “since” and “for” in two examples.'),
  visit('LL-1048', '16:10', '16:24', 'fr', 'verb-visible',
    'Corrected the past participle on the second try. Review the forms of “prendre” and “apprendre” together.'),
  visit('LL-1052', '10:05', '10:21', 'fr', 'sentence',
    'Kept the right word order in questions. Practice a few negative questions using “ne” and “pas”.'),
  visit('LL-1052', '14:00', '14:14', 'en', 'verb-image'),
  visit('LL-1063', '09:00', '09:18', 'en', 'verb-visible',
    'Used “bought” in a past-tense sentence. Try the same verb in a question with “did”.'),
  visit('LL-1071', '11:10', '11:30', 'fr', 'verb-image'),
  visit('LL-1085', '15:00', '15:16', 'en', 'sentence',
    'Translated the main idea clearly. Revisit the past continuous for interrupted actions.'),
];

function results({ sessionId, mode, language, startedAt }: typeof visits[number]): DailyResult[] {
  const firstForm = language === 'fr' ? 'spelling:present' : 'spelling:past';
  const checks = mode === 'sentence' ? ['written:translation', 'written:tense'] as const
    : [firstForm, 'spelling:participle', 'spelling:participle'] as const;
  return checks.map((obligation, index) => ({
    language, timeZone, receivedAt: new Date(Date.parse(startedAt) + (index + 1) * 180_000).toISOString(),
    committedRevision: index + 1,
    event: {
      schemaVersion: 1, eventId: `${sessionId}-event-${index + 1}`, kind: 'attempt-result',
      source: 'typed', trust: 'client-reported', result: mode !== 'sentence' && index === 1 ? 'incorrect' : 'accepted',
      ref: { sessionId, exerciseId: `${sessionId}-exercise`, generation: 1, obligation,
        attemptId: `${sessionId}-attempt-${index + 1}`, revision: index === 2 ? 2 : 1 },
    },
  }));
}

const api: ProfessorApi = {
  async listAllStudents() {
    return { status: 'ok', value: { items: students.map(id => ({ id, role: 'student' })), nextCursor: null } };
  },
  async readSessionPage(studentId) {
    const items = visits.filter(row => row.sessionId.startsWith(`${studentId}-`))
      .map(({ sessionId, language, startedAt, closedAt, feedback, comment }) => ({
        sessionId, language, startedAt, endedAt: closedAt, feedback, comment,
      }));
    return { status: 'ok', value: { studentId, sessions: { items, nextCursor: null } } };
  },
  async readDaily(studentId, input) {
    const items = visits.filter(row => row.sessionId.startsWith(`${studentId}-`) && input.day === day);
    // Independent mock measurements include overlapping writing and tutor time.
    const [written, tutor, combined] = !items.length ? [0, 0, 0] as const
      : studentId === 'LL-1048' ? [18, 12, 26] as const
      : studentId === 'LL-1052' ? [15, 9, 20] as const : [9, 6, 12] as const;
    return { status: 'ok', value: {
      studentId, day: input.day, timeZone, attributionTimeZones: [timeZone], eventAttribution: 'server-received',
      totals: null, hasUnattributedLegacyRecords: false,
      writtenEvents: { items: items.flatMap(results), nextCursor: null }, sessions: { items, nextCursor: null },
      usageTime: {
        writtenMs: written * 60_000, tutorConnectedMs: 0, totalMs: written * 60_000,
        orientativeTutorMs: tutor * 60_000, orientativeTotalMs: combined * 60_000,
        writtenTrust: 'client-reported-interaction', tutorTrust: 'server-observed-connection',
      },
    } };
  },
  async readProgress() { throw new Error('This preview uses the paginated history adapter.'); },
};

createRoot(document.getElementById('root')!).render(<>
  <aside style={{ textAlign: 'center', padding: '6px 12px', fontSize: '.8125rem', background: 'var(--surface)' }}>
    <strong>Mock data</strong> · Try December 12, 2026
  </aside>
  <AccountShell state={{ status: 'authenticated', user: teacher }} onAuthenticated={() => {}}>
    <ProfessorStudents user={teacher} api={api} listCapability="students:list" progressCapability="students:feedback:read" />
  </AccountShell>
</>);
