# Dyno

Dyno runs acceptance tests right alongside your app in the browser. [Interactor.js](https://github.com/wwilsman/interactor.js) finds the controls and waits for the result, so each step saves a round trip to Node.

[Write your first test](https://robdel12.github.io/dyno/next/guides/getting-started/) · [How to write a good test](https://robdel12.github.io/dyno/next/guides/philosophy/) · [Move from Playwright](https://robdel12.github.io/dyno/next/guides/playwright/) · [Markdown for agents](https://robdel12.github.io/dyno/next/llms.txt)

## Try it in your app

You’ll need Node 24 or newer. Install from GitHub for the latest changes. Once we publish to npm, you can use `npm install --save-dev @dyno-test/dyno` instead.

```sh
npm install --save-dev github:Robdel12/dyno
npx dyno init
npx dyno install
```

Set your app’s start command and URL in `dyno.config.js`. Then try something you do in the app, like saving a contact.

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

Run `npx dyno` or open the reporter with `npx dyno --ui`. Pick a test and open **Timings** to see where the time went. Add `--watch` to rerun as you edit.

Each test gets a fresh page. You’re still responsible for clearing cookies, storage and database records.

The [guide](docs/guide.md), [browser setup](docs/browsers.md) and [API reference](docs/api.md) come with Dyno. Read [the vision](vision.md) for why the tests run in the browser.

MIT licensed. See [LICENSE](LICENSE).
