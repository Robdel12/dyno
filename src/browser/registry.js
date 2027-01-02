/**
 * Run one user workflow in the browser.
 *
 * Declare it inside a named `describe`. Await every action and assertion so a passing test means the work finished. `test.only` focuses local work. `test.skip` keeps an unfinished case visible. CI rejects focused tests by default.
 *
 * @example
 * ```js
 * import { describe, test } from '@dyno-test/dyno';
 *
 * describe('Contacts', () => {
 *   test('saves a contact', async ({ app, I }) => {
 *     await app.goto('/contacts/new');
 *     await I.find('Name').then.fill('Robert');
 *     await I.click('Save');
 *     await I.find('Contact saved').rendered();
 *   });
 * });
 * ```
 *
 * @api test
 */

/**
 * @api describe
 * Group tests and hooks in a named suite. You can nest suites. Keep async work in hooks and tests. Use `.only` to focus or `.skip` to skip the suite.
 */

/**
 * Prepare each test in this suite and its descendants. Outer hooks run first. Register the hook inside its owning `describe`.
 *
 * @api beforeEach
 */

/**
 * Clean up each entered suite, including after failure. Inner hooks run first, with fresh APIs and a separate cleanup budget. Keep run-wide cleanup in Node setup teardown.
 *
 * @api afterEach
 */

/**
 * Declare, focus or skip a test. A skipped test can omit its callback and supply `{ reason: "Waiting for billing" }`.
 *
 * @api TestFunction
 */

/**
 * Declare a named suite. Its definition runs once while Dyno registers the test file.
 *
 * @api DescribeFunction
 */

/**
 * Tests and hooks receive the same browser context. Return or await all asynchronous work.
 *
 * @api TestCallback
 */

/**
 * Override the test deadline in milliseconds, reserve named shared resources, or explain a skipped test. Resources stay reserved through document retirement and project draining.
 *
 * @api TestOptions
 */

/**
 * @guide participants Test two people together
 * Can a support agent see a new message without refreshing? Sign in as the agent, open the inbox, then use `session()` to send a message as a visitor. Both people need access to the same conversation.
 *
 * Define the visitor’s `workflow()` at the top of the file. It runs in the visitor’s browser.
 *
 * ```js
 * import { describe, test, workflow } from '@dyno-test/dyno';
 *
 * let ask = workflow('Ask for help', async ({ app, I }, question) => {
 *   await app.goto('/chat');
 *   await I.find('Message').then.fill(question);
 *   await I.click('Send');
 * });
 *
 * describe('Inbox', () => {
 *   test('receives a visitor question', async ({ app, I, session }) => {
 *     await app.goto('/inbox');
 *     let visitor = await session('Visitor');
 *     await visitor.run(ask, 'When do you open?');
 *     await I.find('When do you open?').rendered();
 *   });
 * });
 * ```
 *
 * ## What the windows share
 *
 * Each session gets its own cookies and storage. Everyone shares the backend, fixtures and test timeout. Hooks run once in the main window.
 *
 * Pass plain JSON to `run()`. Return JSON or nothing. A workflow can’t read the test’s local variables. Await it before starting another in that window.
 *
 * ## Open another tab
 *
 * Use `await visitor.tab('Another tab')` for the visitor or `await session('Second inbox', { share: true })` for the agent. Tabs share cookies and local storage. Each has its own session storage and size.
 *
 * Grant clipboard permissions in the first window. Call `await visitor.close()` to test what happens when the visitor leaves.
 *
 * ## Debug a conversation
 *
 * Failures name the participant. In `--ui` mode, call `app.pause()` from the main test to take a look.
 *
 * You’ll need a managed browser. You can open eight extra windows at once. Give each one a different name.
 */

/**
 * @guide suites Suites and selection
 * Group related tests with `describe`. If they all start on the login page, open it in `beforeEach`.
 *
 * ```js
 * import { describe, test, beforeEach } from '@dyno-test/dyno';
 *
 * describe('Authentication', () => {
 *   beforeEach(async ({ app }) => {
 *     await app.goto('/login');
 *   });
 *
 *   test('opens registration', async ({ I }) => {
 *     await I.click('Create account');
 *     await I.find('Start testing UI changes').visible();
 *   });
 * });
 * ```
 *
 * Put tests and hooks inside `describe`. You can nest suites. Keep async work in hooks and tests.
 *
 * ## Set up and clean up
 *
 * `beforeEach` runs from the outside in. `afterEach` works back out, even if a test fails. Cleanup gets fresh APIs and its own timeout.
 *
 * A fresh page can still have yesterday’s cookies. Reset storage, service workers and app data in your [setup](guide.md#configure-your-project) or hooks.
 *
 * ## Run just what you're editing
 *
 * ```sh
 * dyno --suite Authentication
 * dyno --file login.test.js
 * dyno --test 'Authentication › opens registration'
 * dyno --id '<ID from test discovery/results>'
 * ```
 *
 * Repeat a flag to include more files, suites or IDs. Combine flags to narrow the list. Dyno tells you when a name matches more than one test.
 *
 * Use `test.only` or `describe.only` locally. CI rejects both by default. `test.skip('later')` and `describe.skip` skip the hooks and tests.
 *
 * Give each test a unique name in its suite. The file, suite path and name make up its ID.
 */

import { createSuite, addSuite, addTest, addHook, compileSuite } from '../suite.js';

// Module evaluation is the registration boundary; all definition changes are pure.
let definitions = createSuite();
let scopes = [];
let change = (update) => {
  if (!scopes.length)
    throw new Error('Register tests and hooks inside describe blocks while a test file is being evaluated.');
  scopes = [...scopes.slice(0, -1), update(scopes.at(-1))];
};
export async function registerFile(file, load) {
  if (scopes.length) throw new Error('Test files must register sequentially.');
  scopes = [createSuite(file, { file })];
  try {
    await load();
    definitions = addSuite(definitions, scopes[0]);
  } finally {
    scopes = [];
  }
}
let declareTest = (mode) => (name, run, options) =>
  change((suite) => addTest(suite, name, run, options, new Error('Test declared here').stack, mode));
export let test = Object.assign(declareTest('run'), { skip: declareTest('skip'), only: declareTest('only') });
let declareSuite = (mode) => (name, define) => {
  if (typeof name !== 'string' || !name.trim() || typeof define !== 'function')
    throw new Error('describe requires a name and a synchronous function.');
  if (define.constructor.name === 'AsyncFunction' || define.constructor.name === 'GeneratorFunction')
    throw new Error('describe must be synchronous. Put asynchronous work in hooks or tests.');
  if (!scopes.length) throw new Error('describe must be registered inside a test file.');
  scopes = [...scopes, createSuite(name, { mode })];
  let child;
  try {
    let result = define();
    if (result?.then) {
      Promise.resolve(result).catch(() => {});
      throw new Error('describe must be synchronous. Put asynchronous work in hooks or tests.');
    }
    child = scopes.at(-1);
  } finally {
    scopes = scopes.slice(0, -1);
  }
  change((parent) => addSuite(parent, child));
};
export let describe = Object.assign(declareSuite('run'), { skip: declareSuite('skip'), only: declareSuite('only') });
export function beforeEach(run) {
  change((suite) => addHook(suite, 'beforeEach', run, new Error('Hook declared here').stack));
}
export function afterEach(run) {
  change((suite) => addHook(suite, 'afterEach', run, new Error('Hook declared here').stack));
}
export function getSuite(options) {
  return compileSuite(definitions, options);
}
