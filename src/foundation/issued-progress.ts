import type { ExerciseIdentity, PracticeEvent, ProgressBatchResult } from '../contracts';

/** Wrap the durable queue's sender, not its journal: original event IDs and drafts remain local.
 * The same local exercise deterministically reuses its server issuance key after reload. */
export function createIssuedProgressSender(ports: {
  issue(input: { sessionId: string; operationId: string }): Promise<ExerciseIdentity>;
  send(sessionId: string, events: readonly PracticeEvent[]): Promise<ProgressBatchResult>;
}) {
  // One sender belongs to one mounted progress binding. Keep just the last
  // successful issuance across batches, never a rejection or an access grant.
  let latest: { key: string; identity: ExerciseIdentity } | undefined;
  return async (events: readonly PracticeEvent[]): Promise<ProgressBatchResult> => {
    const sessionId = events[0]?.ref.sessionId;
    if (!sessionId || events.some(event => event.ref.sessionId !== sessionId)) throw new Error('Progress session mismatch');
    const issued = new Map<string, ExerciseIdentity>();
    const mapped: PracticeEvent[] = [];
    for (const event of events) {
      const local = JSON.stringify([sessionId, event.ref.exerciseId, event.ref.generation]);
      let identity = latest?.key === local ? latest.identity : issued.get(local);
      if (!identity) {
        const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(local));
        const operationId = `instance:${Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('')}`;
        const ref = await ports.issue({ sessionId, operationId });
        if (ref.sessionId !== sessionId || !ref.exerciseId || !Number.isSafeInteger(ref.generation) || ref.generation < 0) throw new Error('Issued exercise mismatch');
        identity = { sessionId, exerciseId: ref.exerciseId, generation: ref.generation };
      }
      issued.set(local, identity);
      latest = { key: local, identity };
      mapped.push({ ...event, ref: { ...event.ref, ...identity } });
    }
    return ports.send(sessionId, mapped);
  };
}
