/**
 * Open a named participant in a managed browser. Pass `{ share: true }` for a new tab in the primary session. By default the new session has its own cookies and storage.
 *
 * @api TestContext.session
 */

/**
 * Register a named function at module scope. It runs in the participant’s browser with its own app, Interactor, and signal. Only the primary test can create participants.
 *
 * @api workflow
 */

/**
 * A reference returned by `workflow()`. Pass it to a participant’s `run()`.
 *
 * @api Workflow
 */

/**
 * The registered name used in timing and failure reports.
 *
 * @api Workflow.name
 */

/**
 * One app window belonging to this test. Its page and session persist between workflows.
 *
 * @api Participant
 */

/**
 * Run one registered workflow. Await it before starting another in the same window. Inputs and results must be plain JSON, up to 64 KiB in and 1 MiB out. A workflow can also return nothing.
 *
 * @api Participant.run
 */

/**
 * Open another tab sharing the participant’s cookies and local storage. Each tab has its own document and session storage.
 *
 * @api Participant.tab
 */

/**
 * Close this window early. Closing an isolated session also closes its tabs. Dyno closes remaining participants at the end of the test.
 *
 * @api Participant.close
 */

/**
 * Navigate, make session requests, capture images and inspect the current app window.
 *
 * @api TestContext.app
 */

/**
 * Interactor rooted in the current app document. Bind custom interactors to this instance.
 *
 * @api TestContext.I
 */

/**
 * JSON-safe values returned by project setup. These are visible to browser code.
 *
 * @api TestContext.fixtures
 */

/**
 * Cancellation for this test or hook. Cleanup receives a fresh signal and its own budget.
 *
 * @api TestContext.signal
 */

/**
 * The current test’s stable ID, file, suite path, name and declared resources.
 *
 * @api TestContext.test
 */

/**
 * @guide overview Browser tests, in the browser
 * Dyno runs your tests right next to your app. Clicks, typing and assertions stay in the browser, so you skip the round trip to Node on every step. Built-in timings show you which tests are slow and where the time went.
 *
 * ## How fast is it?
 *
 * We ran both tests in the [contact demo](../examples/demo) 50 times each. **100 test executions took 5.83 seconds**, including starting the app, launching Chromium, writing reports and shutting everything down.
 *
 * That’s the median of five runs on an M4 Max with one headless Chromium worker and Node 24. The demo is small. One test fills out a form, saves it over HTTP and checks the response on screen. The other opens a fresh page and checks the form is empty. [Try the same run](guide.md#time-the-contact-demo), then measure a workflow in your own app.
 *
 * ## Where did the time go?
 *
 * Dyno gets its name from the dyno graph you get after putting a car on the rollers. Each test run draws a curve. It climbs as tests finish. A long, flat stretch tells you one test took a while.
 *
 * In the example, importing 500 contacts takes 1.24 seconds. Choose **Compare runs** to see the same test take 180 milliseconds. The dotted line is the previous run. You can see exactly where the two runs pulled apart.
 *
 * Run `npx dyno --ui` and open **Slowest tests** in the reporter. Pick a test and open **Timings**. Was it the setup hook, the page load or the screenshot? Dyno records those timings automatically. Give a workflow a name with `step()` to see how long it took from the click to the result.
 *
 * ```js
 * await step('Save contact', async () => {
 *   await I.find('Name').then.fill('Robert');
 *   await I.click('Save');
 *   await I.find('Contact saved').visible();
 * });
 * ```
 *
 * If the tests are quick but the command still takes forever, [check the session timings](guide.md#read-the-numbers). They include work outside the tests, like building the test bundle, waiting for your server and cleaning up.
 *
 * ## Test what people do in your app
 *
 * That last assertion checks the confirmation. If you’re fixing a bug where a saved contact disappears after a refresh, reopen the list and look for Robert. The confirmation alone would’ve missed it.
 *
 * [Interactor.js](https://github.com/wwilsman/interactor.js) reads the app’s DOM directly and waits for the result. Open DevTools to debug the test where it runs. The app keeps its full viewport while you inspect it.
 *
 * [Write your first test](guide.md#write-your-first-test) or [move a test from Playwright](guide.md#move-from-playwright).
 *
 * ## Where to go next
 *
 * - [How to write a good test](guide.md#how-to-write-a-good-test) explains what to assert and what Dyno checks for you.
 * - [Browser setup](browsers.md) covers managed browsers and opening the test URL yourself.
 * - [Work with a coding agent](guide.md#work-with-a-coding-agent) covers writing tests, reading failures and checking a fix.
 * - [API reference](api.md) lists the functions, options and types you can use.
 */

