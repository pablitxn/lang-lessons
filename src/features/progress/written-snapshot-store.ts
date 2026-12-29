import { situationChoices, situationIds, replyLimit, followUpSteps, type SituationId, type FollowUpId } from '../../content/situation-choices';
import { TENSES, contentLanguage, verbFormsForLanguage } from '../../contracts';
import { parsePracticeEvent } from '../../foundation/progress-batch';
import { validateProgressScope, type ProgressScope } from './pending-progress-store';
import { snapshotIdentity, snapshotId, snapshotObject, type WrittenPracticeSnapshot } from './written-snapshot';

type Kind = WrittenPracticeSnapshot['kind'];
const kinds: readonly Kind[] = ['sentence', 'verb-image', 'verb-visible', 'situations'];
const exact = (value: Record<string, unknown>, keys: readonly string[]) => Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const text = (value: unknown) => typeof value === 'string' && value.length <= 1000;
/** Structural boundary only. Feature restore additionally verifies authored content and progression. */
export function parseWrittenSnapshot(scope: ProgressScope, value: unknown): WrittenPracticeSnapshot | null {
  validateProgressScope(scope);
  if (!snapshotObject(value) || value.schemaVersion !== 1 || value.userId !== scope.userId || !snapshotIdentity(value.identity, scope.sessionId)) return null;
  if (value.kind === 'situations') {
    // Existing snapshots without a language tag are French.
    const keys = ['schemaVersion', 'kind', 'userId', 'identity', 'current', 'scenes'];
    if (value.language === 'pt') keys.push('language');
    if (!exact(value, keys)
      || !Array.isArray(value.scenes) || value.scenes.length !== situationIds.length
      || !situationIds.includes(value.current as SituationId)) return null;
    const seen = new Set();
    for (const scene of value.scenes) {
      if (!snapshotObject(scene)) return null;
      const fields = ['id', 'answers', 'draft'];
      if (scene.completedBefore === true) fields.push('completedBefore');
      if (typeof scene.followUp === 'string') fields.push('followUp');
      if (!exact(scene, fields) || seen.has(scene.id)
        || !situationIds.includes(scene.id as SituationId) || typeof scene.draft !== 'string' || scene.draft.length > replyLimit
        || !Array.isArray(scene.answers)) return null;
      const steps: readonly (readonly string[])[] = situationChoices[scene.id as SituationId];
      if (typeof scene.followUp === 'string') {
        if (!Object.hasOwn(followUpSteps, scene.followUp)) return null;
        const [id, step] = followUpSteps[scene.followUp as FollowUpId];
        if (scene.id !== id || scene.answers.length !== step) return null;
      }
      if (scene.answers.length > steps.length || (scene.answers.length === steps.length && scene.draft)) return null;
      for (const [index, answer] of scene.answers.entries()) if (!steps[index]?.includes(answer)) return null;
      seen.add(scene.id);
    }
  } else if (value.kind === 'sentence') {
    if (!exact(value, ['schemaVersion','kind','userId','identity','sentenceId','draft','finalized','selectedTense','events'])
      || !snapshotId(value.sentenceId) || !text(value.draft) || typeof value.finalized !== 'boolean'
      || value.selectedTense !== null && (typeof value.selectedTense !== 'string'
        || !TENSES.includes(value.selectedTense as typeof TENSES[number])
        || contentLanguage(value.selectedTense) !== contentLanguage(value.sentenceId))
      || !Array.isArray(value.events) || value.events.length > 10000) return null;
    for (const input of value.events) {
      const event = parsePracticeEvent(input);
      if (!event || event.source !== 'typed' || !['written:translation','written:tense'].includes(event.ref.obligation)
        || event.ref.sessionId !== scope.sessionId || event.ref.exerciseId !== value.identity.exerciseId || event.ref.generation !== value.identity.generation) return null;
    }
  } else if (value.kind === 'verb-image' || value.kind === 'verb-visible') {
    if (!exact(value, ['schemaVersion','kind','userId','identity','verbId','photoSrc','drafts','records'])
      || !snapshotId(value.verbId) || typeof value.photoSrc !== 'string' || value.photoSrc.length > 2048
      || !snapshotObject(value.drafts) || !exact(value.drafts, verbFormsForLanguage(contentLanguage(value.verbId))) || !Object.values(value.drafts).every(text)
      || !Array.isArray(value.records) || value.records.length > 3) return null;
    const forms = new Set();
    for (const record of value.records) {
      if (!snapshotObject(record) || !exact(record, ['form','revision','attemptId','finalized'])
        || !verbFormsForLanguage(contentLanguage(value.verbId)).some(form => form === record.form) || forms.has(record.form)
        || !Number.isSafeInteger(record.revision) || (record.revision as number) < 1 || !snapshotId(record.attemptId) || typeof record.finalized !== 'boolean') return null;
      forms.add(record.form);
    }
  } else return null;
  return structuredClone(value) as unknown as WrittenPracticeSnapshot;
}

