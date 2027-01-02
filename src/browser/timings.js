/**
 * One recorded interval, including time in nested steps. Numbers are milliseconds from the browser's monotonic clock. Nested and parallel intervals overlap, so don't add them together.
 *
 * @api TimingEntry
 */

/**
 * Execution duration and up to 500 recorded intervals. `truncated` counts omitted intervals. A runtime that could not report has no timings rather than invented zeros.
 *
 * @api Timings
 */

/**
 * @guide timings Understand where time goes
 * Open **Slowest tests** in the reporter. Pick a test, then open **Timings**. You’ll see how long Dyno spent loading the page, running hooks and taking screenshots.
 *
 * How long did it take to save a contact? Wrap the whole thing in `step()`, including the wait for confirmation.
 *
 * ```js
 * import { describe, test } from '@dyno-test/dyno';
 *
 * describe('Contacts', () => {
 *   test('saves a contact', async ({ app, I, step }) => {
 *     await app.goto('/contacts/new');
 *     await step('Save contact', async () => {
 *       await I.find('Name').then.fill('Robert');
 *       await I.click('Save');
 *       await I.find('$([role=status])').text('Contact saved');
 *     });
 *   });
 * });
 * ```
 *
 * You can use `step()` in hooks too. Await it to get the callback’s result or error.
 *
 * ## Read the numbers
 *
 * Times include waiting and pauses. Parent steps include their children, and parallel steps overlap. Don’t add up the rows. Request timing stops at the headers. Reading the body counts toward the surrounding step.
 *
 * Tests look fast but the command takes forever? Open `session.json`. It breaks out bundling, setup, server and browser startup, reporting and cleanup.
 *
 * ```sh
 * jq '.performance.slowestTests' .dyno/reports/<run-id>/run.json
 * jq '.timings.entries | sort_by(-.duration)' .dyno/reports/<run-id>/session.json
 * ```
 *
 * ## Read timings in JSON
 *
 * Start with `performance.slowestTests` for the five slowest tests and what took longest in each. JSON events and saved results include `timings` with `duration`, `entries` and `truncated`.
 *
 * <details>
 * <summary>Timing fields and clocks</summary>
 *
 * Each entry has `id`, `kind`, `name`, `start`, `duration` and `status`. Steps and operations also have `phase`. Times are in milliseconds on that test’s clock.
 *
 * For one worker, `outsideTestsDuration` covers time between and around tests. With several workers, `coordination` measures elapsed time from the first test list through cleanup, before saving reports.
 *
 * Worker timings separate execution, handoff, queue time and idle time. Handoff already includes `projectCleanupDuration`.
 *
 * Watch and manual runs share a session clock. The `session-timing` event arrives after shutdown. Check `browserCleanup.graceful` to see if Dyno forced the browser to quit.
 *
 * </details>
 *
 * Dyno keeps 500 entries per test. `truncated` counts the rest. Missing timings mean the test couldn’t report them. Keep secrets out of step and screenshot names.
 *
 * ## Time the contact demo
 *
 * From a Dyno checkout with dependencies and Chromium installed, stop the [demo server](../examples/demo) if it’s running.
 *
 * ```sh
 * time node bin/dyno.js --config examples/demo/dyno.config.js --repeat 50
 * ```
 *
 * Dyno starts the app and browser once. Each of the 50 rounds runs both tests with fresh pages. Check that all 100 passed and use the elapsed time from `time`.
 *
 * On an M4 Max with Node 24.22.1 and one headless Chromium worker, we got 6.16, 5.71, 5.83, 5.80 and 5.87 seconds. The median was **5.83 seconds**.
 *
 * For a fair comparison, keep the app build, data, browser, workers and screenshots the same.
 *
 * ## Compare two runs
 *
 * Click the flat stretch. Importing 500 contacts took 1.24 seconds. Hit **Compare runs** to see the import drop to 180 ms. The dotted line is the first run.
 */

let freeze = (value) => Object.freeze(value);
export let timingLimit = 500;
let kinds = [
  'reset',
  'beforeEach',
  'test',
  'afterEach',
  'drain',
  'navigation',
  'request',
  'screenshot',
  'viewport',
  'pause',
  'native',
  'step',
  'lifecycle',
];
let statuses = ['running', 'passed', 'failed', 'cancelled'];
let finite = (value) => typeof value === 'number' && Number.isFinite(value) && value >= 0;

