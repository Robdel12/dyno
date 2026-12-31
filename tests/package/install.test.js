import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { rm, writeFile, readFile } from 'node:fs/promises';
import { project, exec, repository } from '../helpers/project.js';

async function installArtifact(fixture, filename, manager) {
  if (manager === 'pnpm') {
    let policy = 'blockExoticSubdeps: true\nallowBuilds:\n  esbuild: true\n';
    await writeFile(join(fixture.directory, 'pnpm-workspace.yaml'), policy);
    await exec(process.execPath, [join(repository, 'node_modules/pnpm/bin/pnpm.mjs'),
      'add', '--save-dev', '--store-dir', join(fixture.directory, '.pnpm-store'), filename],
    { cwd: fixture.directory, timeout: 60000, env: { ...process.env, CI: 'true' } });
    assert.equal(await readFile(join(fixture.directory, 'pnpm-workspace.yaml'), 'utf8'), policy);
    return;
  }
  await exec('npm', ['install', '--ignore-scripts=false', '--no-audit', '--no-fund',
    '--cache', join(fixture.directory, '.npm-cache'), filename],
  { cwd: fixture.directory, timeout: 60000 });
}

for (let manager of ['npm', 'pnpm']) {
  test(`the packaged artifact installs with ${manager} and runs the documented first-test workflow`, {
    timeout: 150000,
  }, async (t) => {
    let fixture = await project(t);
    let { stdout: packed } = await exec(
      'npm',
      ['pack', '--json', '--ignore-scripts', '--pack-destination', fixture.directory],
      { cwd: repository, timeout: 10000 },
    );
    let [pack] = JSON.parse(packed);
    assert.ok(pack.files.some((file) => file.path === 'src/browsers.js'));
    assert.ok(pack.files.some((file) => file.path === 'docs/browsers.md'));
    assert.ok(pack.files.some((file) => file.path === 'docs/architecture.md'));
    assert.ok(pack.files.some((file) => file.path === 'docs/documentation.md'));
    assert.ok(pack.files.some((file) => file.path === 'vendor/interactor/LICENSE'));
    assert.equal(pack.files.some((file) => file.path.startsWith('site/')), false);
    assert.equal(
      pack.files.some((file) => file.path.startsWith('tests/')),
      false,
    );
    await installArtifact(fixture, join(fixture.directory, pack.filename), manager);
    await exec(process.execPath, ['--input-type=module', '--eval', `
      import { describe, test, defineInteractor } from '@dyno-test/dyno';
      import { defineConfig } from '@dyno-test/dyno/config';
      import { createFixtureController } from '@dyno-test/dyno/fixtures';
      import { instrumentCoverage } from '@dyno-test/dyno/coverage';
    `], { cwd: fixture.directory });
    await rm(join(fixture.directory, 'dyno.config.js'));
    let bin = join(fixture.directory, 'node_modules/@dyno-test/dyno/bin/dyno.js');
    let { stdout: help } = await exec(process.execPath, [bin, 'run', '--help', '--json'], {
      cwd: fixture.directory,
      timeout: 5000,
    });
    let helpEvent = JSON.parse(help);
    assert.equal(helpEvent.type, 'help');
    assert.match(helpEvent.text, /Usage: dyno run/);
    assert.match(helpEvent.text, /--suite/);
    await exec(process.execPath, [bin, 'init'], { cwd: fixture.directory, timeout: 5000 });
    await writeFile(
      join(fixture.directory, 'tests/browser/home.test.js'),
      `import { describe, test } from '@dyno-test/dyno'; describe('Workflow', () => {
  test('installed package opens the app', async ({app,I}) => { await app.goto('/'); await I.find('Fixture app').visible(); await app.screenshot('installed app'); });
  });`,
    );
    await writeFile(
      join(fixture.directory, 'dyno.config.js'),
      `import {defineConfig} from '@dyno-test/dyno/config'; export default defineConfig({port:0, browser:{name:${JSON.stringify(process.env.DYNO_TEST_BROWSER ?? 'chromium')}}, webServer:{command:[${JSON.stringify(process.execPath)},${JSON.stringify(join(repository, 'tests/fixtures/app-server.js'))}],url:'http://127.0.0.1:${fixture.port}',env:{PORT:'${fixture.port}'}}});`,
    );
    let { stdout, stderr } = await exec(process.execPath, [bin, '--json'], {
      cwd: fixture.directory,
      timeout: 70000,
    });
    let events = stdout
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line));
    assert.equal(events.find((event) => event.type === 'complete').passed, 2, stderr + stdout);
    assert.equal(events.find((event) => event.type === 'ready').browser.provider, 'playwright');
    assert.ok(
      events.some((event) => event.type === 'attachment' && event.attachment.status === 'captured'),
      stdout,
    );
    let installed = JSON.parse(
      await readFile(join(fixture.directory, 'node_modules/@dyno-test/dyno/package.json'), 'utf8'),
    );
    assert.ok(installed.dependencies['playwright-core']);
    assert.equal(installed.dependencies.astro, undefined);
    assert.equal(installed.scripts.prepare, undefined);
    assert.equal(installed.scripts.postinstall, undefined);
    assert.equal(installed.peerDependencies?.['playwright-core'], undefined);
    await assert.rejects(fetch(`http://127.0.0.1:${fixture.port}`));
  });
}

