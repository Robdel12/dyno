<!-- Generated from source JSDoc. Run npm --prefix site run generate -- --write-markdown. -->
# Using Dyno

Dyno runs your tests right next to your app. Clicks, typing and assertions stay in the browser, so you skip the round trip to Node on every step. Built-in timings show you which tests are slow and where the time went.

## How fast is it?

We ran both tests in the [contact demo](../examples/demo) 50 times each. **100 test executions took 5.83 seconds**, including starting the app, launching Chromium, writing reports and shutting everything down.

That’s the median of five runs on an M4 Max with one headless Chromium worker and Node 24. The demo is small. One test fills out a form, saves it over HTTP and checks the response on screen. The other opens a fresh page and checks the form is empty. [Try the same run](guide.md#time-the-contact-demo), then measure a workflow in your own app.

## Where did the time go?

Dyno gets its name from the dyno graph you get after putting a car on the rollers. Each test run draws a curve. It climbs as tests finish. A long, flat stretch tells you one test took a while.

In the example, importing 500 contacts takes 1.24 seconds. Choose **Compare runs** to see the same test take 180 milliseconds. The dotted line is the previous run. You can see exactly where the two runs pulled apart.

Run `npx dyno --ui` and open **Slowest tests** in the reporter. Pick a test and open **Timings**. Was it the setup hook, the page load or the screenshot? Dyno records those timings automatically. Give a workflow a name with `step()` to see how long it took from the click to the result.

```js
await step('Save contact', async () => {
  await I.find('Name').then.fill('Robert');
  await I.click('Save');
  await I.find('Contact saved').visible();
});
```

If the tests are quick but the command still takes forever, [check the session timings](guide.md#read-the-numbers). They include work outside the tests, like building the test bundle, waiting for your server and cleaning up.

## Test what people do in your app

That last assertion checks the confirmation. If you’re fixing a bug where a saved contact disappears after a refresh, reopen the list and look for Robert. The confirmation alone would’ve missed it.

[Interactor.js](https://github.com/wwilsman/interactor.js) reads the app’s DOM directly and waits for the result. Open DevTools to debug the test where it runs. The app keeps its full viewport while you inspect it.

[Write your first test](guide.md#write-your-first-test) or [move a test from Playwright](guide.md#move-from-playwright).

## Where to go next

- [How to write a good test](guide.md#how-to-write-a-good-test) explains what to assert and what Dyno checks for you.
- [Browser setup](browsers.md) covers managed browsers and opening the test URL yourself.
- [Work with a coding agent](guide.md#work-with-a-coding-agent) covers writing tests, reading failures and checking a fix.
- [API reference](api.md) lists the functions, options and types you can use.

## Write your first test

Pick one thing that already works in your app. We’ll save a contact and check the confirmation. You can follow along with any form that has a label, a button and a visible result.

### Install Dyno

You’ll need Node 24 or newer and a project that can load ES modules. If your package explicitly sets `"type": "commonjs"`, put the tests and config in a separate ES module package.

Install Dyno as a dev dependency. The next version uses GitHub. Tagged releases use the matching npm package.

```sh
npm install --save-dev github:Robdel12/dyno
```

Once you’ve installed Dyno, create the starter files and download Chromium.

```sh
npx dyno init
npx dyno install
```

`init` creates `dyno.config.js` and `tests/browser/home.test.js`. If either file exists, it stops before writing anything. Commit your lockfile so everyone gets the same version.

### Point it at your app

In `dyno.config.js`, use the command you normally run and the URL it prints. For example, if your dev server listens on port 5173, change the port below.

```js
export default {
  testDir: 'tests/browser',
  webServer: {
    command: 'npm run dev',
    url: 'http://127.0.0.1:3000',
    reuseExistingServer: !process.env.CI,
  },
};
```

Dyno starts the server for you. If you already have it running locally, `reuseExistingServer` lets Dyno use it and leave it running afterward.

### Test the result

The starter looks for “Welcome” on your home page. Change that text to something your app shows, or replace `tests/browser/home.test.js` with a workflow like this one. Update the route, field label and confirmation to match your app.

```js
import { describe, test } from '@dyno-test/dyno';

describe('Contacts', () => {
  test('saves a contact', async ({ app, I }) => {
    await app.goto('/contacts/new');
    await I.find('Name').then.fill('Robert');
    await I.click('Save');
    await I.find('Contact saved').visible();
  });
});
```

`app.goto` opens the page. `I` is your Interactor. It finds the field by its label and waits for the confirmation after you click Save. Await every action and assertion so the test can’t finish before the work does.

### Run it

```sh
npx dyno doctor
npx dyno --ui
```

`doctor` checks your config, bundle and browser setup. With `--ui` you can watch the test run. Change the expected confirmation to something you know is wrong, rerun and read the failure. Put it back and check that the test passes.

Use `npx dyno` for a headless run. Next, [choose what to assert](guide.md#how-to-write-a-good-test) or [learn how to find controls](guide.md#interact-with-the-app).

## How to write a good test

Start with the bug you’d hate to ship. Imagine a customer changes their email address, sees “Saved”, then comes back tomorrow and finds their old address. What would your test need to do to catch that?

### Check the promise you made

Use a test account that starts with a different address. Change it through the form, then open the profile again. If the app only changed what’s on screen, the last assertion will fail.

```js
import { describe, test } from '@dyno-test/dyno';

describe('Profile', () => {
  test('keeps the new email after reopening settings', async ({ app, I }) => {
    await app.goto('/settings/profile');
    await I.find('Email').then.fill('alex@example.test');
    await I.click('Save');
    await I.find('Profile saved').visible();

    await app.goto('/settings/profile');
    await I.find('Email').value('alex@example.test');
  });
});
```

This example assumes your [test setup](guide.md#set-up-real-app-data) signs in a fresh account. If the account already has that email, a broken Save button could go unnoticed. Pick data that makes the change obvious.

For a bug about another person seeing the change, [open a second session](guide.md#test-two-people-together) and check their view. For an email delivery bug, check the message in a test mailbox. A banner saying “Sent” only tells you what the sender saw.

### Let the app tell you when it’s ready

`app.goto()` waits for the document. Your app might still be loading the profile. Interactor waits for the field and retries an assertion until it matches or reaches its deadline. Await each action and check the state you actually need next.

A sleep makes a fast run slower and still fails on a slow machine. If a test flakes, look for a missing signal, shared data or a request that outlived the previous test. [Run it repeatedly](guide.md#repeat-while-developing) while you work out which one.

### Choose where to test

- For a discount calculation, give the function a few prices and check the totals.
- For an API used by another service, send a real request and check the response.
- For a checkout flow, use the browser. Fill out the form, place the order and check the receipt.

It’s fine to set up an order through a factory when you’re testing a refund. If you’re testing checkout, creating that order through the factory would skip the part you care about. Keep your own code real. Fake an external service, the clock or randomness when you need control over it.

### What Dyno enforces

Dyno requires named suites and unique test names within a suite. It rejects focused tests in CI by default. It reports application errors and fails required operations a browser can’t perform. A fresh document gives each test a clean page, but cookies, local storage and database records can carry over. [Reset the state your test depends on](guide.md#set-up-and-clean-up).

Dyno can’t tell whether you chose the right assertion. Before you trust a new regression test, reproduce the bug with it. Read the failure, make the fix and run the test again. If the test passed before the fix, you’ve got more work to do.

## Move from Playwright

Pick one Playwright test you trust. Run it once and write down what it proves, including any checks after navigation or reload. Keep that outcome the same while you move it.

### Set up your app

Follow [Write your first test](guide.md#write-your-first-test) to install Dyno and point `webServer` at your app. Keep your existing app server and test data. Put the new test in `tests/browser` and keep your old runner from collecting that directory.

### Port one workflow

Here’s a Playwright Test example for a form that shows a confirmation after saving.

```js
import { test, expect } from '@playwright/test';

test('saves a contact', async ({ page }) => {
  await page.goto('/contacts/new');
  await page.getByLabel('Name').fill('Robert');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Contact saved')).toBeVisible();
});
```

Here’s the same workflow in `tests/browser/contacts.test.js`.

```js
import { describe, test } from '@dyno-test/dyno';

describe('Contacts', () => {
  test('saves a contact', async ({ app, I }) => {
    await app.goto('/contacts/new');
    await I.find('Name').then.fill('Robert');
    await I.click('Save');
    await I.find('Contact saved').visible();
  });
});
```

`I` finds the field by its label and the button by its text. If there are two Save buttons, [scope the interaction](guide.md#work-within-a-component) to the form you mean. When the accessible role or name is part of the requirement, keep an explicit check for it. Text alone doesn’t prove either one.

### What changes in Dyno

| In Playwright | In Dyno |
| --- | --- |
| `page.evaluate` | Read `app.document` or `app.window` directly. Use `I.assert` when state can change. |
| `expect(locator).toBeVisible()` | `I.find(...).visible()` checks the viewport and whether the element is covered. Use `rendered()` for displayed content below the fold. |
| `page.keyboard.press('Tab')` | Use `I.nativePress('Tab')` for browser focus order. Use `I.press` for app key handlers. |
| A second browser context | Open a [participant](guide.md#test-two-people-together) and run a named workflow in that window. |
| Node fixtures and database clients | Keep them in [Node setup](guide.md#set-up-real-app-data). Pass plain data into the test. |
| Screenshot comparisons | `app.screenshot` captures a PNG. Keep the service or tool that compares it to a baseline. |

A Playwright Test fixture usually gives you a fresh browser context per test. Dyno gives you fresh documents. If you relied on context isolation for sign-out, reset cookies and storage explicitly. Run the new test twice, then alongside another test that signs in as a different user.

### Check the cutover

```sh
npx dyno --file contacts.test.js --ui
npx dyno --file contacts.test.js --repeat 3
npx dyno
```

Compare browsers, assertions, screenshots and skipped cases. [Check the limits](guide.md#current-limits) before deleting a test that depends on cross-origin access or a browser feature. For a speed comparison, use the same app build, data, workers and capture settings. Include startup and cleanup.

Once the replacement covers the original behavior, remove the old test. When the last one moves, update your test command and CI, then remove unused Playwright Test config and dependencies. Dyno includes `playwright-core` for managed browsers. You don’t need to import it.

## Work with a coding agent

Give the agent the user’s problem, a way to run the app and an observable result. “The new email disappears when I reopen Settings” gives it a much better test to write than “add coverage for Profile”.

### Give the agent a starting point

Ask it to read the project’s `dyno.config.js`, the closest browser test and the setup that creates its data. Use the docs for the version in your lockfile. Every published page has a Markdown link. The [docs index for agents](https://robdel12.github.io/dyno/next/llms.txt) lists the guides and API pages for this version.

Here’s a prompt you can adapt.

> Reproduce the profile bug using an account with a different email. Change the email through the form, save, reopen Settings and check the value. Run the test before fixing the bug and show me where it fails. Reuse our setup and interactors. Keep the real save request and database write. After the fix, run the test and the rest of the profile suite.

### Read a failure

```sh
npx dyno doctor
npx dyno --file profile.test.js --llm
```

`--llm` prints Markdown with the failure, source excerpt, stack, recent console output and a rerun command. It leaves out passing tests and progress messages. Check the process exit code, then follow the path to `run.json` for the full results. Run `npx dyno --json` separately if a tool needs one event per line.

Check which part failed. If the app never started, fix the command or URL first. If an assertion failed, check the actual page, the starting data and the last action before changing the expectation. [Open the reporter](guide.md#open-the-reporter) to inspect the app.

### Verify the fix

Run the smallest failing selection, then the whole suite. Keep the original assertion, browser coverage and cleanup. Report any skipped or unfinished tests and whether you could reproduce the bug. A longer timeout or a new screenshot baseline needs an explanation.

Keep secrets and real customer data out of console output, test names and screenshots. Read the report before sharing it.

## Interact with the app

Use `app` to open a page and `I` to work with what’s on it. `I` is [Interactor.js](https://github.com/wwilsman/interactor.js). It runs in the browser and follows your app as you navigate.

```js
await app.goto('/contacts/new');
await I.find('Name').then.fill('Robert');
await I.click('Save');
await I.find('$([role=status])').text('Contact saved');
```

`app.goto` waits for the document. The last assertion waits for the result you care about. You don't need a sleep between those steps.

### Find what someone would use

Start with the text on a button or the label on a field. Strings match the whole text, including placeholders. A regular expression can match part of it. When you need a specific element, put a CSS selector inside `$(...)`.

```js
await I.find('Email').then.fill('rob@example.com');
await I.find(/Contact saved/).rendered();
await I.find('$(input[name=email])').value('rob@example.com');
```

`rendered()` checks displayed content, including below the fold. `visible()` also requires it to be in the viewport. Assertions retry until they match, then continue immediately. `expectTimeout` sets the assertion deadline.

If saving takes you to the dashboard, wait for the URL to change with an assertion callback.

```js
await I.assert(
  () => app.window.location.pathname === '/dashboard',
  'Expected the dashboard URL'
);
```

### Work within a component

If two forms have an Email field, start with the form you mean. `scope()` finds it again after navigation, so you can reuse the scope in the same test.

```js
let contact = I.scope('$(form[aria-label="Contact"])');
await contact.find('Email').then.fill('rob@example.com');
```

A missing root fails. Create scopes before chaining. Use `I.scope(selector)` rather than `I.find(selector).then.scope()`.

`fill()` replaces an editable input or textarea value and sends input/change events. Use `upload()` for a file input.

```js
await contact.find('Attachment').then.upload({
  name: 'note.txt',
  bytes: 'Storm notes',
  type: 'text/plain',
});
```

Pass no files to clear the input. Use [custom interactors](guide.md#custom-interactors) when these actions form a workflow you'll share.

### Check the right thing

`contains(selector)` looks for a matching descendant. If you only know part of a message, use a regular expression or check the text inside a specific region.

```js
await I.scope('$([role=status])').assert(
  ({ $ }) => $.textContent.includes('Saved')
);
```

Ordinary actions use DOM methods and synthetic events. For browser defaults such as Tab order or CSS hover, use [native browser behavior](guide.md#native-browser-actions).

## Suites and selection

Group related workflows with `describe`. If every test starts on the login page, open it in `beforeEach`. Leave the steps that explain the behavior in the test.

```js
import { describe, test, beforeEach } from '@dyno-test/dyno';

describe('Authentication', () => {
  beforeEach(async ({ app }) => {
    await app.goto('/login');
  });

  test('opens registration', async ({ I }) => {
    await I.click('Create account');
    await I.find('Start testing UI changes').visible();
  });
});
```

Every test and hook belongs inside a `describe`. You can nest suites or have several at the top level. Suite definitions are synchronous. Put async work in hooks or tests.

### Set up and clean up

`beforeEach` runs from the outer suite inward. `afterEach` runs from the inner suite outward, including after failure for suites the test entered. Cleanup gets fresh APIs and its own budget, so one failed assertion doesn't use up the cleanup time.

Each test starts with fresh app and test documents. Cookies, browser storage, service workers and backend records persist. Reset those through your app's fixtures and hooks. Use Node teardown for resources that outlive a test. [Configuration](guide.md#configure-your-project) covers that setup.

### Run just what you're editing

```sh
dyno --suite Authentication
dyno --file login.test.js
dyno --test 'Authentication › opens registration'
dyno --id '<ID from test discovery/results>'
```

File, suite and ID flags can repeat. Different kinds narrow the selection together. If a short test name is ambiguous, Dyno tells you how to pick one.

Use `test.only` or `describe.only` for local focus. CI rejects them by default. `test.skip('later')` and `describe.skip` report skipped tests without running their hooks or bodies.

Names must be unique within a suite. Stable IDs use the file, suite path and test name, so adding or reordering other tests doesn't change them. The reporter uses those IDs for reruns.

## Test two people together

If a visitor sends a message, can the support agent see it without refreshing? Leave the inbox open in the first window. Use `session()` to open a visitor with separate cookies and storage. This example assumes your setup signs in the agent and connects both people to the same conversation.

Define the visitor’s actions with `workflow()` at the top of the file. The visitor runs the whole function in their browser. Only the workflow name, input and result travel between windows.

```js
import { describe, test, workflow } from '@dyno-test/dyno';

let ask = workflow('Ask for help', async ({ app, I }, question) => {
  await app.goto('/chat');
  await I.find('Message').then.fill(question);
  await I.click('Send');
});

describe('Inbox', () => {
  test('receives a visitor question', async ({ app, I, session }) => {
    await app.goto('/inbox');
    let visitor = await session('Visitor');
    await visitor.run(ask, 'When do you open?');
    await I.find('When do you open?').rendered();
  });
});
```

### What the windows share

Pass plain JSON to `run()` and return plain JSON or nothing. Await each workflow before starting another in the same window. A workflow loads its own copy of the test module, so it can't close over the test’s variables. Each participant gets the same project fixtures and backend. Hooks run once in the primary window. All participants share the test deadline.

### Open another tab

Use `await visitor.tab('Another tab')` for the same visitor or `await session('Second inbox', { share: true })` for the same agent. Tabs share cookies and local storage. Each has its own session storage and can resize independently. Grant clipboard permissions from the session’s first window. Use `await visitor.close()` to test someone leaving early.

### Debug a conversation

Call `app.pause()` from the primary test in `--ui` mode. A failure names the participant so you can tell which side to investigate.

Participants require a managed browser. A test can have up to eight additional windows open, each with a unique name. Manual runs that call `session()` fail with an explanation.

## Custom interactors

If five tests fill in the same login form, you’re going to have five tests to edit when it changes. Put the steps in one action and give it a name you’d use in conversation, like `signIn`.

```js
// tests/interactors/login.js
import { defineInteractor } from '@dyno-test/dyno';

export let LoginForm = defineInteractor({
  actions: {
    async enterCredentials({ email, password }) {
      await this.find('Email').then.fill(email);
      await this.find('Password').then.fill(password);
    },
    async signIn(user) {
      await this.enterCredentials(user);
      await this.click('"Log in" $(button)');
    },
  },
  assertions: {
    hasError: message => ({ root }) =>
      root().querySelector('[role=alert]')?.innerText === message,
  },
});
```

In a test that receives `I` and `step`, try signing in with the wrong password.

```js
import { LoginForm } from './interactors/login.js';

let login = LoginForm(I, '$(form)');
await step('Sign in', () => login.signIn({ email: 'alex@example.test', password: 'wrong' }));
await login.assert.hasError('Check your password');
```

Share the definition. Bind it to each test’s own `I`. Each binding gets the test's scope, assertion settings and cancellation signal. It follows the app after navigation without caching elements or changing other interactors.

### Compose smaller components

Suppose each post on a page has its own reply box. Bind your `Composer` to the `Post` you’re replying to. Your app supplies both interactors and `postSelector`.

```js
let reply = Composer(Post(I, postSelector(words)), '$([aria-label="Reply"])');
await reply.write('I remember this storm.');
```

Use async actions and await each operation. Interactor's generator actions and `.then` chains work too, and `scope()` keeps your custom methods.

Assertions receive `$` for the current subject and `root()` for the component root. Return a boolean, including `false` when content is missing. Interactor treats `undefined` as success for callbacks that throw on failure. Custom assertions support `.not` and failure-message objects.

Keep navigation, fixture requests, screenshots and named steps in the surrounding workflow. TypeScript infers custom method arguments. Use `InteractorContext` when annotating assertion callbacks.

## Configure your project

Start with your app's command and URL. Paths are relative to `dyno.config.js`.

```js
import { defineConfig } from '@dyno-test/dyno/config';

export default defineConfig({
  testDir: 'tests/browser',
  webServer: {
    command: 'npm run dev',
    url: 'http://127.0.0.1:3000',
  },
});
```

By default a test has 10 seconds, including startup and hooks. Interactor waits up to 2 seconds for each assertion. If a test runs out of time, [check the timings](guide.md#understand-where-time-goes) before changing `timeout` or `expectTimeout`. A longer wait won’t help if the account is signed out.

<details>
<summary>All options and defaults</summary>

| Option | Default | Purpose |
| --- | --- | --- |
| `testDir` | `tests/browser` | Test directory |
| `testMatch` | `**/*.test.{js,jsx,ts,tsx}` | File pattern |
| `timeout` | `10000` | Test deadline, including runtime startup and hooks |
| `cleanupTimeout` | `5000` | Total budget for cleanup after execution ends |
| `expectTimeout` | `min(2000, timeout / 2)`, rounded down | Interactor assertion timeout |
| `runTimeout` | `60000` | Headless browser opening and results deadline, after app readiness |
| `host`, `port` | `127.0.0.1`, `7357` | Gateway address. Port 0 chooses a free port |
| `browser.name`, `path`, `args` | `chromium`, Playwright build, `[]` | Managed target, optional executable, and launch arguments |
| `browser.deviceScaleFactor` | `1` | Playwright pixel ratio from 1 to 3 |
| `browser.isMobile`, `browser.hasTouch` | `false` | Emulate mobile viewport behavior and touch input |
| `browser.userAgent` | Browser default | Override the managed browser user agent |
| `viewport` | Browser size. Managed: 1280 × 800 | Required app viewport dimensions. A visible Chromium window scales a viewport larger than your screen down to fit. The app and its screenshots stay full size. |
| `reportDir` | `.dyno/reports` | Saved JSON, JUnit, and HTML per browser run |
| `reportImages` | `false` | Copy captured PNGs into [saved reports](guide.md#saved-reports) |
| `coverage` | Disabled | App coverage filters, build baseline, reporters, and thresholds. Activate with `--coverage` or `coverage.enabled` |
| `artifactsDir` | `.dyno/artifacts` | PNG output directory |
| `webServer.url` | Required | HTTP(S) origin without a path |
| `webServer.command` | None | App startup command |
| `webServer.cwd`, `env` | Config directory, inherited env | App process settings |
| `webServer.ready` | Any process output | Ready-message string or RegExp |
| `webServer.timeout` | `30000` | App startup deadline |
| `webServer.reuseExistingServer` | `false` | Reuse a responding server |
| `setup` | None | Node setup module |
| `seed`, `random` | None, `false` | Repeatable randomized priority or a generated seed |
| `workers` | `1` | Managed worker count, from 1 to 32. Concurrent runs need project worker setup |
| `forbidOnly` | Whether `CI` is set | Reject focused test/suite definitions |
| `autoRun` | `true` | Start tests as soon as a live session's browser is ready. Set `false` to have the first run of a `--ui`, `--watch`, or `--manual` session wait until you start it from the reporter. Saved changes in `--watch` still rerun |

</details>

### Set up real app data

If you need a database or a signed-in account, add `setup: './tests/setup.js'` to your config. Dyno loads that file in Node before the run. Here’s how you’d wire up your project’s own `startTestProject` helper in `tests/setup.js`.

```js
import { startTestProject } from './support/project.js';

export default async function setup({ session, signal, onCleanup }) {
  return startTestProject({ session, signal, onCleanup });
}
```

`startTestProject` is your helper. Return `webServer` overrides, app `env`, JSON-safe `fixtures` for tests, and a `teardown` function. Keep credentials out of browser fixtures. Register cleanup with `onCleanup` as you acquire each resource. These callbacks run even if setup throws. Setup messages go to stderr.

Say you’re testing a refund. Create a paid order with your app’s factory and pass its ID to the test in `fixtures`. Open that order in the browser and issue the refund through the app. If the next test needs a paid order too, give it a new one.

For data that changes per test, use `beforeExecution` or call [named app fixtures](guide.md#named-app-fixtures) from the browser. For concurrent runs, [give each worker its own resources](guide.md#concurrent-runs).

### Clean up after interrupted runs

Dyno runs cleanup when you quit normally, close the terminal or press Ctrl-C. If the machine loses power or you force the process to quit, your test database or containers might still be around tomorrow.

Give resources a name that includes `session.id`. On the next run, Dyno passes any unfinished sessions to your setup module’s optional `reclaim` function. Here both helpers belong to your app. Make `stopTestProject` safe to call even if setup only made it halfway through.

```js
import { startTestProject, stopTestProject } from './support/project.js';

export default async function setup({ session, signal, onCleanup }) {
  let name = 'myapp-tests-' + session.id;
  return startTestProject({ name, signal, onCleanup });
}

export async function reclaim({ session }) {
  await stopTestProject('myapp-tests-' + session.id);
}
```

Reclaim runs before setup, once per interrupted session. If it fails, Dyno reports why and tries again on the next run. Without a `reclaim` export, Dyno tells you a session ended early so you can clean up by hand.

### Finish work before reusing resources

If an import is still writing rows when the next test resets the database, you’ve got a race. Return a `drain` function from setup. Have it stop new work, release any requests you’ve held open and wait for jobs to finish.

Between tests Dyno retires the old document, then calls `drain({ runId, executionId, workerId, test, signal })`. It runs once per non-skipped execution, including the last one before results are saved. The final app can stay open for inspection, so drain must still stop it from starting new backend work. Its duration appears in session timings.

Keep draining within `cleanupTimeout` and honor its cancellation signal. A failure ends the session and saves accepted results. Remaining tests stay unassigned. Dyno waits for your callback before releasing resources, so ignoring cancellation can delay shutdown. Teardown must still work after a drain failure.

Use shared setup for session resources, worker setup for private resources, and `beforeExecution` to prepare each scenario before browser hooks. Preparation uses part of the test timeout. Browser work gets the remaining time. Timings show preparation and cleanup separately. For a multi-process app, use one project command to start the stack and handle shutdown.

## Connect your app server

Give Dyno the command you already use to start your app and its URL. Your server still handles routes, assets, API calls, and hot reload.

```js
export default {
  webServer: {
    command: 'npm run dev',
    url: 'http://127.0.0.1:3000',
    ready: 'Listening on',
    reuseExistingServer: !process.env.CI,
  },
};
```

Pick a line your server prints once it’s listening. Set `ready` to that text or a regular expression that matches it. Dyno then sends a HEAD request. Even a 401 or 404 tells Dyno the server is answering. There's no fixed startup sleep.

### Start and stop

Dyno reuses a responding server only with `reuseExistingServer: true` and leaves it running afterward. Otherwise, it starts `command` in `cwd` with `env`. Use a shell string or an argv array such as `['node', 'server.js']`.

When a run ends or fails, Dyno stops the processes it started, including descendants. Dyno gives them time to exit before forcing them to stop. Reused servers and manually opened browsers remain yours.

### How the app reaches the browser

The browser loads Dyno's gateway, which forwards app requests and WebSockets to `webServer.url`. The app fills the main window. Tests load in a companion window and read the app's DOM directly. A small injected script reports readiness and errors and hosts the reporter iframe. Your app needs no test imports.

Redirects to the app are rewritten to the gateway origin. Dyno translates same-origin Origin/Referer headers and matching cookie domains, preserving cookie security attributes. External redirects stay external.

The app receives `DYNO_URL`, the gateway origin. Use it as your public URL for OAuth or WebAuthn. The browser sees that origin and your app server receives its own Host header. Root-relative URLs work best.

### If the app blocks the runner

Dyno preserves CSP and isolation headers and uses an existing script nonce when available. Give your app an explicit test configuration if it blocks injection, the reporter iframe, or same-origin window access. Changing isolation policy or navigating cross-origin can disconnect the companion and is unsupported.

The gateway accepts UTF-8 HTML, including gzip, deflate, and Brotli, up to 10 MB decoded. See [current limits](guide.md#current-limits) for origin and browser requirements.

## Named app fixtures

Suppose you’re testing a contact search. Your test needs someone to find. Give the test a way to create that person through the same factory your app uses, then search through the UI.

```js
await app.fixture('seed.user', { email: 'alice@example.test' });
await app.goto('/contacts');
await I.find('Search').then.fill('alice');
await I.find('alice@example.test').visible();
```

If you’re testing signup, create the account through the signup form instead. A fixture would skip the behavior you’re trying to test.

### Connect your app’s factories

`seed.user` is a name you choose. Register it in the **test server only**. The example assumes your server already has a database, factories and a way to pause requests and stop jobs. Pass the worker ID and a private token from Node setup to that server. Return only the fields the test needs.

```js
import { defineFixtureOperations, createFixtureController, createFixtureHttpHandler } from '@dyno-test/dyno/fixtures';

let controller = createFixtureController({
  workerId,
  context: { db, factories },
  operations: defineFixtureOperations({
    'seed.user': async ({ factories }, input, { signal }) => {
      let user = await factories.createUser(input, { signal });
      return { id: user.id };
    },
  }),
  pause: () => appRequests.pause(),
  reset: ({ db }, { signal }) => resetDatabase(db, { signal }),
  drain: (_context, { signal }) => stopAndJoinAppJobs({ signal }),
});
let handleFixtures = createFixtureHttpHandler(controller, { token: privateControlToken });
```

Call `handleFixtures(request, response)` before your normal Node app handler. It returns whether it handled the request. Keep it reachable while app requests are paused. If your framework already parses requests, call `controller.dispatch()` directly.

### Reset between tests

Return these callbacks from your worker setup. Use the URL and token for that worker’s test server.

```js
import { connectFixtureControl } from '@dyno-test/dyno/fixtures';

export function workerFixtures({ appOrigin, workerId, privateControlToken }) {
  let control = connectFixtureControl({ url: appOrigin, workerId, token: privateControlToken });
  return { beforeExecution: control.begin, drain: control.drain };
}
```

To reset app data safely, `pause()` must immediately return a hold with `idle({ signal })` and `resume()`. Creating the controller takes that hold, blocking new app work.

Before each test, `begin` waits for existing requests, resets the app and lets requests through again. Afterward, `drain` pauses new work and calls your cleanup function so you can stop jobs and close streams. If either step fails or gets cancelled, requests stay paused. Close the controller in your app’s teardown before shutting down the database.

### What crosses the network

Operations take and return JSON. If you leave out the input, the operation receives `null`. Reset can return fixture values or `undefined`. Drain returns nothing to the browser.

The default routes are POST `/__dyno_fixtures__/begin`, `/call` and `/drain`. To change them, set the same base `path` on the handler and control client. The private control token stays in Node. Browser calls get a same-origin path and a token for their execution only. Calls never retry or follow redirects. Keep tokens and returned records out of logs.

Input is limited to 64 KiB, result envelopes to 1 MiB, and JSON depth to 64. Use plain JSON. Leave out undefined properties, functions, dates, custom serializers, sparse arrays and cycles. Callback errors use fixed public messages. The original cause stays in Node.

Cancelling a request can't undo committed writes or queued work. Honor the operation's signal. The controller waits for the operation to finish. Your app still owns jobs, service workers, database reset, shutdown, and ordinary requests that arrive late. Closing the controller uses a separate cleanup signal. Requests stay paused permanently.

## Run and inspect

Use `npx dyno` to run everything once. When you’re working through a failure, leave the browser open and rerun the test as you edit. These examples use `dyno` the way you’d write it in an npm script. From your terminal, prefix it with `npx`.

```sh
dyno                    # run and exit
dyno --ui               # inspect the app and results
dyno --ui --watch        # rerun when tests or helpers change
```

Dyno starts the app and stops the processes it owns when you finish. `--ui` keeps the session open for reruns. Press Ctrl-C to stop it.

### Open the reporter

`dyno --ui` and `dyno --watch` open the reporter in your default browser when the first run starts. To pick what runs first, set `autoRun: false` or pass `--no-auto-run`. Once the tests load, pick a test, suite or file in the reporter or run them all.

The reporter follows reruns, so keep that tab open to watch results, run a test, suite or file, and stop the run. Pass `--no-open` to skip it. The CLI and Dyno's control room window both show its URL.

You can also press **Ctrl+Shift+D** in the app. Dyno finishes the current test, then opens the reporter over it. The app keeps its full viewport underneath.

Start with the file/suite overview, then open a test's **Output**, **Timings** or **Application** view. You can rerun a test, suite, file or failed selection. Search and filters stay in the URL.

Turn on **Pause on failure** in Run options to inspect a failing app. Continue hides the reporter before the next test. Stop cancels the run and starts cleanup. Pausing leaves app timers and requests running.

A completed interactive run keeps each worker's last app available. Rerun an earlier test to inspect it again.

### Repeat while developing

Does checkout fail only when you run the whole suite? Repeat it on its own first. Then repeat the suite in different orders to see whether another test leaves something behind.

```sh
dyno --test 'checkout' --repeat 100
dyno --suite Checkout --repeat 100 --random
dyno --suite Checkout --repeat 100 --seed checkout-race
dyno --repeat 100 --replay .dyno/reports/<run-id>/schedule.json
```

`--repeat 100` runs your selection 100 times in a managed headless browser. Leave off `--ui`, `--manual` and `--watch`. Setup runs once. Each round gets its own `runTimeout`, fresh test documents, hooks and fixture preparation. Storage, servers and databases can carry state between rounds. [Reset what your app needs](guide.md#finish-work-before-reusing-resources).

A failed assertion counts against the batch and the next round still runs. Dyno stops if a round exceeds `runTimeout` or if setup, cleanup, the browser or report saving fails. Ctrl-C saves the results Dyno already has. [Saved reports](guide.md#saved-reports) explains which rounds keep screenshots.

#### Reproduce a failure

Start with the rerun commands in the summary. You can replay the first failing round or run the whole selection up to that round. Try the second command if the failure disappears when you run the test alone.

- `--random` prints a seed. Pass it to `--seed` to repeat the sequence of test priorities. The first round uses your seed and later rounds derive theirs from it.
- `--replay` uses the same recorded worker queues every round. Without a seed or a schedule, Dyno uses declaration order for priority.

Keep your app build and starting data the same. Dyno keeps the test bundle fixed, but a replay can’t reproduce the exact moment a response came back or a background job finished.

### Bring your own browser

```sh
dyno --manual --host 0.0.0.0
```

Open the printed URL and click **Start tests** if the popup was blocked. Keep both the app and companion windows open. Closing or reloading the companion interrupts the run. Start a new one afterward.

See [browser setup](browsers.md) for manual-mode limits. Use [editing and debugging](guide.md#editing-and-debugging) for watch mode and in-test pauses, or `dyno --help` for selection and other options.

### Use the output in CI

`dyno --json` writes one JSON event per stdout line. Config, setup, teardown and app logs go to stderr. Check the exit code. `0` passes and `1` fails. `129` means SIGHUP (a closed terminal), `130` means SIGINT, and `143` means SIGTERM. Cleanup failure exits `1`, including after interruption.

The default output groups results by file and suite, then lists each failure with its code, project stack frames, console output and a command that reruns just that test. Colors turn off when stdout isn't a terminal or `NO_COLOR` is set.

### Hand the output to a coding agent

Use `dyno --llm` for a compact Markdown summary with failure locations, output and rerun commands. For the full result, follow the path to `run.json`. Choose either `--llm` or `--json`. See [Work with a coding agent](guide.md#work-with-a-coding-agent) for an example.

[Saved reports](guide.md#saved-reports) give you portable HTML, JSON, and JUnit after the session stops. Add `--report-images` to include captured PNGs.

## Editing and debugging

When a test fails locally, open the app and rerun that test as you edit. Add `--watch` to keep the app and browser running.

```sh
dyno --ui --watch
```

Edits to tests or imported helpers queue a rebuild. If a run is active, Dyno waits for it before running the latest code. A build error leaves the previous results available. Fix the file to run again.

Your app keeps its own hot reload. Restart Dyno after changing config or Node setup.

### Stop where the problem is

```js
await app.pause('Inspect this contact');
```

Use this in a test or setup hook with `--ui` or `--manual`. It opens the reporter immediately and suspends the test deadline. Continue hides the reporter and resumes the remaining budget.

The app's timers and requests keep running. Pause in the primary test or its setup. Participant workflows, cleanup and headless runs reject the call. For failures anywhere in a suite, use **Pause on failure** in the reporter.

### Check the setup first

Run `dyno doctor` to check config, bundling, browser prerequisites and the app URL without launching anything. Add `--ui` or `--manual` to check that mode. The actual run still needs to start the server successfully.

### Type-check your tests

Dyno transpiles TypeScript without checking it. Run your project's `tsc --noEmit`, using `moduleResolution: "Bundler"` for browser tests. Interactor's declarations don't currently support strict NodeNext checking. JavaScript editors use the same included types.

Extend `Fixtures` in your project to give your editor the types for data returned by Node setup.

```ts
import '@dyno-test/dyno';

declare module '@dyno-test/dyno' {
  interface Fixtures { contactId: string }
}
```

Config types work independently of the browser declarations.

## Saved reports

When a test fails on someone else’s machine, ask for the whole report folder. You can open `index.html` in your browser with Dyno stopped. Find the failed test to see the line that failed, what the app logged and how long each step took.

Reports live in `.dyno/reports/<run-id>/`. Change that with `reportDir` or `--report-dir path`. Copy the whole folder to share a report. Old reports stay until you remove them.

### Include screenshots

Saved reports leave out PNGs by default. Set `reportImages: true` in `dyno.config.js` or pass `--report-images` to copy captures into the report's `images/` folder. Use `--no-report-images` to turn off copying for a run, even when the config enables it.

This setting only controls the saved report copy. `app.screenshot()` still saves a PNG to `artifactsDir` (default `.dyno/artifacts`), and the live reporter and visual integrations can use it during the run. Ordinary runs leave reported source captures in `artifactsDir` after shutdown. Repeated runs remove source captures after each round is saved. For a CI upload that follows `reportImages`, upload `reportDir`.

### Use reports in CI

Each standalone run folder includes `run.json`, `junit.xml`, `schedule.json`, and `session.json`. JSON output emits a `report-saved` event. `run.json` uses `schemaVersion: 1`, stable test descriptors, outcomes, and summary counts. A screenshot copied into the report has status `captured` and relative `path` and `url` fields. When copying is disabled, the attachment has status `omitted`, a reason, and capture metadata.

Runs are `completed` or `interrupted`. Tests without accepted results are `not-run`. Failures retain their phase and source context. JUnit adds an error case for interruption, so an unfinished run can't look green.

Dyno saves results before reporting completion, including accepted outcomes on signals, browser loss, and app failure. A force kill or machine failure can't flush results. Storage errors fail the CLI, and partially written run folders aren't published as reports. With copying enabled, a source image removed before saving appears as **Screenshot unavailable**.

Reports contain test output and source excerpts. Dyno doesn't save config, fixtures, connection keys, or launch tokens in them.

### Repeated-run reports

`--repeat` writes `.dyno/reports/repeat-<session-id>/`. Open its `index.html` for aggregate counts and the first failure. `batch.json` records the root seed, test-bundle fingerprint, browser identity, original selection, and observed outcomes. Skipped and unfinished tests stay separate from passes. The batch's `junit.xml` gives each test execution its round number, so a later pass cannot replace an earlier failure.

`rounds.jsonl` records completed and interrupted rounds, per-test outcomes, and paths to their worker schedules under `schedules/`. Full portable reports are retained under `runs/` for failed or interrupted rounds and the final round. Those reports include PNGs when `reportImages` is enabled. Successful intermediate rounds keep compact evidence. Session timing lives once in the batch folder.

Round evidence and retained reports share a 256 MiB budget. Reaching it stops repetition, marks unavailable evidence explicitly, and preserves accepted counts in `batch.json`. The aggregate summary, final compact outcome record, and session timing are saved outside that budget so a limit cannot hide a failure or stop reason. Batch metadata updates after each saved round. HTML and JUnit are finalized on shutdown. Storage failures also fail the command. Copy the whole batch folder to keep its relative report and image links. Printed commands refer to the original local paths.

## Understand where time goes

If a run took 30 seconds and your slowest test only took two, where did the rest go? Open **Slowest tests** in the reporter, pick a test and look at **Timings**. You’ll see how long it spent starting up, running hooks, navigating and taking screenshots.

Use `step()` to group work you’d recognize from the app. Now you can see how long it took to save a contact, including the wait for confirmation.

```js
import { describe, test } from '@dyno-test/dyno';

describe('Contacts', () => {
  test('saves a contact', async ({ app, I, step }) => {
    await app.goto('/contacts/new');
    await step('Save contact', async () => {
      await I.find('Name').then.fill('Robert');
      await I.click('Save');
      await I.find('$([role=status])').text('Contact saved');
    });
  });
});
```

Use steps in hooks too. Await them before finishing. They return the callback's value and preserve its error. Custom Interactor actions stay inside the enclosing test or hook unless you add a named step.

### Read the numbers

Durations include waiting, not just CPU work. Nested steps include their children and parallel operations overlap, so don't add all rows together. Debug pauses are included and marked. Requests end when headers arrive. Body reading belongs to the surrounding step.

Check `session.json` when browser tests are fast but the command is slow. It separates config, bundling, project setup, server readiness, browser startup/results, and cleanup. Cleanup includes report saving and stopping the app and browser.

```sh
jq '.performance.slowestTests' .dyno/reports/<run-id>/run.json
jq '.timings.entries | sort_by(-.duration)' .dyno/reports/<run-id>/session.json
```

### Use timings in tools and agents

JSON test events and saved results include `timings: { duration, entries, truncated }`. `performance.slowestTests` ranks up to five tests and their slowest work. Use these to compare runs or identify the next workflow to investigate.

<details>
<summary>Timing fields and clocks</summary>

Each entry has `id`, `kind`, `name`, `start`, `duration`, and `status` (`passed`, `failed`, or `cancelled`). Operations and steps include `phase`. Test numbers are milliseconds from that runtime's monotonic clock. Hook rows retain function names and execution order.

Single-worker summaries include `outsideTestsDuration` when run duration is available. It covers time outside accepted test runtimes, including frame startup, reporting, and between-test inspection. With multiple workers, `coordination` shows elapsed time separately from the sum of browser work. Its clock starts at the first registered catalog and ends after terminal draining, before report persistence.

Worker timings show assigned execution, handoff after result acceptance, queue time for assigned requests, and remaining unassigned time. Handoff includes document retirement, project cleanup, and final completion waiting. `projectCleanupDuration` is already part of handoff. Don't add it again. Unassigned time includes waiting after the last assignment.

Session timing uses its own clock and includes startup, report writing, and shutdown. It stays `running` until resources close, then is finalized atomically with a `session-timing` event. Watch and manual runs share one session across browser runs. The final report write itself is outside measured wall time. `browserCleanup.graceful` and the `browser-stopped` event show whether process cleanup was forced.

</details>

Each test keeps up to 500 entries. `truncated` tells you how many were left out. If the test couldn’t report timings, the field is absent. Request labels leave out queries, bodies and headers. Keep secrets out of step and screenshot names because they show up in reports.

### Time the contact demo

From a Dyno checkout with dependencies and Chromium installed, run the [contact demo](../examples/demo) 50 times in one session.

```sh
time node bin/dyno.js --config examples/demo/dyno.config.js --repeat 50
```

Start with the demo server stopped. Dyno starts it once and reuses the browser across rounds. Each round runs two tests with fresh documents. Check that all 100 executions passed. Use the elapsed time from `time` for the whole command, including CLI startup.

We ran the command five times on macOS with an Apple M4 Max, Node 24.22.1 and one headless Chromium worker. The elapsed times were 6.16, 5.71, 5.83, 5.80 and 5.87 seconds. The median was 5.83 seconds.

For your app, run the same selection before and after a change. Keep the browser, workers, test data and screenshots the same. Compare the full command time as well as the individual steps.

### Compare two runs

In this example, one test imports 500 contacts. The import takes 1.24 seconds in the first run and 180 milliseconds in the second. That one change brings the suite from 2.39 seconds down to 1.33. In the interactive chart, select the long, flat stretch to see the slow test. Then choose **Compare runs**.

## Code coverage

Did any of your checkout tests hit the expired card branch? Run `npx dyno --coverage` with an instrumented build to find out. If the branch ran, read the test too. It might never check whether the customer saw a useful error.

Dyno prints a summary and saves coverage beside the run report. You can collect it in both managed and manual browsers.

### Instrument your app

Your app's build adds Istanbul counters to the code it serves. Existing Istanbul build plugins work with Dyno's collector. Enable them when `process.env.DYNO_COVERAGE === '1'`. Dyno sets that variable on app servers it starts for coverage runs. A reused server must already serve an instrumented build.

You can also use Dyno's Node helper to instrument compiled JavaScript. Call it after your compiler and before bundling, with the compiler's source map. Keep instrumentation off in normal development and production builds.

```js
import { instrumentCoverage } from '@dyno-test/dyno/coverage';

let result = instrumentCoverage({
  code: compiled.code,
  filename: absoluteModulePath,
  inputSourceMap: compiled.map,
});
// Serve result.code, preserve result.map, and save result.coverage in your baseline.
```

Compile TypeScript, JSX, and framework templates to JavaScript first. The helper uses `globalThis` directly, so your app's CSP doesn't need `unsafe-eval`.

### Include files you never visit

Instrument every included source module during the app build, including lazy routes that tests may never load. Save each helper result's `coverage` under its `path` in a JSON object before the server reports ready. These zero-hit entries form an Istanbul baseline. The baseline must come from the same build as the served code. Include `sourcesContent` in compiler maps so source changes can be checked even when their counter locations stay the same.

```js
export default {
  webServer: { command: 'npm run dev', url: 'http://127.0.0.1:3000' },
  coverage: {
    baseline: '.dyno/coverage-baseline.json',
    include: ['src/**'],
    exclude: ['src/**/*.test.*'],
    reporters: ['text', 'html', 'lcov', 'json'],
    thresholds: { lines: 80, branches: 70 },
  },
};
```

Paths are relative to the config directory. Include and exclude rules match original source paths after mapping. Without a baseline, the report says **loaded files** and leaves unvisited modules out of the percentage. Thresholds apply to that reported set.

Coverage is off by default. Set `enabled: true` to collect on every run, or use `--coverage` when you need it. `--no-coverage` turns it off for one run.

The helper keeps Istanbul's hash of the counters and source-map data. Without `sourcesContent`, same-length edits can keep that hash. Include source content and rebuild the baseline with the app.

`examples/coverage` includes a small app build that compiles TypeScript, instruments each module, writes a baseline, and serves the result. From the repository, run `node bin/dyno.js --config examples/coverage/dyno.config.js --coverage`.

### Saved coverage

Coverage artifacts live under the saved run's `coverage/` folder. Choose `text`, `html`, `lcov`, `json`, or `json-summary` reporters. HTML shows original source when source maps contain `sourcesContent`. JSON preserves Istanbul data for other tools. Configured thresholds fail the command when a metric falls short.

Dyno collects from the app's main window across navigation and cleanup. Workers, service workers, embedded frames, and server-side rendering need separate collectors. Crashes and forced shutdown can lose final counters. The saved report marks incomplete collection. Collection failures fail the command while preserving completed test results.

## Concurrent runs

Start with one worker. Before you add a second, ask what happens if one test deletes the contact another test is editing. Give each worker its own data first, then try `npx dyno --workers 4` and [compare run times](guide.md#understand-where-time-goes).

Dyno uses one managed browser with private worker contexts, gateways, and app resources. Tests keep their hooks and fresh documents. The reporter combines results in catalog order. Manual runs use one worker. Explicitly combining `--manual --workers 4` fails.

### Give each worker its own resources

Return `createWorker` from Node setup so each worker can start its own copy of the app.

```js
import { prepareBuild, startTestProject } from './support/project.js';

export default async function setup({ session, signal, onCleanup }) {
  let build = await prepareBuild({ session, signal, onCleanup });
  return {
    createWorker: ({ worker, signal, onCleanup }) =>
      startTestProject({ session, worker, build, signal, onCleanup }),
  };
}
```

These helpers belong to your project. `worker` has a string `id` and numeric `index`. Each call returns `{ webServer, env, fixtures, beforeExecution, drain, teardown }`, overriding setup defaults. Share immutable build output. Keep databases, queues, files, and mutable app state private. A deliberately stateless app can share a server.

If setup starts the server, return its URL with `command: undefined` and `reuseExistingServer: true`. Register each resource's cleanup with `onCleanup` before starting the next step. Callbacks run once in reverse order, even if setup fails. Register them before the factory returns. A returned `teardown` joins the same stack. Don't register it twice. Worker teardown runs before shared teardown.

The frozen `session.id` stays the same across workers and watch reruns. Include it with the worker ID in private resource names so simultaneous Dyno sessions stay separate. This setup works with one worker too.

### Protect shared resources

If two tests write to the OS clipboard, declare that shared resource so they run one at a time.

```js
test('copies a token', async ({ I }) => {
  await I.click('Copy token');
}, { resources: ['clipboard'] });
```

Dyno reserves these resources together until it retires the document and finishes project cleanup. Other tests can continue if their resources are free. Global Pause stops new assignments at test boundaries. `app.pause()` holds only its worker. Stop or worker loss saves accepted results and images, drains, and closes the run. Dyno doesn't automatically retry tests or workers.

### Randomize order

```sh
dyno --random
dyno --seed issue-184
```

The seed appears in CLI output, Run info, and saved reports. It preserves priority for the same test IDs, including when filtering. It doesn't control app randomness or asynchronous timing.

### Replay worker queues

```sh
dyno --replay .dyno/reports/<run-id>/schedule.json
```

`schedule.json` records assignments and completion order. Replay restores worker queues and count, not network or timer interleaving. The bundle fingerprint and catalog must match. An explicit `--workers` must match too. Selection flags, seeds, and `--watch` can't combine with replay.

A completed schedule replays its full selection. An interrupted one replays attempted tests, including the unfinished assignment, and reports omitted unassigned tests. Those tests never count as passed. App code outside the test bundle, backend data, and application randomness remain yours to control. The last app stays available until shutdown, which is recorded in `session.json`.

## Screenshots

A screenshot of a loading spinner can be perfectly valid and completely useless. Check that the dashboard is ready before you capture it. If the chart loads separately, wait for its data too.

```js
await I.find('Dashboard').visible();
let image = await app.screenshot('dashboard', { fullPage: true });
```

Managed browsers capture the original app page with the reporter hidden. The default is a viewport image. `fullPage: true` captures the whole page without changing its configured viewport. Chromium briefly pauses app JavaScript during full-page and element captures so its temporary resize cannot reach app handlers. Queued callbacks resume afterward. CSS animation and backend work continue. The result includes `path`, `url`, dimensions, and pixel ratio. Images appear in the live reporter. Enable `reportImages` to include them in [saved reports](guide.md#saved-reports).

### Choose what to capture

```js
await app.screenshot('dashboard', {
  mask: [...app.document.querySelectorAll('[data-private]')],
  maskColor: '#ff00ff',
  animations: 'disabled',
  caret: 'hide',
});

await app.screenshot('card', {
  element: await I.find('$(.card)'),
});
```

Masks cover current app elements in the PNG. `maskColor` takes an opaque `#RRGGBB` color. Element capture uses the element's document bounds, including content below the fold, without scrolling or resizing. Fractional edges round outward. Element capture can't combine with `fullPage` or masks.

Animations and carets stay unchanged by default. With suppression enabled, finite animations finish, infinite animations pause, and temporary styles are removed afterward. Dyno waits for fonts and checks the document and dimensions, but other app work can continue. Use Interactor to choose the state first.

Always await captures and viewport changes. They run in order. Navigation, Stop, resize, or lost ownership invalidates pending captures. Leaving operations unfinished fails the test or hook.

### Manual browsers

URL-only runs can't take screenshots. Required captures fail. Use `{ optional: true }` only when the functional test is useful without an image. Dyno returns and reports a skipped image. Provider and storage errors still fail.

Ordinary runs keep reported source PNGs after cleanup. Interrupted runs discard unreported images, and `--repeat` removes source PNGs after each saved round. Capture metadata includes the browser/provider/version, viewport, and pixel ratio. Dyno saves attachments. Your visual-comparison service owns baselines and diffs.

## Viewport sizing

Does the menu still open on a narrow screen? Managed runs start at 1280 × 800 CSS pixels. Set `viewport` in config for the whole suite, or resize the app for one test.

```js
await app.setViewport({ width: 390, height: 844 });
await app.goto('/');
await I.click('Menu');
await I.find('Account settings').visible();
```

The next test restores its default size. These dimensions change desktop layout. They don't emulate touch input, a phone's OS, or its physical screen.

Manual runs use the actual window. A browser can't reliably resize its own tab, so a matching `app.setViewport` request succeeds and a different size fails. Fixed config dimensions must match too. Resize the window yourself or use a managed browser.

## Native browser actions

Who handles the key you’re pressing? If it’s your app’s search shortcut, use `I.press`. If you’re checking where Tab moves focus, the browser has to do that work. Use `I.nativePress` in a managed browser.

Keep ordinary clicks, typing, scrolling and assertions in Interactor. For a scrollable component, call `scrollBy` or `scrollTo` in a custom action. Use `nativeHover` for a menu that opens with CSS `:hover`.

```js
await I.find('Name').then.focus();
await I.nativePress('Tab');
await I.find('Notes').focused();
await I.find('Account menu').then.nativeHover();
await I.find('Sign out').visible();
await I.nativeMove({ x: 0, y: 0 });
```

These work with scopes and custom interactors. `nativePress` uses the focused element. It doesn't focus a selector for you. Hover scrolls to a visible point that receives pointer input. Stale or covered targets fail. After an action navigates, assert on the destination with Interactor.

Use `app.native.drag(from, to)` when a control captures the pointer with `setPointerCapture()`. Both points must be inside the app viewport. Measure a visible target in CSS pixels before dragging it.

```js
let handle = await I.find('$(button[aria-label="Resize sidebar"])');
let { left, top, width, height } = handle.getBoundingClientRect();
let from = { x: left + width / 2, y: top + height / 2 };
await app.native.drag(from, { x: from.x + 120, y: from.y });
```

Use `setColorScheme('dark' | 'light' | 'no-preference')` for system appearance. `blockExternalRequests()` blocks app-page HTTP requests outside the gateway origin and records up to 1,000 recent URLs. `blockedRequests()` returns them. It doesn't block WebSockets, service-worker traffic, or companion requests. Both settings reset between tests.

### Handle a dialog

```js
await app.native.withDialog({
  action: 'accept',
  message: 'Delete this note?',
}, async () => {
  await I.click('Delete');
});
```

The optional message must match exactly. You can also dismiss a dialog or supply prompt `text`. Await the scope, including when the callback navigates. It returns the callback's result.

### Choose supported features

`app.native.capabilities` tells you what this browser supports. Required calls fail when unavailable. Manual runs have no native capabilities. Managed support varies by engine. See the [browser support table](browsers.md#native-capabilities).

Use `grantPermissions([...])`, `enableVirtualAuthenticator()`, `disableVirtualAuthenticator()`, `setOffline(boolean)`, or `setReducedMotion('reduce' | 'no-preference')` before or after navigation. State resets before the next test, including after failure. Failed cleanup ends the managed session, and each operation appears in timings.

Virtual authenticators and app offline require Chromium. Your app still performs real passkey registration and validation. Offline keeps companion HTTP connected, but Chromium can change its `navigator.onLine` too. This isn't fully isolated offline state.

### Read browser console messages

`app.native.consoleMessages()` returns up to 100 recent entries with increasing `id`, `type`, and `text` (up to 4,000 characters). Save the highest ID before a workflow to find newer messages. Browser-generated warnings are included. These entries aren't automatically copied to reports.

## Current limits

Dyno tests web UI. Keep platform UI tests for native iOS and macOS apps, and real-device checks for behavior a desktop viewport can't prove.

### Browser support

The runner needs ES2022 and modern APIs, including `AbortSignal.timeout`, `AbortSignal.any`, `Promise.withResolvers`, `crypto.getRandomValues`, and `EventSource`. Older browsers, including historical WebOS builds, need compatibility work. Phones, iOS, and TVs still need verification of companion popups and background execution. See [browser setup](browsers.md#known-limits).

Ordinary Interactor actions use DOM methods and synthetic events. Use explicit native actions for browser defaults or trusted input. Dyno doesn’t reach into closed shadow roots, manage downloads, record test videos, compare visual baselines or serve the gateway over HTTPS.

### App origins and isolation

The gateway uses HTTP. Secure cookies and secure-context features may need a different test origin. HTML routes, including fixtures, need the app's opener and agent-cluster isolation headers. Changing policy can disconnect the companion even on the same origin.

Avoid changing `window.name` during a run. Dyno uses it to keep the companion connected. Tests and app code have separate contexts but share an origin. This isn't a security sandbox. An infinite loop can freeze the browser. Node can stop a managed browser, but can't recover a manual browser's event loop.

### Run limits

The gateway rejects unknown Host headers and foreign WebSocket origins. Event and command requests have a 1 MB limit. Large observer views stream in bounded records. A slow reader may disconnect without losing accepted results or saved output.

Up to 20 browser runs can be active. Dyno drops finished runs as new ones join. If all 20 are still active, finish or close one before joining again.
