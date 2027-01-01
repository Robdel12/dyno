import { snapshotJson, fixtureRequestLimit } from '../fixture-protocol.js';

let workflows = new Map();
let references = new WeakSet();

function label(name) {
  if (typeof name !== 'string' || !name.trim() || name.length > 98)
    throw new TypeError('Give the participant or workflow a name of 1–98 characters.');
  return name;
}

export function workflow(name, run) {
  label(name);
  if (typeof run !== 'function') throw new TypeError('A workflow needs a function.');
  if (workflows.has(name)) throw new Error(`Duplicate workflow "${name}".`);
  let reference = Object.freeze({ name });
  references.add(reference);
  workflows.set(name, run);
  return reference;
}

export async function runWorkflow(context, { name, input }) {
  let run = workflows.get(name);
  if (!run) throw new Error(`Unknown workflow "${name}".`);
  let value = await run(context, input);
  return value === undefined ? {} : { value: snapshotJson(value) };
}

export function sessions(request) {
  async function open(name, share) {
    label(name);
    let { id } = await request(name, { kind: 'open', name, share });
    let closed = false;
    function check() {
      if (closed) throw new Error(`Participant "${name}" is closed.`);
    }
    return Object.freeze({
      tab(other) {
        check();
        return open(other, id);
      },
      async run(reference, input = null) {
        check();
        if (!references.has(reference)) throw new TypeError('Pass a reference returned by workflow() to run().');
        let title = `${name} · ${reference.name}`;
        try {
          let result = await request(title, {
            kind: 'run', id, name: reference.name, input: snapshotJson(input, { maxBytes: fixtureRequestLimit }),
          });
          if (result.error) throw result.error;
          return result.value;
        } catch (failure) {
          let error = new Error(`${title}: ${failure.message}`);
          if (failure.stack) error.stack = failure.stack;
          throw error;
        }
      },
      async close() {
        if (closed) return;
        closed = true;
        await request(`Close ${name}`, { kind: 'close', id });
      },
    });
  }
  return (name, { share = false } = {}) => open(name, share ? 'primary' : null);
}
