import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { PNG } from 'pngjs';
import { chromium } from 'playwright-core';
import { project, exec } from '../helpers/project.js';

let name = process.env.DYNO_CAPTURE_BROWSER ?? 'chromium';
let managedOptions = {
  timeout: 90000,
};
let browser = {
  name,
  ...(process.env.DYNO_CAPTURE_PATH ? { path: process.env.DYNO_CAPTURE_PATH } : {}),
};

test('full-page and offscreen captures preserve app resize state and restore interaction', managedOptions, async t => {
  let fixture = await project(t, {
    config: { browser: { ...browser, deviceScaleFactor: 1.5 }, viewport: { width: 800, height: 600 } },
    source: `
describe('Responsive captures', () => {
  test('keeps the app at its real viewport throughout capture', async ({ app, I }) => {
    await app.goto('/capture-responsive');
    for (let index = 0; index < 2; index++) {
      await app.screenshot('record ' + index, { fullPage: true });
      await I.find('$(#viewport-history)').text('Smallest viewport: 800');
    }
    await app.screenshot('offscreen panel', { element: app.document.querySelector('#offscreen') });
    await I.find('$(#viewport-history)').text('Smallest viewport: 800');
    await I.type('After capture').into('$(input[name=name])');
    await I.click('Save');
    await I.find('$([role=status])').text('Saved After capture · 1');
    await app.setViewport({ width: 390, height: 844 });
    await I.find('$(#viewport-history)').text('Smallest viewport: 390');
    await app.screenshot('narrow record', { fullPage: true });
    await app.setViewport({ width: 800, height: 600 });
    await app.screenshot('wide record again', { fullPage: true });
  });
});`,
  });
  let result = await fixture.run().completion;
  assert.equal(result.code, 0, result.stdout + result.stderr);
  let attachments = result.events.filter(event => event.type === 'attachment').map(event => event.attachment);
  assert.equal(attachments.length, 5);
  for (let attachment of attachments) {
    let image = PNG.sync.read(await readFile(attachment.path));
    if (attachment.name === 'offscreen panel') {
      assert.deepEqual([image.width, image.height], [150, 120]);
      assert.deepEqual([...image.data.subarray(0, 4)], [0, 255, 255, 255]);
    } else {
      assert.deepEqual([image.width, image.height], [attachment.viewport.width * 1.5, 3600]);
      for (let [index, color] of [[180, 40, 90], [20, 160, 80], [20, 60, 140], [210, 130, 20]].entries()) {
        let offset = ((index * 600 + 500) * 1.5 * image.width + 10) * 4;
        assert.deepEqual([...image.data.subarray(offset, offset + 4)], [...color, 255]);
      }
    }
  }
});

test('a full-page Chromium screenshot includes every pixel of a decoded image', {
  ...managedOptions,
  skip: name !== 'chromium' || Boolean(process.env.DYNO_CAPTURE_PATH),
}, async t => {
  let viewport = { width: 1920, height: 1080 };
  let left = 480;
  let top = 126;
  let picture = new PNG({ width: 1280, height: 720 });
  picture.data.fill(255);
  let src = 'data:image/png;base64,' + PNG.sync.write(picture, { colorType: 2 }).toString('base64');
  let fixture = await project(t, {
    config: {
      browser: { name, args: ['--slow-down-raster-scale-factor=25', '--num-raster-threads=1'] },
      viewport,
    },
    source: `
describe('Image viewer', () => {
  test('captures a decoded image against the dark viewer', async ({ app, I }) => {
    await app.goto('/visual');
    let document = app.document;
    document.body.style.cssText = 'margin:0;background:#121417';
    let image = document.createElement('img');
    image.alt = 'Current image';
    image.decoding = 'async';
    image.style.cssText = 'position:absolute;left:${left}px;top:${top}px';
    image.src = ${JSON.stringify(src)};
    document.body.replaceChildren(image);
    await I.find('$(img)').rendered();
    await image.decode();
    await app.screenshot('Current image', { fullPage: true, animations: 'disabled', caret: 'hide' });
  });
});`,
  });
  let result = await fixture.run().completion;
  assert.equal(result.code, 0, result.stdout + result.stderr);
  let attachment = result.events.find(event => event.type === 'attachment')?.attachment;
  assert.ok(attachment, 'Dyno did not save the screenshot.');
  let screenshot = PNG.sync.read(await readFile(attachment.path));
  assert.deepEqual([screenshot.width, screenshot.height], [viewport.width, viewport.height]);
  let whiteRow = Buffer.alloc(picture.width * 4, 255);
  for (let y = top; y < top + picture.height; y++) {
    let offset = (y * screenshot.width + left) * 4;
    let row = screenshot.data.subarray(offset, offset + whiteRow.length);
    assert.ok(row.equals(whiteRow), `The screenshot lost image pixels on row ${y}.`);
  }
});

