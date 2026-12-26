import { createRealtimeProtocol, type RealtimeProtocolOptions } from '../../src/voice/protocol';
import { lessonResponse, type LessonTask, type LessonTurn } from '../../src/voice/lesson-request';

/** Expand requests against the test's synthetic curriculum and expose Live
 * callbacks separately. No WebRTC, provider transport or real audio. */
export function createProtocolFixture(options: Omit<RealtimeProtocolOptions, 'playback'>) {
  let task: LessonTask;
  const lines: { text: string; slower: boolean; start(): void; end(): void }[] = [];
  const protocol = createRealtimeProtocol({
    ...options,
    playback: {
      speak(text, slower, start, end) { lines.push({ text, slower, start, end }); },
      interrupt() {},
    },
    send(message) {
      if ('type' in message && (message.type === 'lesson.request' || message.type === 'lesson.assess')) {
        const turn = message.type === 'lesson.assess' ? { ...message, kind: 'assessment' } : message;
        options.send(lessonResponse(task, turn as unknown as LessonTurn));
      } else options.send(message);
    },
  });
  return { ...protocol, lines, setContext(context: Parameters<typeof protocol.setContext>[0]) {
    task = context;
    protocol.setContext(context);
  } };
}
