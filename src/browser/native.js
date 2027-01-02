/**
 * @guide native Native browser actions
 * Testing a search shortcut? Use `I.press`. Testing where Tab moves focus? Let the browser handle it with `I.nativePress`.
 *
 * Use `nativeHover` for CSS hover. For scrolling, call `scrollBy` or `scrollTo` in a custom interactor.
 *
 * ```js
 * await I.find('Name').then.focus();
 * await I.nativePress('Tab');
 * await I.find('Notes').focused();
 * await I.find('Account menu').then.nativeHover();
 * await I.find('Sign out').visible();
 * await I.nativeMove({ x: 0, y: 0 });
 * ```
 *
 * `nativePress` uses the focused element. Hover scrolls the target into view and fails if it’s stale or covered. Both work inside scopes and custom interactors.
 *
 * If your control captures the pointer, drag between two points inside the viewport. Measure them in CSS pixels.
 *
 * ```js
 * let handle = await I.find('$(button[aria-label="Resize sidebar"])');
 * let { left, top, width, height } = handle.getBoundingClientRect();
 * let from = { x: left + width / 2, y: top + height / 2 };
 * await app.native.drag(from, { x: from.x + 120, y: from.y });
 * ```
 *
 * `app.native.setColorScheme()` accepts `dark`, `light` or `no-preference`. `blockExternalRequests()` blocks external HTTP requests from the app page. `blockedRequests()` lists the last 1,000 URLs. WebSockets, service workers and the test window are unaffected.
 *
 * ## Handle a dialog
 *
 * ```js
 * await app.native.withDialog({
 *   action: 'accept',
 *   message: 'Delete this note?',
 * }, async () => {
 *   await I.click('Delete');
 * });
 * ```
 *
 * If you pass a message, it has to match exactly. You can dismiss the dialog or supply prompt `text`. Await `withDialog` to get the callback’s result.
 *
 * ## Choose supported features
 *
 * Check `app.native.capabilities` or the [browser table](browsers.md#native-capabilities). Unsupported actions fail. Manual runs have no native actions.
 *
 * Set permissions, motion preferences, offline mode or a virtual authenticator before or after navigation. Dyno times each call and resets state between tests. If cleanup fails, the session ends.
 *
 * Offline mode and virtual authenticators need Chromium. Your app handles real passkeys. The test window stays connected even if Chromium changes its `navigator.onLine`.
 *
 * ## Read browser console messages
 *
 * `app.native.consoleMessages()` returns the last 100 messages, including browser warnings. Each has an increasing `id`, a `type` and up to 4,000 characters of `text`. Keep the highest ID to spot new messages. Reports don’t automatically include them.
 */

/**
 * @api NativeBrowser
 * Use `app.native` for browser behavior like Tab order. Stick with `I` for ordinary clicks and typing. Dyno resets native settings between tests.
 */

/**
 * Inspect support before a browser-specific workflow. Manual URL sessions expose unavailable capabilities.
 *
 * @api NativeBrowser.capabilities
 */

/**
 * Send a real key or chord. Prefer `I.nativePress` when composing Interactor workflows.
 *
 * @api NativeBrowser.press
 */

/**
 * Move the real pointer to app viewport coordinates.
 *
 * @api NativeBrowser.move
 */

/**
 * Drag with the left mouse button between two distinct viewport points in CSS pixels. Requires native pointer support. Dyno releases the button even if the drag is interrupted.
 *
 * @api NativeBrowser.drag
 */

/**
 * Hover a connected element in the current document. Prefer `I.find(...).then.nativeHover()` for a DOM target.
 *
 * @api NativeBrowser.hover
 */

/**
 * Grant supported permissions for this execution. Check the advertised permission names first.
 *
 * @api NativeBrowser.grantPermissions
 */

/**
 * Create a Chromium virtual authenticator for a real WebAuthn workflow.
 *
 * @api NativeBrowser.enableVirtualAuthenticator
 */