test('full-page images preserve content beyond 16384 device pixels without resizing', managedOptions, async t => {
  let colors = [[180, 40, 90], [20, 160, 80], [20, 60, 140], [210, 130, 20],
    [90, 30, 160], [30, 170, 180], [190, 70, 30], [60, 110, 50]];
  let source = `
describe('Long-page pixels', () => {
  test('captures every part of the record', async ({app, I}) => {
    await app.goto('/visual');
    app.document.documentElement.style.cssText = 'margin:0;padding:0;scrollbar-width:none';
    app.document.body.style.cssText = 'margin:0;padding:0;width:393px';
    let bands = ${JSON.stringify(colors)}.map(color => {
      let band = app.document.createElement('section');
      band.style.cssText = 'height:1000px;background:rgb(' + color.join(',') + ')';
      return band;
    });
    app.document.body.replaceChildren(...bands);
    await app.screenshot('complete long record', {fullPage:true});
    await I.assert(() => app.window.innerWidth === 393 && app.window.innerHeight === 727 && app.window.scrollY === 0);
  });
});`;
  let config = { browser: { ...browser, deviceScaleFactor: 2.75 }, viewport: { width: 393, height: 727 } };
  let fixture = await project(t, { config, source });
  let result = await fixture.run().completion;
  assert.equal(result.code, 0, result.stdout + result.stderr);
  let attachment = result.events.find(event => event.type === 'attachment').attachment;
  let image = PNG.sync.read(await readFile(attachment.path));
  assert.ok(image.height > 16384);
  assert.ok(Math.abs(image.width - 393 * 2.75) <= 1);
  assert.ok(Math.abs(image.height - 8000 * 2.75) <= 1);
  for (let [index, color] of colors.entries()) {
    let offset = (Math.round((index * 1000 + 500) * 2.75) * image.width + 10) * 4;
    assert.deepEqual([...image.data.subarray(offset, offset + 4)], [...color, 255], `Missing page content in band ${index + 1}`);
  }
  if (process.platform === 'darwin' && name === 'chromium') {
    let unsupported = await fixture.run(['--browser-path', chromium.executablePath()]).completion;
    assert.equal(unsupported.summary?.failed, 1, unsupported.stdout + unsupported.stderr);
    assert.match(unsupported.events.find(event => event.type === 'test').error.message, /16384 physical pixels/);
    assert.equal(unsupported.events.some(event => event.type === 'attachment'), false);
    let fractional = await project(t, {
      config: { ...config, browser: { ...browser, path: chromium.executablePath(), deviceScaleFactor: 16384.25 / 8000 } },
      source,
    });
    let boundary = await fractional.run().completion;
    assert.equal(boundary.summary?.failed, 1, boundary.stdout + boundary.stderr);
    assert.match(boundary.events.find(event => event.type === 'test').error.message, /16384 physical pixels/);
    assert.equal(boundary.events.some(event => event.type === 'attachment'), false);
  }
});

