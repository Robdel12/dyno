import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { startProcess, startWebServer } from '../../src/process.js';
import { project } from '../helpers/project.js';

test('the first response after a ready message gets the remaining startup time', { timeout: 10000 }, async t => {
  let { port } = await project(t);
  let url = `http://127.0.0.1:${port}`;
  // Advance the clock while the app builds its first response, without sleeping.
  let timers = new Map();
  t.mock.method(AbortSignal, 'timeout', delay => {
    let timer = new AbortController();
    timers.set(timer, delay);
    return timer.signal;
  });
  let clock = createServer((request, response) => {
    for (let [timer, delay] of timers) if (delay <= 2000) timer.abort();
    response.end();
  });
  clock.listen(0, '127.0.0.1');
  await once(clock, 'listening');
  t.after(() => clock.close());
  let server = `
    import { createServer } from 'node:http';
    let count = 0;
    createServer(async (request, response) => {
      count++;
      if (count === 1) {
        await fetch('http://127.0.0.1:${clock.address().port}');
        console.log('compiled');
      }
      response.setHeader('X-Request', String(count));
      response.end();
    }).listen(${port}, '127.0.0.1', () => console.log('listening'));
  `;
  let headers;
  let app = await startWebServer({
    url, command: [process.execPath, '--input-type=module', '-e', server],
    ready: 'listening', timeout: 5000
  }, { onReady: result => { headers = result; }, signal: t.signal });
  t.after(() => app.stop());
  assert.equal(headers['x-request'], '1');
});

test('an executable that cannot start reports its operating-system error and still cleans up safely', { timeout: 10000 }, async t => {
  let fixture = await project(t);
  let command = startProcess(join(fixture.directory, 'not-an-executable'), { shell: false });
  t.after(() => command.stop());
  await assert.rejects(command.ready, { code: 'ENOENT' });
  await command.stop();
  await command.stop();
  assert.equal(command.failure.code, 'ENOENT');
});

test('process output keeps the latest startup diagnostics when a command produces a large log', { timeout: 10000 }, async t => {
  let command = startProcess(process.execPath, { shell: false,
    args: ['--input-type=module', '-e', `process.stdout.write('FIRST-LINE\\n' + 'diagnostic\\n'.repeat(3000) + 'FINAL-DIAGNOSTIC');`] });
  t.after(() => command.stop());
  await command.ready;
  assert.equal((await command.closed).code, 0);
  assert.match(command.logs, /FINAL-DIAGNOSTIC$/);
  assert.doesNotMatch(command.logs, /FIRST-LINE/);
  await command.stop();
});

test('reusing an external app requires opt-in and never transfers shutdown ownership', { timeout: 10000 }, async t => {
  let app = createServer((request, response) => response.end('External app remains available'));
  app.listen(0, '127.0.0.1');
  await once(app, 'listening');
  t.after(() => new Promise(resolve => { app.close(resolve); app.closeAllConnections(); }));
  let url = `http://127.0.0.1:${app.address().port}`;
  await assert.rejects(startWebServer({ url, timeout: 1000 }), /already running.*reuseExistingServer/);
  let reused = await startWebServer({ url, timeout: 1000, reuseExistingServer: true });
  await reused.stop();
  assert.equal(await (await fetch(url, { signal: t.signal })).text(), 'External app remains available');
  let fixture = await project(t);
  await assert.rejects(startWebServer({ url: `http://127.0.0.1:${fixture.port}`, timeout: 1000 }),
    /No app server.*webServer.command/);
});
