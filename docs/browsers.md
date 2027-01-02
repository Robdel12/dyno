# Browser setup

Start with Chromium. Dyno uses Playwright Core to launch it. Your tests run in the browser.

```sh
npx dyno install
npx dyno --ui
```

You only need to install each build once. Run `npx dyno browsers` to see what’s installed and where. On Linux, add `--with-deps` to `dyno install` for [system dependencies](https://playwright.dev/docs/browsers#install-system-dependencies). You may need admin access.

## Choose a browser

| Browser | Install | Run |
| --- | --- | --- |
| Chromium | `dyno install` | `dyno` |
| Firefox | `dyno install --browser firefox` | `dyno --browser firefox` |
| WebKit | `dyno install --browser webkit` | `dyno --browser webkit` |
| Chrome or Edge | Use your local install | `dyno --browser chrome` or `dyno --browser edge` |
| Safari or another device | Use the browser on that device | `dyno --manual` |

WebKit can catch engine differences. If you need to know what happens in Safari, run the test in Safari.

## Open the URL yourself

Run `npx dyno --manual` and open the URL it prints. Add `--host 0.0.0.0` to try it on another device. If the popup gets blocked, click **Start tests**. Keep both windows open.

In manual mode, a required screenshot fails and an optional one gets skipped. Any [viewport size](guide.md#viewport-sizing) you set has to match the window.

## Native capabilities

Each managed worker gets a private browser context. Use [native actions](guide.md#native-browser-actions) for things like checking Tab order. Check `app.native.capabilities` before using an action that’s optional for your test. Unsupported actions fail.

| Feature | Chromium / Chrome / Edge | Firefox | WebKit | Manual URL |
| --- | --- | --- | --- | --- |
| Native keys and pointer | Yes | Yes | Yes | Unavailable |
| App HTTP request guard | Yes | Yes | Yes | Unavailable |
| Dialogs and browser console | Yes | Yes | Yes | Unavailable |
| Color scheme and reduced motion | Yes | Yes | Yes | Unavailable |
| Clipboard permission grants | Read/write | Unavailable | Read only | Unavailable |
| Virtual authenticator | Yes | Unavailable | Unavailable | Unavailable |
| App network offline | Yes | Unavailable | Unavailable | Unavailable |

Dyno resets native settings between tests. You still need to clear cookies, storage and app data. In Chromium, going offline keeps the companion window’s HTTP connection open but can change its `navigator.onLine`.

## Try a different device

Set `browser.locale`, `browser.timezoneId` and `browser.userAgent` in your config. For a higher pixel density, set `browser.deviceScaleFactor` between 1 and 3. Fractions work too.

Use `browser.hasTouch` for touch input and `browser.isMobile` for a mobile viewport. Firefox doesn’t support `isMobile`. To check the actual hardware or OS, open the manual URL on the device.

## Custom executables

Stick with the matching Playwright build when you can. To try another executable, set `--browser-path` or `browser.path`. Extra `browser.args` can break automation. Dyno reserves profile and instance flags so it can manage the session.

## Known limits

On macOS, use the default headless Chromium for tall screenshots. Headed Chromium, Chrome, Edge and custom builds can repeat content past 16,384 physical pixels, so Dyno rejects those captures.

Chromium briefly pauses app JavaScript for full-page and element screenshots. If you’re paused in DevTools, resume first.

We test Chromium, Firefox and WebKit on Linux and check macOS locally. We haven’t verified Windows, phones or TVs yet. Manual browsers need [modern APIs](guide.md#current-limits) and must let the companion window run in the background.

If a browser won’t launch, Dyno stops. Check `dyno browsers`, then run `dyno doctor` with the same browser and share the output when you report the problem.
