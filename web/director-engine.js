// One in-memory plan per editor session. Insertion order is execution order.
// A node depends on the outputs named here, never on unrelated siblings.
function directorEngine() {
  const inputs = {
    product: [],
    brief: ['product'],
    brand: ['product'],
    direction: ['brief'],
    art: ['direction'],
    type: ['brief', 'brand'],
    layout: ['art', 'type', 'brand'],
    proof: ['layout'],
  };
  const names = {
    product: 'Product', brief: 'Brief', brand: 'Brand kit', direction: 'Art direction',
    art: 'Illustration', type: 'Typography', layout: 'Layout', proof: 'Phone proof',
  };
  const limit = 24;
  const versions = new Map();
  const locks = new Set();
  const snapshots = new WeakSet();
  let current = null;
  let pending = null;

  // Copy plain records and arrays without serialising multi-megabyte image strings.
  // Reusing part of a previous snapshot costs no additional copy.
  function snapshot(value, seen = new WeakMap()) {
    if (value === null || typeof value !== 'object' || snapshots.has(value)) return value;
    if (seen.has(value)) return seen.get(value);
    const copy = Array.isArray(value) ? new Array(value.length) : {};
    seen.set(value, copy);
    for (const [key, child] of Object.entries(value)) {
      Object.defineProperty(copy, key, { value: snapshot(child, seen), enumerable: true });
    }
    snapshots.add(copy);
    return Object.freeze(copy);
  }

  function affected(node) {
    if (typeof node !== 'string' || !Object.hasOwn(inputs, node)) throw Error('Unknown step.');
    const changed = new Set([node]);
    for (const [id, parents] of Object.entries(inputs)) {
      if (parents.some((parent) => changed.has(parent))) changed.add(id);
    }
    return Object.freeze([...changed]);
  }

  function checkLocks(nodes) {
    const blocked = nodes.find((node) => locks.has(node));
    if (blocked) throw Error('Unlock ' + names[blocked] + ' before changing this step.');
  }

  function record(id, parent, node, payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload))
      throw Error('A complete draft is required.');
    return Object.freeze({ id, parent, node, payload: snapshot(payload) });
  }

  function activate(version) {
    pending = null;
    current = version.id;
    return version;
  }

  function start(payload) {
    const root = record(1, null, 'product', payload);
    locks.clear();
    versions.clear();
    versions.set(root.id, root);
    return activate(root);
  }

  function begin(node) {
    if (!current) throw Error('Start a plan first.');
    const nodes = affected(node);
    checkLocks(nodes);
    if (versions.size >= limit) throw Error('Save this draft and start a new plan after 24 versions.');
    // Object identity prevents late results even after selecting the same version
    // again, resuming an identical edit, or starting another plan at version 1.
    pending = Object.freeze({ node, parent: current, affected: nodes });
    return pending;
  }

  function isCurrent(ticket) {
    return pending !== null && pending === ticket && ticket.parent === current;
  }

  function cancel(ticket = pending) {
    if (!isCurrent(ticket)) return false;
    pending = null;
    return true;
  }

  function commit(ticket, payload) {
    if (!isCurrent(ticket)) throw Error('The plan changed. Request a fresh preview.');
    checkLocks(ticket.affected);
    const version = record(versions.size + 1, current, ticket.node, payload);
    versions.set(version.id, version);
    return activate(version);
  }

  function select(id) {
    if (!versions.has(id)) throw Error('Choose an existing version.');
    return activate(versions.get(id));
  }

  function toggleLock(node) {
    affected(node);
    if (locks.delete(node)) return false;
    locks.add(node);
    // A lock acquired mid-render revokes that job, even if later unlocked.
    if (pending?.affected.includes(node)) cancel();
    return true;
  }

  function state() {
    return {
      versions: Array.from(versions.values(), ({ id, parent, node }) => ({ id, parent, node })),
      current,
      locks: [...locks],
      pending: pending ? [...pending.affected] : [],
    };
  }

  return Object.freeze({
    start, begin, commit, cancel, select, toggleLock, state, affected, isCurrent,
    get: (id = current) => versions.get(id) || null,
  });
}
