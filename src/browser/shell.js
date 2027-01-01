import { createExecution, transition } from './execution.js';
import { normalizeViewport } from './viewport.js';
import { selectTests } from './suite-model.js';
import { liveChange } from './reporting.js';
import { createBrowserCoverage } from './coverage.js';
import { acceptAppConnections, channelFor } from './companion.js';

let participantId = new URLSearchParams(location.search).get('participant');
let root = '/__dyno__/';
let id = () => [...crypto.getRandomValues(new Uint32Array(4))].join('-');
let serialized = (error) => ({
  message: error?.message ?? String(error),
  stack: error?.stack,
  phase: error?.phase ?? 'runtime',
});
let state = createExecution({ width: 1280, height: 800 });
let controller = new AbortController();
let runId, connectionKey, settings, resource, resume, stream, stoppingReason, coverage;
let contextSync = Promise.resolve();
let operationQueue = Promise.resolve();
let appWindow = window.opener;
if (!appWindow || appWindow.closed || appWindow.location.origin !== location.origin)
  throw new Error('Open the Dyno start URL to connect an application tab.');
acceptAppConnections(window.name, appWindow);
let overlay = (kind, extra = {}) => {
  if (!appWindow.closed)
    appWindow.postMessage({ channel: 'dyno-overlay', kind, runId, ...extra }, location.origin);
};
let reporterVisible = false;
let observedViewport = {
  width: appWindow.innerWidth,
  height: appWindow.innerHeight,
  pixelRatio: appWindow.devicePixelRatio,
};
let execution = document.getElementById('execution');

let latestView, publishedView, publishing, publishError;
let reportSequence = 0;
let publishScheduled = false;
let publisher = new MessageChannel();
let post = async (route, input = {}, signal) => {
  if (route === 'events') {
    if (input.type === 'fatal') {
      try { await flushViews(); } catch {}
      input = { ...input, partial: state.tests.filter((test) =>
        !['passed', 'failed', 'skipped'].includes(test.status) && test.output.length)
        .map(({ id, output }) => ({ id, output })) };
    } else await flushViews();
  }
  let body = JSON.stringify({ runId, connectionKey, ...(participantId && { participantId }), ...input });
  let requestSignal = route === 'assignment' || input.operation === 'participant' ? signal ?? controller.signal
    : AbortSignal.any([AbortSignal.timeout(Math.max(20000, settings?.cleanupTimeout ?? 0)), ...(signal ? [signal] : [])]);
  for (let attempt = 0; ; attempt++) {
    try {
      let response = await fetch(root + route, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body, signal: requestSignal,
      });
      if (!response.ok) throw new Error(await response.text());
      let result = await response.json();
      if (route === 'events' && input.type === 'complete' && result.error)
        throw new Error(result.error.message);
      return result;
    } catch (error) {
      // Only idempotent reporting requests can repeat after a lost response.
      // Actions and test callbacks are never retried.
      if (attempt || !['events', 'view', 'assignment', 'released', 'coverage'].includes(route) || requestSignal.aborted ||
        error.name !== 'TypeError') throw error;
    }
  }
};
let drainViews = () => {
  if (publishError) return Promise.reject(publishError);
  if (publishing) return publishing;
  publishing = (async () => {
    while (latestView) {
      let view = latestView;
      latestView = undefined;
      let change = liveChange(publishedView, view);
      if (change) {
        await post('view', { sequence: reportSequence + 1, change });
        reportSequence++;
      }
      publishedView = view;
    }
  })().catch((error) => { publishError = error; throw error; })
    .finally(() => { publishing = undefined; });
  return publishing;
};
let flushViews = async () => {
  if (publishError) throw publishError;
  while (latestView || publishing) await drainViews();
};
publisher.port1.onmessage = () => {
  publishScheduled = false;
  void drainViews().catch((error) => console.error('Reporter connection:', error.message));
};
let publish = () => {
  if (participantId) return;
  let view = {
    ...state,
    runId,
    hasApp: Boolean(resource?.documentId && !appWindow.closed),
    identity: settings?.identity,
    capabilities: settings?.capabilities,
  };
  latestView = view;
  if (!publishScheduled) {
    publishScheduled = true;
    publisher.port2.postMessage(null);
  }
};
let update = (event) => {
  state = transition(state, event);
  let active = ['connecting', 'discovering', 'running', 'pausing', 'resuming'].includes(
    state.phase,
  );
  let visible = !active && state.presentation === 'reporter';
  let opening = !reporterVisible && visible;
  reporterVisible = visible;
  overlay('presentation', { visible, active, interactive: state.interactive });
  if (opening) overlay('focus');
  document.title = `${state.phase === 'completed' ? 'Test results' : state.phase === 'paused' ? 'Paused' : state.phase === 'pausing' ? 'Pausing after this test' : 'Running tests'} — Dyno`;
  if (runId) publish();
};
let paint = () =>
  new Promise((resolve, reject) => {
    // Background tabs can suspend animation frames. Cross an event turn and flush
    // layout without making test startup depend on which browser tab is selected.
    let channel = new MessageChannel();
    channel.port1.onmessage = () => {
      channel.port1.close();
      channel.port2.close();
      try {
        if (appWindow.closed)
          throw new Error('The application window closed. Open the Dyno start URL to run again.');
        appWindow.document.documentElement.getBoundingClientRect();
        resolve();
      } catch (error) {
        reject(error);
      }
    };
    channel.port2.postMessage(null);
  });
