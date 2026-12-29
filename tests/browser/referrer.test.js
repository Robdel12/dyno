import { test } from 'node:test';
import assert from 'node:assert/strict';
import { project } from '../helpers/project.js';

test('app navigation keeps the test URL private and preserves link referrers', async t => {
  let fixture = await project(t, {
    source: `
describe('Analytics', () => {
  test('tracks a visitor from the landing page', async ({ app, I }) => {
    await app.goto('/referrer');
    let serverReferrer = () => app.document.querySelector('output').textContent;
    if (app.document.referrer || serverReferrer())
      throw new Error('Unexpected landing page referrer ' + (app.document.referrer || serverReferrer()));
    let landing = app.window.location.href;
    await I.click('View details');
    await I.find('$(h1)').text('Details');
    if (app.document.referrer !== landing) throw new Error('The link lost its landing page referrer');
    if (new URL(serverReferrer()).pathname !== '/referrer')
      throw new Error('Unexpected link referrer at the app server');
  });
});`,
  });
  let result = await fixture.run().completion;
  assert.equal(result.code, 0, result.stderr + result.stdout);
  assert.equal(result.summary.passed, 1);
});
