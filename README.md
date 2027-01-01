# Dyno

Dyno runs acceptance tests in your browser. Write the steps someone takes in your app, then check what changed for them. [Interactor.js](https://github.com/wwilsman/interactor.js) finds controls and waits for the result right there in the browser.

[Write your first test](https://robdel12.github.io/dyno/next/guides/getting-started/) · [How to write a good test](https://robdel12.github.io/dyno/next/guides/philosophy/) · [Move from Playwright](https://robdel12.github.io/dyno/next/guides/playwright/) · [Markdown for agents](https://robdel12.github.io/dyno/next/llms.txt)

## Try it in your app

You'll need Node 24+. For unreleased changes, including builds before the first npm release, use `npm install --save-dev github:Robdel12/dyno` in place of the first command.

```sh
npm install --save-dev @dyno-test/dyno
npx dyno init
npx dyno install
```

Set your app’s command and URL in `dyno.config.js`. Replace the starter test with a workflow from your app. Here’s one for a contact form.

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

Run `npx dyno` for headless tests or `npx dyno --ui` to inspect the app. Add `--watch` to rerun edits. Commit your lockfile to keep the tested Dyno revision. Each test gets fresh documents. Your app still needs to reset cookies, storage and database records.

The [guide](docs/guide.md), [browser setup](docs/browsers.md) and [API reference](docs/api.md) come with Dyno. Read [the vision](vision.md) for why the tests run in the browser.

MIT licensed. See [LICENSE](LICENSE).
