/**
 * @api ProjectWorker.beforeExecution
 * Prepare data once per test before browser hooks run. You can add JSON fixtures and a fixture connection. Existing keys stay put. Setup uses the test timeout. Respect cancellation and restart after a failure or interruption.
 */

/**
 * Your config, setup cancellation signal, immutable session ID, and `onCleanup` callback.
 *
 * @api ProjectContext
 */

/**
 * The CLI session's stable random ID. It survives watch reruns and differs between simultaneous CLI invocations.
 *
 * @api ProjectContext.session
 */

/**
 * @api ProjectContext.onCleanup
 * Register cleanup before setup returns. Callbacks run once in reverse order, even if setup throws. Don’t reuse the aborted setup signal.
 */

/**
 * Setup inputs plus this worker's immutable string ID and numeric index. Include the session ID in resource names to keep simultaneous runs separate.
 *
 * @api ProjectWorkerContext
 */

/**
 * The run, worker, and execution IDs, selected test, and cancellation signal. Preparation and cleanup get separate signals.
 *
 * @api ProjectExecution
 */

/**
 * The same-origin fixture path and access token for one execution, created by the fixture control helper. Private control credentials stay in Node.
 *
 * @api FixtureTransport
 */

/**
 * JSON data returned by beforeExecution. Fixtures extend static values without replacing keys. The optional transport binds app.fixture to this execution only.
 *
 * @api ExecutionPreparation
 */

/**
 * Environment values added to this worker’s app process.
 *
 * @api ProjectWorker.env
 */

/**
 * JSON-safe IDs, paths and other values supplied to browser tests.
 *
 * @api ProjectWorker.fixtures
 */

/**
 * Override the app command, URL or readiness settings for this worker.
 *
 * @api ProjectWorker.webServer
 */

/**
 * @api ProjectWorker
 * Give one worker its own server settings, fixtures and cleanup. Share builds, but isolate databases, queues, files and sessions.
 */

/**
 * @api ProjectWorker.drain
 * Stop new jobs and wait for this test’s work to finish, even if the last page stays open. Respect cancellation. A failure ends the run and saves results so far.
 */

/**
 * Release resources acquired by this worker. Setup teardown runs once after all workers close.
 *
 * @api ProjectWorker.teardown
 */

/**
 * The value returned by the Node setup module. One setup owns CLI-session resources. Each worker owns its private app state.
 *
 * @api ProjectSetup
 */

/**
 * @api ProjectSetup.createWorker
 * Set up one worker’s resources. Required for parallel runs. Register cleanup with `onCleanup` as you go.
 */

/**
 * @guide concurrency Concurrent runs
 * One test deletes the contact another test is editing. Sound familiar? Give each worker its own data before you try `npx dyno --workers 4`. Then [compare run times](guide.md#understand-where-time-goes).
 *
 * Workers share one managed browser. Each gets a private browser context and gateway. Manual runs use one worker.
 *
 * ## Give each worker its own resources
 *
 * Return `createWorker` from your Node setup.
 *
 * ```js
 * import { prepareBuild, startTestProject } from './support/project.js';
 *
 * export default async function setup({ session, signal, onCleanup }) {
 *   let build = await prepareBuild({ session, signal, onCleanup });
 *   return {
 *     createWorker: ({ worker, signal, onCleanup }) =>
 *       startTestProject({ session, worker, build, signal, onCleanup }),
 *   };
 * }
 * ```
 *
 * Your helpers can share a build. Keep databases, files, queues and sessions separate. Each worker has a string `id` and numeric `index`. Return `webServer`, `env`, `fixtures`, `beforeExecution`, `drain` or `teardown` to override setup defaults.
 *
 * If setup starts the server, return its URL with `command: undefined` and `reuseExistingServer: true`. Register cleanup once with `onCleanup` or `teardown`. Dyno runs callbacks in reverse order, workers first, even if setup fails.
 *
 * Name resources with both `session.id` and `worker.id` so two runs can’t collide.
 *
 * ## Protect shared resources
 *
 * Only one test can use the system clipboard at a time. Tell Dyno which tests need it.
 *
 * ```js
 * test('copies a token', async ({ I }) => {
 *   await I.click('Copy token');
 * }, { resources: ['clipboard'] });
 * ```
 *
 * Dyno reserves all requested resources through cleanup. Other tests can keep running. **Pause** stops new tests across workers. `app.pause()` pauses one worker. Losing a worker ends the run. Dyno saves results and screenshots without retrying.
 *
 * ## Randomize order
 *
 * ```sh
 * dyno --random
 * dyno --seed issue-184
 * ```
 *
 * Find the seed in the CLI, Run info or saved report. It repeats test priority, even with filters. Your app’s timing and randomness can still vary.
 *
 * ## Replay worker queues
 *
 * ```sh
 * dyno --replay .dyno/reports/<run-id>/schedule.json
 * ```
 *
 * `schedule.json` restores the worker count and queues. The test bundle, test list and any explicit `--workers` must match. Leave out filters, seeds and `--watch`.
 *
 * An interrupted run replays only the tests it started, including the unfinished one. You’ll see which tests never got a turn.
 */

import { normalizeConfig } from './config.js';
import { snapshotJson } from './fixture-protocol.js';

let record = value => value && typeof value === 'object' && !Array.isArray(value);

export function projectWorker(config, project, index, defaults = {}) {
  if (!project || typeof project !== 'object' || Array.isArray(project))
    throw new Error('createWorker must return a project worker with its app configuration.');
  for (let key of Object.keys(project))
    if (!['webServer', 'env', 'fixtures', 'beforeExecution', 'drain', 'teardown'].includes(key))
      throw new Error(`Unknown project worker option: ${key}.`);
  for (let input of [defaults, project])
    for (let name of ['webServer', 'env', 'fixtures'])
      if (input[name] !== undefined && !record(input[name])) throw new Error(`Project worker ${name} must be an object.`);
  for (let name of ['beforeExecution', 'drain', 'teardown'])
    if (project[name] !== undefined && typeof project[name] !== 'function')
      throw new Error(`Project worker ${name} must be a function.`);
  let webServer = normalizeConfig({ webServer: {
    ...config.webServer, ...defaults.webServer, ...project.webServer,
    env: { ...config.webServer.env, ...defaults.webServer?.env, ...defaults.env, ...project.webServer?.env, ...project.env },
  } }, config.file).webServer;
  let fixtures;
  try {
    let shared = snapshotJson(defaults.fixtures ?? {}, { maxBytes: 8_000_000 });
    let own = snapshotJson(project.fixtures ?? {}, { maxBytes: 8_000_000 });
    fixtures = snapshotJson({ ...shared, ...own }, { maxBytes: 8_000_000 });
  }
  catch (error) { throw new Error('Project worker fixtures must be JSON-serializable.', { cause: error }); }
  return Object.freeze({
    config: Object.freeze({ ...config, port: index === 0 ? config.port : 0, webServer }),
    fixtures,
    beforeExecution: project.beforeExecution ?? defaults.beforeExecution,
    drain: project.drain ?? defaults.drain,
  });
}
