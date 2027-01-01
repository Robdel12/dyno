import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PNG } from 'pngjs';
import { runURL } from '../helpers/manual.js';
import { project } from '../helpers/project.js';

test('a visitor has a private login, persistent workflow state, and independent tabs', async t => {
  let fixture = await project(t, {
    config: { reportImages: true },
    source: `
      import { workflow } from '@dyno-test/dyno';
      let save = workflow('save contact', async ({app,I}, input) => {
        if (Object.getPrototypeOf(input) !== Object.prototype) throw Error('Expected local workflow data');
        let { name } = input;
        await app.goto('/');
        if (app.document.cookie || app.window.localStorage.user) throw Error('Agent leaked');
        app.document.cookie = 'user=visitor;path=/';
        app.window.localStorage.user = 'Pat';
        app.window.sessionStorage.tab = 'original';
        await I.find('Name').then.fill(name);
        await I.click('Save');
        await I.find('Saved ' + name + ' · 1').rendered();
        app.document.documentElement.style.background = 'rgb(5, 77, 141)';
        await app.screenshot('Visitor save');
        return {title: app.document.title};
      });
      let check = workflow('check tab', async ({app,I}) => {
        await app.goto('/');
        if (!app.document.cookie.includes('user=visitor') || app.window.sessionStorage.tab)
          throw Error('Expected a separate visitor tab');
        app.window.localStorage.user = 'Buyer';
      });
      let inspect = workflow('inspect', async ({app,I}) => {
        await I.find('Saved Pat · 1').rendered();
        return app.window.localStorage.user;
      });
      describe('Contact',()=>{
        test('isolates people',async ({session,app,I})=>{
          await app.goto('/');
          app.document.cookie='user=agent;path=/';
          app.window.localStorage.user='Agent';
          let visitor=await session('Visitor');
          let result=await visitor.run(save,{name:'Pat'});
          if(result.title!=='Fixture app') throw Error('Wrong title');
          let tab=await visitor.tab('Second tab');
          await tab.run(check);
          await tab.close();
          if(await visitor.run(inspect)!=='Buyer') throw Error('Storage not shared');
          await visitor.close();
          if(app.window.localStorage.user!=='Agent'||!app.document.cookie.includes('user=agent')) throw Error('Visitor leaked');
          await I.find('Ready').rendered();
        });
      });`,
  });
  let result = await fixture.run().completion;
  assert.equal(result.code, 0, result.events.find(e=>e.error)?.error?.message ?? result.stderr);
  let results = result.events.filter(event => event.type === 'test');
  assert.equal(results.length, 1);
  assert.equal(results[0].attachments[0].name, 'Visitor save');
  let saved = result.events.find(event => event.type === 'report-saved');
  let report = JSON.parse(await readFile(saved.json, 'utf8'));
  let image = PNG.sync.read(await readFile(join(saved.directory, report.tests[0].attachments[0].path)));
  assert.deepEqual([...image.data.subarray(0, 4)], [5, 77, 141, 255]);
});

test('a shared checkout tab starts at the current mobile size and resizes independently', async t => {
  let fixture = await project(t, {
    source: `
      import { workflow } from '@dyno-test/dyno';
      let layout = ({window, document}) =>
        window.getComputedStyle(document.querySelector('#layout'), '::after').content;
      let compare = workflow('compare layouts', async ({app}) => {
        await app.goto('/visual');
        let initial = layout(app);
        await app.setViewport({width: 1024, height: 768});
        return [initial, layout(app)];
      });
      describe('Checkout', () => {
        test('keeps the first tab narrow', async ({app, session}) => {
          await app.goto('/visual');
          await app.setViewport({width: 390, height: 844});
          let tab = await session('Checkout', {share: true});
          let [initial, resized] = await tab.run(compare);
          if (!initial.includes('Narrow') || !resized.includes('Wide') || !layout(app).includes('Narrow'))
            throw Error('Unexpected layouts: ' + [initial, resized, layout(app)]);
        });
      });`,
  });
  let result = await fixture.run().completion;
  assert.equal(result.code, 0, result.stdout + result.stderr);
});