test(
  'managed capture saves real app pixels after local actions and responsive resize',
  managedOptions,
  async (t) => {
    let fixture = await project(t, {
      config: { browser, viewport: { width: 800, height: 600 } },
      source: `
describe('Workflow', () => {
test('saves the actual app', async ({ app, I }) => {
  await app.goto('/visual');
  await I.type('Robert').into('$(input[name=name])');
  await I.click('Save');
  await I.find('$([role=status])').text('Saved Robert · 1');
  let original = app.document;
  let image = await app.screenshot('saved contact');
  await I.assert(() => image.status === 'captured' && image.viewport.width === 800);
  await app.setViewport({ width: 390, height: 844 });
  await I.assert(
    () =>
      app.window.innerWidth === 390 &&
      app.window.innerHeight === 844 &&
      app.window.matchMedia('(max-width:500px)').matches
  );
  await I.assert(() => app.document === original, 'Resize replaced the app');
  await I.find('$([role=status])').text('Saved Robert · 1');
  await app.screenshot('narrow contact');
});
test('starts the next test with configured dimensions', async ({ app, I }) => {
  await app.goto('/visual');
  await I.assert(() => app.window.innerWidth === 800 && app.window.innerHeight === 600);
});

});`,
    });
    let result = await fixture.run().completion;
    assert.equal(result.code, 0, result.stdout + result.stderr);
    assert.equal(result.summary?.passed, 2);
    assert.equal(result.events.find(event => event.type === 'browser-stopped')?.graceful, true, result.stdout + result.stderr);
    let measured = result.events.filter(event => event.type === 'test').flatMap(test => test.timings?.entries ?? []);
    assert.ok(measured.some(entry => entry.kind === 'screenshot' && entry.status === 'passed'));
    assert.ok(measured.some(entry => entry.kind === 'viewport' && entry.status === 'passed'));
    let attachments = result.events
      .filter((event) => event.type === 'attachment')
      .map((event) => event.attachment);
    assert.equal(attachments.length, 2);
    for (let [index, attachment] of attachments.entries()) {
      let image = PNG.sync.read(await readFile(attachment.path));
      let ratio = attachment.pixelRatio;
      assert.equal(image.width, (index ? 390 : 800) * ratio);
      assert.equal(image.height, (index ? 844 : 600) * ratio);
      let pixel = (x, y) => [
        ...image.data.subarray(
          (Math.round(y * ratio) * image.width + Math.round(x * ratio)) * 4,
          (Math.round(y * ratio) * image.width + Math.round(x * ratio)) * 4 + 4,
        ),
      ];
      assert.deepEqual(pixel(10, 10), [30, 70, 210, 255]);
      assert.deepEqual(pixel(200, 300), [20, 150, 80, 255]);
      assert.equal(attachment.browser.provider, 'playwright');
    }
    assert.equal(result.events.find((event) => event.type === 'test').attachments.length, 2);
    assert.equal(
      (await readdir(join(fixture.directory, '.dyno/artifacts'))).some((file) => file.endsWith('.partial')),
      false,
    );
    await assert.rejects(fetch(`http://127.0.0.1:${fixture.port}`));
  },
);

test(
  'navigation discards a real staged screenshot instead of attaching another document',
  managedOptions,
  async (t) => {
    let fixture = await project(t, {
      config: { browser },
      source: `
describe('Workflow', () => {
test('rejects capture after document navigation', async ({ app, I }) => {
  await app.goto('/visual');
  let whenControlled = (realm) =>
    realm.navigator.serviceWorker.controller
      ? Promise.resolve()
      : new Promise((resolve) =>
          realm.navigator.serviceWorker.addEventListener('controllerchange', resolve, {
            once: true
          })
        );
  let controlled = Promise.all([whenControlled(window), whenControlled(window.top)]);
  let registration = await navigator.serviceWorker.register('/capture-gate.js', { scope: '/' });
  await navigator.serviceWorker.ready;
  await controlled;
  let capture = app.screenshot('navigation race').then(
    () => ({ accepted: true }),
    (error) => ({ error: error.message })
  );
  await app.request('/api/capture-staged');
  await app.goto('/other');
  await app.request('/api/release-capture', { method: 'POST' });
  let result = await capture;
  await I.assert(
    () => !result.accepted && /navigated|changed|stale|ended/.test(result.error),
    'A stale screenshot was accepted'
  );
  await I.find('Other page').visible();
  await registration.unregister();
});

});`,
    });
    let result = await fixture.run().completion;
    assert.equal(result.code, 0, result.stdout + result.stderr);
    assert.equal(
      result.events.some((event) => event.type === 'attachment'),
      false,
    );
    assert.deepEqual(await readdir(join(fixture.directory, '.dyno/artifacts')), []);
  },
);

test(
  'an optional image still fails when a connected provider cannot save its artifact',
  managedOptions,
  async (t) => {
    let fixture = await project(t, {
      config: { browser },
      files: { '.dyno/artifacts': 'a file blocking artifact storage' },
      source: `
describe('Workflow', () => {
test('does not hide a storage failure', async ({ app }) => {
  await app.goto('/visual');
  await app.screenshot('cannot save', { optional: true });
});

});`,
    });
    let result = await fixture.run().completion;
    assert.equal(result.code, 1, result.stdout + result.stderr);
    assert.equal(result.summary?.failed, 1);
    assert.match(result.events.find((event) => event.type === 'test').error.message, /EEXIST|ENOTDIR/);
    assert.equal(
      result.events.some((event) => event.type === 'attachment'),
      false,
    );
  },
);

