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
 * Dyno runs your tests right alongside your app. You can fill out a form, hit Save and check the result without a trip back to Node for every step.
 *
 * ## How fast is it?
 *
 * We ran both tests in our contact demo 50 times each on one Chromium worker. All **100 took 5.83 seconds**, startup and cleanup included. That’s the median of five runs. [Try it yourself](guide.md#time-the-contact-demo).
 *
 * ## What’s taking so long?
 *
 * We named Dyno after the graph you get when you put a car on the rollers. Here, the line climbs as tests finish. Click the flat spot to find the slow one, then hit **Compare runs**.
 *
 * Run `npx dyno --ui`, pick a test and open **Timings**. You’ll see how long each hook, page load and screenshot took.
 *
 * [How to write a good test](guide.md#how-to-write-a-good-test) · [Move from Playwright](guide.md#move-from-playwright) · [API reference](api.md) · [Docs for agents](guide.md#work-with-a-coding-agent)
 */

/**
 * @guide philosophy How to write a good test
 * You change your email, hit Save and see “Profile saved”. You come back tomorrow and there’s your old email. A test that stopped at “Profile saved” would’ve passed.
 *
 * ## Reopen the profile
 *
 * [Sign in](guide.md#set-up-real-app-data) with a different email so you can tell whether the change stuck.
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
 * The last line catches the bug. Run the test before you fix it. If it passes, you’ve still got work to do.
 *
 * If someone else should see the change, [check their view](guide.md#test-two-people-together). If they should get an email, check the test inbox.
 *
 * ## Wait for what you need
 *
 * `app.goto()` waits for the document. Your app might still be loading the profile. Interactor waits for the field and retries the assertion until it matches or times out.
 *
 * Skip the sleep. If the test flakes, [repeat it](guide.md#repeat-while-developing) and check for shared data or requests left over from the last test.
 *
 * ## Choose where to test
 *
 * Test the discount math with a few prices. Test an API with a real request. For checkout, use the browser and check the receipt.
 *
 * I’d happily use a factory to create an order for a refund test. For checkout, that’d skip the whole point of the test. Keep your app code real. Fake an outside service, time or randomness when you need to.
 *
 * ## What Dyno enforces
 *
 * Dyno requires named suites and unique test names within each suite. It reports app errors, fails a test if the browser can’t do what it requires and rejects `.only` in CI by default.
 *
 * Each test gets a fresh page. Cookies, storage and database records can stick around. [Reset what your test uses](guide.md#set-up-and-clean-up).
 */

/**
 * @guide playwright Move from Playwright
 * Start with a Playwright test you trust. What would have to break for it to fail? Make sure the Dyno test catches the same bug.
 *
 * ## Set up your app
 *
 * [Install Dyno](guide.md#write-your-first-test) and use your existing server and test data. Keep Playwright out of Dyno’s `tests/browser` directory.
 *
 * ## Save a contact
 *
 * Here’s the Playwright test.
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
 * Here’s the Dyno version in `tests/browser/contacts.test.js`.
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
 * `I` finds Name by its label and Save by its text. Two Save buttons? [Scope the search](guide.md#work-within-a-component) to the form. If you’re testing the accessible role or name, check it explicitly.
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
 * Playwright Test usually gives each test a fresh browser context. Dyno gives it fresh documents. Reset cookies and storage yourself. Try running the test twice, then after a test that signs in as someone else.
 *
 * ## Run both tests
 *
 * ```sh
 * npx dyno --file contacts.test.js --ui
 * npx dyno --file contacts.test.js --repeat 3
 * npx dyno
 * ```
 *
 * Compare the assertions, browsers, screenshots and skips. [Check the limits](guide.md#current-limits) before removing the old test. For speed, use the same build, data, workers and screenshots. Count startup and cleanup too.
 *
 * Once the last test moves, update CI and remove the Playwright Test config and dependency. Dyno includes `playwright-core` for managed browsers.
 */

/**
 * @guide api-overview API reference
 * Import [describe](api/dyno/variables/describe/) and [test](api/dyno/variables/test/) from `@dyno-test/dyno`. Tests and hooks receive a [TestContext](api/dyno/interfaces/testcontext/).
 *
 * ## In the browser
 *
 * - [Application](api/dyno/interfaces/application/) is `app`. Open pages, make requests and take screenshots.
 * - [Interactor](api/dyno/classes/interactor/) is `I`. Find controls and check results. Use [defineInteractor](api/dyno/functions/defineinteractor/) to share actions.
 * - A [Participant](api/dyno/interfaces/participant/) runs a [workflow](api/dyno/functions/workflow/) in its own window.
 * - [NativeBrowser](api/dyno/interfaces/nativebrowser/) handles things like Tab order and CSS hover.
 *
 * ## In Node
 *
 * - [Config](api/config/interfaces/config/) tells Dyno how to start your app. [ProjectSetup](api/config/interfaces/projectsetup/) prepares the data.
 * - [Fixture helpers](api/fixtures/readme/) let tests call your app’s factories.
 * - [Coverage helpers](api/coverage/readme/) track which code ran.
 *
 * New here? [Write your first test](guide.md#write-your-first-test).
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
 * Dyno tests web apps. Check native UI and device-specific behavior on the device.
 *
 * ## Browser support
 *
 * You’ll need ES2022, `AbortSignal.timeout`, `AbortSignal.any`, `Promise.withResolvers`, `crypto.getRandomValues` and `EventSource`. On phones and TVs, [check popups and background tabs](browsers.md#known-limits).
 *
 * Interactor uses DOM events. Use [native actions](guide.md#native-browser-actions) for browser defaults. Dyno can’t reach closed shadow roots, manage downloads, record video or compare screenshots.
 *
 * ## App origins and isolation
 *
 * The gateway serves HTTP. Check your origin if secure cookies or secure browser APIs fail. Keep opener and agent-cluster headers consistent across pages and fixtures.
 *
 * Leave `window.name` alone. Dyno uses it to stay connected. The test and app share an origin. An infinite loop can freeze both. Node can stop a managed browser. You’ll have to close a manual one yourself.
 *
 * ## Run limits
 *
 * The gateway rejects unknown hosts and foreign WebSocket origins. Commands and events have a 1 MB limit. A slow reader can disconnect without losing saved results.
 *
 * Up to 20 runs can stay active. Close one before starting a 21st.
 */

export { Interactor, defineInteractor } from './interactor.js';
export { describe, test, beforeEach, afterEach } from './registry.js';
export { workflow } from './participants.js';
