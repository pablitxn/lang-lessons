import type { Pool, PoolClient } from 'pg';
import { VERB_IDS } from '../../src/contracts';
import { PORTUGUESE_VERBS } from '../../src/content/verbs-pt';
import { FRENCH_VERBS } from '../../src/content/verbs-fr';
import { isVerbLevel, type VerbRating, type VerbRatings } from '../../src/foundation/verb-levels';
import { exactKeys, requireId, requireRevision, RepositoryError, transaction } from '../data/database';
import { authorize, type AccessPolicy, type AuthenticatedIdentity } from './authorization';

const inventory = new Set<string>([...VERB_IDS, ...FRENCH_VERBS.map(verb => verb.id), ...PORTUGUESE_VERBS.map(verb => verb.id)]);
const totals = { en: VERB_IDS.length, fr: FRENCH_VERBS.length, pt: PORTUGUESE_VERBS.length };
const columns = 'verb_id AS "verbId", level, revision';

export function createVerbLevelsRepository(pool: Pool, policy: AccessPolicy) {
  async function student(client: PoolClient, identity: AuthenticatedIdentity) {
    const user = await authorize(client, identity, policy, 'practice:own');
    if (user.role !== 'student') throw new RepositoryError('forbidden');
  }
  return {
    read(identity: AuthenticatedIdentity): Promise<VerbRatings> {
      return transaction(pool, async client => {
        await student(client, identity);
        const { rows } = await client.query<VerbRating>(
          `SELECT ${columns} FROM learning_verb_levels WHERE user_id = $1 ORDER BY verb_id`, [identity.userId]);
        return { totals, items: rows.filter(row => inventory.has(row.verbId)) };
      });
    },
    async update(identity: AuthenticatedIdentity, input: unknown): Promise<VerbRating> {
      exactKeys(input, ['verbId', 'level', 'expectedRevision']);
      const { verbId, level, expectedRevision } = input;
      requireId(verbId);
      requireRevision(expectedRevision);
      if (!inventory.has(verbId) || !isVerbLevel(level) || expectedRevision >= 2_147_483_647) {
        throw new RepositoryError('invalid-input');
      }
      return transaction(pool, async client => {
        await student(client, identity);
        const params = [identity.userId, verbId, level];
        const { rows } = expectedRevision === 0
          ? await client.query<VerbRating>(`INSERT INTO learning_verb_levels(user_id, verb_id, level, revision)
              VALUES ($1, $2, $3, 1) ON CONFLICT DO NOTHING RETURNING ${columns}`, params)
          : await client.query<VerbRating>(`UPDATE learning_verb_levels SET level = $3, revision = revision + 1,
              updated_at = clock_timestamp() WHERE user_id = $1 AND verb_id = $2 AND revision = $4
              RETURNING ${columns}`, [...params, expectedRevision]);
        if (!rows[0]) throw new RepositoryError('conflict');
        return rows[0];
      });
    },
  };
}
