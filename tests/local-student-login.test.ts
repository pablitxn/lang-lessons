import test from 'node:test';
import assert from 'node:assert/strict';
import { configureLocalStudentLogin } from '../server/auth/local-student';
import { RepositoryError } from '../server/data/database';
import { createLearningHttpHandler, type LearningHttpServices } from '../server/learning-http';

const origin = 'http://127.0.0.1:5174';
const database = 'postgresql://127.0.0.1/lessons';
const enabled = { LEARNING_DEV_AUTO_LOGIN: '1' };
const student = { email: 'learner@example.test', password: 'synthetic-fixture-only' };

function fixture(role = 'student', loginStatus = 200) {
  const calls: string[] = [];
  const services = {
    origin, allowRequest: async () => true,
    auth: {
      async identity(headers: Headers) {
        const cookie = headers.get('cookie');
        if (cookie === 'session=existing') return { userId: 'existing' };
        if (cookie === 'session=issued') return { userId: 'issued' };
        if (cookie === 'session=disabled') throw new RepositoryError('forbidden');
        throw new RepositoryError('unauthenticated');
      },
      async handle(request: Request, address: string) {
        const path = new URL(request.url).pathname;
        calls.push(path);
        assert.equal(address, '127.0.0.1');
        assert.equal(request.headers.get('origin'), origin);
        if (path === '/api/auth/sign-out') {
          assert.equal(request.headers.get('cookie'), 'session=issued');
          return Response.json({ ok: true });
        }
        assert.deepEqual(await request.json(), { ...student, rememberMe: false });
        return Response.json({ ok: loginStatus === 200 }, { status: loginStatus,
          headers: loginStatus === 200 ? { 'set-cookie': 'session=issued; HttpOnly; Path=/' } : {} });
      },
    },
    accounts: { me: async () => ({ role, email: student.email }) },
  } as unknown as LearningHttpServices;
  const handler = createLearningHttpHandler(services);
  const config = async () => (await handler(new Request(origin + '/api/learning/config'), '127.0.0.1'))!.json();
  const post = async (headers = {}, body = '{}', address = '127.0.0.1') => (await handler(
    new Request(origin + '/api/auth/local-student', { method: 'POST', body,
      headers: { origin, host: '127.0.0.1:5174', 'sec-fetch-site': 'same-origin', 'content-type': 'application/json', ...headers } }),
    address))!;
  const enable = () => configureLocalStudentLogin(services, database, enabled, async () => JSON.stringify({ student }));
  return { services, config, post, enable, calls };
}

test('only explicit local development can load the student fixture', async () => {
  for (const [env, url, site] of [
    [{}, database, origin], [{ LEARNING_DEV_AUTO_LOGIN: '0' }, database, origin],
    [{ ...enabled, NODE_ENV: 'production' }, database, origin],
    [enabled, database, 'https://lessons.example.test'], [enabled, database, 'http://127.0.0.1:4174'],
    [enabled, 'postgres://remote.example.test/lessons', origin], [enabled, database + '?host=remote.example.test', origin],
  ] as const) {
    const app = fixture();
    app.services.origin = site;
    await configureLocalStudentLogin(app.services, url, env, async () => assert.fail('Unexpected credential read'));
    assert.deepEqual(await app.config(), { accountsEnabled: true });
    assert.ok([403, 404].includes((await app.post()).status));
  }
  const app = fixture();
  await assert.rejects(configureLocalStudentLogin(app.services, database, enabled,
    async () => JSON.stringify({ student: { ...student, email: 'learner@example.org' } })));
  assert.equal((await app.post()).status, 404);
});

test('local entry issues a regular cookie without exposing the fixture or replacing a session', async () => {
  const app = fixture(); await app.enable();
  assert.deepEqual(await app.config(), { accountsEnabled: true, localStudentLogin: true });
  const result = await app.post();
  assert.deepEqual(await result.json(), { ok: true });
  assert.match(result.headers.get('set-cookie')!, /HttpOnly/);
  const existing = await app.post({ cookie: 'session=existing' });
  assert.equal(existing.status, 200);
  assert.equal(existing.headers.has('set-cookie'), false);
  assert.deepEqual(app.calls, ['/api/auth/sign-in/email']);
});

test('local login rejects other origins, untrusted hosts, remote callers and identity overrides', async () => {
  const app = fixture(); await app.enable();
  for (const headers of [{ origin: 'http://localhost:5174' }, { host: 'localhost:5174' },
    { 'sec-fetch-site': 'same-site' }, { cookie: 'session=disabled' }]) {
    assert.equal((await app.post(headers)).status, 403);
  }
  assert.equal((await app.post({}, '{}', '192.0.2.1')).status, 403);
  assert.equal((await app.post({}, '{"role":"administrator"}')).status, 400);
  app.services.allowRequest = async () => false;
  assert.equal((await app.post()).status, 429);
  assert.deepEqual(app.calls, []);
});

test('incorrect credentials or a promoted account cannot return a local session', async () => {
  const rejected = fixture('student', 401); await rejected.enable();
  assert.equal((await rejected.post()).status, 401);
  const promoted = fixture('administrator'); await promoted.enable();
  const result = await promoted.post();
  assert.equal(result.status, 403);
  assert.equal(result.headers.has('set-cookie'), false);
  assert.deepEqual(promoted.calls, ['/api/auth/sign-in/email', '/api/auth/sign-out']);
});