test(
  'an ordinary join cannot borrow the managed browser or determine its CLI result',
  managedOptions,
  async (t) => {
    let fixture = await project(t, {
      config: { browser },
      source: `
describe('Workflow', () => {
test('keeps managed capture bound to this browser', async ({ app, I }) => {
  await app.goto('/visual');
  let joined = await (await app.request('/__dyno__/capture', { method: 'POST' })).json();
  await I.assert(() => joined.capabilities.screenshot === false);
  let runId = new URLSearchParams(location.search).get('run');
  let borrowed = await app.request('/__dyno__/operations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      runId,
      connectionKey: joined.connectionKey,
      operation: 'screenshot',
      name: 'borrowed'
    })
  });
  await I.assert(() => borrowed.status === 403, 'Manual browser borrowed another run');
  let forged = await app.request('/__dyno__/events', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      runId,
      connectionKey: joined.connectionKey,
      type: 'fatal',
      error: { message: 'forged result' }
    })
  });
  await I.assert(() => forged.status === 403, 'A manual join changed the managed result');
  let manualStart = await app.request('/__dyno__/events', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      runId: joined.runId,
      connectionKey: joined.connectionKey,
      type: 'start',
      tests: [{ id: JSON.stringify(['manual', 'Manual', 'manual companion']), name: 'manual companion', file: 'manual', suites: ['Manual'], index: 0, skipReason: null }]
    })
  });
  await I.assert(() => manualStart.ok, 'The independent manual catalog was rejected');
  let assigned = await app.request('/__dyno__/assignment', {
    method:'POST', headers:{'Content-Type':'application/json'},
    body:JSON.stringify({runId:joined.runId,connectionKey:joined.connectionKey,requestId:'manual-case'})
  });
  await I.assert(() => assigned.ok, 'The manual browser could not claim its own test');
  let {assignment} = await assigned.json();
  let manualResult = await app.request('/__dyno__/events', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      runId: joined.runId,
      connectionKey: joined.connectionKey,
      executionId: assignment.id,
      type: 'test',
      index: 0,
      name: 'manual companion',
      testId: JSON.stringify(['manual', 'Manual', 'manual companion']),
      status: 'passed'
    })
  });
  await I.assert(() => manualResult.ok, 'The manual result was rejected');
  await app.request('/__dyno__/events', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      runId: joined.runId,
      connectionKey: joined.connectionKey,
      type: 'complete'
    })
  });
  await app.screenshot('owned image');
});

});`,
    });
    let result = await fixture.run().completion;
    assert.equal(result.code, 0, result.stdout + result.stderr);
    let completions = result.events.filter((event) => event.type === 'complete');
    assert.equal(completions.length, 2);
    assert.equal(result.events.filter((event) => event.type === 'attachment').length, 1);
    assert.equal(
      result.events.findLast((event) => event.type === 'test').name,
      'keeps managed capture bound to this browser',
    );
    assert.ok(result.events.every((event) => !('connectionKey' in event)));
  },
);

test(
  'managed Playwright capture records actual device pixels at DPR 2',
  managedOptions,
  async (t) => {
    let fixture = await project(t, {
      config: { browser: { ...browser, deviceScaleFactor: 2 }, viewport: { width: 320, height: 240 } },
      source: `
describe('Workflow', () => {
test('captures device pixels', async ({ app }) => {
  await app.goto('/visual');
  await app.screenshot('retina viewport');
});

});`,
    });
    let result = await fixture.run().completion;
    assert.equal(result.code, 0, result.stdout + result.stderr);
    let attachment = result.events.find((event) => event.type === 'attachment').attachment;
    let image = PNG.sync.read(await readFile(attachment.path));
    assert.equal(image.width, 640);
    assert.equal(image.height, 480);
    assert.equal(attachment.pixelRatio, 2);
  },
);

test(
  'WebKit element capture preserves painted fractional device-pixel edges',
  { ...managedOptions, skip: name !== 'webkit' },
  async (t) => {
    let fixture = await project(t, {
      config: { browser: { ...browser, deviceScaleFactor: 2.75 }, viewport: { width: 800, height: 600 } },
      source: `
describe('Fractional element capture', () => {
test('saves every painted edge', async ({ app }) => {
  await app.goto('/visual');
  app.document.documentElement.style.cssText = 'margin:0;padding:0;scrollbar-width:none;background:white';
  app.document.body.style.cssText = 'margin:0;padding:0;width:800px;height:600px;background:white';
  let element = app.document.createElement('div');
  element.style.cssText = 'position:absolute;box-sizing:border-box;left:11.125px;top:21.125px;width:30.75px;height:22.75px;background:rgb(255,240,100);border:1px solid;border-color:rgb(255,0,0) rgb(0,0,255) rgb(0,200,0) rgb(0,0,0)';
  app.document.body.replaceChildren(element);
  await app.screenshot('fractional painted element', { element });
});
});`,
    });
    let result = await fixture.run().completion;
    assert.equal(result.code, 0, result.stdout + result.stderr);
    let attachment = result.events.find(event => event.type === 'attachment').attachment;
    let image = PNG.sync.read(await readFile(attachment.path));
    assert.deepEqual([image.width, image.height], [86, 64]);
    assert.equal(attachment.width, image.width);
    assert.equal(attachment.height, image.height);
    assert.equal(attachment.pixelRatio, 2.75);
    let pixel = (x, y) => [...image.data.subarray((y * image.width + x) * 4, (y * image.width + x) * 4 + 4)];
    assert.notDeepEqual(pixel(85, 10), [255, 255, 255, 255], 'The rightmost painted column was lost');
    assert.notDeepEqual(pixel(10, 63), [255, 255, 255, 255], 'The bottom painted row was lost');
  },
);

