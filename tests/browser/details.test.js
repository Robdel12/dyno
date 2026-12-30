import assert from 'node:assert/strict';
import { test } from 'node:test';
import { project } from '../helpers/project.js';

test('collapsing a menu hides its choices but keeps the summary available', { timeout: 90000 }, async t => {
  let fixture = await project(t, { source: `
    describe('Workspace menu', () => {
      test('closes and reopens the menu with a nested section expanded', async ({ app, I }) => {
        await app.goto('/');
        app.document.body.innerHTML = \`
          <details>
            <summary><span>Workspaces</span></summary>
            <form><button>Switch workspace</button></form>
            <details open><summary>More</summary><a href="/other">Manage workspaces</a></details>
          </details>\`;
        let menu = I.scope('$(body > details)');
        await menu.click('Workspaces');
        await menu.find('Switch workspace').visible();
        await menu.find('Manage workspaces').rendered();
        await menu.click('Workspaces');
        await menu.assert.property('open', false);
        await menu.find('$(form button)').not.rendered();
        await menu.find('$(details[open] > summary)').not.rendered();
        await menu.find('$(a)').not.rendered();
        await menu.find('Workspaces').rendered();
        await menu.find('Workspaces').visible();
        await menu.click('Workspaces');
        await menu.find('Switch workspace').rendered();
        await menu.find('Manage workspaces').visible();
      });
    });` });
  let result = await fixture.run().completion;
  let failure = result.events.find(event => event.type === 'test' && event.error);
  assert.equal(result.code, 0, failure?.error.message ?? result.stderr + result.stdout);
  assert.equal(result.summary.passed, 1);
});