let appSize = () => ({ width: appWindow.innerWidth, height: appWindow.innerHeight });
let context = (current) =>
  current
    ? {
        executionId: current.id,
        documentId: current.documentId,
        revision: state.revision,
        ...state.viewport,
      }
    : null;
let syncContext = (current, viewportChange) => {
  let value = context(current);
  contextSync = contextSync.catch(() => {}).then(() =>
    post('context', { context: value, ...(viewportChange ? { viewportChange } : {}) }),
  );
  return contextSync;
};
let assertCurrent = (current, documentId, revision, metrics, operation = 'screenshot') => {
  controller.signal.throwIfAborted();
  let app = appWindow;
  if (
    resource !== current ||
    current.finished ||
    !current.frame.isConnected ||
    app.__browserTestBridge?.id !== documentId ||
    current.documentId !== documentId ||
    state.revision !== revision ||
    (metrics &&
      (appWindow.innerWidth !== metrics.hostWidth ||
        appWindow.innerHeight !== metrics.hostHeight ||
        appWindow.devicePixelRatio !== metrics.pixelRatio))
  )
    throw new Error(
      `App navigated or its viewport changed before ${operation} completed.${operation === 'screenshot' ? ' No attachment was accepted.' : ''}`,
    );
  if (reporterVisible)
    throw new Error(
      `Close the reporter before ${operation === 'screenshot' ? 'taking a test screenshot' : 'using native input'}.`,
    );
};
async function sizeViewport(viewport, current = resource, mode = 'fixed', signal) {
  current ??= null;
  let assertOwner = () => {
    controller.signal.throwIfAborted();
    signal?.throwIfAborted();
    if ((resource ?? null) !== current || (current && !current.frame.isConnected))
      throw new Error('This inspection context has ended.');
  };
  assertOwner();
  viewport = mode === 'browser' ? Object.freeze({ ...viewport }) : normalizeViewport(viewport);
  if (
    settings.capabilities.hostViewport &&
    (appWindow.innerWidth !== viewport.width || appWindow.innerHeight !== viewport.height)
  ) {
    await post(
      'operations',
      { operation: 'resize', viewport, current: appSize() },
      controller.signal,
    );
    await paint();
    // Browser chrome can change height when the window crosses its minimum width.
    // Correct once from the observed viewport, rather than treating an OS rect as CSS size.
    if (appWindow.innerWidth !== viewport.width || appWindow.innerHeight !== viewport.height) {
      await post(
        'operations',
        { operation: 'resize', viewport, current: appSize() },
        controller.signal,
      );
      await paint();
    }
    if (appWindow.innerWidth !== viewport.width || appWindow.innerHeight !== viewport.height)
      throw new Error(
        `Browser viewport ${appWindow.innerWidth} × ${appWindow.innerHeight} cannot fit the requested ${viewport.width} × ${viewport.height} app viewport.`,
      );
  }
  assertOwner();
  if (appWindow.innerWidth !== viewport.width || appWindow.innerHeight !== viewport.height)
    throw new Error(
      'This browser cannot resize the application viewport. Resize its window manually or select a managed provider.',
    );
  observedViewport = { ...appSize(), pixelRatio: appWindow.devicePixelRatio };
  update({ type: 'viewport.changed', viewport, mode });
  await paint();
  assertOwner();
  await syncContext(current);
}
async function operate(current, message) {
  let result;
  let request = new AbortController();
  let signal = AbortSignal.any([controller.signal, request.signal]);
  current.operations.set(message.requestId, request);
  try {
    if (current.canceled.has(message.requestId)) request.abort(new Error('Operation cancelled.'));
    signal.throwIfAborted();
    if (resource !== current || current.finished || message.executionId !== current.id)
      throw new Error('This test execution has ended.');
    if (message.operation === 'participant') {
      if (participantId || !settings.owned) throw new Error('Participants require a managed browser and a primary test.');
      await contextSync;
      result = await post('operations', {
        operation: 'participant', command: message.command, requestId: message.requestId,
        context: context(current),
        ...(message.command.kind === 'open' && { binding: current.binding }),
      }, signal);
    } else if (message.operation === 'activate') {
      await contextSync;
      assertCurrent(current, message.documentId, state.revision);
      result = await post(
        'operations',
        { operation: 'activate', context: context(current) },
        signal,
      );
    } else if (message.operation === 'viewport') {
      await sizeViewport(message.viewport, current, 'fixed', signal);
      result = { viewport: state.viewport, revision: state.revision };
    } else if (message.operation === 'native') {
      await contextSync;
      let revision = state.revision;
      let finishingDialog = ['dialog-result', 'dialog-cancel'].includes(message.input.kind);
      if (!finishingDialog)
        assertCurrent(current, message.documentId, revision, undefined, 'native input');
      result = await post(
        'operations',
        {
          operation: 'native',
          input: message.input,
          requestId: message.requestId,
          context: context(current),
        },
        signal,
      );
      signal.throwIfAborted();
      if (!finishingDialog && message.input.kind !== 'key')
        assertCurrent(current, message.documentId, revision, undefined, 'native input');
      else if (resource !== current || current.finished)
        throw new Error('Native input finished after its test execution ended.');
    } else if (message.operation === 'screenshot') {
      await contextSync;
      let revision = state.revision;
      assertCurrent(current, message.documentId, revision);
      if (
        appWindow.innerWidth !== state.viewport.width ||
        appWindow.innerHeight !== state.viewport.height
      )
        throw new Error('Application viewport changed before screenshot started.');
      let metrics = {
        ...state.viewport,
        ...message.metrics,
        hostWidth: appWindow.innerWidth,
        hostHeight: appWindow.innerHeight,
        pixelRatio: appWindow.devicePixelRatio,
      };
      let staged;
      try {
        staged = await post(
          'operations',
          {
            operation: 'screenshot',
            requestId: message.requestId,
            name: message.name,
            optional: message.optional,
            context: context(current),
            metrics,
            options: message.options,
          },
          signal,
        );
        signal.throwIfAborted();
        assertCurrent(current, message.documentId, revision, metrics);
        result =
          staged.status === 'skipped'
            ? staged
            : await post('attachments/commit', { id: staged.id }, signal);
        signal.throwIfAborted();
        assertCurrent(current, message.documentId, revision, metrics);
      } catch (error) {
        if (staged?.id) await post('attachments/discard', { id: staged.id }).catch(() => {});
        throw error;
      }
    } else throw new Error('Unknown app operation.');
    signal.throwIfAborted();
    current.frame.contentWindow.postMessage(
      {
        channel: 'dyno',
        runId,
        kind: 'operation-result',
        executionId: current.id,
        requestId: message.requestId,
        result,
      },
      location.origin,
    );
  } catch (error) {
    current.frame.contentWindow?.postMessage(
      {
        channel: 'dyno',
        runId,
        kind: 'operation-result',
        executionId: current.id,
        requestId: message.requestId,
        error: serialized(error),
      },
      location.origin,
    );
  } finally {
    current.operations.delete(message.requestId);
  }
}
let rerun = (ids) => {
  let url = new URL(location.href);
  url.search = '';
  url.hash = '';
  for (let id of ids) url.searchParams.append('id', id);
  history.replaceState(null, '', url);
  location.reload();
};
function command(input) {
  if (input.command === 'reload') location.reload();
  else if (input.command === 'stop') {
    stoppingReason ??= new Error('Run stopped from the reporter.');
    if (resource && !resource.finished && resource.ready) resource.cancel(stoppingReason);
    else controller.abort(stoppingReason);
  } else if (input.command === 'pause') update({ type: 'pause.requested' });
  else if (input.command === 'inspect') update({ type: 'reporter.requested' });
  else if (input.command === 'show-app') {
    update({ type: 'app.requested' });
    appWindow.focus();
  } else if (input.command === 'continue' && state.phase === 'debugging') {
    update({ type: 'debug.continued' });
    return paint().then(() => resource?.continueDebug());
  } else if (input.command === 'continue' && state.phase === 'paused') {
    let continuation = resume;
    update({ type: 'continue.requested' });
    operationQueue = operationQueue.then(() => {
      if (resume === continuation && state.phase === 'resuming') continuation?.();
    });
  } else if (input.command === 'rerun') rerun(input.ids);
  else if (input.command === 'pause-on-failure') {
    update({ type: 'preferences.changed', pauseOnFailure: Boolean(input.value) });
    try {
      localStorage.setItem('dyno:pause-on-failure', String(state.pauseOnFailure));
    } catch {}
  } else if (
    input.command === 'viewport' &&
    ['paused', 'completed', 'debugging'].includes(state.phase)
  ) {
    let current = resource;
    operationQueue = operationQueue.then(() => sizeViewport(input.viewport, current));
    let work = operationQueue;
    operationQueue = work.catch(() => {});
    return work;
  }
}
let dispatchCommand = async (input) => {
  if (['rerun', 'reload'].includes(input.command)) {
    try {
      if (input.requestId) await post('command-result', { requestId: input.requestId }, AbortSignal.timeout(8000));
    } catch (error) { console.error(error); return; }
    return command(input);
  }
  let error;
  try {
    await command(input);
  } catch (failure) {
    error = serialized(failure);
  }
  let result = { requestId: input.requestId, error };
  if (input.requestId) await post('command-result', result).catch(() => {});
};
window.addEventListener('message', (event) => {
  if (
    event.origin !== location.origin ||
    event.source !== appWindow ||
    event.data?.channel !== 'dyno-reporter'
  )
    return;
  if (event.data.kind === 'ready') {
    if (runId) publish();
    if (reporterVisible) overlay('focus');
  }
  if (event.data.kind === 'command' && event.data.runId === runId) void dispatchCommand(event.data);
});
window.addEventListener('message', (event) => {
  let message = event.data;
  if (
    event.origin !== location.origin ||
    event.source !== appWindow ||
    message?.channel !== 'dyno-app' ||
    message.runId !== runId
  )
    return;
  if (message.kind === 'resize' && message.executionId === resource?.id) {
    let measured = { ...appSize(), pixelRatio: appWindow.devicePixelRatio };
    if (Object.keys(measured).every((key) => measured[key] === observedViewport[key])) return;
    let previous = observedViewport;
    observedViewport = measured;
    update({ type: 'browser.resized', viewport: appSize() });
    if (runId)
      void syncContext(resource, { previous, measured }).catch((error) => console.error(error));
  }
});
window.addEventListener('pagehide', () => {
  if (participantId) return;
  // Retain the command stream for this document's lifetime, including long
  // pauses. Custom EventSource listeners alone do not prevent collection.
  stream?.close();
  overlay('disconnected', { message: 'The test controller closed. Start a new run to reconnect.' });
  if (runId && !['completed', 'stopped', 'error'].includes(state.phase))
    navigator.sendBeacon(
      root + 'events',
      JSON.stringify({
        runId,
        connectionKey,
        type: 'departed',
        partial: state.tests.filter(test => !['passed', 'failed', 'skipped'].includes(test.status) && test.output.length)
          .map(({ id, output }) => ({ id, output })),
        error: { message: 'Browser left the test run before completion.' },
      }),
    );
});