test(
  'WebKit viewport, full-page and masked captures preserve fractional device-pixel bounds',
  { ...managedOptions, skip: name !== 'webkit' },
  async (t) => {
    let fixture = await project(t, {
      config: { browser: { ...browser, deviceScaleFactor: 1.25 }, viewport: { width: 803, height: 601 } },
      source: `
describe('Fractional page capture', () => {
test('keeps partial edge pixels while masking the app', async ({ app }) => {
  await app.goto('/visual');
  app.document.documentElement.style.cssText = 'margin:0;padding:0;scrollbar-width:none;background:rgb(20,160,80)';
  app.document.body.style.cssText = 'margin:0;padding:0;width:803px;height:701px;background:rgb(20,160,80)';
  let secret = app.document.createElement('div');
  secret.style.cssText = 'position:absolute;left:20px;top:20px;width:20px;height:20px;background:rgb(200,10,20)';
  app.document.body.replaceChildren(secret);
  await app.screenshot('fractional viewport');
  await app.screenshot('fractional full page', { fullPage: true });
  await app.screenshot('fractional masked viewport', { mask: [secret], maskColor: '#112233' });
});
});`,
    });
    let result = await fixture.run().completion;
    assert.equal(result.code, 0, result.stdout + result.stderr);
    let attachments = result.events.filter(event => event.type === 'attachment').map(event => event.attachment);
    assert.equal(attachments.length, 3);
    let images = await Promise.all(attachments.map(async attachment => PNG.sync.read(await readFile(attachment.path))));
    for (let [index, image] of images.entries()) {
      assert.deepEqual([image.width, image.height], [1004, index === 1 ? 877 : 752]);
      assert.equal(attachments[index].width, image.width);
      assert.equal(attachments[index].height, image.height);
      assert.equal(attachments[index].pixelRatio, 1.25);
    }
    let pixel = (image, x, y) => [...image.data.subarray((y * image.width + x) * 4, (y * image.width + x) * 4 + 4)];
    assert.deepEqual(pixel(images[0], 10, 750), [20, 160, 80, 255], 'The last fully covered viewport row must stay painted');
    let edge = pixel(images[0], 10, 751);
    // WebKit can paint partial alpha or leave this fractional row transparent.
    if (edge[3] > 0)
      assert.ok(edge[1] > edge[2] && edge[2] > edge[0], 'A painted fractional edge must keep its green background');
    assert.deepEqual(pixel(images[2], 10, 751), edge, 'Masking changed the partial viewport edge');
    assert.deepEqual(pixel(images[0], 37, 37), [200, 10, 20, 255]);
    assert.deepEqual(pixel(images[2], 37, 37), [17, 34, 51, 255]);
    assert.deepEqual(pixel(images[1], 10, 875), [20, 160, 80, 255]);
  },
);

