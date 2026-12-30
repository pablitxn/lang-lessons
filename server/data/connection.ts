import { isAbsolute } from 'node:path';

/** Only local development can omit the database trust anchor. Build the pg URL
 * in one place so the pool and the separate credential lock use identical TLS. */
export function databaseConnection(env: NodeJS.ProcessEnv, purpose: 'runtime' | 'migration'): string {
  const raw = env.LEARNING_DATABASE_URL;
  if (!raw) throw new Error('Database configuration is incomplete.');
  let url: URL;
  try { url = new URL(raw); }
  catch { throw new Error('Invalid database configuration.'); }
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname || url.hash) {
    throw new Error('Invalid database configuration.');
  }
  const ca = env.LEARNING_DATABASE_CA_FILE;
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
  const runtime = env.LEARNING_RUNTIME_ROLE;
  if (local && ca === undefined && runtime === undefined && !url.search) return raw;
  if (!ca || !isAbsolute(ca) || url.search || env.NODE_TLS_REJECT_UNAUTHORIZED === '0') {
    throw new Error('Verified database TLS needs an absolute CA path and a URL without options.');
  }
  if (!runtime || runtime === 'public' || !/^[a-z_][a-z0-9_]{0,62}$/.test(runtime) ||
      !url.username || url.pathname.length < 2 ||
      (purpose === 'runtime') !== (url.username === runtime)) {
    throw new Error('Incorrect database role for this process.');
  }
  url.searchParams.set('sslmode', 'verify-full');
  url.searchParams.set('sslrootcert', ca);
  return url.href;
}