async function runtime(mode, timeout, index, testId, executionId = id(), binding) {
  let frame = document.createElement('iframe');
  frame.title =
    mode === 'discover'
      ? 'Discovering browser tests'
      : `Test runtime: ${state.tests.find((test) => test.index === index)?.name}`;
  frame.hidden = mode === 'discover';
  frame.tabIndex = mode === 'discover' ? -1 : 0;
  let current = {
    frame, binding,
    id: executionId,
    documentId: null,
    finished: false,
    ready: false,
    operations: new Map(),
    canceled: new Set(),
    remove: () => frame.remove(),
  };
  current.cancel = (error) => {
    if (state.phase === 'debugging') current.watchdog(settings.cleanupTimeout + 1000);
    frame.contentWindow.postMessage(
      { channel: 'dyno', kind: 'cancel', runId, executionId: current.id, error: serialized(error) },
      location.origin,
    );
  };
  let executionDeadline = Date.now() + timeout;
  let startup = AbortSignal.timeout(timeout);
  // Allow the runtime to deliver its result after exhausting both execution and cleanup budgets.
  let deadline = AbortSignal.timeout(
    Math.min(2147483647, timeout + (mode === 'test' ? settings.cleanupTimeout + 1000 : 0)),
  );
  if (participantId) current.started = Promise.withResolvers();
  current.result = new Promise((resolve, reject) => {
    let finish = (error, value) => {
      if (current.finished) return;
      current.finished = true;
      window.removeEventListener('message', receive);
      deadline.removeEventListener('abort', expired);
      startup.removeEventListener('abort', startupExpired);
      controller.signal.removeEventListener('abort', aborted);
      error ? reject(error) : resolve(value);
    };
    current.watchdog = (ms) => {
      deadline.removeEventListener('abort', expired);
      deadline = AbortSignal.timeout(Math.min(2147483647, Math.ceil(ms)));
      deadline.addEventListener('abort', expired, { once: true });
    };
    current.continueDebug = () => {
      current.watchdog(current.debugRemaining + settings.cleanupTimeout + 1000);
      frame.contentWindow.postMessage(
        { channel: 'dyno', kind: 'debug-continue', runId, executionId: current.id },
        location.origin,
      );
    };
    let receive = (event) => {
      let message = event.data;
      if (
        event.origin !== location.origin ||
        event.source !== frame.contentWindow ||
        message?.channel !== 'dyno' ||
        message.runId !== runId ||
        message.executionId !== current.id
      )
        return;
      if (message.kind === 'runtime-binding')
        frame.contentWindow.postMessage({ channel: 'dyno', kind: 'runtime-binding', runId,
          executionId: current.id, binding: binding ?? { fixtures: settings.fixtures } }, location.origin);
      if (!participantId && message.kind === 'output' && message.index === index)
        update({ type: 'test.output', index, entries: message.entries });
      if (!participantId && message.kind === 'location' && message.index === index)
        update({ type: 'test.location', index, path: message.path });
      if (message.kind === 'context') {
        current.documentId = message.documentId;
        void syncContext(current).catch(() => {});
        if (message.documentId) {
          overlay('presentation', {
            visible: reporterVisible,
            active: ['connecting', 'discovering', 'running', 'pausing', 'resuming'].includes(
              state.phase,
            ),
            interactive: state.interactive,
          });
          publish();
        }
      }
      if (message.kind === 'runtime-ready') {
        current.ready = true;
        if (participantId) current.started.resolve();
        startup.removeEventListener('abort', startupExpired);
      }
      if (message.kind === 'debug-paused') {
        current.debugRemaining = message.remaining;
        deadline.removeEventListener('abort', expired);
        update({ type: 'debug.paused', message: message.message });
      }
      if (message.kind === 'operation-cancel') {
        current.canceled.add(message.requestId);
        current.operations.get(message.requestId)?.abort(new Error('Operation cancelled.'));
        let cancellation = post('operations/cancel', {
          executionId: current.id,
          requestId: message.requestId,
        }).catch(() => {});
        operationQueue = operationQueue.then(() => cancellation);
      }
      if (message.kind === 'inspect') command({ command: 'inspect' });
      if (message.kind === 'operation') {
        // A workflow can wait for another participant or for the primary test.
        if (message.operation === 'participant') void operate(current, message);
        else operationQueue = operationQueue.then(() => operate(current, message));
      }
      if (message.kind === 'fatal') {
        let error = new Error(message.error.message);
        error.stack = message.error.stack;
        finish(error);
      }
      if (mode === 'discover' && message.kind === 'discovered') finish(null, message.tests);
      if (mode !== 'discover' && message.kind === 'result') {
        if (message.testId !== testId)
          finish(new Error('The runtime reported a different test identity.'));
        else {
          if (state.phase === 'debugging') update({ type: 'debug.continued' });
          finish(null, message);
        }
      }
    };
    let expired = () =>
      finish(
        Object.assign(
          new Error(
            `${mode === 'discover' ? 'Test discovery' : 'Test'} exceeded ${timeout} ms. Check app startup, blocked scripts, or unresolved async work. Cleanup did not finish within its budget.`,
          ),
          { phase: 'timeout' },
        ),
      );
    let startupExpired = () => {
      if (!current.ready) expired();
    };
    let aborted = () => finish(controller.signal.reason);
    window.addEventListener('message', receive);
    deadline.addEventListener('abort', expired, { once: true });
    startup.addEventListener('abort', startupExpired, { once: true });
    controller.signal.addEventListener('abort', aborted, { once: true });
    if (controller.signal.aborted) aborted();
  });
  current.result.catch(() => {});
  resource?.remove();
  resource = current;
  await syncContext(current);
  frame.src = `${root}runtime?run=${encodeURIComponent(runId)}&execution=${current.id}&mode=${mode}&deadline=${executionDeadline}${index === undefined ? '' : `&test=${index}&id=${encodeURIComponent(testId)}`}`;
  execution.append(frame);
  return current;
}
async function parkDocument(executionId, timeout) {
  let requestId = id();
  let pending = Promise.withResolvers();
  let deadline = AbortSignal.any([controller.signal, AbortSignal.timeout(timeout)]);
  // The request ID is new for every park, so only this park page can answer it.
  let channel = channelFor(window.name);
  channel.onmessage = (event) => {
    let message = event.data;
    if (message?.kind === 'parked' && message.runId === runId && message.executionId === executionId &&
      message.requestId === requestId)
      pending.resolve();
  };
  let abort = () => pending.reject(new Error('The app document did not stop before worker cleanup.', { cause: deadline.reason }));
  deadline.addEventListener('abort', abort, { once: true });
  try {
    deadline.throwIfAborted();
    // Registration can time out before the runtime has bound an app document.
    appWindow.name = JSON.stringify({ dyno: 1, controller: window.name,
      runId, executionId, appName: 'park-' + requestId });
    appWindow.location.replace(root + 'park?request=' + encodeURIComponent(requestId));
    await pending.promise;
  } finally {
    channel.close();
    deadline.removeEventListener('abort', abort);
  }
}