test('a workflow explains where to pause in an interactive run', {timeout: 30000}, async t => {
  let fixture = await project(t, {
    source: `
      import { workflow } from '@dyno-test/dyno';
      let inspect = workflow('inspect', ({app}) => app.pause());
      describe('Debugging', () => {
        test('pauses in the wrong window', async ({session}) => (await session('Pat')).run(inspect));
        test('continues', async ({app,I}) => {
          await app.goto('/');
          await I.find('Ready').rendered();
        });
      });`,
  });
  let run = fixture.run(['--ui']);
  await run.waitForEvent('complete');
  let [failed, next] = run.events.filter(event => event.type === 'test');
  assert.match(failed.error.message, /Pat.*inspect.*pause.*primary test/);
  assert.equal(next.status, 'passed');
});

test('workflow failures belong to their test and do not leak into the next execution', async t => {
  let fixture = await project(t, {
    source: `
      import { workflow } from '@dyno-test/dyno';
      let reject = workflow('decline', async ({app})=>{
        await app.goto('/');
        app.document.cookie='visitor=active';
        throw Error('Declined by visitor');
      });
      let fresh = workflow('check session', async ({app})=>{
        await app.goto('/');
        if(app.document.cookie) throw Error('Unexpected visitor cookie');
      });
      let broken = workflow('open inbox', ({app}) => app.goto('/startup-error'));
      describe('Failure recovery',()=>{
        test('receives the failure',async ({session})=> (await session('Pat')).run(reject));
        test('reports an app failure',async ({session})=> (await session('Pat')).run(broken));
        test('uses fresh storage',async ({session})=> (await session('Pat')).run(fresh));
      });`,
  });
  let result = await fixture.run().completion;
  let results = result.events.filter(event => event.type === 'test');
  assert.equal(result.code, 1);
  assert.match(results[0]?.error?.message ?? result.stderr, /Pat.*decline.*Declined by visitor/);
  assert.equal(results[0].error.phase, 'test');
  assert.match(results[1].error.message, /Pat.*open inbox.*Startup exploded/);
  assert.equal(results[1].error.phase, 'app');
  assert.equal(results[2].status, 'passed', results[2].error?.message);
});

test('an idle app failure and an unfinished workflow fail only the owning test', async t => {
  let fixture = await project(t, {
    source: `
      import { workflow } from '@dyno-test/dyno';
      let subscribe = workflow('subscribe', ({app}) => app.goto('/inbox'));
      let pending = workflow('wait for a reply', async ({app}) => {
        await app.goto('/');
        app.window.localStorage.waiting = 'yes';
        await new Promise(() => {});
      });
      describe('Ownership', () => {
        afterEach(async ({ session, test }) => {
          if (test.name === 'cancels a workflow at the test deadline') await session('Second tab');
        });
        test('reports an idle error', async ({app, session}) => {
          await app.goto('/');
          let tab = await session('Second tab', {share: true});
          await tab.run(subscribe);
          let updates = new app.window.BroadcastChannel('inbox');
          let acknowledge = new Promise(resolve => { updates.onmessage = resolve; });
          updates.postMessage('message');
          await acknowledge;
          updates.close();
        });
        test('cancels a workflow at the test deadline', async ({session}) => {
          let tab = await session('Second tab', {share: true});
          await tab.run(pending);
        }, {timeout: 3000});
        test('can keep running', async ({app, session}) => {
          await app.goto('/');
          if (!app.window.localStorage.waiting) throw Error('Workflow never started');
          await session('Second tab');
        });
      });`,
  });
  let result = await fixture.run().completion;
  let [idle, timeout, next] = result.events.filter(event => event.type === 'test');
  assert.match(idle?.error?.message ?? result.stderr, /Second tab.*Visitor disconnected/);
  assert.equal(idle.error.phase, 'app');
  assert.match(idle.error.stack, /receiveMessage/);
  assert.equal(timeout?.error?.phase, 'timeout', result.stdout);
  assert.deepEqual(timeout.additionalErrors ?? [], []);
  assert.equal(next?.status, 'passed', next?.error?.message);
});

test('opening the URL manually explains why a second session is unavailable', async t => {
  let fixture = await project(t, {
    source: `
      describe('Manual', () => {
        test('needs two people', async ({ session }) => {
          await session('Visitor');
        });
        test('one person works', async ({ app, I }) => {
          await app.goto('/');
          await I.find('Ready').rendered();
        });
      });`,
  });
  let result = await runURL(t, fixture);
  let [pair, single] = result.events.filter(event => event.type === 'test');
  assert.match(pair?.error?.message ?? result.stderr, /require a managed browser/);
  assert.equal(single?.status, 'passed', single?.error?.message);
});
