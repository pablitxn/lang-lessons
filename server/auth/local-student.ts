import { readFile } from 'node:fs/promises';
import { exactKeys, RepositoryError } from '../data/database';
import { readBoundedJson } from '../data/request-body';
import type { LearningHttpServices } from '../learning-http';

const origin = 'http://127.0.0.1:5174';
const fixture = new URL('../../accounts.local/local-accounts.json', import.meta.url);

/** Only the local launcher opts into loading the ignored student fixture. */
export async function configureLocalStudentLogin(
  services: Pick<LearningHttpServices, 'origin' | 'auth' | 'accounts' | 'localStudentLogin'>,
  databaseUrl: string, env: NodeJS.ProcessEnv,
  readFixture = () => readFile(fixture, 'utf8'),
) {
  if (env.LEARNING_DEV_AUTO_LOGIN !== '1' || (env.NODE_ENV && env.NODE_ENV !== 'development')
    || services.origin !== origin) return;
  const database = new URL(databaseUrl);
  if (!['postgres:', 'postgresql:'].includes(database.protocol) || database.hostname !== '127.0.0.1'
    || database.search || database.hash) return;

  const { email, password } = JSON.parse(await readFixture())?.student ?? {};
  if (typeof email !== 'string' || !/^[^@\s]+@example\.test$/u.test(email)
    || typeof password !== 'string' || !password) throw new Error('Invalid local student fixture');

  services.localStudentLogin = async (request, address) => {
    if (address !== '127.0.0.1' || request.headers.get('host') !== '127.0.0.1:5174'
      || request.headers.get('sec-fetch-site') !== 'same-origin') throw new RepositoryError('forbidden');
    exactKeys(await readBoundedJson(request, 64), []);
    try {
      await services.auth.identity(request.headers);
      return Response.json({ ok: true }, { headers: { 'cache-control': 'private, no-store' } });
    } catch (error) {
      if (!(error instanceof RepositoryError && error.code === 'unauthenticated')) throw error;
    }

    const result = await services.auth.handle(new Request(origin + '/api/auth/sign-in/email', {
      method: 'POST', headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify({ email, password, rememberMe: false }),
    }), address);
    if (!result.ok) return result;

    // Verify the actual issued session before sharing any cookies with the browser.
    const cookie = result.headers.getSetCookie().map(value => value.split(';')[0]).join('; ');
    try {
      const identity = await services.auth.identity(new Headers({ cookie }));
      const account = await services.accounts.me(identity);
      if (account.role !== 'student' || account.email !== email) throw new RepositoryError('forbidden');
      return result;
    } catch (error) {
      // The fixture may now refer to a different role. Discard only the newly issued session.
      await services.auth.handle(new Request(origin + '/api/auth/sign-out', {
        method: 'POST', headers: { origin, cookie, 'content-type': 'application/json' }, body: '{}',
      }), address).catch(() => undefined);
      throw error;
    }
  };
}
