# Browser setup

Start with Chromium. Dyno includes Playwright Core to launch and control managed browsers. You download the browser once. Your tests and Interactor run in the browser itself.

```sh
npx dyno install                      # Chromium, the default
npx dyno --ui
npx dyno install --browser firefox
npx dyno --browser firefox --ui
npx dyno install --browser webkit
npx dyno --browser webkit
```

Runs never download browsers. On Linux, `dyno install --with-deps` also installs [system dependencies](https://playwright.dev/docs/browsers#install-system-dependencies) and may need administrator access. Use `dyno browsers` to see downloaded builds and paths.

## Choose a browser

| Browser | How to run |
| --- | --- |
| Chromium, Firefox, WebKit | Install its matching build, then use `--browser` |
| Installed Chrome or Edge | `dyno --browser chrome` or `--browser edge` |
| Stock Safari, other browsers and devices | `dyno --manual`, then open the printed URL |

If you need to check Safari, open the test URL in Safari itself. WebKit is useful for catching engine differences, but the two browsers can behave differently. Dyno checks Chrome and Edge at launch. Each managed worker gets a private browser context with screenshot and viewport support.

## Open the URL yourself

Manual runs need no local browser installed. Open the printed URL and click **Start tests** if the popup was blocked. Keep the app and companion windows open. Use `--manual --host 0.0.0.0` to reach Dyno from another device.

Manual runs use the window you opened. A required screenshot fails. An optional one shows up as skipped. If you specify a [viewport size](guide.md#viewport-sizing), it has to match the actual window.

## Native capabilities

Use [native actions](guide.md#native-browser-actions) when you need the browser to handle something like Tab order. Check `app.native.capabilities` if you run the same test in several browsers. If the test requires an unsupported action, Dyno fails it.

| Feature | Chromium / Chrome / Edge | Firefox | WebKit | Manual URL |
| --- | --- | --- | --- | --- |
| Native keys and pointer | Yes | Yes | Yes | Unavailable |
| App HTTP request guard | Yes | Yes | Yes | Unavailable |
| Dialogs and browser console | Yes | Yes | Yes | Unavailable |
| Color scheme and reduced motion | Yes | Yes | Yes | Unavailable |
| Clipboard permission grants | Read/write | Unavailable | Read only | Unavailable |
| Virtual authenticator | Yes | Unavailable | Unavailable | Unavailable |
| App network offline | Yes | Unavailable | Unavailable | Unavailable |

Native state resets between tests. Cookies, storage, and backend cleanup remain your project's responsibility. Chromium offline keeps companion HTTP connected, but can change its `navigator.onLine` too.

Set `browser.locale` and `browser.timezoneId` when creating managed contexts. `browser.deviceScaleFactor` accepts finite values from 1 to 3, including fractional ratios. Set `browser.hasTouch` for touch input, `browser.isMobile` for mobile viewport behavior, and `browser.userAgent` when needed. Firefox does not support `isMobile`. These are browser context settings. They do not reproduce a phone’s OS or hardware.

## Custom executables

Prefer Playwright's matching builds. Use `--browser-path` or `browser.path` for a compatible executable. Dyno passes it to Playwright without scanning application folders. Extra `browser.args` can break automation. Profile and instance flags are reserved because Dyno owns the session.

## Known limits

On macOS, use default headless Chromium for long screenshots. Headed Chromium, Chrome, Edge and custom builds can repeat content in images taller than 16,384 physical pixels. Dyno rejects those captures.

Chromium briefly pauses app JavaScript for full-page and element captures. If you’ve paused in DevTools, resume the app before taking the screenshot.

We test Chromium, Firefox and WebKit on Linux and check macOS locally. Windows, phones and TVs still need verification. Manual browsers need [modern APIs](guide.md#current-limits) and must allow the companion window to open and run in the background.

For launch failures, check `dyno browsers`, then run `dyno doctor` with that browser. Include its diagnostic when reporting a problem. A failed launch is an error. Dyno never silently switches browsers.
