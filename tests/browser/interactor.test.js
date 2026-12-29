import { test } from 'node:test';
import assert from 'node:assert/strict';
import { project } from '../helpers/project.js';

test('scoped custom assertions converge when the application renders their target asynchronously', { timeout: 90000 }, async t => {
  let fixture = await project(t, { source: `
    describe('Async rendering', () => {
      test('waits for a later application message', async ({ app, I }) => {
        await app.goto('/interactor');
        let channel = new app.window.MessageChannel();
        channel.port1.onmessage = () => {
          let status = app.document.createElement('p');
          status.id = 'saved-later';
          status.textContent = 'Contact saved';
          app.document.body.append(status);
          channel.port1.close();channel.port2.close();
        };
        channel.port2.postMessage(null);
        await I.scope('$(#saved-later)').assert(({ $ }) => $.textContent === 'Contact saved');
      });
    });` });
  let result = await fixture.run().completion;
  assert.equal(result.code, 0, result.stdout + result.stderr);
  assert.equal(result.summary.passed, 1);
});

test('controlled selects keep the chosen value through UI updates and save it to the server', { timeout: 90000 }, async t => {
  let fixture = await project(t, { source: `
    describe('Project settings', () => {
      test('select and save a project', async ({ app, I }) => {
        await app.goto('/controlled-select');
        await I.find('$(#frame)').not.text('0');
        let selected = await I.click('"Bravo"$(option)');
        await I.assert(() => selected.localName === 'select', 'Option actions return the select');
        await I.find('$(#project)').value('Bravo');
        await I.find('$(#selected-project)').text('Selected project: Bravo');
        await I.find('$(#events)').text('input:Bravo, change:Bravo');
        await I.click('Save project');
        await I.find('$([role=status])').text('Saved project: Bravo');
        await I.click('"Alpha"$(option)');
        await I.find('$(#selected-project)').text('Selected project: Alpha');
        await I.find('$(#events)').text('input:Bravo, change:Bravo, input:Alpha, change:Alpha');
      });
      test('toggle multiple reviewers', async ({ app, I }) => {
        await app.goto('/controlled-select');
        await I.find('$(#frame)').not.text('0');
        await I.click('"Robert"$(option)');
        await I.find('$(#selected-reviewers)').text('Reviewers: Robert');
        await I.click('"Will"$(option)');
        await I.find('$(#selected-reviewers)').text('Reviewers: Robert, Will');
        await I.click('"Robert"$(option)');
        await I.find('$(#selected-reviewers)').text('Reviewers: Will');
      });
    });` });
  let result = await fixture.run().completion;
  assert.equal(result.code, 0, result.stdout + result.stderr);
  assert.equal(result.summary.passed, 2);
});

test('select changes can navigate without resolving the retired document', { timeout: 90000 }, async t => {
  let fixture = await project(t, { source: `
    describe('Documentation', () => {
      test('open released docs', async ({ app, I }) => {
        await app.goto('/select-navigation');
        let selected = await I.click('Released docs');
        await I.find('$(h1)').text('Other page');
        await I.assert(() => selected.localName === 'select', 'Selection returns its original control');
      });
    });` });
  let result = await fixture.run().completion;
  assert.equal(result.code, 0, result.stdout + result.stderr);
  assert.equal(result.summary.passed, 1);
});

test('pending chains cannot bind scopes or custom interactors and change the wrong contact', { timeout: 90000 }, async t => {
  let fixture = await project(t, { source: `
    import { defineInteractor } from '@dyno-test/dyno';
    let Contact = defineInteractor({ actions: {
      *rename(name) { yield this.find('Name').then.fill(name); },
    } });
    describe('Workflow', () => {
      test('reject pending bindings', async ({ app, I }) => {
        await app.goto('/interactor');
        let work = I.scope('$(#work)');
        let personal = I.scope('$(#personal)');
        await work.find('Name').then.fill('Work contact');
        await personal.find('Name').then.fill('Personal contact');
        let pending = I.find('$(#personal)');
        for (let attempt of [
          () => pending.then.scope().find('Name').then.fill('Wrong contact'),
          () => Contact(pending.then).rename('Wrong contact'),
          () => Contact(pending).rename('Wrong contact'),
        ]) {
          let failure;
          try { await attempt(); } catch (error) { failure = error; }
          await I.assert(() => failure?.message.includes('not a pending chain') &&
            failure.message.includes('I.scope(selector)') &&
            failure.message.includes('Custom(I, selector)'),
            'Pending bindings must explain how to bind the intended contact');
          await work.find('Name').value('Work contact');
          await personal.find('Name').value('Personal contact');
        }
        await Contact(I, '$(#personal)').rename('Updated personal contact');
        await Contact(work).rename('Updated work contact');
        await personal.find('Name').value('Updated personal contact');
        await work.find('Name').value('Updated work contact');
      });
    });` });
  let result = await fixture.run().completion;
  assert.equal(result.code, 0, result.stdout + result.stderr);
  assert.equal(result.summary.passed, 1);
});