test(
  'a managed provider process crash fails clearly and releases owned resources',
  { ...managedOptions, skip: managedOptions.skip || process.platform === 'win32' },
  async (t) => {
    let fixture = await project(t, {
      config: { browser },
      source: `
describe('Workflow', () => {
test('waits for a provider failure', async ({ app }) => {
  await app.goto('/');
  await new Promise(() => {});
});

});`,
    });
    let session = fixture.run();
    await session.waitForEvent('start');
    let { stdout } = await exec('ps', ['-axo', 'pid=,ppid=,command=']);
    let worker = stdout
      .split('\n')
      .map((line) => line.trim().split(/\s+/))
      .find(
        ([pid, parent, ...command]) =>
          Number(parent) === session.child.pid && command.join(' ').endsWith('/src/providers/worker.js'),
      );
    assert.ok(worker, 'Expected an owned provider worker');
    let processes = stdout.split('\n').map((line) => line.trim().split(/\s+/));
    let ownedPids = new Set([session.child.pid]);
    for (let size = -1; size !== ownedPids.size;) {
      size = ownedPids.size;
      for (let [pid, parent] of processes) if (ownedPids.has(Number(parent))) ownedPids.add(Number(pid));
    }
    assert.ok(ownedPids.size > 3, 'Expected the CLI, app, IPC worker and real browser processes');
    process.kill(Number(worker[0]), 'SIGKILL');
    let result = await session.completion;
    assert.equal(result.code, 1, result.stdout + result.stderr);
    assert.match(result.stderr, /disconnected/);
    assert.deepEqual(result.events.filter(event => event.type === 'error' && event.phase === 'cleanup'), [], result.stdout + result.stderr);
    assert.equal(result.events.find(event => event.type === 'browser-stopped')?.graceful, false);
    await assert.rejects(fetch('http://127.0.0.1:' + fixture.port));
    for (let pid of ownedPids) {
      assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' }, `Owned process ${pid} survived cleanup`);
    }
  },
);

test(
  'interrupting after persistence removes an unacknowledged image and closes the browser',
  managedOptions,
  async (t) => {
    let fixture = await project(t, {
      config: { browser },
      source: `
describe('Workflow', () => {
test('waits for capture acknowledgement', async ({ app }) => {
  await app.goto('/visual');
  let controlled = new Promise((resolve) =>
    window.top.navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true })
  );
  await navigator.serviceWorker.register('/capture-gate.js', { scope: '/' });
  await navigator.serviceWorker.ready;
  if (!window.top.navigator.serviceWorker.controller) await controlled;
  await app.screenshot('interrupt committed image');
});

});`,
    });
    let session = fixture.run();
    let { url } = await session.waitForEvent('ready');
    await fetch(new URL('/api/capture-committed', url), { signal: t.signal });
    session.child.kill('SIGTERM');
    let result = await session.completion;
    assert.equal(result.code, 143, result.stdout + result.stderr);
    assert.equal(
      result.events.some((event) => event.type === 'attachment'),
      false,
    );
    assert.deepEqual(await readdir(join(fixture.directory, '.dyno/artifacts')), []);
    assert.equal(result.events.find((event) => event.type === 'browser-stopped')?.graceful, true, result.stdout + result.stderr);
  },
);

for (let masked of [false, true]) {
  test(masked
    ? 'a Chromium full-page screenshot rejects outdated mask coordinates when content arrives'
    : 'a Chromium full-page screenshot includes content that arrived after the request', {
    ...managedOptions, skip: name !== 'chromium',
  }, async t => {
    let fixture = await project(t, {
      config: { browser, viewport: { width: 800, height: 600 } },
      source: `
  describe('Full page', () => {
    test('captures a growing page', async ({ app }) => {
      await app.goto('/');
      let controlled = new Promise(resolve =>
        window.top.navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }));
      let registration = await navigator.serviceWorker.register('/capture-gate.js', { scope: '/' });
      await navigator.serviceWorker.ready;
      if (!window.top.navigator.serviceWorker.controller) await controlled;
      let mask = ${masked} ? [app.document.querySelector('input')] : [];
      let capture = app.screenshot('late content', { fullPage: true, mask });
      await app.request('/api/capture-before');
      let footer = app.document.createElement('footer');
      footer.style.cssText = 'position:absolute;top:800px;left:0;width:100%;height:80px;background:#097465';
      app.document.body.append(footer);
      await app.request('/api/release-capture', { method: 'POST' });
      await capture;
      await registration.unregister();
    });
  });`,
    });
    let result = await fixture.run().completion;
    if (masked) {
      assert.equal(result.summary?.failed, 1, result.stderr + result.stdout);
      assert.match(result.events.find(event => event.type === 'test').error.message, /Screenshot dimensions do not match/);
      assert.equal(result.events.some(event => event.type === 'attachment'), false);
      return;
    }
    assert.equal(result.code, 0, result.stderr + result.stdout);
    let { attachment } = result.events.find(event => event.type === 'attachment');
    let image = PNG.sync.read(await readFile(attachment.path));
    assert.deepEqual([attachment.width, attachment.height], [800, 880]);
    assert.deepEqual([...image.data.subarray(-4)], [9, 116, 101, 255]);
  });
}