test('a developer can install the checkout, initialize a project, and run its first browser test', {
  timeout: 90000,
}, async (t) => {
  let fixture = await project(t);
  await exec(
    'npm',
    [
      'install',
      '--offline',
      '--ignore-scripts=false',
      '--no-audit',
      '--no-fund',
      '--cache',
      join(fixture.directory, '.npm-cache'),
      repository,
    ],
    { cwd: fixture.directory, timeout: 15000 },
  );
  await rm(join(fixture.directory, 'dyno.config.js'));
  let bin = join(fixture.directory, 'node_modules/.bin/dyno');
  await exec(bin, ['init'], { cwd: fixture.directory, timeout: 5000 });
  assert.match(
    await readFile(join(fixture.directory, 'tests/browser/home.test.js'), 'utf8'),
    /from '@dyno-test\/dyno'/,
  );
  await writeFile(
    join(fixture.directory, 'tests/browser/home.test.js'),
    `import { describe,  test  } from '@dyno-test/dyno'; describe('Workflow', () => {
test('my first test', async ({ app, I }) => { await app.goto('/'); await I.find('Fixture app').visible(); });
});`,
  );
  await writeFile(
    join(fixture.directory, 'dyno.config.js'),
    `import { defineConfig } from '@dyno-test/dyno/config'; export default defineConfig({ port: 0, browser: {name: ${JSON.stringify(process.env.DYNO_TEST_BROWSER ?? 'chromium')}}, webServer: { command: [${JSON.stringify(process.execPath)}, ${JSON.stringify(join(repository, 'tests/fixtures/app-server.js'))}], url: 'http://127.0.0.1:${fixture.port}', env: {PORT: '${fixture.port}'} } });`,
  );
  let { stdout, stderr } = await exec(bin, ['--json'], { cwd: fixture.directory, timeout: 70000 });
  let events = stdout
    .trim()
    .split('\n')
    .filter((line) => line.startsWith('{'))
    .map((line) => JSON.parse(line));
  assert.equal(events.find((event) => event.type === 'complete')?.passed, 2, stderr + stdout);
  await assert.rejects(fetch(`http://127.0.0.1:${fixture.port}`));
});

