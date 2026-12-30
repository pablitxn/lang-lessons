import { createHmac } from 'node:crypto';
import type { AuthConfiguration } from './better-auth';

/** Consume one attempt before password verification, even for an unknown account.
 * Use the database clock and a single conditional upsert across workers. A denial
 * leaves the window unchanged. Never retain a raw address in the counter table. */
export async function admitSignIn({ pool, policy, secret }: AuthConfiguration, email: string): Promise<boolean> {
  const key = 'll-login-v1:' + createHmac('sha256', secret)
    .update('lang-lessons:login\0').update(email.trim().toLowerCase()).digest('hex');
  const duration = policy.rateLimitWindow * 1000;
  // Prune stale counters in a separate, bounded statement. Concurrent users
  // never wait on each other's account row while holding cleanup locks.
  await pool.query(`
    DELETE FROM "rateLimit" WHERE id IN (
      SELECT id FROM "rateLimit"
      WHERE key LIKE 'll-login-v1:%'
        AND "lastRequest" <= floor(extract(epoch FROM statement_timestamp()) * 1000)::bigint - $1::bigint
      ORDER BY "lastRequest", id LIMIT 16 FOR UPDATE SKIP LOCKED
    )`, [duration]);
  const result = await pool.query(`
    INSERT INTO "rateLimit" AS bucket (id, key, count, "lastRequest")
    VALUES ($1, $1, 1, floor(extract(epoch FROM statement_timestamp()) * 1000)::bigint)
    ON CONFLICT (key) DO UPDATE SET
      count = CASE WHEN bucket."lastRequest" <= excluded."lastRequest" - $2::bigint THEN 1 ELSE bucket.count + 1 END,
      "lastRequest" = GREATEST(bucket."lastRequest", excluded."lastRequest")
    WHERE bucket."lastRequest" <= excluded."lastRequest" - $2::bigint OR bucket.count < $3::integer
    RETURNING 1`, [key, duration, policy.rateLimitMax]);
  return result.rowCount === 1;
}