/**
 * @guide philosophy How to write a good test
 * Start with the bug you’d hate to ship. Imagine a customer changes their email address, sees “Saved”, then comes back tomorrow and finds their old address. What would your test need to do to catch that?
 *
 * ## Check the promise you made
 *
 * Use a test account that starts with a different address. Change it through the form, then open the profile again. If the app only changed what’s on screen, the last assertion will fail.
 *
 * ```js
 * import { describe, test } from '@dyno-test/dyno';
 *
 * describe('Profile', () => {
 *   test('keeps the new email after reopening settings', async ({ app, I }) => {
 *     await app.goto('/settings/profile');
 *     await I.find('Email').then.fill('alex@example.test');
 *     await I.click('Save');
 *     await I.find('Profile saved').visible();
 *
 *     await app.goto('/settings/profile');
 *     await I.find('Email').value('alex@example.test');
 *   });
 * });
 * ```
 *
 * This example assumes your [test setup](guide.md#set-up-real-app-data) signs in a fresh account. If the account already has that email, a broken Save button could go unnoticed. Pick data that makes the change obvious.
 *
 * For a bug about another person seeing the change, [open a second session](guide.md#test-two-people-together) and check their view. For an email delivery bug, check the message in a test mailbox. A banner saying “Sent” only tells you what the sender saw.
 *
 * ## Let the app tell you when it’s ready
 *
 * `app.goto()` waits for the document. Your app might still be loading the profile. Interactor waits for the field and retries an assertion until it matches or reaches its deadline. Await each action and check the state you actually need next.
 *
 * A sleep makes a fast run slower and still fails on a slow machine. If a test flakes, look for a missing signal, shared data or a request that outlived the previous test. [Run it repeatedly](guide.md#repeat-while-developing) while you work out which one.
 *
 * ## Choose where to test
 *
 * - For a discount calculation, give the function a few prices and check the totals.
 * - For an API used by another service, send a real request and check the response.
 * - For a checkout flow, use the browser. Fill out the form, place the order and check the receipt.
 *
 * It’s fine to set up an order through a factory when you’re testing a refund. If you’re testing checkout, creating that order through the factory would skip the part you care about. Keep your own code real. Fake an external service, the clock or randomness when you need control over it.
 *
 * ## What Dyno enforces
 *
 * Dyno requires named suites and unique test names within a suite. It rejects focused tests in CI by default. It reports application errors and fails required operations a browser can’t perform. A fresh document gives each test a clean page, but cookies, local storage and database records can carry over. [Reset the state your test depends on](guide.md#set-up-and-clean-up).
 *
 * Dyno can’t tell whether you chose the right assertion. Before you trust a new regression test, reproduce the bug with it. Read the failure, make the fix and run the test again. If the test passed before the fix, you’ve got more work to do.
 */

/**
 * @guide playwright Move from Playwright
 * Pick one Playwright test you trust. Run it once and write down what it proves, including any checks after navigation or reload. Keep that outcome the same while you move it.
 *
 * ## Set up your app
 *
 * Follow [Write your first test](guide.md#write-your-first-test) to install Dyno and point `webServer` at your app. Keep your existing app server and test data. Put the new test in `tests/browser` and keep your old runner from collecting that directory.
 *
 * ## Port one workflow
 *
 * Here’s a Playwright Test example for a form that shows a confirmation after saving.
 *
 * ```js
 * import { test, expect } from '@playwright/test';
 *
 * test('saves a contact', async ({ page }) => {
 *   await page.goto('/contacts/new');
 *   await page.getByLabel('Name').fill('Robert');
 *   await page.getByRole('button', { name: 'Save' }).click();
 *   await expect(page.getByText('Contact saved')).toBeVisible();
 * });
 * ```
 *
 * Here’s the same workflow in `tests/browser/contacts.test.js`.
 *
 * ```js
 * import { describe, test } from '@dyno-test/dyno';
 *
 * describe('Contacts', () => {
 *   test('saves a contact', async ({ app, I }) => {
 *     await app.goto('/contacts/new');
 *     await I.find('Name').then.fill('Robert');
 *     await I.click('Save');
 *     await I.find('Contact saved').visible();
 *   });
 * });
 * ```
 *
 * `I` finds the field by its label and the button by its text. If there are two Save buttons, [scope the interaction](guide.md#work-within-a-component) to the form you mean. When the accessible role or name is part of the requirement, keep an explicit check for it. Text alone doesn’t prove either one.
 *
 * ## What changes in Dyno
 *
 * | In Playwright | In Dyno |
 * | --- | --- |
 * | `page.evaluate` | Read `app.document` or `app.window` directly. Use `I.assert` when state can change. |
 * | `expect(locator).toBeVisible()` | `I.find(...).visible()` checks the viewport and whether the element is covered. Use `rendered()` for displayed content below the fold. |
 * | `page.keyboard.press('Tab')` | Use `I.nativePress('Tab')` for browser focus order. Use `I.press` for app key handlers. |
 * | A second browser context | Open a [participant](guide.md#test-two-people-together) and run a named workflow in that window. |
 * | Node fixtures and database clients | Keep them in [Node setup](guide.md#set-up-real-app-data). Pass plain data into the test. |
 * | Screenshot comparisons | `app.screenshot` captures a PNG. Keep the service or tool that compares it to a baseline. |
 *
 * A Playwright Test fixture usually gives you a fresh browser context per test. Dyno gives you fresh documents. If you relied on context isolation for sign-out, reset cookies and storage explicitly. Run the new test twice, then alongside another test that signs in as a different user.
 *
 * ## Check the cutover
 *
 * ```sh
 * npx dyno --file contacts.test.js --ui
 * npx dyno --file contacts.test.js --repeat 3
 * npx dyno
 * ```
 *
 * Compare browsers, assertions, screenshots and skipped cases. [Check the limits](guide.md#current-limits) before deleting a test that depends on cross-origin access or a browser feature. For a speed comparison, use the same app build, data, workers and capture settings. Include startup and cleanup.
 *
 * Once the replacement covers the original behavior, remove the old test. When the last one moves, update your test command and CI, then remove unused Playwright Test config and dependencies. Dyno includes `playwright-core` for managed browsers. You don’t need to import it.
 */

