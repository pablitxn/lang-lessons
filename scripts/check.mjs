import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { availableParallelism } from 'node:os';

const testOnly = process.argv[2] === '--test-only';
const selected = testOnly ? process.argv.slice(3) : [];
const files = selected.length ? selected : readdirSync('tests')
  .filter(name => name.endsWith('.test.ts')).sort().map(name => `tests/${name}`);
if (!files.length) throw new Error('No tests found in tests/*.test.ts');

// Browser and database fixtures keep process isolation. Otherwise share the TS
// loader within each shard, running tests serially so timer mocks cannot overlap.
const isolated = process.env.P2_DISPOSABLE_DATABASE_URL ||
  Object.entries(process.env).some(([key, value]) => key.endsWith('_BROWSER') && value === '1');
const cpus = availableParallelism();
const shards = isolated || selected.length ? 1 : Math.min(4, Math.ceil(cpus / 2), files.length);

function run(name, args) {
  const start = performance.now();
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { stdio: 'inherit' });
    child.once('error', reject);
    child.once('close', (code, signal) => {
      const seconds = ((performance.now() - start) / 1000).toFixed(2);
      if (code === 0) {
        console.log(`${name} passed in ${seconds}s`);
        resolve();
      } else {
        reject(new Error(`${name} failed (${signal ?? code}) after ${seconds}s`));
      }
    });
  });
}

const jobs = Array.from({ length: shards }, (_, i) => {
  const args = ['--import', 'tsx', '--test'];
  if (!isolated) args.push('--experimental-test-isolation=none');
  if (shards > 1) args.push(`--test-shard=${i + 1}/${shards}`);
  return () => run(`Node tests ${i + 1}/${shards}`, [...args, ...files]);
});
if (!testOnly) {
  const npm = process.env.npm_execpath;
  if (!npm) throw new Error('Use npm run check to run all checks.');
  jobs.push(() => run('test:content', [npm, 'run', 'test:content']));
  // Leave one core for the tests on small runners.
  const flags = cpus <= 2 ? ['--', '--singleThreaded'] : [];
  jobs.push(() => run('typecheck', [npm, 'run', 'typecheck', ...flags]));
}
// A single-CPU runner gets no benefit from competing with the compiler.
// Wait for all started children before allowing the production build.
if (cpus === 1) {
  for (const job of jobs) await job();
} else {
  const results = await Promise.allSettled(jobs.map(job => job()));
  const errors = results.filter(result => result.status === 'rejected');
  if (errors.length) throw new AggregateError(errors.map(result => result.reason), 'Checks failed');
}