test(
  'a host resize cannot turn stale pixels into a different device pixel ratio',
  managedOptions,
  async (t) => {
    let fixture = await project(t, {
      config: { browser, viewport: { width: 800, height: 600 } },
      source: `
describe('Workflow', () => {
test('rejects a changed capture surface', async ({ app, I }) => {
  await app.goto('/visual');
  let whenControlled = (realm) =>
    realm.navigator.serviceWorker.controller
      ? Promise.resolve()
      : new Promise((resolve) =>
          realm.navigator.serviceWorker.addEventListener('controllerchange', resolve, {
            once: true
          })
        );
  let controlled = Promise.all([whenControlled(window), whenControlled(window.top)]);
  let registration = await navigator.serviceWorker.register('/capture-gate.js', { scope: '/' });
  await navigator.serviceWorker.ready;
  await controlled;
  let capture = app.screenshot('host resize race').then(
    () => ({ accepted: true }),
    (error) => ({ error: error.message })
  );
  await app.request('/api/capture-before');
  let host = window.top;
  let surface = app.window;
  let resized = new Promise((resolve) => surface.addEventListener('resize', resolve, { once: true }));
  let response = await fetch('/__dyno__/operations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...JSON.parse(host.sessionStorage.getItem('dyno:previous')),
      operation: 'resize',
      viewport: { width: surface.innerWidth * 2, height: surface.innerHeight * 2 },
      current: { width: surface.innerWidth, height: surface.innerHeight }
    })
  });
  if (!response.ok) throw new Error(await response.text());
  await resized;
  await I.assert(() => app.window.innerWidth !== 800, 'Expected the captured application window to resize');
  await app.request('/api/release-capture', { method: 'POST' });
  let result = await capture;
  if (result.accepted) throw new Error('The screenshot was accepted after its application viewport changed');
  if (!/viewport|changed|stale|Screenshot context ended|Browser capture cancelled/.test(result.error))
    throw new Error('Screenshot rejected for an unexpected reason: ' + result.error);
  await app.setViewport({ width: 800, height: 600 });
  await registration.unregister();
});

});`,
    });
    let result = await fixture.run().completion;
    assert.equal(result.code, 0, result.stdout + result.stderr);
    assert.equal(
      result.events.some((event) => event.type === 'attachment'),
      false,
    );
    await assert.rejects(readdir(join(fixture.directory, '.dyno/artifacts')), { code: 'ENOENT' });
  },
);

test(
  'a timed-out capture is discarded before cleanup releases its staged response',
  managedOptions,
  async (t) => {
    let fixture = await project(t, {
      config: { browser },
      source: `
describe('Workflow', () => {
afterEach(async ({app}) => {
  await app.request('/api/release-capture', {method:'POST'});
  for (let registration of await navigator.serviceWorker.getRegistrations()) await registration.unregister();
});
test('capture timeout', async ({app}) => {
  await app.goto('/visual');
  let controlled = realm => realm.navigator.serviceWorker.controller ? Promise.resolve() : new Promise(resolve => realm.navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true}));
  let ready = Promise.all([controlled(window), controlled(window.top)]);
  await navigator.serviceWorker.register('/capture-gate.js',{scope:'/'});
  await navigator.serviceWorker.ready; await ready;
  let capture = app.screenshot('navigation race');
  capture.catch(() => {});
  await app.request('/api/capture-staged');
  await capture;
}, {timeout:3000});
test('recovers after capture cancellation',async ({app,I}) => {await app.goto('/other'); await I.find('Other page').visible();});
});`,
    });
    let result = await fixture.run().completion;
    assert.equal(result.summary?.failed, 1, result.stdout + result.stderr);
    assert.equal(result.summary?.passed, 1, result.stdout + result.stderr);
    assert.equal(result.events.find((event) => event.type === 'test').error.phase, 'timeout');
    assert.equal(
      result.events.some((event) => event.type === 'attachment'),
      false,
    );
    assert.deepEqual(await readdir(join(fixture.directory, '.dyno/artifacts')), []);
  },
);