/**
 * Remove this execution’s virtual authenticator.
 *
 * @api NativeBrowser.disableVirtualAuthenticator
 */

/**
 * Change Chromium app network availability. It does not change the controller connection.
 *
 * @api NativeBrowser.setOffline
 */

/**
 * Change the managed browser’s reduced-motion preference.
 *
 * @api NativeBrowser.setReducedMotion
 */

/**
 * Read recent browser console messages without evaluating objects in the app.
 *
 * @api NativeBrowser.consoleMessages
 */

/**
 * @api NativeBrowser.withDialog
 * Handle a dialog opened by the callback, then remove the handler. Optionally check its exact message or supply prompt `text`. Returns the callback result.
 */

/**
 * @api NativeCapabilities
 * Check what this browser supports. Offline mode and virtual authenticators need Chromium. Clipboard access varies. Manual runs have no native actions.
 */

/**
 * A point in CSS pixels. Pointer moves and drags use viewport coordinates. Hover positions use the element’s bounding box.
 *
 * @api NativePoint
 */

/**
 * Optionally choose a point inside the target element. Without it, Dyno chooses a visible point that receives pointer input.
 *
 * @api NativeHoverOptions
 */

/**
 * Accept or dismiss the next dialog opened by the callback. Optionally require a message and supply prompt text.
 *
 * @api NativeDialogOptions
 */

/**
 * A captured console entry with its sequence ID, type and text.
 *
 * @api NativeConsoleMessage
 */

import { visiblePoint } from './hit-test.js';
import { nativeCapabilities, normalizeNative } from '../native.js';

function currentDocument(appWindow, readState, signal, allowBlank) {
  signal.throwIfAborted();
  let state = readState();
  let document;
  try {
    document = appWindow.document;
    if (
      document === state.readyDocument &&
      state.readyId === appWindow.__browserTestBridge?.id &&
      (allowBlank || appWindow.location.pathname !== '/__dyno__/blank')
    )
      return document;
  } catch {
    throw new Error('Native browser operations require the app on the test gateway origin.');
  }
  throw new Error(
    'Load the app and wait for its current document before using native browser input.',
  );
}

function pointerPoint(element, position, document) {
  if (element?.nodeType !== 1 || element.ownerDocument !== document || !element.isConnected)
    throw new Error('Native pointer input needs a connected element from the current app document.');
  element.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
  let target;
  if (position !== undefined) {
    let box = element.getBoundingClientRect();
    if (
      !position ||
      ![position.x, position.y].every(Number.isFinite) ||
      position.x < 0 ||
      position.y < 0 ||
      position.x >= box.width ||
      position.y >= box.height
    )
      throw new Error('Native pointer position must be a finite point inside the element.');
    target = { x: box.left + position.x, y: box.top + position.y };
  }
  let point = visiblePoint(element, target);
  if (!point)
    throw new Error('Native pointer target has no visible point that receives pointer input.');
  return point;
}

