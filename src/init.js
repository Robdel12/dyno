/**
 * @guide getting-started Write your first test
 * Pick one thing that already works in your app. We’ll save a contact and check the confirmation. You can follow along with any form that has a label, a button and a visible result.
 *
 * ## Install Dyno
 *
 * You’ll need Node 24 or newer and a project that can load ES modules. If your package explicitly sets `"type": "commonjs"`, put the tests and config in a separate ES module package.
 *
 * Install Dyno as a dev dependency. The next version uses GitHub. Tagged releases use the matching npm package.
 *
 * ```sh
 * npm install --save-dev github:Robdel12/dyno
 * ```
 *
 * Once you’ve installed Dyno, create the starter files and download Chromium.
 *
 * ```sh
 * npx dyno init
 * npx dyno install
 * ```
 *
 * `init` creates `dyno.config.js` and `tests/browser/home.test.js`. If either file exists, it stops before writing anything. Commit your lockfile so everyone gets the same version.
 *
 * ## Point it at your app
 *
 * In `dyno.config.js`, use the command you normally run and the URL it prints. For example, if your dev server listens on port 5173, change the port below.
 *
 * ```js
 * export default {
 *   testDir: 'tests/browser',
 *   webServer: {
 *     command: 'npm run dev',
 *     url: 'http://127.0.0.1:3000',
 *     reuseExistingServer: !process.env.CI,
 *   },
 * };
 * ```
 *
 * Dyno starts the server for you. If you already have it running locally, `reuseExistingServer` lets Dyno use it and leave it running afterward.
 *
 * ## Test the result
 *
 * The starter looks for “Welcome” on your home page. Change that text to something your app shows, or replace `tests/browser/home.test.js` with a workflow like this one. Update the route, field label and confirmation to match your app.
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
 * `app.goto` opens the page. `I` is your Interactor. It finds the field by its label and waits for the confirmation after you click Save. Await every action and assertion so the test can’t finish before the work does.
 *
 * ## Run it
 *
 * ```sh
 * npx dyno doctor
 * npx dyno --ui
 * ```
 *
 * `doctor` checks your config, bundle and browser setup. With `--ui` you can watch the test run. Change the expected confirmation to something you know is wrong, rerun and read the failure. Put it back and check that the test passes.
 *
 * Use `npx dyno` for a headless run. Next, [choose what to assert](guide.md#how-to-write-a-good-test) or [learn how to find controls](guide.md#interact-with-the-app).
 */

import { access, mkdir, unlink, writeFile, readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

let scaffold = Object.freeze([
  Object.freeze({
    path: 'dyno.config.js',
    contents: `export default {
  testDir: 'tests/browser',
  webServer: {
    command: 'npm run dev',
    url: 'http://127.0.0.1:3000',
    reuseExistingServer: !process.env.CI
  }
};
`
  }),
  Object.freeze({
    path: 'tests/browser/home.test.js',
    contents: `import { describe, test } from '@dyno-test/dyno';

describe('Application', () => {
  test('opens the application', async ({ app, I }) => {
    await app.goto('/');
    await I.find('Welcome').visible();
  });
});
`
  })
]);

export async function initializeProject(root) {
  let metadata;
  try {
    metadata = JSON.parse(await readFile(resolve(root, 'package.json'), 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw new Error(`Cannot read package.json: ${error.message}`);
  }
  if (metadata?.type === 'commonjs')
    throw new Error(
      'Dyno config uses ES modules. Set package.json type to module or keep Dyno in a separate ES module package before running init.'
    );
  let command = metadata?.scripts?.dev ? 'npm run dev' : metadata?.scripts?.start ? 'npm start' : 'npm run dev';
  let files = scaffold.map((file) => ({
    ...file,
    contents: file.contents.replace('npm run dev', command),
    absolutePath: resolve(root, file.path)
  }));
  for (let file of files) {
    try {
      await access(file.absolutePath);
      throw new Error(`Refusing to overwrite ${file.path}.`);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  let created = [];
  try {
    for (let file of files) {
      await mkdir(dirname(file.absolutePath), { recursive: true });
      await writeFile(file.absolutePath, file.contents, { flag: 'wx' });
      created = [...created, file.absolutePath];
    }
  } catch (error) {
    await Promise.all(created.map((path) => unlink(path)));
    throw error;
  }
}
