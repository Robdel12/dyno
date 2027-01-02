/**
 * @guide getting-started Write your first test
 * Pick a form in your app. We’ll fill it out, save it and check what shows up.
 *
 * ## Install Dyno
 *
 * You’ll need Node 24 or newer. If your app sets `"type": "commonjs"`, put the tests and config in a separate ES module package.
 *
 * ```sh
 * npm install --save-dev github:Robdel12/dyno
 * ```
 *
 * Now create the starter files and install Chromium.
 *
 * ```sh
 * npx dyno init
 * npx dyno install
 * ```
 *
 * `init` creates `dyno.config.js` and `tests/browser/home.test.js`. It stops if either file exists. Commit your lockfile.
 *
 * ## Point it at your app
 *
 * In `dyno.config.js`, use your usual dev command and the URL it prints.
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
 * Already running the app locally? `reuseExistingServer` lets Dyno use it and leave it running.
 *
 * ## Test the result
 *
 * The starter looks for “Welcome”. Replace `tests/browser/home.test.js` with your own test. Here’s one for a contact form.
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
 * `I` is [Interactor.js](guide.md#interact-with-the-app). It finds the field by its label and waits for “Contact saved” to appear. Await each action and assertion.
 *
 * ## Run it
 *
 * ```sh
 * npx dyno doctor
 * npx dyno --ui
 * ```
 *
 * `doctor` checks your setup. `--ui` lets you watch the test. Try changing “Contact saved” to something wrong. Read the failure, then change it back.
 *
 * Run `npx dyno` for a headless run. Next up, [what should you assert?](guide.md#how-to-write-a-good-test)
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
