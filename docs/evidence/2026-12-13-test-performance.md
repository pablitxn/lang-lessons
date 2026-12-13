# Local test performance, 2026-12-13

The comparison used a snapshot of the working tree on
`codex/lang-lessons-performance` at `f498fe331f29b40c858a5efdf903799970b148c3`,
including the in-progress tutor changes and 130 test files. The commit alone
does not reproduce that snapshot. Both variants used the same application
code, dependency lock, authored data and test cases.

## Linux comparison

Local Docker on ARM64, Node 24.22.3 Bookworm slim, one CPU and 2 GiB memory.
Values are seconds. The check timer includes npm startup, Node, content
validation, Python tests, TypeScript and Vite. Installation, image preparation
and runner queue time are outside it.

| Scope | Original runs | Updated runs | Median before | Median after | Speedup |
| --- | --- | --- | ---: | ---: | ---: |
| Node test runner | 154.69, 99.59, 89.01 | 18.86, 11.93, 17.91 | 99.59 | 17.91 | 5.56x |
| Python unittest | 4.33, 2.98, 2.44 | 0.93, 0.46, 0.64 | 2.98 | 0.64 | 4.66x |
| Full `npm run check` | 245.43, 122.81, 105.98 | 27.27, 19.41, 31.15 | 122.81 | 27.27 | 4.50x |

The first two updated runs reused TypeScript incremental state. The last
used a fresh container and `npm ci --ignore-scripts` without prior compiler
state. The host was under variable CPU and memory pressure. These are local
measurements, with substantial variation between runs. They do not predict
queue time or end-to-end remote CI latency.

The original pipeline used one Node process per file followed by the Python
checks, TypeScript and Vite. An intermediate experiment ran the first three
checks concurrently on one CPU and took 76.66 seconds. The final runner
serializes them on one CPU and uses single-threaded type checking there.
Multicore hosts can overlap checks and use up to four Node shards. Every
shard runs its tests serially. Vite starts only after all checks pass.

## Coverage checks

- Compared the multiset of test names and outcomes across the Linux runs.
  All 800 passing tests and 103 existing opt-in skips matched. All 29 Python
  tests passed. No successful test results are cached.
- In a temporary fixture, a failing Node shard, content check or type check
  independently prevented the build. A missing selected file failed the run.
- A later change added one more tutor regression test. The combined checkout
  passed 801 Node tests with 103 opt-in skips, 29 Python tests, type checking
  and production build. The names and outcomes matched across four shards,
  `npm run test:isolated` and randomized single-process execution with seed
  `3464235204` on Node 26.15.0.
- Chrome passed all four viewports on the built preview with simulated
  transport. One comparison took 93.12 seconds before and 91.16 seconds after.
  This sample does not establish a meaningful browser speedup. No live
  inference, physical microphone, phone or disposable database was tested.

To remeasure, install each revision with `npm ci`, time `npm run check` in
alternating order on the same host, and record the clean run separately.
Use `npm run test:isolated` to check for state shared across test files.
Compare names, outcomes and skips across all shards before comparing times.