test(
  'full-page capture preserves the real app viewport and masks document pixels',
  managedOptions,
  async (t) => {
    let fixture = await project(t, {
      config: { browser, viewport: { width: 800, height: 600 } },
      source: `describe('Workflow', () => {

test('uses a mobile viewport before the next test resets it', async ({app,I}) => {
  await app.setViewport({width:390,height:600});
  await app.goto('/visual');
  await I.assert(() => app.window.innerWidth === 390);
});
test('captures a long document without resizing it', async ({app,I}) => {
  await app.goto('/visual');
  let document = app.document;
  let surface = app.window;
  await I.assert(() => surface === surface.top, 'The application is not the top-level document');
  document.documentElement.style.cssText = 'margin:0;padding:0;scrollbar-width:none';
  document.body.style.cssText = 'margin:0;padding:0;width:100%;background:rgb(20,150,80)';
  document.body.replaceChildren();
  for (let color of ['rgb(30,70,210)', 'rgb(20,150,80)', 'rgb(210,70,30)']) {
    let band = document.createElement('div');
    band.style.cssText = 'height:600px;background:' + color;
    document.body.append(band);
  }
  let secret = document.createElement('div');
  secret.textContent = 'Private customer information';
  secret.style.cssText = 'position:absolute;left:80px;top:720px;width:100px;height:50px;background:rgb(240,200,20)';
  document.body.append(secret);
  surface.scrollTo(0,600);
  await I.assert(() => surface.scrollY === 600, 'The application did not scroll');
  let resized = [];
  let observeResize = () => resized.push([surface.innerWidth,surface.innerHeight]);
  surface.addEventListener('resize',observeResize);
  try {
    await app.screenshot('long app', { fullPage:true, animations:'disabled', caret:'hide', mask:[secret] });
    await new Promise(resolve => surface.requestAnimationFrame(() => surface.requestAnimationFrame(resolve)));
    await I.assert(() => surface.innerWidth === 800 && surface.innerHeight === 600, 'Capture changed the application viewport');
    await I.assert(() => resized.every(([width,height]) => width === 800 && height === 600), 'Capture resized the application: ' + JSON.stringify(resized));
    await I.assert(() => app.document === document && app.window === surface, 'Capture replaced the application');
    await I.assert(() => surface.scrollY === 600, 'Capture changed the application scroll position');
    await I.assert(() => surface.getComputedStyle(secret).backgroundColor === 'rgb(240, 200, 20)', 'Mask changed the application');
  } finally {
    surface.removeEventListener('resize',observeResize);
  }
});
});`,
    });
    let result = await fixture.run().completion;
    assert.equal(result.code, 0, result.stdout + result.stderr);
    let attachments = result.events
      .filter((event) => event.type === 'attachment')
      .map((event) => event.attachment);
    assert.equal(attachments.length, 1);
    let [attachment] = attachments;
    let image = PNG.sync.read(await readFile(attachment.path));
    let ratio = attachment.pixelRatio;
    assert.equal(image.width, 800 * ratio);
    assert.equal(image.height, 1800 * ratio);
    assert.deepEqual(attachment.viewport, { width: 800, height: 600 });
    assert.equal(attachment.policy.fullPage, true);
    assert.equal(attachment.policy.animations, 'disabled');
    assert.equal(attachment.policy.caret, 'hide');
    let pixel = (x, y) => [
      ...image.data.subarray(
        (Math.round(y * ratio) * image.width + Math.round(x * ratio)) * 4,
        (Math.round(y * ratio) * image.width + Math.round(x * ratio)) * 4 + 4,
      ),
    ];
    assert.deepEqual(pixel(20, 20), [30, 70, 210, 255]);
    assert.deepEqual(pixel(20, 650), [20, 150, 80, 255]);
    assert.deepEqual(pixel(20, 1750), [210, 70, 30, 255]);
    assert.deepEqual(pixel(100, 740), [255, 0, 255, 255]);
    assert.deepEqual(pixel(79, 740), [20, 150, 80, 255]);
    assert.deepEqual(pixel(181, 740), [20, 150, 80, 255]);
  },
);

test('element captures include a fractional panel flush with the document edge', managedOptions, async t => {
  let fixture = await project(t, {
    config: { browser, viewport: { width: 1440, height: 1000 } },
    source: `
      describe('Composer', () => {
        test('captures the complete panel', async ({ app }) => {
          await app.goto('/');
          let panel = app.document.createElement('aside');
          panel.style.cssText = 'position:fixed; bottom:0; right:0; width:600px; height:246.6px; background:red';
          app.document.body.append(panel);
          await app.screenshot('draft', { element: panel });
        });
        test('rejects real overflow', async ({ app }) => {
          await app.goto('/');
          let panel = app.document.createElement('aside');
          panel.style.cssText = 'position:fixed; bottom:-1px; right:0; width:600px; height:246.6px';
          app.document.body.append(panel);
          await app.screenshot('clipped', { element: panel });
        });
      });`,
  });
  let result = await fixture.run().completion;
  let [draft, overflow] = result.events.filter(event => event.type === 'test');
  assert.equal(draft?.status, 'passed', draft?.error?.message ?? result.stderr);
  let [image] = draft.attachments;
  assert.deepEqual([image.width, image.height], [600, 247]);
  assert.match(overflow?.error?.message ?? result.stderr, /bounds must fit/);
});
