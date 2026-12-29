import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { once } from 'node:events';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { randomInt } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export let repository = fileURLToPath(new URL('../../', import.meta.url));
export let exec = promisify(execFile);
let appServer = join(repository, 'tests/fixtures/app-server.js');

export function launch(command, args, cwd, signal, { env = process.env } = {}) {
  let launchedAt = performance.now();
  let child = spawn(command, args, { cwd, env, detached: process.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'] });
  let stdout = '';
  let stderr = '';
  let pending = '';
  let events = [];
  let subscribers = new Set();
  let closed = false;
  let spawnError;
  let exitedAt;
  child.stdout.setEncoding('utf8');
  child.stderr.setEncoding('utf8');
  child.stdout.on('data', chunk => {
    stdout += chunk;
    pending += chunk;
    let lines = pending.split('\n');
    pending = lines.pop();
    for (let line of lines) {
      if (!line.startsWith('{')) continue;
      try {
        let event = JSON.parse(line);
        events = [...events, event];
        for (let receive of subscribers) receive(event);
      } catch {}
    }
  });
  child.stderr.on('data', chunk => { stderr += chunk; });
  child.on('error', error => { spawnError = error; });
  child.once('exit', () => { exitedAt = performance.now(); });
  let completion = new Promise(resolve => child.once('close', (code, exitSignal) => {
    closed = true;
    for (let receive of subscribers) receive(null);
    let completedAt = performance.now();
    if (process.env.CI === 'true' && completedAt - launchedAt >= 5000) {
      console.error('[fixture-session]', JSON.stringify({
        platform: process.platform,
        browser: events.find(event => event.type === 'ready')?.browser ?? env.DYNO_TEST_BROWSER,
        mode: args.filter(argument => ['--manual', '--ui', '--watch'].includes(argument)),
        tests: events.filter(event => event.type === 'test').slice(0, 3).map(event => event.name),
        code,
        signal: exitSignal,
        wallDuration: completedAt - launchedAt,
        exitToCloseDuration: exitedAt === undefined ? null : completedAt - exitedAt,
        transport: events.filter(event => ['browser-connection', 'browser-diagnostic'].includes(event.type)),
        sessions: events.filter(event => event.type === 'session-timing').map(event => ({
          sessionId: event.sessionId,
          status: event.status,
          browserCleanup: event.browserCleanup,
          ...event.timings,
        })),
      }));
    }
    resolve({ code, signal: exitSignal, stdout, stderr, events, summary: events.find(event => event.type === 'complete') });
  }));
  let stopping;
  return {
    child, completion,
    get events() { return [...events]; },
    waitForEvent(type, predicate = () => true) {
      let found = events.find(event => event.type === type && predicate(event));
      if (found) return Promise.resolve(found);
      return new Promise((resolve, reject) => {
        let cleanup = () => { subscribers.delete(receive); signal?.removeEventListener('abort', aborted); };
        let aborted = () => { cleanup(); reject(signal.reason); };
        let receive = event => {
          if (!event) { cleanup(); reject(spawnError ?? new Error(`CLI exited before ${type}: ${stderr}${stdout}`)); }
          else if (event.type === type && predicate(event)) { cleanup(); resolve(event); }
        };
        subscribers.add(receive);
        signal?.addEventListener('abort', aborted, { once: true });
        if (closed) receive(null);
        if (signal?.aborted) aborted();
      });
    },
    stop() {
      stopping ??= (async () => {
        if (!closed) {
          child.kill('SIGTERM');
          try { await once(child, 'close', { signal: AbortSignal.timeout(7000) }); }
          catch (error) {
            if (error.name !== 'AbortError') throw error;
            if (child.pid) process.platform === 'win32' ? child.kill('SIGKILL') : process.kill(-child.pid, 'SIGKILL');
          }
        }
        return completion;
      })();
      return stopping;
    }
  };
}

let nextAppPort = randomInt(20000, 30000);
async function availablePort() {
  // The app binds in another process. Keep its reserved port below the default
  // outbound-client range, where a port:0 reservation can be reused meanwhile.
  for (let attempt = 0; attempt < 16; attempt++) {
    let socket = createServer();
    let candidate = nextAppPort;
    nextAppPort = candidate === 29999 ? 20000 : candidate + 1;
    let claim = process.env.DYNO_TEST_PORT_DIR ? join(process.env.DYNO_TEST_PORT_DIR, String(candidate)) : null;
    if (claim) {
      try { await mkdir(claim); }
      catch (error) { if (error.code === 'EEXIST') continue; throw error; }
    }
    let release = () => claim ? rm(claim, { recursive: true, force: true }) : Promise.resolve();
    try {
      socket.listen(candidate, '127.0.0.1');
      await once(socket, 'listening');
      let port = socket.address().port;
      await new Promise(resolve => socket.close(resolve));
      return { port, release };
    } catch (error) {
      await release();
      if (error.code !== 'EADDRINUSE') throw error;
    }
  }
  throw new Error('Could not reserve a local test app port.');
}

export async function project(t, { source = "describe('Workflow', () => { test('opens the app', async ({ app, I }) => { await app.goto('/'); await I.find('Fixture app').visible(); }); });", config: overrides = {}, files = {} } = {}) {
  let directory = await mkdtemp(join(tmpdir(), 'dyno-workflow-'));
  let sessions = [];
  let reservation;
  t.after(async () => {
    try {
      for (let session of sessions.toReversed()) await session.stop();
      await rm(directory, { recursive: true, force: true });
    } finally { await reservation?.release(); }
  });
  reservation = await availablePort();
  let { port } = reservation;
  await mkdir(join(directory, 'tests/browser'), { recursive: true });
  await writeFile(join(directory, 'package.json'), '{"type":"module"}');
  await writeFile(join(directory, 'tests/browser/workflow.test.js'), `import { describe, test, beforeEach, afterEach, Interactor } from '@dyno-test/dyno';\n${source}`);
  let config = {
    testDir: './tests/browser', browser: { name: process.env.DYNO_TEST_BROWSER ?? 'chromium' }, port: 0, ...overrides,
    webServer: { command: [process.execPath, appServer], url: `http://127.0.0.1:${port}`, ready: 'FIXTURE_READY', env: { PORT: String(port) }, ...overrides.webServer, env: {PORT: String(port), ...overrides.webServer?.env} }
  };
  await writeFile(join(directory, 'dyno.config.js'), `export default ${JSON.stringify(config)};`);
  for (let [name, contents] of Object.entries(files)) {
    await mkdir(dirname(join(directory, name)), { recursive: true });
    await writeFile(join(directory, name), contents);
  }
  return Object.freeze({
    directory, port,
    // Live sessions would open the reporter in the developer's browser; tests opt in.
    run(args = [], { open = false, ...options } = {}) {
      let live = args[0] !== 'doctor' && args.some(argument => ['--ui', '--watch'].includes(argument));
      let launchArgs = live && !open ? [...args, '--no-open'] : args;
      let session = launch(process.execPath, [join(repository, 'bin/dyno.js'), '--json', ...launchArgs], directory, t.signal, options);
      sessions = [...sessions, session];
      return session;
    }
  });
}

// Valid wire data for the real HTTP clients used by gateway contract tests.
export function reportPayload(event) {
  let descriptor = (name, index = 0) => ({ id: JSON.stringify(['tests/browser/workflow.test.js', 'Workflow', name]), name, file: 'tests/browser/workflow.test.js', suites: ['Workflow'], index, skipReason: null });
  if (event.type === 'start') return { ...event, tests: event.tests.map(descriptor) };
  if (event.type === 'test') return { ...event, testId: descriptor(event.name).id };
  return event;
}

export async function claimAssignment(url, owner, requestId) {
  let response = await fetch(new URL('assignment', url), {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...owner, requestId }),
  });
  if (!response.ok) throw new Error(`Assignment failed: ${await response.text()}`);
  return (await response.json()).assignment;
}