/** Local drafts only; never passed to ProgressSink or a server adapter. One current exercise per mode/scope. */
export function createIndexedDbWrittenSnapshotStore(factory: IDBFactory = indexedDB, name = 'lang-lessons.written-snapshots.v1') {
  let opening: Promise<IDBDatabase> | undefined;
  function open() {
    if (!opening) opening = new Promise<IDBDatabase>((resolve, reject) => {
      const pending = factory.open(name, 1); let failed = false;
      pending.onupgradeneeded = () => pending.result.createObjectStore('snapshots');
      pending.onsuccess = () => {
        if (failed) { pending.result.close(); return; }
        pending.result.onversionchange = () => { pending.result.close(); opening = undefined; };
        resolve(pending.result);
      };
      pending.onerror = pending.onblocked = () => { failed = true; opening = undefined; reject(new Error('Local written recovery storage is unavailable.')); };
    });
    return opening;
  }
  async function run(scope: ProgressScope, kind: Kind, operation: 'load' | 'save' | 'remove', value?: WrittenPracticeSnapshot) {
    validateProgressScope(scope);
    if (!kinds.includes(kind)) throw new Error('Invalid written practice mode.');
    const database = await open();
    return new Promise<WrittenPracticeSnapshot | null>((resolve, reject) => {
      const tx = database.transaction('snapshots', operation === 'load' ? 'readonly' : 'readwrite');
      const store = tx.objectStore('snapshots'); const key = [scope.userId, scope.sessionId, kind];
      let loaded: WrittenPracticeSnapshot | null = null;
      const request = operation === 'load' ? store.get(key) : operation === 'save' ? store.put(value, key) : store.delete(key);
      request.onsuccess = () => {
        if (operation === 'load' && request.result !== undefined) {
          loaded = parseWrittenSnapshot(scope, request.result);
          if (!loaded || loaded.kind !== kind) tx.abort();
        }
      };
      tx.oncomplete = () => resolve(loaded);
      tx.onerror = () => {};
      tx.onabort = () => reject(new Error('Local written recovery transaction failed.'));
      // Each write is complete after one put. Start committing before navigation can
      // interrupt request callbacks. Loads still need a chance to reject invalid data.
      if (operation === 'save') tx.commit?.();
    });
  }
  return {
    /** Open the database without reading any account, session or draft. */
    async prepare() { await open(); },
    async save(scope: ProgressScope, input: WrittenPracticeSnapshot) {
      const value = parseWrittenSnapshot(scope, input);
      if (!value) throw new Error('Invalid written recovery snapshot or scope.');
      await run(scope, value.kind, 'save', value);
    },
    load: (scope: ProgressScope, kind: Kind) => run(scope, kind, 'load'),
    async remove(scope: ProgressScope, kind: Kind) { await run(scope, kind, 'remove'); },
    async close() { const database = await opening; database?.close(); opening = undefined; },
  };
}

export type WrittenSnapshotStore = ReturnType<typeof createIndexedDbWrittenSnapshotStore>;