test('an installed consumer typechecks suites, app APIs, config, fixtures, and invalid calls', {
  timeout: 90000,
}, async (t) => {
  let fixture = await project(t);
  let { stdout: packed } = await exec(
    'npm',
    ['pack', '--json', '--ignore-scripts', '--pack-destination', fixture.directory],
    { cwd: repository, timeout: 10000 },
  );
  let [pack] = JSON.parse(packed);
  assert.ok(pack.files.some((file) => file.path === 'types/index.d.ts'));
  assert.ok(pack.files.some((file) => file.path === 'types/config.d.ts'));
  await installArtifact(fixture, join(fixture.directory, pack.filename), 'pnpm');
  await writeFile(
    join(fixture.directory, 'consumer.ts'),
    `
  import {test,describe,beforeEach,afterEach,workflow,Interactor,defineInteractor,type InteractorContext} from '@dyno-test/dyno';
  import {defineConfig} from '@dyno-test/dyno/config';
  import {instrumentCoverage} from '@dyno-test/dyno/coverage';
  let visit = workflow('Visit', async ({app}, path: string) => {
    await app.goto(path);
    return app.document.title;
  });
  let compiled = instrumentCoverage({code:'globalThis.answer = 42;',filename:'/project/app.js'});
  let truthiness: readonly number[] | undefined = compiled.coverage.bT?.['0'];
  // @ts-expect-error coverage counters are read-only
  compiled.coverage.bT?.['0']?.push(1);
  declare module '@dyno-test/dyno' {interface Fixtures {contactId:string}}
  defineConfig({cleanupTimeout:1000,webServer:{url:'http://localhost:3000',command:['npm','run','dev']},browser:{name:'webkit',locale:'en-US',timezoneId:'UTC'}});
  // @ts-expect-error browser management has one Playwright backend
  defineConfig({webServer:{url:'http://localhost:3000'},browser:{provider:'unknown'}});
  describe('Workflow', () => {
beforeEach(({app})=>app.request('/api/reset',{method:'POST'}));
  describe('Contacts',()=>{
    beforeEach(async({app})=>{await app.goto('/');});afterEach(async({signal})=>{signal.throwIfAborted();});
    test('saves',async({app,I,fixtures,test,step,session})=>{
      let visitor = await session('Visitor');
      let title: string = await visitor.run(visit, '/');
      // @ts-expect-error this workflow takes a path
      await visitor.run(visit, 42);
      let id:string=fixtures.contactId;let file:string=test.file;
      let saved:string=await step('Save contact',async()=> 'saved');
      // @ts-expect-error step labels must be strings
      await step(123,()=>{});
      // @ts-expect-error step callbacks are required
      await step('Save');
      let user: {name:string}=await app.fixture<{name:string}>('seed.user',{name:'Rob'});
      // @ts-expect-error fixture names must be strings
      await app.fixture(123);
      await app.setViewport({width:390,height:844});await app.pause(id);
      await I.click('Save');let response:Response=await app.request('/api');
      let image=await app.screenshot('saved',{optional:true});
      if(image.status==='captured'){let path:string=image.path;}else{let reason:string=image.reason;}
      await I.nativePress('Tab');await I.find('Name').then.nativeHover();
      await I.nativeMove({x:0,y:0});await app.native.setReducedMotion('reduce');
      let dialogValue:number=await app.native.withDialog({action:'accept',message:'Delete?'},async()=>12);
      let logs:readonly {readonly id:number;readonly type:string;readonly text:string}[]=await app.native.consoleMessages();
      let elementImage=await app.screenshot('field',{element:await I.find('Name')});
      await app.screenshot('masked',{maskColor:'#11151b',mask:[await I.find('Name')]});
      // @ts-expect-error element and full page are different capture choices
      await app.screenshot('invalid',{element:await I.find('Name'),fullPage:true});
      // @ts-expect-error native coordinates must be numbers
      await I.nativeMove({x:'0',y:0});
      // @ts-expect-error dialog callback is required
      await app.native.withDialog({action:'accept'});
      let document:Document=app.document;let window:Window=app.window;
      let custom=new Interactor({root:()=>document.body});await custom.find('Saved').visible();
      let form=I.scope('$(form)');
      let Contact=defineInteractor({
        actions:{
          *rename(name:string){yield this.find('Name').then.fill(name);},
          setName(name:string){return this.find('Name').then.fill(name);},
          async edit(name:string){await this.rename(name);await this.assert.named(name);return 'saved';},
        },
        assertions:{named:(name:string)=>({root}:InteractorContext)=>root().querySelector('input')?.value===name},
      });
      let contact=Contact(I,'$(form)');
      // @ts-expect-error pending find chains cannot create an independent scope
      I.find('$(form)').then.scope();
      // @ts-expect-error pending action chains cannot create an independent scope
      contact.click('Save').then.scope();
      // @ts-expect-error custom binding requires an instance, not a pending chain
      Contact(I.find('$(form)').then);
      let outcome:string=await contact.edit('Robert');
      let field:HTMLElement=await contact.setName('Robert');
      await contact.find('Name').then.rename('Rob').then.assert.named('Rob');
      await contact.find('Name').value('Robert').then.rename('Rob');
      await contact.find('Name').not.disabled().then.rename('Rob');
      await contact.click('Save').then.rename('Robert');
      await contact.scope('$(section)').rename('Robert');
      await contact.assert.not.named('Someone else');
      await contact.find('$(form)').named('Robert');
      // @ts-expect-error custom action arguments retain their types
      await contact.rename(123);
      // @ts-expect-error custom assertion arguments retain their types
      await contact.assert.named(123);
      // @ts-expect-error custom methods do not leak into the test root
      await I.rename('Robert');
      // @ts-expect-error unknown custom methods must fail
      await contact.removeContact();
      await form.find('Name').then.fill('Robert');
      await form.find('Name').then.fill(12);
      await form.find('Saved').rendered();await form.find('Hidden').not.rendered();
      await form.find('Photos').then.upload({name:'photo.png',bytes:new Uint8Array([1,2]),type:'image/png'});
      // @ts-expect-error uploads require named file bytes
      await form.upload({name:'photo.png'});
      // @ts-expect-error fill accepts strings or numbers
      await form.fill({text:'Robert'});
      // @ts-expect-error a screenshot name is required
      await app.screenshot();
      // @ts-expect-error viewport dimensions are numbers
      await app.setViewport({width:'390',height:844});
    });
    test.skip('later');test.only('focused',()=>{});
  });
});`,
  );
  await writeFile(
    join(fixture.directory, 'tsconfig.json'),
    JSON.stringify({
      compilerOptions: {
        target: 'ES2022',
        module: 'ESNext',
        moduleResolution: 'Bundler',
        strict: true,
        noEmit: true,
        skipLibCheck: false,
      },
      files: ['consumer.ts'],
    }),
  );
  await exec(
    process.execPath,
    [
      join(repository, 'node_modules/typescript/bin/tsc'),
      '--project',
      join(fixture.directory, 'tsconfig.json'),
    ],
    { cwd: fixture.directory, timeout: 15000 },
  );
  await writeFile(
    join(fixture.directory, 'config-only.ts'),
    `import {defineConfig} from '@dyno-test/dyno/config'; export default defineConfig({webServer:{url:'http://localhost:3000'},reportDir:'reports'});`,
  );
  await writeFile(
    join(fixture.directory, 'config-check.json'),
    JSON.stringify({
      compilerOptions: {
        target: 'ES2022',
        module: 'NodeNext',
        moduleResolution: 'NodeNext',
        strict: true,
        noEmit: true,
        skipLibCheck: false,
      },
      files: ['config-only.ts'],
    }),
  );
  await exec(
    process.execPath,
    [
      join(repository, 'node_modules/typescript/bin/tsc'),
      '--project',
      join(fixture.directory, 'config-check.json'),
    ],
    { cwd: fixture.directory, timeout: 15000 },
  );
  await writeFile(join(fixture.directory, 'fixture-node.ts'), `
import { createServer } from 'node:http';
import { createFixtureController, createFixtureHttpHandler, connectFixtureControl, defineFixtureOperations, type JsonValue } from '@dyno-test/dyno/fixtures';
import type { ProjectContext, ProjectWorkerContext, ProjectWorker } from '@dyno-test/dyno/config';
let context = { names: [] as string[] };
let operations = defineFixtureOperations({ 'seed.user': (ctx: typeof context, input: JsonValue) => {let name=String(input);ctx.names.push(name);return {name};} });
let controller = createFixtureController({ workerId:'0', context, operations,
  pause:()=>({idle:async()=>{},resume:()=>{}}), reset:()=>({reference:'today'}), drain:async()=>{} });
let handler=createFixtureHttpHandler(controller,{token:'private-test-token'});
let server=createServer(async(req,res)=>{if(await handler(req,res))return;res.end('app');});
let control=connectFixtureControl({url:'http://localhost:3000',workerId:'0',token:'private-test-token'});
async function setup(ctx:ProjectContext){ctx.onCleanup(()=>server.close());let id:string=ctx.session.id;}
async function worker(ctx:ProjectWorkerContext):Promise<ProjectWorker>{let id:string=ctx.worker.id;return{beforeExecution:control.begin,drain:control.drain};}
// @ts-expect-error reset needs a synchronous admission hold factory
createFixtureController({workerId:'0',context,reset:()=>({}),pause:async()=>({idle:async()=>{},resume:()=>{}})});
`);
  await writeFile(join(fixture.directory, 'fixture-node-check.json'), JSON.stringify({
    compilerOptions: {
      target: 'ES2022', module: 'NodeNext', moduleResolution: 'NodeNext',
      strict: true, noEmit: true, skipLibCheck: false,
      typeRoots: [join(repository, 'node_modules/@types')],
    }, files: ['fixture-node.ts'],
  }));
  await exec(process.execPath, [join(repository, 'node_modules/typescript/bin/tsc'),
    '--project', join(fixture.directory, 'fixture-node-check.json')], { cwd: fixture.directory, timeout: 15000 });

});