test('custom interactors compose native actions without changing siblings, scopes, or reusable chains', { timeout: 90000 }, async t => {
  let fixture = await project(t, {
    files: {
      'tests/browser/contacts.js': `
        import { defineInteractor } from '@dyno-test/dyno';
        export let Contact = defineInteractor({
          actions: {
            *rename(name) { yield this.find('Name').then.fill(name); },
            async edit(name, notes) {
              await this.rename(name);
              await this.find('Notes').then.fill(notes);
              await this.assert.named(name);
            },
          },
          assertions: {
            named: name => ({ root }) => ({
              assertion: root().querySelector('input').value === name,
              failureMessage: 'Expected contact name ' + name + ', got ' + root().querySelector('input').value,
            }),
          },
        });
        export let OtherContact = defineInteractor({
          actions: { *rename(name) { yield this.find('Name').then.fill('Other ' + name); } },
          assertions: {
            named: name => ({ root }) => root().querySelector('input').value === 'Other ' + name,
          },
        });`,
    },
    source: `
      import { Contact, OtherContact } from './contacts.js';
      describe('Workflow', () => {
test('edit independent contacts', async ({app,I}) => {
        let work = Contact(I, '$(#work)');
        let personal = OtherContact(I.scope('$(#personal)'));
        await app.goto('/interactor');
        let rename = work.rename('Robert');
        let addNotes = rename.then.find('Notes').then.fill('Keep this note');
        await addNotes;
        await work.find('Notes').value('Keep this note');
        await work.find('Name').then.fill('Temporary');
        await rename;
        await work.assert.named('Robert');
        await work.find('Notes').value('Keep this note');
        await personal.rename('Robert');
        await personal.assert.named('Robert');
        await work.assert.not.named('Other Robert');
        await I.assert(() => !('rename' in I) && !('named' in I.assert), 'Custom definitions must stay local');
        await Contact(I).scope('$(#work)').rename('Nested');
        await work.assert.named('Nested');
        await app.goto('/interactor');
        await work.edit('New document', 'Fresh notes');
        await work.find('$(output)').text('Fresh notes');
        await work.find('Notes').value('Fresh notes');
        await personal.find('Name').value('');
      });
});`,
  });
  let result = await fixture.run().completion;
  assert.equal(result.code, 0, result.stdout + result.stderr);
  assert.equal(result.summary.passed, 1);
});

test('custom interactors never search outside a missing root', { timeout: 90000 }, async t => {
  let fixture = await project(t, { source: `
    import { defineInteractor } from '@dyno-test/dyno';
    let Contact = defineInteractor({ actions: {
      *rename(name) { yield this.find('Name').then.fill(name); },
    } });
    describe('Workflow', () => {
test('missing custom contact', async ({app,I}) => {
      await app.goto('/interactor');
      await Contact(I, '$(#missing)').rename('Wrong contact');
    });
});` });
  let result = await fixture.run().completion;
  assert.equal(result.code, 1);
  let failure = result.events.find(event => event.type === 'test');
  assert.match(failure.error.message, /missing/);
});

test('Interactor scopes compose, retain the current document, and isolate same-named fields', { timeout: 90000 }, async t => {
  let fixture = await project(t, { source: `
    describe('Workflow', () => {
test('edit contacts', async ({ app, I }) => {
      Interactor.defineAction('renameContact', function* (name) {
        yield this.find('Name').then.fill(name);
      });
      let work = I.scope('$(#work)');
      let personal = I.scope('$(#personal)');
      await app.goto('/interactor');
      await work.find('Name').then.fill('Robert');
      await work.find('$(output)').text('Robert');
      await personal.find('Name').value('');
      await work.scope('$(label)').find('$(input)').then.fill('Scoped twice');
      await work.find('Name').value('Scoped twice');
      await work.renameContact('A custom action');
      await work.find('Name').value('A custom action');
      await work.find('Seats').then.fill(12);
      await work.find('Seats').value('12');
      await work.find('Notes').then.fill('Storm notes');
      await work.find('Notes').value('Storm notes');
      await work.find('Notes').then.fill('');
      await work.find('Notes').value('');
      await app.goto('/interactor');
      await work.find('Name').then.fill('New document');
      await work.find('$(output)').text('New document');
      await personal.find('Name').value('');
      await I.find('Below the fold').rendered();
      await I.find('Below the fold').not.visible();
      await I.assert(() => app.window.scrollY === 0, 'Content checks must not scroll');
    });
});` });
  let result = await fixture.run().completion;
  assert.equal(result.code, 0, result.stdout + result.stderr);
  assert.equal(result.summary.passed, 1);
});