export function createNative({
  appWindow,
  readState,
  signal,
  operation,
  measure,
  capabilities = nativeCapabilities(),
}) {
  let supported = Object.freeze({
    ...capabilities,
    permissions: Object.freeze([...capabilities.permissions]),
  });
  let invoke = (name, input, prepare = () => ({}), select = () => undefined) =>
    measure('native', name, () => {
      signal.throwIfAborted();
      let normalized = normalizeNative(input, supported);
      let allowBlank = !['key', 'pointer', 'drag'].includes(normalized.kind);
      return operation(
        { operation: 'native', input: normalized },
        () => {
          let document = currentDocument(appWindow, readState, signal, allowBlank);
          let documentId = readState().readyId;
          let prepared = prepare(document);
          if (
            currentDocument(appWindow, readState, signal, allowBlank) !== document ||
            readState().readyId !== documentId
          )
            throw new Error('The app document changed while preparing native browser input.');
          return { documentId, ...prepared };
        },
        select,
      );
    });
  return Object.freeze({
    capabilities: supported,
    press: (key) => invoke(`Press ${key}`, { kind: 'key', key }),
    move: (point) =>
      invoke(`Move pointer to ${point?.x}, ${point?.y}`, {
        kind: 'pointer',
        x: point?.x,
        y: point?.y,
      }),
    drag: (from, to) =>
      invoke('Drag pointer', {
        kind: 'drag',
        x: from?.x, y: from?.y,
        toX: to?.x, toY: to?.y,
      }),
    setColorScheme: (value) => invoke(`Set color scheme to ${value}`, { kind: 'color-scheme', value }),
    blockExternalRequests: () => invoke('Block external app requests', { kind: 'block-external' }),
    blockedRequests: () => invoke('Read blocked app requests', { kind: 'blocked-requests' }, undefined, urls => Object.freeze([...urls])),
    hover: (element, options = {}) =>
      invoke('Hover element', { kind: 'pointer', x: 0, y: 0 }, (document) => {
        if (
          !options ||
          typeof options !== 'object' ||
          Array.isArray(options) ||
          Object.keys(options).some((key) => key !== 'position')
        )
          throw new Error('Native hover options only accept an optional position.');
        let point = pointerPoint(element, options.position, document);
        return { input: normalizeNative({ kind: 'pointer', ...point }, supported) };
      }),
    grantPermissions: (permissions) =>
      invoke('Grant clipboard permissions', { kind: 'permissions', permissions }),
    enableVirtualAuthenticator: () =>
      invoke('Enable virtual authenticator', { kind: 'authenticator' }),
    disableVirtualAuthenticator: () =>
      invoke('Disable virtual authenticator', { kind: 'remove-authenticator' }),
    setOffline: (offline) =>
      invoke(offline ? 'Set app offline' : 'Set app online', { kind: 'offline', offline }),
    setReducedMotion: (value) =>
      invoke(`Set reduced motion to ${value}`, { kind: 'motion', value }),
    consoleMessages: () =>
      invoke('Read browser console', { kind: 'console' }, undefined, (entries) =>
        Object.freeze(entries.map(({ id, type, text }) => Object.freeze({ id, type, text }))),
      ),
    withDialog: (options, work) =>
      measure('native', 'Handle browser dialog', async () => {
        signal.throwIfAborted();
        if (
          !options ||
          typeof options !== 'object' ||
          Array.isArray(options) ||
          Object.keys(options).some((key) => !['action', 'message', 'text'].includes(key)) ||
          typeof work !== 'function'
        )
          throw new Error('withDialog needs action, optional message and text, and a callback.');
        let result = normalizeNative({ kind: 'dialog-result' }, supported);
        let armed = false;
        let value;
        // Register the entire callback as a pending operation before arming. The
        // runtime then catches a missing await even between its native requests.
        try {
          return await operation(
            { operation: 'native', input: result },
            async () => {
              await invoke('Arm browser dialog', { kind: 'dialog', ...options });
              armed = true;
              value = await work();
            },
            () => {
              armed = false;
              return value;
            },
          );
        } finally {
          if (armed && !signal.aborted)
            await operation({ operation: 'native', input: { kind: 'dialog-cancel' } });
        }
      }),
  });
}

/**
 * Choose the app system color scheme: light, dark, or no-preference. Cleanup restores the original preference.
 *
 * @api NativeBrowser.setColorScheme
 */

/**
 * Block app-page HTTP requests outside the gateway origin. Data and blob URLs remain available. Does not cover service workers or WebSockets. Resets between tests.
 *
 * @api NativeBrowser.blockExternalRequests
 */

/**
 * Read an immutable list of up to 1,000 recent URLs blocked by the external-request guard.
 *
 * @api NativeBrowser.blockedRequests
 */
