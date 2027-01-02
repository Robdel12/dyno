<!-- Generated from source JSDoc. Run npm --prefix site run generate -- --write-markdown. -->
# API reference

Import `describe` and `test` from `@dyno-test/dyno`. Tests and hooks receive a `TestContext`.

## In the browser

- `Application` is `app`. Open pages, make requests and take screenshots.
- `Interactor` is `I`. Find controls and check results. Use `defineInteractor` to share actions.
- A `Participant` runs a `workflow` in its own window.
- `NativeBrowser` handles things like Tab order and CSS hover.

## In Node

- `Config` tells Dyno how to start your app. `ProjectSetup` prepares the data.
- `Fixture helpers` let tests call your app’s factories.
- `Coverage helpers` track which code ran.

New here? [Write your first test](guide.md#write-your-first-test).

See the signatures for [browser tests](../types/index.d.ts), [configuration](../types/config.d.ts), [fixtures](../types/fixtures.d.ts) and [coverage](../types/coverage.d.ts). See the [guide](guide.md) for examples.

## Tests and hooks

| API | Use |
| --- | --- |
| `TestContext.session` | Open a named participant in a managed browser. Pass `{ share: true }` for a new tab in the primary session. By default the new session has its own cookies and storage. |
| `workflow` | Register a named function at module scope. It runs in the participant’s browser with its own app, Interactor, and signal. Only the primary test can create participants. |
| `Workflow` | A reference returned by `workflow()`. Pass it to a participant’s `run()`. |
| `Workflow.name` | The registered name used in timing and failure reports. |
| `Participant` | One app window belonging to this test. Its page and session persist between workflows. |
| `Participant.run` | Run one registered workflow. Await it before starting another in the same window. Inputs and results must be plain JSON, up to 64 KiB in and 1 MiB out. A workflow can also return nothing. |
| `Participant.tab` | Open another tab sharing the participant’s cookies and local storage. Each tab has its own document and session storage. |
| `Participant.close` | Close this window early. Closing an isolated session also closes its tabs. Dyno closes remaining participants at the end of the test. |
| `TestContext.app` | Navigate, make session requests, capture images and inspect the current app window. |
| `TestContext.I` | Interactor rooted in the current app document. Bind custom interactors to this instance. |
| `TestContext.fixtures` | JSON-safe values returned by project setup. These are visible to browser code. |
| `TestContext.signal` | Cancellation for this test or hook. Cleanup receives a fresh signal and its own budget. |
| `TestContext.test` | The current test’s stable ID, file, suite path, name and declared resources. |
| `TestContext` | The values you receive in a test or hook. Use `app` for navigation and browser access, `I` for interaction, and `step` to name work in reports. |
| `TestContext.step` | Name meaningful work in the timing report. Await it. It returns the callback’s value and preserves its error. Use it in hooks too. Keep secrets out of step names. |
| `Fixtures` | Browser-visible JSON-safe values from project setup. Extend this interface in your app to type fixture IDs and paths. Never put production credentials in fixtures. |
| `test` | Run one user workflow in the browser. |
| `describe` | Group tests and hooks in a named suite. You can nest suites. Keep async work in hooks and tests. Use `.only` to focus or `.skip` to skip the suite. |
| `beforeEach` | Prepare each test in this suite and its descendants. Outer hooks run first. Register the hook inside its owning `describe`. |
| `afterEach` | Clean up each entered suite, including after failure. Inner hooks run first, with fresh APIs and a separate cleanup budget. Keep run-wide cleanup in Node setup teardown. |
| `TestFunction` | Declare, focus or skip a test. A skipped test can omit its callback and supply `{ reason: "Waiting for billing" }`. |
| `DescribeFunction` | Declare a named suite. Its definition runs once while Dyno registers the test file. |
| `TestCallback` | Tests and hooks receive the same browser context. Return or await all asynchronous work. |
| `TestOptions` | Override the test deadline in milliseconds, reserve named shared resources, or explain a skipped test. Resources stay reserved through document retirement and project draining. |
| `TestDescriptor` | A stable test ID, file, suite path, name, catalog index and declared resources. Reports and fixture cleanup receive this same descriptor. Reordering definitions does not change stable IDs. |

## Interactors

| API | Use |
| --- | --- |
| `Interactor` | Use `I` to find elements, interact with them and check the result. It follows the current page. Await actions or chain them with `.then`. |
| `Interactor.scope` | Bind an independent root that resolves again after navigation. Create scopes before chaining. A missing root fails instead of searching elsewhere. |
| `Interactor.fill` | Replace an editable input or textarea value and dispatch input/change events. Empty strings and numeric inputs work. Use upstream `type` when individual keystrokes matter. |
| `Interactor.upload` | Select files and dispatch input/change events. Pass no files to clear the selection. File bytes can come from a project fixture endpoint. |
| `Interactor.nativePress` | Send a real key to the focused element in a managed browser. Use it for Tab order. For your app’s keyboard shortcuts, use `press`. |
| `Interactor.nativeMove` | Move the native pointer in app viewport coordinates. Useful for moving away from a hovered element. |
| `Interactor.nativeHover` | Move the native pointer over the resolved element. An optional position is relative to its bounding box in CSS pixels. |
| `defineInteractor` | Share actions and assertions for a component. Bind the definition to each test’s `I` so it gets the right scope, timeout and cancellation signal. |
| `UploadFile` | A browser file input fixture. `bytes` accepts a string, Blob or other BlobPart. `name` is the filename and `type` is an optional MIME type. |
| `CustomInteractor` | The app-aware Interactor plus your named actions and assertions. Bind it inside each test so scopes and cancellation belong to that execution. |
| `InteractorContext` | Interactor.js’s action/assertion context, available to custom definitions. Keep DOM access inside the supplied context. |

## App and screenshots

| API | Use |
| --- | --- |
| `Application` | Use `app` to open and inspect pages. Each test starts with fresh documents. Storage and backend data can carry over. |
| `Application.goto` | Open a page on your app’s origin. Once the document connects, use `I` to wait for the UI. |
| `Application.request` | Fetch a URL on your app’s origin and get a standard `Response`. The browser sends cookies unless you pass `credentials: 'omit'`. Dyno supplies the abort signal. |
| `Application.setViewport` | Resize the app and wait for layout. Each side can be 1–16,384 CSS pixels. Manual windows must already match. |
| `Application.screenshot` | Save a PNG of the viewport, full page or one element. The reporter stays hidden. Unsupported captures fail unless you mark them optional. |
| `Application.pause` | Open the reporter and pause the test timeout until you click Continue. App timers keep running. Use it in the main test or setup with `--ui` or `--manual`. |
| `Application.document` | Read the current app document after navigation is ready. Resolve elements again after navigation. |
| `Application.window` | Read the current app window. Browser APIs are available directly. Use Interactor assertions for changing state. |
| `Application.native` | Use managed browser features such as native input and permissions. Required operations fail when unsupported. |
| `Viewport` | App viewport dimensions in CSS pixels. Resizing changes the real viewport, so responsive layouts behave normally. |
| `BrowserIdentity` | The managed browser and provider recorded with a screenshot. This identifies the capture environment, not a simulated device. |
| `CapturedScreenshot` | Saved PNG metadata, including the file path, image dimensions, pixel ratio, viewport and capture policy. Use the path from Node to publish an image to your visual service. |
| `SkippedScreenshot` | An explicitly optional image that could not be captured. Read `reason`. Storage or provider failures still fail the test. |
| `Screenshot` | A captured PNG or an explicitly skipped optional image. Check `status` before consuming the path. |
| `ScreenshotRenderingOptions` | Capture policy. Animations default to `allow`, caret to `initial`, and masks to opaque `#ff00ff`. Optional capture skips only when the capability is unavailable. |
| `ScreenshotOptions` | Choose a viewport, full-page or element capture. Element capture cannot combine with `fullPage` or `mask`. Masks use elements from the current app document. |
| `Application.fixture` | Call a named fixture in the app. Set it up with `beforeExecution` and await each call. Missing input becomes `null`. Dyno won’t retry or follow redirects. Cancelling can’t undo a write. |

## Managed capabilities

| API | Use |
| --- | --- |
| `NativeBrowser` | Use `app.native` for browser behavior like Tab order. Stick with `I` for ordinary clicks and typing. Dyno resets native settings between tests. |
| `NativeBrowser.capabilities` | Inspect support before a browser-specific workflow. Manual URL sessions expose unavailable capabilities. |
| `NativeBrowser.press` | Send a real key or chord. Prefer `I.nativePress` when composing Interactor workflows. |
| `NativeBrowser.move` | Move the real pointer to app viewport coordinates. |
| `NativeBrowser.drag` | Drag with the left mouse button between two distinct viewport points in CSS pixels. Requires native pointer support. Dyno releases the button even if the drag is interrupted. |
| `NativeBrowser.hover` | Hover a connected element in the current document. Prefer `I.find(...).then.nativeHover()` for a DOM target. |
| `NativeBrowser.grantPermissions` | Grant supported permissions for this execution. Check the advertised permission names first. |
| `NativeBrowser.enableVirtualAuthenticator` | Create a Chromium virtual authenticator for a real WebAuthn workflow. |
| `NativeBrowser.disableVirtualAuthenticator` | Remove this execution’s virtual authenticator. |
| `NativeBrowser.setOffline` | Change Chromium app network availability. It does not change the controller connection. |
| `NativeBrowser.setReducedMotion` | Change the managed browser’s reduced-motion preference. |
| `NativeBrowser.consoleMessages` | Read recent browser console messages without evaluating objects in the app. |
| `NativeBrowser.withDialog` | Handle a dialog opened by the callback, then remove the handler. Optionally check its exact message or supply prompt `text`. Returns the callback result. |
| `NativeCapabilities` | Check what this browser supports. Offline mode and virtual authenticators need Chromium. Clipboard access varies. Manual runs have no native actions. |
| `NativePoint` | A point in CSS pixels. Pointer moves and drags use viewport coordinates. Hover positions use the element’s bounding box. |
| `NativeHoverOptions` | Optionally choose a point inside the target element. Without it, Dyno chooses a visible point that receives pointer input. |
| `NativeDialogOptions` | Accept or dismiss the next dialog opened by the callback. Optionally require a message and supply prompt text. |
| `NativeConsoleMessage` | A captured console entry with its sequence ID, type and text. |
| `NativeBrowser.setColorScheme` | Choose the app system color scheme: light, dark, or no-preference. Cleanup restores the original preference. |
| `NativeBrowser.blockExternalRequests` | Block app-page HTTP requests outside the gateway origin. Data and blob URLs remain available. Does not cover service workers or WebSockets. Resets between tests. |
| `NativeBrowser.blockedRequests` | Read an immutable list of up to 1,000 recent URLs blocked by the external-request guard. |

## Timings

| API | Use |
| --- | --- |
| `TimingEntry` | One recorded interval, including time in nested steps. Numbers are milliseconds from the browser's monotonic clock. Nested and parallel intervals overlap, so don't add them together. |
| `Timings` | Execution duration and up to 500 recorded intervals. `truncated` counts omitted intervals. A runtime that could not report has no timings rather than invented zeros. |

## Configuration and Node setup

| API | Use |
| --- | --- |
| `defineConfig` | Get type hints for your Node config. Paths resolve relative to the config file. A plain default-exported object works too. |
| `Config` | Set your app server and test-run options. Start with the app URL and, if Dyno should start it, a command. The configuration guide lists defaults and setup examples. |
| `ProjectWorker.beforeExecution` | Prepare data once per test before browser hooks run. You can add JSON fixtures and a fixture connection. Existing keys stay put. Setup uses the test timeout. Respect cancellation and restart after a failure or interruption. |
| `ProjectContext` | Your config, setup cancellation signal, immutable session ID, and `onCleanup` callback. |
| `ProjectContext.session` | The CLI session's stable random ID. It survives watch reruns and differs between simultaneous CLI invocations. |
| `ProjectContext.onCleanup` | Register cleanup before setup returns. Callbacks run once in reverse order, even if setup throws. Don’t reuse the aborted setup signal. |
| `ProjectWorkerContext` | Setup inputs plus this worker's immutable string ID and numeric index. Include the session ID in resource names to keep simultaneous runs separate. |
| `ProjectExecution` | The run, worker, and execution IDs, selected test, and cancellation signal. Preparation and cleanup get separate signals. |
| `FixtureTransport` | The same-origin fixture path and access token for one execution, created by the fixture control helper. Private control credentials stay in Node. |
| `ExecutionPreparation` | JSON data returned by beforeExecution. Fixtures extend static values without replacing keys. The optional transport binds app.fixture to this execution only. |
| `ProjectWorker.env` | Environment values added to this worker’s app process. |
| `ProjectWorker.fixtures` | JSON-safe IDs, paths and other values supplied to browser tests. |
| `ProjectWorker.webServer` | Override the app command, URL or readiness settings for this worker. |
| `ProjectWorker` | Give one worker its own server settings, fixtures and cleanup. Share builds, but isolate databases, queues, files and sessions. |
| `ProjectWorker.drain` | Stop new jobs and wait for this test’s work to finish, even if the last page stays open. Respect cancellation. A failure ends the run and saves results so far. |
| `ProjectWorker.teardown` | Release resources acquired by this worker. Setup teardown runs once after all workers close. |
| `ProjectSetup` | The value returned by the Node setup module. One setup owns CLI-session resources. Each worker owns its private app state. |
| `ProjectSetup.createWorker` | Set up one worker’s resources. Required for parallel runs. Register cleanup with `onCleanup` as you go. |

## App-process fixtures

| API | Use |
| --- | --- |
| `defineFixtureOperations` | Compose named app operations without changing their definitions. Duplicate names fail immediately. |
| `createFixtureController` | Manage one worker’s fixtures. Operations get `(context, input, execution)`. Reset and drain get `(context, execution)`. With reset enabled, app requests start paused. |
| `createFixtureHttpHandler` | Handle fixture POSTs before your Node app. Returns `false` for other paths. Keep it reachable during pauses and keep the token in Node. |
| `connectFixtureControl` | Connect worker setup to your app’s fixture server. `begin` returns fixtures and the browser connection. `drain` returns no data. Calls never retry or follow redirects. |
| `JsonValue` | Use plain JSON with finite numbers, dense arrays and plain objects. Dyno rejects custom serializers and values JSON would drop. |
| `FixtureIdentity` | Run, worker and execution identity supplied by Dyno's coordinator. |
| `FixtureScope` | Execution identity plus its short-lived browser operation capability. Never reuse it across tests or log its token. |
| `FixtureExecution` | Explicit operation identity and cancellation signal. App dependencies arrive separately through the controller context. |
| `FixtureHold` | A pause on new app work. `idle` waits for accepted work to finish. `resume` releases this hold after reset. Resuming one hold must leave any other holds in place. |
| `FixtureOperation` | An app factory or helper with explicit dependencies, JSON input, and execution context. Return browser-safe JSON after committing writes. Your app must still drain any background work. |
| `FixtureController` | Run named fixtures in the app process. Creating the controller can pause app requests. Failed or cancelled preparation/drain leaves them paused. Close it before releasing app dependencies. |

## Code coverage

| API | Use |
| --- | --- |
| `CoverageConfig` | Choose files, reporters and thresholds. Enable with `--coverage` or `enabled`. Use a baseline from the same build to count unvisited files. |
| `CoverageSourceMap` | A version 3 source map from the app's compiler. Include source content to keep the HTML report portable and identify source changes. |
| `CoverageFile` | Istanbul counters and source locations for one JavaScript module. A fresh helper result has zero hits and can be saved in an all-files baseline. |
| `CoverageInstrumentOptions` | JavaScript source, its absolute module filename, and an optional compiler source map. |
| `CoverageInstrumentResult` | Instrumented JavaScript, its composed source map, and the module's zero-hit Istanbul coverage entry. |
| `instrumentCoverage` | In Node, instrument one compiled JavaScript module before bundling. Pass its source map. Your build reads the files and writes the baseline. |
