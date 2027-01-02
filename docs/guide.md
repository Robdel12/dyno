<!-- Generated from source JSDoc. Run npm --prefix site run generate -- --write-markdown. -->
# Using Dyno

Dyno runs your tests right alongside your app. You can fill out a form, hit Save and check the result without a trip back to Node for every step.

## How fast is it?

We ran both tests in our contact demo 50 times each on one Chromium worker. All **100 took 5.83 seconds**, startup and cleanup included. That’s the median of five runs. [Try it yourself](guide.md#time-the-contact-demo).

## What’s taking so long?

We named Dyno after the graph you get when you put a car on the rollers. Here, the line climbs as tests finish. Click the flat spot to find the slow one, then hit **Compare runs**.

Run `npx dyno --ui`, pick a test and open **Timings**. You’ll see how long each hook, page load and screenshot took.

[How to write a good test](guide.md#how-to-write-a-good-test) · [Move from Playwright](guide.md#move-from-playwright) · [API reference](api.md) · [Docs for agents](guide.md#work-with-a-coding-agent)

## Write your first test

Pick a form in your app. We’ll fill it out, save it and check what shows up.

### Install Dyno

You’ll need Node 24 or newer. If your app sets `"type": "commonjs"`, put the tests and config in a separate ES module package.

```sh
npm install --save-dev github:Robdel12/dyno
```

Now create the starter files and install Chromium.

```sh
npx dyno init
npx dyno install
```

`init` creates `dyno.config.js` and `tests/browser/home.test.js`. It stops if either file exists. Commit your lockfile.

### Point it at your app

In `dyno.config.js`, use your usual dev command and the URL it prints.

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

Already running the app locally? `reuseExistingServer` lets Dyno use it and leave it running.

### Test the result

The starter looks for “Welcome”. Replace `tests/browser/home.test.js` with your own test. Here’s one for a contact form.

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

`I` is [Interactor.js](guide.md#interact-with-the-app). It finds the field by its label and waits for “Contact saved” to appear. Await each action and assertion.

### Run it

```sh
npx dyno doctor
npx dyno --ui
```

`doctor` checks your setup. `--ui` lets you watch the test. Try changing “Contact saved” to something wrong. Read the failure, then change it back.

Run `npx dyno` for a headless run. Next up, [what should you assert?](guide.md#how-to-write-a-good-test)

## How to write a good test

You change your email, hit Save and see “Profile saved”. You come back tomorrow and there’s your old email. A test that stopped at “Profile saved” would’ve passed.

### Reopen the profile

[Sign in](guide.md#set-up-real-app-data) with a different email so you can tell whether the change stuck.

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

The last line catches the bug. Run the test before you fix it. If it passes, you’ve still got work to do.

If someone else should see the change, [check their view](guide.md#test-two-people-together). If they should get an email, check the test inbox.

### Wait for what you need

`app.goto()` waits for the document. Your app might still be loading the profile. Interactor waits for the field and retries the assertion until it matches or times out.

Skip the sleep. If the test flakes, [repeat it](guide.md#repeat-while-developing) and check for shared data or requests left over from the last test.

### Choose where to test

Test the discount math with a few prices. Test an API with a real request. For checkout, use the browser and check the receipt.

I’d happily use a factory to create an order for a refund test. For checkout, that’d skip the whole point of the test. Keep your app code real. Fake an outside service, time or randomness when you need to.

### What Dyno enforces

Dyno requires named suites and unique test names within each suite. It reports app errors, fails a test if the browser can’t do what it requires and rejects `.only` in CI by default.

Each test gets a fresh page. Cookies, storage and database records can stick around. [Reset what your test uses](guide.md#set-up-and-clean-up).

## Move from Playwright

Start with a Playwright test you trust. What would have to break for it to fail? Make sure the Dyno test catches the same bug.

### Set up your app

[Install Dyno](guide.md#write-your-first-test) and use your existing server and test data. Keep Playwright out of Dyno’s `tests/browser` directory.

### Save a contact

Here’s the Playwright test.

```js
import { test, expect } from '@playwright/test';

test('saves a contact', async ({ page }) => {
  await page.goto('/contacts/new');
  await page.getByLabel('Name').fill('Robert');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Contact saved')).toBeVisible();
});
```

Here’s the Dyno version in `tests/browser/contacts.test.js`.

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

`I` finds Name by its label and Save by its text. Two Save buttons? [Scope the search](guide.md#work-within-a-component) to the form. If you’re testing the accessible role or name, check it explicitly.

### What changes in Dyno

| In Playwright | In Dyno |
| --- | --- |
| `page.evaluate` | Read `app.document` or `app.window` directly. Use `I.assert` when state can change. |
| `expect(locator).toBeVisible()` | `I.find(...).visible()` checks the viewport and whether the element is covered. Use `rendered()` for displayed content below the fold. |
| `page.keyboard.press('Tab')` | Use `I.nativePress('Tab')` for browser focus order. Use `I.press` for app key handlers. |
| A second browser context | Open a [participant](guide.md#test-two-people-together) and run a named workflow in that window. |
| Node fixtures and database clients | Keep them in [Node setup](guide.md#set-up-real-app-data). Pass plain data into the test. |
| Screenshot comparisons | `app.screenshot` captures a PNG. Keep the service or tool that compares it to a baseline. |

Playwright Test usually gives each test a fresh browser context. Dyno gives it fresh documents. Reset cookies and storage yourself. Try running the test twice, then after a test that signs in as someone else.

### Run both tests

```sh
npx dyno --file contacts.test.js --ui
npx dyno --file contacts.test.js --repeat 3
npx dyno
```

Compare the assertions, browsers, screenshots and skips. [Check the limits](guide.md#current-limits) before removing the old test. For speed, use the same build, data, workers and screenshots. Count startup and cleanup too.

Once the last test moves, update CI and remove the Playwright Test config and dependency. Dyno includes `playwright-core` for managed browsers.

## Work with a coding agent

Tell the agent what broke and how you’d check the fix. Give it your `dyno.config.js`, a nearby test and the setup that creates its data.

### A prompt you can use

> My new email disappears when I reopen Settings. Write a test that changes it through the form, saves and reopens Settings. Use our factories and the real save request. Show me the failure before you fix it. Then run the profile suite.

### Read a failure

```sh
npx dyno doctor
npx dyno --file profile.test.js --llm
```

`--llm` prints failures, nearby code, console output and a rerun command in Markdown. Check the exit code. Follow the path to `run.json` for everything else. For one JSON event per line, use `--json` instead.

If an assertion fails, [look at the app](guide.md#open-the-reporter) and check the starting data before changing the expectation.

### Check the fix

Rerun the failing test, then the suite. Ask what failed before the fix, what passed afterward and what got skipped. Keep secrets and customer data out of reports.

Use the docs for the version in your lockfile. The [Markdown index](https://robdel12.github.io/dyno/next/llms.txt) links to every guide and API page for this version.

## Interact with the app

Use `app` to open a page and `I` to interact with it. `I` is [Interactor.js](https://github.com/wwilsman/interactor.js) running in your browser.

```js
await app.goto('/contacts/new');
await I.find('Name').then.fill('Robert');
await I.click('Save');
await I.find('$([role=status])').text('Contact saved');
```

`app.goto` waits for the document. The last line waits for the confirmation.

### Find a field or button

Try the label, placeholder or button text first. Strings match the whole thing. Use a regex for part of it or `$(...)` for CSS.

```js
await I.find('Email').then.fill('rob@example.com');
await I.find(/Contact saved/).rendered();
await I.find('$(input[name=email])').value('rob@example.com');
```

`rendered()` includes content below the fold. `visible()` also checks the viewport and whether anything covers the element. Assertions retry until they pass or hit `expectTimeout`.

If saving redirects to the dashboard, wait for the URL.

```js
await I.assert(
  () => app.window.location.pathname === '/dashboard',
  'Expected the dashboard URL'
);
```

### Work within a component

Two forms with an Email field? Pick the form first. `scope()` finds it again after navigation.

```js
let contact = I.scope('$(form[aria-label="Contact"])');
await contact.find('Email').then.fill('rob@example.com');
```

Start with `I.scope()` before chaining actions. A missing form fails the test.

`fill()` replaces the value and fires input and change events. For files, use `upload()`.

```js
await contact.find('Attachment').then.upload({
  name: 'note.txt',
  bytes: 'Storm notes',
  type: 'text/plain',
});
```

Call `upload()` with no files to clear it.

### Check part of a message

`contains(selector)` looks for an element. For part of a message, try a regex or read the text directly.

```js
await I.scope('$([role=status])').assert(
  ({ $ }) => $.textContent.includes('Saved')
);
```

For Tab order or CSS hover, use [native actions](guide.md#native-browser-actions). Group steps you repeat in a [custom interactor](guide.md#custom-interactors).

## Suites and selection

Group related tests with `describe`. If they all start on the login page, open it in `beforeEach`.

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

Put tests and hooks inside `describe`. You can nest suites. Keep async work in hooks and tests.

### Set up and clean up

`beforeEach` runs from the outside in. `afterEach` works back out, even if a test fails. Cleanup gets fresh APIs and its own timeout.

A fresh page can still have yesterday’s cookies. Reset storage, service workers and app data in your [setup](guide.md#configure-your-project) or hooks.

### Run just what you're editing

```sh
dyno --suite Authentication
dyno --file login.test.js
dyno --test 'Authentication › opens registration'
dyno --id '<ID from test discovery/results>'
```

Repeat a flag to include more files, suites or IDs. Combine flags to narrow the list. Dyno tells you when a name matches more than one test.

Use `test.only` or `describe.only` locally. CI rejects both by default. `test.skip('later')` and `describe.skip` skip the hooks and tests.

Give each test a unique name in its suite. The file, suite path and name make up its ID.

## Test two people together

Can a support agent see a new message without refreshing? Sign in as the agent, open the inbox, then use `session()` to send a message as a visitor. Both people need access to the same conversation.

Define the visitor’s `workflow()` at the top of the file. It runs in the visitor’s browser.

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

Each session gets its own cookies and storage. Everyone shares the backend, fixtures and test timeout. Hooks run once in the main window.

Pass plain JSON to `run()`. Return JSON or nothing. A workflow can’t read the test’s local variables. Await it before starting another in that window.

### Open another tab

Use `await visitor.tab('Another tab')` for the visitor or `await session('Second inbox', { share: true })` for the agent. Tabs share cookies and local storage. Each has its own session storage and size.

Grant clipboard permissions in the first window. Call `await visitor.close()` to test what happens when the visitor leaves.

### Debug a conversation

Failures name the participant. In `--ui` mode, call `app.pause()` from the main test to take a look.

You’ll need a managed browser. You can open eight extra windows at once. Give each one a different name.

## Custom interactors

Five tests use the same login form? Give them one `signIn` action to call. When the form changes, you’ve got one place to fix it.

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

Now try a bad password.

```js
import { LoginForm } from './interactors/login.js';

let login = LoginForm(I, '$(form)');
await step('Sign in', () => login.signIn({ email: 'alex@example.test', password: 'wrong' }));
await login.assert.hasError('Check your password');
```

Share `LoginForm` and bind it to each test’s `I`. It follows navigation and uses that test’s scope, timeout and cancellation signal.

### Compose smaller components

Say every post has a reply box. Bind your `Composer` to the post you’re replying to.

```js
let reply = Composer(Post(I, postSelector(words)), '$([aria-label="Reply"])');
await reply.write('I remember this storm.');
```

Await each action. Generator actions and `.then` chains work too. `scope()` keeps your custom methods.

`$` is the current element. `root()` returns the component. Return `false` if something’s missing. Interactor treats `undefined` as success so assertions can throw on failure. You can also use `.not` and failure-message objects.

Keep navigation, fixtures, screenshots and steps in the test. TypeScript infers arguments. Use `InteractorContext` for assertion callbacks.

## Configure your project

Set the command and URL you use locally. Paths start at `dyno.config.js`.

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

Tests get 10 seconds, including hooks and startup. Assertions get up to 2 seconds. [Check the timings](guide.md#understand-where-time-goes) before bumping `timeout` or `expectTimeout`.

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

Add `setup: './tests/setup.js'` to your config. Dyno runs that file in Node before the tests.

```js
import { startTestProject } from './support/project.js';

export default async function setup({ session, signal, onCleanup }) {
  return startTestProject({ session, signal, onCleanup });
}
```

You write `startTestProject`. It can return `webServer` overrides, `env`, `fixtures` and `teardown`. Only put JSON you’d share with the browser in `fixtures`.

For a refund test, create a paid order and pass its ID to the browser. Give the next test its own order.

Use `beforeExecution` for data you need before each test’s hooks. That time counts toward the test timeout. Use [named fixtures](guide.md#named-app-fixtures) to create data mid-test.

### Clean up after interrupted runs

Register cleanup with `onCleanup` as you go. Dyno runs it even if setup fails or you press Ctrl-C. A crash can still leave a database or container behind.

Include `session.id` in resource names so your `reclaim` function can find them. Make your cleanup safe to run twice.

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

Dyno calls `reclaim` before setup for each interrupted session. If it fails, Dyno tries again next time. Without it, you’ll get a reminder to clean up.

### Finish work before reusing resources

If an import is still writing rows when the next test clears the database, you’ve got a race. Return `drain` from setup to stop new work and wait for jobs to finish.

Dyno calls `drain({ runId, executionId, workerId, test, signal })` after each test that ran. The last page can stay open for inspection. Stop its backend work too.

Respect `signal` and `cleanupTimeout`. Dyno waits for cleanup. If it fails, the run stops and Dyno saves the results it has. Teardown still runs.

Running in parallel? [Give each worker its own resources](guide.md#concurrent-runs).

## Connect your app server

Use the same dev server you already run. Your app keeps its routes, API and hot reload.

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

Set `ready` to text or a regex that matches your server’s startup message. Dyno then sends a HEAD request. Even a 401 or 404 tells us the server’s up.

### Start and stop

With `reuseExistingServer: true`, Dyno leaves an existing server alone. Otherwise it runs `command` in `cwd` with `env`. Pass a string or an array like `['node', 'server.js']`.

Dyno stops what it starts, including child processes.

### How the app reaches the browser

Dyno forwards requests and WebSockets to `webServer.url`. Your app gets the full window. Tests run in a second window and read the app’s DOM directly. A small script reports errors and loads the reporter.

Dyno rewrites local redirects, origin headers and matching cookie domains. It preserves cookie security flags and leaves external redirects alone.

For OAuth or WebAuthn, use `DYNO_URL` as your app’s public URL. That’s the origin the browser sees.

### If the app blocks the runner

Dyno keeps your CSP and isolation headers and reuses an existing script nonce. Check that your test config allows the script, reporter iframe and same-origin window access. Visiting another origin can disconnect the test.

Use UTF-8 HTML under 10 MB decoded. Gzip, deflate and Brotli work. [See limits](guide.md#current-limits).

## Named app fixtures

Testing search? Create someone to find with your app’s factory, then search through the UI.

```js
await app.fixture('seed.user', { email: 'alice@example.test' });
await app.goto('/contacts');
await I.find('Search').then.fill('alice');
await I.find('alice@example.test').visible();
```

For signup, I’d fill out the form. A fixture would skip the part we’re testing.

### Connect your app’s factories

You choose the name `seed.user`. Register it **only on your test server**. Pass the worker ID and a private token from Node setup. Your app provides the database, factories and job controls.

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

Call `handleFixtures(request, response)` before your app handler. If it returns `true`, you’re done. Keep it reachable when app requests pause. Already parsing requests? Use `controller.dispatch()`.

### Reset between tests

Return these callbacks from worker setup with that worker’s URL and token.

```js
import { connectFixtureControl } from '@dyno-test/dyno/fixtures';

export function workerFixtures({ appOrigin, workerId, privateControlToken }) {
  let control = connectFixtureControl({ url: appOrigin, workerId, token: privateControlToken });
  return { beforeExecution: control.begin, drain: control.drain };
}
```

The controller calls `pause()` right away. Return an object with `idle({ signal })` and `resume()` synchronously.

`begin` waits for requests to finish, resets data and resumes traffic. `drain` pauses traffic so you can stop jobs and close streams. A failure or cancellation leaves requests paused. Close the controller before closing the database.

### What crosses the network

Inputs and results are plain JSON. Omitted input becomes `null`. Reset can return fixtures or `undefined`. Drain returns nothing.

The handler accepts POSTs to `begin`, `call` and `drain` under `/__dyno_fixtures__/`. To move them, set the same `path` on both ends. Calls never retry or follow redirects.

Keep the control token in Node. The browser gets a token for one test. Don’t log either. Inputs can be up to 64 KiB, responses up to 1 MiB and JSON up to 64 levels deep. Error details stay in Node.

Respect the abort signal. Cancellation can’t undo a write. The controller waits for the operation to finish. Your app still needs to stop background jobs.

## Run and inspect

Run `npx dyno` in your terminal. Inside an npm script, drop the `npx`.

```sh
dyno                    # run and exit
dyno --ui               # inspect the app and results
dyno --ui --watch        # rerun when tests or helpers change
```

Press Ctrl-C to quit. Dyno stops the processes it started.

### Open the reporter

`--ui` and `--watch` open the reporter in your default browser. Add `--no-auto-run` to pick a test before anything runs. Set `autoRun: false` to make that the default.

Prefer to open it yourself? Pass `--no-open` and use the URL in the terminal.

Press **Ctrl+Shift+D** in the app to open the reporter after the current test. The app stays full size.

Pick a test to see its output, [timings](guide.md#understand-where-time-goes) or the app itself. Rerun a test, suite, file or just the failures. Filters stay in the URL.

Turn on **Pause on failure** to look around. App timers and requests keep running. **Continue** resumes the tests. **Stop** ends the run and starts cleanup.

Each worker keeps its last page open. Rerun an earlier test to see its page.

### Repeat while developing

Does checkout only fail in the full suite? Run it on its own, then shuffle the suite.

```sh
dyno --test 'checkout' --repeat 100
dyno --suite Checkout --repeat 100 --random
dyno --suite Checkout --repeat 100 --seed checkout-race
dyno --repeat 100 --replay .dyno/reports/<run-id>/schedule.json
```

`--repeat` needs a managed headless browser. Setup runs once. Each round gets its own `runTimeout` and fresh pages. [Reset shared data](guide.md#finish-work-before-reusing-resources) between tests.

A failed test counts against the batch but doesn’t stop it. A round timeout or a browser, setup, cleanup or report error does. Ctrl-C saves results so far.

#### Reproduce a failure

Use the commands in the summary to replay the failed round or everything leading up to it. Try the latter if the failure disappears in isolation.

`--random` prints a seed. Pass it to `--seed` to repeat the test priorities across rounds. `--replay` uses the same worker queues each round.

Keep the app and data the same. A replay can’t reproduce exactly when a request finished.

### Bring your own browser

```sh
dyno --manual --host 0.0.0.0
```

Open the printed URL. If the popup was blocked, click **Start tests**. Keep both windows open. Reloading the test window interrupts the run.

See [browser setup](browsers.md) for manual mode and [debugging](guide.md#editing-and-debugging) for watch mode.

### Use the output in CI

`dyno --json` writes one event per line to stdout. Logs go to stderr. Exit codes are `0` for success, `1` for failure, `129` for SIGHUP, `130` for SIGINT and `143` for SIGTERM. Cleanup errors always exit `1`.

Default output includes failures, source, console logs and rerun commands. Set `NO_COLOR` to disable color.

### Share a failure

Use `--llm` for a short [Markdown report](guide.md#work-with-a-coding-agent). You can’t combine it with `--json`.

[Saved reports](guide.md#saved-reports) include HTML, JSON and JUnit. Add `--report-images` for screenshots.

## Editing and debugging

Keep the browser open and rerun tests as you edit.

```sh
dyno --ui --watch
```

Save a test or helper and Dyno reruns it after the current run finishes. If the build breaks, you can still see the last results.

Your app handles hot reload. Restart Dyno after editing config or Node setup.

### Stop where the problem is

```js
await app.pause('Inspect this contact');
```

In `--ui` or `--manual`, this opens the reporter and pauses the test timeout. Click **Continue** to resume. App timers and requests keep running.

Pause in the main test or its setup. For unexpected failures, turn on **Pause on failure**.

### Check the setup first

`dyno doctor` checks config, bundling, browser setup and the app URL without starting anything. Add `--ui` or `--manual` to check that mode.

### Type-check your tests

Dyno compiles TypeScript without type-checking it. Run `tsc --noEmit` with `moduleResolution: "Bundler"`. Interactor’s types don’t support strict NodeNext yet.

Extend `Fixtures` to type your setup data.

```ts
import '@dyno-test/dyno';

declare module '@dyno-test/dyno' {
  interface Fixtures { contactId: string }
}
```

## Saved reports

Ask for the whole report folder when a test fails on someone else’s machine. Open `index.html` to see the failure, source, logs and timings. No server needed.

Reports stay in `.dyno/reports/<run-id>/` until you delete them. Set `reportDir` or pass `--report-dir` to move them.

### Include screenshots

Pass `--report-images` or set `reportImages: true` to copy PNGs into `images/`. Skip them with `--no-report-images`.

The live reporter uses originals in `artifactsDir` (usually `.dyno/artifacts`). Repeated runs remove those after each round. Upload `reportDir` in CI.

### Use reports in CI

When you see `report-saved` in JSON output, the folder is ready.

- `run.json` has test results and totals (`schemaVersion: 1`).
- `junit.xml` includes an error if the run stopped early.
- `schedule.json` lets you [replay the worker queues](guide.md#replay-worker-queues).
- `session.json` shows [where the time went](guide.md#read-the-numbers).

Tests without results show up as `not-run`. Look for `captured` on screenshots with a relative `path` and `url`. If you skipped copying images, you’ll see `omitted` and a reason. If a file went missing, you’ll see **Screenshot unavailable**.

A crash can cost you results. A write error fails the command. Dyno won’t publish a half-written report.

Check logs and source excerpts for secrets before sharing.

### Repeated-run reports

Open `.dyno/reports/repeat-<session-id>/index.html` for totals and the first failure. `batch.json` records the seed, bundle fingerprint, browser, selection and results.

`rounds.jsonl` lists each round’s results and points to its file in `schedules/`. Look in `runs/` for full reports on failures, interruptions and the last round.

Dyno stops repeating at 256 MiB of round data and reports. You still get totals, session timings and the reason it stopped. Copy the whole folder to keep links working. Rerun commands use the original paths.

## Understand where time goes

Open **Slowest tests** in the reporter. Pick a test, then open **Timings**. You’ll see how long Dyno spent loading the page, running hooks and taking screenshots.

How long did it take to save a contact? Wrap the whole thing in `step()`, including the wait for confirmation.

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

You can use `step()` in hooks too. Await it to get the callback’s result or error.

### Read the numbers

Times include waiting and pauses. Parent steps include their children, and parallel steps overlap. Don’t add up the rows. Request timing stops at the headers. Reading the body counts toward the surrounding step.

Tests look fast but the command takes forever? Open `session.json`. It breaks out bundling, setup, server and browser startup, reporting and cleanup.

```sh
jq '.performance.slowestTests' .dyno/reports/<run-id>/run.json
jq '.timings.entries | sort_by(-.duration)' .dyno/reports/<run-id>/session.json
```

### Read timings in JSON

Start with `performance.slowestTests` for the five slowest tests and what took longest in each. JSON events and saved results include `timings` with `duration`, `entries` and `truncated`.

<details>
<summary>Timing fields and clocks</summary>

Each entry has `id`, `kind`, `name`, `start`, `duration` and `status`. Steps and operations also have `phase`. Times are in milliseconds on that test’s clock.

For one worker, `outsideTestsDuration` covers time between and around tests. With several workers, `coordination` measures elapsed time from the first test list through cleanup, before saving reports.

Worker timings separate execution, handoff, queue time and idle time. Handoff already includes `projectCleanupDuration`.

Watch and manual runs share a session clock. The `session-timing` event arrives after shutdown. Check `browserCleanup.graceful` to see if Dyno forced the browser to quit.

</details>

Dyno keeps 500 entries per test. `truncated` counts the rest. Missing timings mean the test couldn’t report them. Keep secrets out of step and screenshot names.

### Time the contact demo

From a Dyno checkout with dependencies and Chromium installed, stop the [demo server](../examples/demo) if it’s running.

```sh
time node bin/dyno.js --config examples/demo/dyno.config.js --repeat 50
```

Dyno starts the app and browser once. Each of the 50 rounds runs both tests with fresh pages. Check that all 100 passed and use the elapsed time from `time`.

On an M4 Max with Node 24.22.1 and one headless Chromium worker, we got 6.16, 5.71, 5.83, 5.80 and 5.87 seconds. The median was **5.83 seconds**.

For a fair comparison, keep the app build, data, browser, workers and screenshots the same.

### Compare two runs

Click the flat stretch. Importing 500 contacts took 1.24 seconds. Hit **Compare runs** to see the import drop to 180 ms. The dotted line is the first run.

## Code coverage

Did a checkout test hit the expired card branch? Run `npx dyno --coverage` to find out. Then check whether the test actually looked for the error message.

### Instrument your app

Use your Istanbul plugin when `process.env.DYNO_COVERAGE === '1'`. Dyno sets that flag on servers it starts. If you reuse a server, make sure it’s already serving instrumented code.

Or call Dyno’s Node helper after compiling to JavaScript and before bundling. Pass the compiler’s source map.

```js
import { instrumentCoverage } from '@dyno-test/dyno/coverage';

let result = instrumentCoverage({
  code: compiled.code,
  filename: absoluteModulePath,
  inputSourceMap: compiled.map,
});
// Serve result.code, preserve result.map, and save result.coverage in your baseline.
```

The helper uses `globalThis`. You don’t need `unsafe-eval` in your CSP.

### Include files you never visit

Instrument every module, including lazy routes. Before the server starts, save each result’s `coverage` under its `path` in one JSON file. That’s your baseline. Build it alongside the app and include `sourcesContent` so Dyno can spot stale code.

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

Paths start at the config directory. Filters match original source files. Without a baseline, only loaded files count toward the totals and thresholds.

Coverage is off by default. Use `--coverage` for one run or set `coverage.enabled` to `true`. Override it with `--no-coverage`.

Try the [example](../examples/coverage) with `node bin/dyno.js --config examples/coverage/dyno.config.js --coverage`.

### Saved coverage

Open `coverage/` in the run report. Choose `text`, `html`, `lcov`, `json` or `json-summary`. Include `sourcesContent` for original source in HTML. Missing a threshold fails the run.

Dyno collects from the main app window in managed and manual runs. Frames, workers and server code need their own collectors. Collection errors fail the command but keep completed results. A crash can leave gaps.

## Concurrent runs

One test deletes the contact another test is editing. Sound familiar? Give each worker its own data before you try `npx dyno --workers 4`. Then [compare run times](guide.md#understand-where-time-goes).

Workers share one managed browser. Each gets a private browser context and gateway. Manual runs use one worker.

### Give each worker its own resources

Return `createWorker` from your Node setup.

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

Your helpers can share a build. Keep databases, files, queues and sessions separate. Each worker has a string `id` and numeric `index`. Return `webServer`, `env`, `fixtures`, `beforeExecution`, `drain` or `teardown` to override setup defaults.

If setup starts the server, return its URL with `command: undefined` and `reuseExistingServer: true`. Register cleanup once with `onCleanup` or `teardown`. Dyno runs callbacks in reverse order, workers first, even if setup fails.

Name resources with both `session.id` and `worker.id` so two runs can’t collide.

### Protect shared resources

Only one test can use the system clipboard at a time. Tell Dyno which tests need it.

```js
test('copies a token', async ({ I }) => {
  await I.click('Copy token');
}, { resources: ['clipboard'] });
```

Dyno reserves all requested resources through cleanup. Other tests can keep running. **Pause** stops new tests across workers. `app.pause()` pauses one worker. Losing a worker ends the run. Dyno saves results and screenshots without retrying.

### Randomize order

```sh
dyno --random
dyno --seed issue-184
```

Find the seed in the CLI, Run info or saved report. It repeats test priority, even with filters. Your app’s timing and randomness can still vary.

### Replay worker queues

```sh
dyno --replay .dyno/reports/<run-id>/schedule.json
```

`schedule.json` restores the worker count and queues. The test bundle, test list and any explicit `--workers` must match. Leave out filters, seeds and `--watch`.

An interrupted run replays only the tests it started, including the unfinished one. You’ll see which tests never got a turn.

## Screenshots

Wait for the dashboard to load before you take the screenshot. Otherwise you might get a great shot of the spinner.

```js
await I.find('Dashboard').visible();
let image = await app.screenshot('dashboard', { fullPage: true });
```

Dyno hides the reporter and captures the viewport by default. Use `fullPage` for the whole page. You get the path, URL, dimensions and pixel ratio. Turn on `reportImages` to include PNGs in [saved reports](guide.md#saved-reports).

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

`mask` covers elements with a solid color (`#RRGGBB`). To capture one element, pass `element` alone. Dyno includes offscreen content and rounds the edges out.

Dyno waits for fonts. Chromium briefly pauses JavaScript for element and full-page captures. CSS and server work can continue. With animations disabled, finite animations finish and looping ones pause. Dyno removes temporary styles afterward.

Await screenshots and resizes in order. Navigation, resizing or stopping can cancel a pending capture. Unfinished work fails the test.

### Manual browsers

Manual runs can’t capture images. Use `{ optional: true }` if the test still makes sense without one. Dyno marks the image skipped. Capture and storage errors still fail.

Dyno keeps reported PNGs from ordinary runs. `--repeat` removes the originals after saving each round. Your comparison tool handles baselines and diffs.

## Viewport sizing

Managed browsers start at 1280 × 800 CSS pixels. Set `viewport` in config or resize one test to check the mobile menu.

```js
await app.setViewport({ width: 390, height: 844 });
await app.goto('/');
await I.click('Menu');
await I.find('Account settings').visible();
```

The next test gets the default size back. Resizing changes the layout. It doesn’t give you a phone’s OS, screen or touch input.

In manual mode, resize the window yourself. Dyno checks that it matches the size you requested.

## Native browser actions

Testing a search shortcut? Use `I.press`. Testing where Tab moves focus? Let the browser handle it with `I.nativePress`.

Use `nativeHover` for CSS hover. For scrolling, call `scrollBy` or `scrollTo` in a custom interactor.

```js
await I.find('Name').then.focus();
await I.nativePress('Tab');
await I.find('Notes').focused();
await I.find('Account menu').then.nativeHover();
await I.find('Sign out').visible();
await I.nativeMove({ x: 0, y: 0 });
```

`nativePress` uses the focused element. Hover scrolls the target into view and fails if it’s stale or covered. Both work inside scopes and custom interactors.

If your control captures the pointer, drag between two points inside the viewport. Measure them in CSS pixels.

```js
let handle = await I.find('$(button[aria-label="Resize sidebar"])');
let { left, top, width, height } = handle.getBoundingClientRect();
let from = { x: left + width / 2, y: top + height / 2 };
await app.native.drag(from, { x: from.x + 120, y: from.y });
```

`app.native.setColorScheme()` accepts `dark`, `light` or `no-preference`. `blockExternalRequests()` blocks external HTTP requests from the app page. `blockedRequests()` lists the last 1,000 URLs. WebSockets, service workers and the test window are unaffected.

### Handle a dialog

```js
await app.native.withDialog({
  action: 'accept',
  message: 'Delete this note?',
}, async () => {
  await I.click('Delete');
});
```

If you pass a message, it has to match exactly. You can dismiss the dialog or supply prompt `text`. Await `withDialog` to get the callback’s result.

### Choose supported features

Check `app.native.capabilities` or the [browser table](browsers.md#native-capabilities). Unsupported actions fail. Manual runs have no native actions.

Set permissions, motion preferences, offline mode or a virtual authenticator before or after navigation. Dyno times each call and resets state between tests. If cleanup fails, the session ends.

Offline mode and virtual authenticators need Chromium. Your app handles real passkeys. The test window stays connected even if Chromium changes its `navigator.onLine`.

### Read browser console messages

`app.native.consoleMessages()` returns the last 100 messages, including browser warnings. Each has an increasing `id`, a `type` and up to 4,000 characters of `text`. Keep the highest ID to spot new messages. Reports don’t automatically include them.

## Current limits

Dyno tests web apps. Check native UI and device-specific behavior on the device.

### Browser support

You’ll need ES2022, `AbortSignal.timeout`, `AbortSignal.any`, `Promise.withResolvers`, `crypto.getRandomValues` and `EventSource`. On phones and TVs, [check popups and background tabs](browsers.md#known-limits).

Interactor uses DOM events. Use [native actions](guide.md#native-browser-actions) for browser defaults. Dyno can’t reach closed shadow roots, manage downloads, record video or compare screenshots.

### App origins and isolation

The gateway serves HTTP. Check your origin if secure cookies or secure browser APIs fail. Keep opener and agent-cluster headers consistent across pages and fixtures.

Leave `window.name` alone. Dyno uses it to stay connected. The test and app share an origin. An infinite loop can freeze both. Node can stop a managed browser. You’ll have to close a manual one yourself.

### Run limits

The gateway rejects unknown hosts and foreign WebSocket origins. Commands and events have a 1 MB limit. A slow reader can disconnect without losing saved results.

Up to 20 runs can stay active. Close one before starting a 21st.
