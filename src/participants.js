import { randomUUID } from 'node:crypto';

// Each participant has its own page controller, but no scheduler slot, test
// hooks or project resource lifetime. Only the owner can open more pages.
export function createParticipants({ createControl, records, workerId, getRun }) {
  let pages = new Map();

  function lookup(id, runId, executionId) {
    let page = pages.get(id);
    if (!page || page.closing || page.runId !== runId || page.executionId !== executionId)
      throw new Error('The participant belongs to a closed or different execution.');
    return page;
  }

  async function closeAll(group) {
    let results = await Promise.allSettled(group.map(close));
    let failure = results.find(item => item.status === 'rejected');
    if (failure) throw failure.reason;
  }

  async function dispose(page) {
    let browser = await page.opening;
    try {
      page.control?.transferAttachments(records);
      await page.control?.close();
    } finally {
      await browser.stop();
    }
  }

  async function closeGroup(page) {
    try {
      if (!page.shared) await closeAll([...pages.values()].filter(other => other.shared === page.id));
    } finally {
      await dispose(page);
    }
  }

  function close(page) {
    return page.closing ??= closeGroup(page).finally(() => pages.delete(page.id));
  }

  async function check(page) {
    if (page.running) throw new Error(`Await the previous workflow for "${page.name}".`);
    try {
      let result = await (await page.opening).workflow(null);
      if (result.error) throw new Error(result.error.message);
    } catch (error) {
      throw new Error(`${page.name}: ${error.message}`);
    }
  }

  function finish(runId, executionId) {
    let active = [...pages.values()].filter(page =>
      (!runId || page.runId === runId) && (!executionId || page.executionId === executionId));
    return closeAll(active);
  }

  async function command(owner, origin, input) {
    let { runId, command, context, binding } = input;
    let { executionId } = context;
    let run = getRun(runId);
    let assignment = run.assignments.find(item => item.workerId === workerId && item.id === executionId);
    if (assignment?.status !== 'running') throw new Error('The test no longer owns this session.');
    if (command.kind === 'finish') {
      await finish(runId, executionId);
      return {};
    }
    if (command.kind === 'check') {
      await Promise.all([...pages.values()].map(check));
      return {};
    }
    if (command.kind === 'open') {
      if (pages.size >= 8) throw new Error('A test can have at most eight additional participant tabs.');
      if ([...pages.values()].some(page => page.name === command.name))
        throw new Error(`Participant "${command.name}" is already open.`);
      let shared = command.share;
      if (shared && shared !== 'primary') {
        let parent = lookup(shared, runId, executionId);
        shared = parent.shared || parent.id;
      }
      let id = randomUUID();
      let viewport = { width: context.width, height: context.height };
      let opening = owner.createParticipant(id, viewport, shared === 'primary' ? owner.targetId : shared);
      let page = { id, name: command.name, shared, runId, executionId, opening };
      pages.set(id, page);
      try {
        let browser = await opening;
        if (page.closing) throw new Error('Participant closed before startup.');
        let control = createControl();
        page.control = control;
        control.attach(browser, id);
        let { connectionKey, capabilities, identity } = await control.join(runId, id);
        await browser.open(origin + '/__dyno__/?participant=' + id);
        await browser.startParticipant({
          runId, connectionKey, executionId, binding, index: assignment.index,
          testId: assignment.testId, settings: { capabilities, identity, owned: true },
        });
        return { id };
      } catch (error) {
        await close(page);
        throw error;
      }
    }
    let page = lookup(command.id, runId, executionId);
    if (command.kind === 'close') {
      try {
        await Promise.all([...pages.values()].filter(other => other === page || other.shared === page.id).map(check));
      } finally {
        await close(page);
      }
      return {};
    }
    if (command.kind !== 'run') throw new Error('Unknown participant command.');
    if (page.running) throw new Error(`Await the previous workflow for "${page.name}".`);
    page.running = true;
    try {
      return await (await page.opening).workflow({ name: command.name, input: command.input });
    } finally { page.running = false; }
  }

  return {
    command,
    route(input) {
      let page = pages.get(input.participantId);
      if (!page || !page.control || page.runId !== input.runId ||
          (input.context && input.context.executionId !== page.executionId))
        throw new Error('This participant is no longer active.');
      return page.control;
    },
    finish,
  };
}