/**
 * @guide api-overview API reference
 * Most tests need two imports from `@dyno-test/dyno`, [describe](api/dyno/variables/describe/) and [test](api/dyno/variables/test/). Put your test inside a suite. Dyno passes a [TestContext](api/dyno/interfaces/testcontext/) to the test and its hooks.
 *
 * ## In the browser
 *
 * - [Application](api/dyno/interfaces/application/) is the `app` you use to navigate, make requests, take screenshots and inspect the page.
 * - [Interactor](api/dyno/classes/interactor/) is the `I` you use to find controls and check results. [defineInteractor](api/dyno/functions/defineinteractor/) lets you name actions your team repeats.
 * - [workflow](api/dyno/functions/workflow/) runs a named task in a [participant](api/dyno/interfaces/participant/) window. Use it for a second person or another tab.
 * - [NativeBrowser](api/dyno/interfaces/nativebrowser/) handles browser behavior such as real Tab navigation and CSS hover.
 *
 * ## In Node
 *
 * - [Config](api/config/interfaces/config/) describes your app and run options. [ProjectSetup](api/config/interfaces/projectsetup/) prepares data and resources before a run.
 * - [Fixture helpers](api/fixtures/readme/) connect browser tests to the factories in your app.
 * - [Coverage helpers](api/coverage/readme/) add counters to your app build so you can see which code ran.
 *
 * If you’re setting up a project, [write your first test](guide.md#write-your-first-test) first.
 */

/**
 * @api TestContext
 * The values you receive in a test or hook. Use `app` for navigation and browser access, `I` for interaction, and `step` to name work in reports.
 */

/**
 * Name meaningful work in the timing report. Await it. It returns the callback’s value and preserves its error. Use it in hooks too. Keep secrets out of step names.
 *
 * @api TestContext.step
 */

/**
 * Browser-visible JSON-safe values from project setup. Extend this interface in your app to type fixture IDs and paths. Never put production credentials in fixtures.
 *
 * @api Fixtures
 */

/**
 * @guide limits Current limits
 * Dyno tests web UI. Keep platform UI tests for native iOS and macOS apps, and real-device checks for behavior a desktop viewport can't prove.
 *
 * ## Browser support
 *
 * The runner needs ES2022 and modern APIs, including `AbortSignal.timeout`, `AbortSignal.any`, `Promise.withResolvers`, `crypto.getRandomValues`, and `EventSource`. Older browsers, including historical WebOS builds, need compatibility work. Phones, iOS, and TVs still need verification of companion popups and background execution. See [browser setup](browsers.md#known-limits).
 *
 * Ordinary Interactor actions use DOM methods and synthetic events. Use explicit native actions for browser defaults or trusted input. Dyno doesn’t reach into closed shadow roots, manage downloads, record test videos, compare visual baselines or serve the gateway over HTTPS.
 *
 * ## App origins and isolation
 *
 * The gateway uses HTTP. Secure cookies and secure-context features may need a different test origin. HTML routes, including fixtures, need the app's opener and agent-cluster isolation headers. Changing policy can disconnect the companion even on the same origin.
 *
 * Avoid changing `window.name` during a run. Dyno uses it to keep the companion connected. Tests and app code have separate contexts but share an origin. This isn't a security sandbox. An infinite loop can freeze the browser. Node can stop a managed browser, but can't recover a manual browser's event loop.
 *
 * ## Run limits
 *
 * The gateway rejects unknown Host headers and foreign WebSocket origins. Event and command requests have a 1 MB limit. Large observer views stream in bounded records. A slow reader may disconnect without losing accepted results or saved output.
 *
 * Up to 20 browser runs can be active. Dyno drops finished runs as new ones join. If all 20 are still active, finish or close one before joining again.
 */

export { Interactor, defineInteractor } from './interactor.js';
export { describe, test, beforeEach, afterEach } from './registry.js';
export { workflow } from './participants.js';