test('Interactor uploads files in the app realm and can clear the selection', { timeout: 90000 }, async t => {
  let fixture = await project(t, { source: `
    describe('Workflow', () => {
test('attach photos', async ({app,I}) => {
      await app.goto('/interactor');
      await I.find('Photos').then.upload({name:'first.txt',bytes:'First'}, {name:'second.txt',bytes:new TextEncoder().encode('Second'),type:'text/plain'});
      await I.find('$(#uploads)').text('first.txt: First, second.txt: Second');
      await I.find('Photos').then.upload();
      await I.find('$(#uploads)').text('');
    });
});` });
  let result = await fixture.run().completion;
  assert.equal(result.code, 0, result.stdout + result.stderr);
  assert.equal(result.summary.passed, 1);
});

test('missing Interactor scopes fail without finding a matching field outside the scope', { timeout: 90000 }, async t => {
  let fixture = await project(t, { source: `
    describe('Workflow', () => {
test('missing contact', async ({app,I}) => {
      await app.goto('/interactor');
      await I.scope('$(#missing)').find('Name').then.fill('Wrong contact');
    });
});` });
  let result = await fixture.run().completion;
  assert.equal(result.code, 1);
  assert.match(result.events.find(event => event.type === 'test').error.message, /missing/);
});

test('content checks respect transparent ancestors and become visible after a user action', { timeout: 90000 }, async t => {
  let fixture = await project(t, { source: `
    describe('Workflow', () => {
test('reveal notes', async ({app,I}) => {
      await app.goto('/interactor');
      let shadowNote = ({ $root }) => $root.querySelector('#shadow').shadowRoot.querySelector('p');
      await I.find('Private note').not.rendered();
      await I.find('Private note').not.visible();
      await I.find(shadowNote).not.rendered();
      await I.find('Faint control').rendered();
      await I.find('Faint control').not.visible();
      await I.click('Reveal note');
      await I.find('Private note').rendered();
      await I.find('Private note').visible();
      await I.find(shadowNote).rendered();
    });
});` });
  let result = await fixture.run().completion;
  assert.equal(result.code, 0, result.stdout + result.stderr);
  assert.equal(result.summary.passed, 1);
});

test('filling a read-only field fails instead of changing a value the user cannot edit', { timeout: 90000 }, async t => {
  let fixture = await project(t, { source: `
    describe('Workflow', () => {
test('published contact', async ({app,I}) => {
      await app.goto('/interactor');
      let failure;
      try { await I.find('Published name').then.fill('Changed'); } catch (error) { failure = error; }
      await I.assert(() => /read-only/.test(failure?.message), 'Expected a read-only failure, got ' + failure?.message);
      await I.find('Published name').value('Published contact');
    });
});` });
  let result = await fixture.run().completion;
  assert.equal(result.code, 0, result.stdout + result.stderr);
  assert.equal(result.summary.passed, 1);
});


test('fill completes when selecting a date replaces the control during an HTTP update', { timeout: 30000 }, async t => {
  let fixture = await project(t, {
    source: `
describe('Replacing date fields', () => {
  test('selects and saves the new day once', async ({app,I}) => {
    await app.goto('/remounting-date');
    await I.find('$(input[type=date])').then.fill('2022-09-29');
    await I.find('Image date').value('2022-09-29');
    await I.find('Day saved: 2022-09-29').rendered();
    let saved = await (await app.request('/api/lifecycle')).json();
    await I.assert(() => JSON.stringify(saved) === JSON.stringify(['day:2022-09-29']));
  });
});`,
  });
  let result = await fixture.run().completion;
  assert.equal(result.code, 0, result.stdout + result.stderr);
  assert.equal(result.summary.passed, 1);
});

test('ready local interactions finish while the test context timers are suspended', { timeout: 30000 }, async t => {
  let fixture = await project(t, { source: `
    describe('Ready application', () => {
      test('edits and reveals existing content without advancing timers', async ({ app, I }) => {
        await app.goto('/interactor');
        await I.find('Reveal note').visible();
        let originalTimeout = globalThis.setTimeout;
        globalThis.setTimeout = () => { throw new Error('The test context timers are suspended'); };
        try {
          let contact = I.scope('$(#work)');
          await contact.find('Name').then.fill('Ready contact');
          await contact.find('Name').value('Ready contact');
          await I.find('Private note').not.visible();
          await I.click('Reveal note');
          await I.find('Private note').visible();
        } finally {
          globalThis.setTimeout = originalTimeout;
        }
      });
    });` });
  let result = await fixture.run().completion;
  assert.equal(result.code, 0, result.stdout + result.stderr);
  assert.equal(result.summary.passed, 1);
});