export function validTimings(value) {
  return (
    value &&
    finite(value.duration) &&
    Number.isSafeInteger(value.truncated) &&
    value.truncated >= 0 &&
    Array.isArray(value.entries) &&
    value.entries.length <= timingLimit &&
    value.entries.every(
      (entry, index) =>
        entry &&
        entry.id === index + 1 &&
        kinds.includes(entry.kind) &&
        typeof entry.name === 'string' &&
        entry.name.length > 0 &&
        entry.name.length <= 200 &&
        statuses.includes(entry.status) &&
        finite(entry.start) &&
        finite(entry.duration) &&
        entry.start + entry.duration <= value.duration + 0.01 &&
        (entry.phase === undefined ||
          ['reset', 'beforeEach', 'test', 'afterEach', 'drain'].includes(entry.phase)),
    )
  );
}

export function snapshotTimings(value) {
  return freeze({
    duration: value.duration,
    truncated: value.truncated,
    entries: freeze(
      value.entries.map(({ id, kind, name, start, duration, status, phase }) =>
        freeze({ id, kind, name, start, duration, status, ...(phase ? { phase } : {}) }),
      ),
    ),
  });
}

// The clock and pending work live at this boundary. Consumers receive snapshots.
export function createTimings({ now = () => performance.now(), limit = timingLimit } = {}) {
  let origin = now();
  let entries = [];
  let active = new Map();
  let truncated = 0;
  let ended;
  let elapsed = () => (ended ?? now()) - origin;
  let begin = (kind, name, phase) => {
    if (ended !== undefined) return () => {};
    if (entries.length >= limit) {
      truncated++;
      return () => {};
    }
    let id = entries.length + 1;
    let start = elapsed();
    entries = [
      ...entries,
      freeze({ id, kind, name: String(name).slice(0, 200), start, ...(phase ? { phase } : {}) }),
    ];
    let finish = (status = 'passed') => {
      if (!active.delete(id)) return;
      entries = entries.map((entry) =>
        entry.id === id ? freeze({ ...entry, duration: elapsed() - start, status }) : entry,
      );
    };
    active.set(id, finish);
    return finish;
  };
  let snapshot = () => {
    let duration = elapsed();
    return snapshotTimings({
      duration,
      truncated,
      entries: entries.map((entry) =>
        entry.status ? entry : { ...entry, duration: duration - entry.start, status: 'running' },
      ),
    });
  };
  return freeze({
    begin,
    measure(kind, name, work, { signal, phase } = {}) {
      let finish = begin(kind, name, phase);
      return new Promise((resolve, reject) => {
        let settle = (status, value) => {
          signal?.removeEventListener('abort', aborted);
          finish(status);
          status === 'passed' ? resolve(value) : reject(value);
        };
        let aborted = () => settle('cancelled', signal.reason);
        if (signal?.aborted) {
          aborted();
          return;
        }
        signal?.addEventListener('abort', aborted, { once: true });
        Promise.resolve()
          .then(() => {
            signal?.throwIfAborted();
            return work();
          })
          .then(
            (value) => settle('passed', value),
            (error) => settle(signal?.aborted ? 'cancelled' : 'failed', error),
          );
      });
    },
    snapshot,
    end() {
      ended ??= now();
      for (let finish of active.values()) finish('cancelled');
      return snapshot();
    },
  });
}

export function slowestTests(tests, limit = 5) {
  return tests
    .filter((test) => ['passed', 'failed'].includes(test.status) && finite(test.duration))
    .toSorted((a, b) => b.duration - a.duration || a.index - b.index)
    .slice(0, limit);
}

export function slowestWork(timings, limit = 5) {
  return (timings?.entries ?? [])
    .filter((entry) => !['reset', 'test', 'drain', 'pause'].includes(entry.kind))
    .toSorted((a, b) => b.duration - a.duration || a.id - b.id)
    .slice(0, limit);
}

export function performanceSummary(tests, duration, { workers = 1 } = {}) {
  let testDuration = tests.reduce((sum, test) => sum + (test.status === 'skipped' ? 0 : test.duration ?? 0), 0);
  return freeze({
    testDuration,
    ...(finite(duration) && workers === 1 ? { outsideTestsDuration: Math.max(0, duration - testDuration) } : {}),
    slowestTests: freeze(
      slowestTests(tests).map((test) =>
        freeze({
          id: test.id ?? test.testId,
          file: test.file,
          suites: freeze([...(test.suites ?? [])]),
          name: test.name,
          duration: test.duration,
          slowestWork: freeze(slowestWork(test.timings, 3)),
        }),
      ),
    ),
  });
}