async function parkApp(executionId) {
  coverage?.snapshot();
  resource?.remove();
  resource = undefined;
  window.__dynoAppRuntime = null;
  await parkDocument(executionId, settings.cleanupTimeout);
  await coverage?.flush();
  await post('released', { requestId: id(), executionId }, controller.signal);
}

async function paused() {
  let pending = Promise.withResolvers();
  resume = pending.resolve;
  let abort = () => pending.reject(controller.signal.reason);
  controller.signal.addEventListener('abort', abort, { once: true });
  update({ type: 'paused' });
  try {
    await pending.promise;
    await paint();
    update({ type: 'continued' });
  } finally {
    resume = undefined;
    controller.signal.removeEventListener('abort', abort);
  }
}
if (participantId) {
  // A participant receives its owner's assignment. It never joins the scheduler.
  window.__dynoStartParticipant = async input => {
    ({ runId, connectionKey, settings } = input);
    window.__dynoController = Object.freeze({ runId, capabilities: settings.capabilities });
    state = createExecution(appSize());
    let current = await runtime('participant', 2147483647, input.index, input.testId, input.executionId, input.binding);
    await Promise.race([current.started.promise, current.result]);
    window.__dynoDispatch = job => current.frame.contentWindow.__dynoWorkflow(job);
  };
} else try {
  if (
    typeof globalThis.AbortSignal?.timeout !== 'function' ||
    typeof globalThis.crypto?.getRandomValues !== 'function'
  )
    throw new Error(
      'This browser needs AbortSignal.timeout and crypto.getRandomValues. Update the browser before running Dyno.',
    );
  let launchKey, previous;
  try {
    let incoming = new URLSearchParams(location.hash.slice(1)).get('launch');
    if (incoming) {
      sessionStorage.setItem('dyno:launch', incoming);
      history.replaceState(null, '', location.pathname + location.search);
    }
    launchKey = sessionStorage.getItem('dyno:launch');
    previous = JSON.parse(sessionStorage.getItem('dyno:previous') ?? 'null');
  } catch {}
  if (previous?.runId && previous?.connectionKey) {
    runId = previous.runId;
    window.__dynoController = Object.freeze({ runId });
    try {
      let initial = await fetch(root + 'settings', { signal: controller.signal }).then(response => response.json());
      await parkDocument('restart-' + id(), initial.cleanupTimeout);
    } finally { runId = undefined; }
  }
  let parameters = new URLSearchParams(location.search);
  let selected = { ids: parameters.getAll('id'), names: parameters.getAll('test'), files: parameters.getAll('file'), suites: parameters.getAll('suite') };
  let joined = await post('capture', { launchKey, previous, selection: selected }, controller.signal);
  ({ runId, connectionKey } = joined);
  window.__dynoController = Object.freeze({ runId });
  let reporterLink = document.getElementById('reporter-link');
  reporterLink.href = root + `reporter?run=${encodeURIComponent(runId)}`;
  reporterLink.textContent = reporterLink.href;
  document.getElementById('reporter').hidden = false;
  try {
    sessionStorage.setItem('dyno:previous', JSON.stringify({ runId, connectionKey }));
  } catch {}
  settings = {
    ...(await fetch(root + `settings?run=${encodeURIComponent(runId)}`, {
      signal: controller.signal,
    }).then((response) => response.json())),
    ...joined,
  };
  let viewportMode = settings.viewport || settings.capabilities.hostViewport ? 'fixed' : 'browser';
  let initialViewport =
    settings.viewport ??
    (settings.capabilities.hostViewport ? settings.managedViewport : appSize());
  let pauseOnFailure = false;
  try {
    pauseOnFailure = localStorage.getItem('dyno:pause-on-failure') === 'true';
  } catch {}
  let identity = settings.identity;
  update({
    type: 'connected',
    settings: {
      files: settings.files,
      seed: settings.seed,
      interactive: settings.interactive,
      pauseOnFailure,
      appHost: new URL(settings.appURL).host,
      browser: identity
        ? `${identity.name} ${identity.version ?? ''} · ${identity.provider}${identity.build === 'playwright' ? ' build' : ''}`.trim()
        : navigator.userAgent,
      viewport: Object.freeze({ ...initialViewport }),
      viewportMode,
    },
  });
  window.__dynoController = Object.freeze({
    runId,
    identity: settings.identity,
    capabilities: settings.capabilities,
  });
  if (settings.coverage) {
    coverage = createBrowserCoverage({ appWindow, runId, origin: location.origin, post,
      execution: () => resource?.id });
    window.__dynoCoverage = Object.freeze({ receive: coverage.receive });
  }
  stream = new EventSource(root + `stream?run=${encodeURIComponent(runId)}&role=host`);
  stream.addEventListener('watch', (event) =>
    update({ type: 'watch.changed', watch: JSON.parse(event.data) }),
  );
  stream.addEventListener('command', (event) => void dispatchCommand(JSON.parse(event.data)));
  stream.addEventListener('error', () => {
    let status = stream.readyState === EventSource.CLOSED ? 'closed' : 'reconnecting';
    console.warn(status === 'closed'
      ? 'Dyno controller connection closed. Start a new run to reconnect.'
      : 'Dyno controller connection interrupted. Reconnecting.');
    void post('connection-status', { status }, controller.signal).catch(() => {});
  });
  let discovery = await runtime('discover', settings.timeout);
  let tests;
  try {
    tests = await discovery.result;
  } finally {
    discovery.remove();
    resource = undefined;
  }
  if (!tests.length) throw new Error('No tests registered. Use test(name, async ({ app }) => …).');
  let registered = tests;
  tests = selectTests(tests, settings.selection);
  // A narrowed run also reports the full suite, so the reporter can still list
  // and run the tests this run leaves out.
  let catalog = tests.length < registered.length
    ? registered.map(({ id, file, suites, name, index }) => ({ id, file, suites, name, index })) : undefined;
  await post('events', { type: 'start', tests, ...(catalog ? { catalog } : {}), userAgent: navigator.userAgent });
  update({ type: 'started', tests });
  let started = performance.now();
  let position = 0;
  while (true) {
    if (state.interactive && state.phase === 'pausing') await paused();
    let { assignment, done, paused: admissionPaused } = await post('assignment', { requestId: id() }, controller.signal);
    if (done) break;
    if (admissionPaused && !assignment) { await paused(); continue; }
    if (!assignment) throw new Error('No eligible test assignment is available.');
    if (state.interactive && state.phase === 'pausing') await paused();
    let localDeadline = assignment.preparation?.remaining === undefined ? null : performance.now() + assignment.preparation.remaining;
    let test = assignment.test;
    position = assignment.index;
    controller.signal.throwIfAborted();
    if (test.skipReason) {
      let outcome = { status: 'skipped', skipReason: test.skipReason, duration: 0, output: [] };
      let reported = await post('events', {
        type: 'test',
        executionId: assignment.id,
        testId: test.id,
        index: position,
        name: test.name,
        ...outcome,
      });
      update({ type: 'test.finished', index: test.index, outcome });
      await post('released', { requestId: id(), executionId: assignment.id }, controller.signal);
      continue;
    }
    resource?.remove();
    resource = undefined;
    let viewport =
      settings.viewport ??
      (settings.capabilities.hostViewport ? settings.managedViewport : appSize());
    if (
      state.viewportMode !== viewportMode ||
      state.viewport.width !== viewport.width ||
      state.viewport.height !== viewport.height ||
      appWindow.innerWidth !== viewport.width ||
      appWindow.innerHeight !== viewport.height ||
      observedViewport.width !== appWindow.innerWidth ||
      observedViewport.height !== appWindow.innerHeight ||
      observedViewport.pixelRatio !== appWindow.devicePixelRatio
    )
      await sizeViewport(viewport, null, viewportMode);
    let budget = localDeadline === null ? test.timeout ?? settings.timeout : localDeadline - performance.now();
    if (budget <= 0) throw new Error('Execution preparation used the test timeout before the browser started.');
    let runner = await runtime('test', Math.max(1, Math.ceil(budget)), test.index, test.id, assignment.id, assignment.preparation);
    update({ type: 'test.started', index: test.index });
    let outcome;
    try {
      outcome = await runner.result;
    } catch (error) {
      runner.remove();
      controller.signal.throwIfAborted();
      outcome = {
        status: 'failed',
        error: serialized(error),
        output: state.tests.find((item) => item.index === test.index).output,
      };
    }
    await operationQueue;
    if (settings.owned)
      await post('operations', { operation: 'reset-native', executionId: runner.id });
    coverage?.snapshot();
    let coverageError;
    try { await coverage?.flush(); }
    catch (error) { coverageError = error; }
    await syncContext(null);
    let { status, error, additionalErrors = [], duration, output = [], timings } = outcome;
    let reported = await post('events', {
      type: 'test',
      executionId: runner.id,
      testId: test.id,
      index: position,
      name: test.name,
      status,
      duration,
      timings,
      error,
      additionalErrors,
      output,
    });
    update({
      type: 'test.finished',
      index: test.index,
      outcome: {
        status,
        error: reported.error ?? error,
        additionalErrors: reported.additionalErrors ?? additionalErrors,
        duration,
        timings,
        output: Object.freeze(output),
        attachments: Object.freeze(reported.attachments ?? []),
      },
    });
    // Accept the completed test before reporting a collection failure.
    if (coverageError) throw coverageError;
    if (stoppingReason) controller.abort(stoppingReason);
    controller.signal.throwIfAborted();
    if (
      state.interactive &&
      reported.remaining > 0 &&
      (state.phase === 'pausing' || (state.pauseOnFailure && status === 'failed'))
    )
      await paused();
    if (reported.queued || settings.releaseFinal) await parkApp(runner.id);
  }
  let failed = state.tests.filter((test) => test.status === 'failed').length;
  let skipped = state.tests.filter((test) => test.status === 'skipped').length;
  let duration = performance.now() - started;
  coverage?.snapshot();
  await coverage?.flush();
  coverage?.close();
  await post('events', {
    type: 'complete',
    passed: tests.length - failed - skipped,
    failed,
    skipped,
    duration,
  });
  update({ type: 'completed', duration });
} catch (error) {
  try {
    coverage?.snapshot();
    await coverage?.flush();
  } catch (coverageError) {
    if (!error.message.includes(coverageError.message))
      error = new Error(`${error.message} ${coverageError.message}`);
  }
  coverage?.close();
  if (resource && settings?.owned) {
    try {
      await operationQueue;
      await post('operations', { operation: 'reset-native', executionId: resource.id });
    } catch (cleanupError) {
      error = new Error(`${error.message} Native cleanup: ${cleanupError.message}`);
    }
  }
  update({ type: 'failed', stopped: controller.signal.aborted, error: error.message });
  await syncContext(null).catch(() => {});
  if (controller.signal.aborted) resource?.remove();
  if (runId) await post('events', { type: 'fatal', stopped: controller.signal.aborted, error: serialized(error) }).catch(() => {});
  if (!runId) {
    let notice = document.getElementById('host-error');
    notice.hidden = false;
    notice.textContent = error.message;
  }
}
