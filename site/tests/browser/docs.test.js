import { describe, test } from '@dyno-test/dyno';
import metadata from '../../../package.json' with { type: 'json' };

let releaseVersion = `v${metadata.version}`;
let releasePath = `/dyno/${releaseVersion}/`;

describe('Documentation', () => {
  test('compares runs on the homepage and finds the timing breakdown', async ({ app, I }) => {
    await app.goto('/dyno/next/');
    await app.screenshot('docs-home', { animations: 'disabled' });
    let sheet = I.scope('$(figure[aria-label="Example test runs"])');
    await sheet.click('Compare runs');
    await sheet.find(/The import went from 1.24 s to 180 ms/).rendered();
    await sheet.click('First run');
    await sheet.find(/Select the flat stretch/).rendered();
    await I.click('Explore timings');
    await I.find('$(h1)').text('Understand where time goes');
    await I.scope('$(main)').find(/--repeat 50/).rendered();
  });

  test('keeps the graph and the comparison readable on a small phone', async ({ app, I }) => {
    await app.setViewport({ width: 320, height: 780 });
    await app.goto('/dyno/next/');
    await I.click('Compare runs');
    await I.find('First run').rendered();
    await app.document.fonts.ready;
    await I.assert(() => app.document.documentElement.scrollWidth <= app.window.innerWidth, 'Expected the homepage to fit the screen');
    await I.scope('12 tests @ 1.33 s').assert(({ $ }) => $.scrollWidth <= $.clientWidth, 'Expected the entire chart note to fit');
  });

  test('finds the Playwright migration guide and its limits from the homepage', async ({ app, I }) => {
    await app.goto('/dyno/next/');
    await I.scope('$(main)').click('Move from Playwright');
    await I.find('$(h1)').text('Move from Playwright');
    let guide = I.scope('$(main)');
    await guide.assert(({ $ }) => $.textContent.includes('@playwright/test') && $.textContent.includes('@dyno-test/dyno'));
    await guide.click('Check the limits');
    await I.find('$(h1)').text('Current limits');
  });

  test('reads API copy and the real command flags', async ({ app, I }) => {
    await app.goto('/dyno/next/api/readme/');
    await I.scope('$(main)').click('Application');
    await I.find('$(h1)').text('Application');
    await I.scope('$(main)').find(/Open a page on your app/).rendered();
    await app.screenshot('docs-api-desktop');
    await app.goto('/dyno/next/api/dyno/interfaces/testdescriptor/');
    await I.scope('$(tr:has(#property-skipreason))').assert(({ $ }) => $.textContent.includes('null'));
    await app.goto('/dyno/next/cli/');
    await I.find('$(h1)').text('Commands and flags');
    await I.scope('$(main)').assert(({ $ }) => $.textContent.includes('--workers'));
  });

  test('changes versions and searches inside the frozen release', async ({ app, I }) => {
    await app.goto('/dyno/next/');
    await I.scope('$(main)').assert(({ $ }) => $.textContent.includes('Next-only documentation marker'));
    await I.find(releaseVersion).times(1);
    await I.click(releaseVersion);
    await I.assert(() => app.window.location.pathname === releasePath, 'Expected the frozen release');
    await I.find('Version').value(releasePath);
    await I.scope('$(main)').assert(({ $ }) => !$.textContent.includes('Next-only documentation marker'));
    await I.click('$(button[data-open-modal])');
    await I.scope('$(dialog)').find('Search').then.fill('screenshots');
    await I.find('$(.pagefind-ui__result-link)').rendered();
    await I.assert(() => [...app.document.querySelectorAll('.pagefind-ui__result-link')].every(link => new URL(link.href).pathname.startsWith(releasePath)), 'Expected results from the selected release');
  });

  test('can read property descriptions on a small phone without scrolling sideways', async ({ app, I }) => {
    await app.setViewport({ width: 360, height: 780 });
    await app.goto('/dyno/next/api/dyno/interfaces/application/');
    let article = I.scope('$(main)');
    await article.find(/Read the current app document after navigation/).rendered();
    await article.assert(({ $ }) => {
      let tables = [...$.querySelectorAll('table')];
      return tables.length > 0 && tables.every(table => table.scrollWidth <= table.clientWidth);
    }, 'Expected the type and description to fit together');
  });

  test('can read and navigate on a phone viewport', async ({ app, I }) => {
    await app.setViewport({ width: 390, height: 844 });
    await app.goto('/dyno/next/guides/getting-started/');
    await I.find('$(h1)').text('Write your first test');
    await I.find('$(#docs-version)').visible();
    await app.screenshot('docs-mobile-content');
    await I.assert(() => app.document.documentElement.scrollWidth <= app.window.innerWidth, 'Expected the page to fit the viewport');
    await I.click('$(button[popovertarget="starlight__sidebar"])');
    await I.find('Write tests').visible();
    await app.screenshot('docs-mobile');
    await I.click('Move from Playwright');
    await I.find('$(h1)').text('Move from Playwright');
    await I.assert(() => app.document.documentElement.scrollWidth <= app.window.innerWidth, 'Expected the comparison to fit the viewport');
  });
});
