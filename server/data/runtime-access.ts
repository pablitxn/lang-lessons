import { escapeIdentifier, type PoolClient } from 'pg';

/** The migration owner reconciles the dedicated runtime role in its existing
 * transaction. New tables receive no implicit rights. Review each new grant. */
export async function grantRuntimeAccess(client: PoolClient, runtime: string) {
  if (!/^[a-z_][a-z0-9_]{0,62}$/.test(runtime) || runtime === 'public') throw new Error('Invalid runtime role.');
  const result = await client.query(`
    SELECT 1 FROM pg_roles r
    WHERE rolname=$1 AND rolname <> current_user AND rolcanlogin AND NOT rolsuper
      AND NOT rolcreatedb AND NOT rolcreaterole AND NOT rolreplication AND NOT rolbypassrls
      AND NOT EXISTS (SELECT 1 FROM pg_auth_members WHERE member=r.oid)
      AND current_schema() = 'public'
      AND has_database_privilege(r.oid, current_database(), 'CONNECT')
      AND NOT has_database_privilege(r.oid, current_database(), 'CREATE,TEMPORARY')
      AND NOT has_schema_privilege(r.oid, 'public', 'CREATE')
      AND NOT EXISTS (SELECT 1 FROM pg_tables WHERE schemaname='public' AND tableowner=r.rolname)
  `, [runtime]);
  if (result.rowCount !== 1) throw new Error('Unexpected runtime database privileges.');
  const role = escapeIdentifier(runtime);
  await client.query(`REVOKE ALL ON ALL TABLES IN SCHEMA public FROM ${role}`);
  await client.query(`GRANT USAGE ON SCHEMA public TO ${role}`);
  await client.query(`GRANT SELECT ON public.learning_schema_versions TO ${role}`);
  await client.query(`GRANT SELECT, INSERT ON
    public.learning_events, public.learning_operations, public.learning_call_observations,
    public.learning_closes, public.learning_comments, public.learning_instances,
    public.learning_client_call_time, public.learning_student_timezones,
    public.learning_time_receipts, public.learning_timezone_receipts TO ${role}`);
  await client.query(`GRANT SELECT, INSERT, UPDATE ON
    public."user", public.account, public.learning_active_practice, public.learning_attempts,
    public.learning_broker_receipts, public.learning_feedback_jobs, public.learning_segments,
    public.learning_sessions, public.learning_time_intervals, public.learning_time_streams,
    public.learning_users, public.learning_verb_levels, public.learning_user_preferences TO ${role}`);
  // Revocation, single-use links and expiry of authentication counters.
  await client.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON
    public.session, public.learning_credential_links, public."rateLimit" TO ${role}`);
}
