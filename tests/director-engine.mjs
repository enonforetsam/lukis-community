import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInThisContext } from 'node:vm';

const source = readFileSync(new URL('../web/director-engine.js', import.meta.url), 'utf8');
const directorEngine = runInThisContext('(() => {' + source + '\nreturn directorEngine;})()');
const draft = () => ({
  brief: { title: 'Railway' },
  scene: { layers: [{ text: 'image' }, { text: 'Buy tickets', px: 40 }] },
});

test('dependencies invalidate only the chosen step and its consumers, in render order', () => {
  const e = directorEngine();
  assert.deepEqual(e.state(), { current: null, versions: [], locks: [], pending: [] });
  assert.equal(e.get(), null);
  assert.throws(() => e.begin('proof'), /Start/);
  assert.equal(e.isCurrent(null), false);
  assert.equal(e.cancel(), false);
  const root = e.start(draft());
  assert.deepEqual(root, { id: 1, parent: null, node: 'product', payload: draft() });
  const expected = {
    product: 'product brief brand direction art type layout proof',
    brief: 'brief direction art type layout proof',
    brand: 'brand type layout proof',
    direction: 'direction art layout proof',
    art: 'art layout proof',
    type: 'type layout proof',
    layout: 'layout proof',
    proof: 'proof',
  };
  for (const [node, list] of Object.entries(expected)) {
    const job = e.begin(node);
    assert.deepEqual(job.affected, list.split(' '));
    assert.deepEqual(e.affected(node), job.affected);
    assert.deepEqual(e.state().pending, job.affected);
    assert.equal(e.get(), root);
  }
  assert.equal(e.cancel(), true);
  assert.deepEqual(e.state().pending, []);
});

test('branches preserve independent drafts, avoid serialising art, and expose only metadata in state', () => {
  const e = directorEngine();
  const original = draft();
  original.scene.layers[0].text = 'X'.repeat(4_000_000);
  const v1 = e.start(original);
  original.scene.layers[1].px = 100;
  assert.equal(v1.payload.scene.layers[1].px, 40);
  assert.throws(() => { v1.payload.scene.layers[1].px = 22; }, TypeError);
  const [art, copy] = v1.payload.scene.layers;
  const change = { brief: v1.payload.brief, scene: { layers: [art, { ...copy, px: 54 }] } };
  const v2 = e.commit(e.begin('type'), change);
  change.scene.layers[1].px = 999;
  assert.equal(v2.payload.scene.layers[0], art);
  assert.equal(v2.payload.scene.layers[1].px, 54);
  assert.equal(e.select(1), v1);
  const v3 = e.commit(e.begin('direction'), draft());
  assert.equal(e.get(), v3);
  assert.equal(e.get(2), v2);
  assert.deepEqual(e.state().versions, [
    { id: 1, parent: null, node: 'product' },
    { id: 2, parent: 1, node: 'type' },
    { id: 3, parent: 1, node: 'direction' },
  ]);
  assert.ok(JSON.stringify(e.state()).length < 400);
  assert.equal(e.select(2).payload.scene.layers[1].px, 54);
});

test('a late completion or cancellation cannot consume a newer request', () => {
  const e = directorEngine();
  e.start(draft());
  const old = e.begin('type');
  const fresh = e.begin('type');
  assert.equal(e.cancel(old), false);
  assert.equal(e.isCurrent(old), false);
  assert.throws(() => e.commit(old, draft()), /plan changed/);
  assert.throws(() => e.commit({ ...fresh }, draft()), /plan changed/);
  assert.equal(e.isCurrent(fresh), true);
  const v2 = e.commit(fresh, draft());
  assert.throws(() => e.commit(fresh, draft()), /plan changed/);
  const v2ticket = e.begin('art');
  e.select(1);
  e.select(v2.id);
  assert.throws(() => e.commit(v2ticket, draft()), /plan changed/);
  e.select(1);
  const priorPlan = e.begin('art');
  e.start(draft());
  const latest = e.begin('art');
  assert.throws(() => e.commit(priorPlan, draft()), /plan changed/);
  assert.equal(e.cancel(latest), true);
  assert.throws(() => e.commit(latest, draft()), /plan changed/);
  assert.equal(e.state().versions.length, 1);
});

test('downstream locks block edits, independent branches stay available', () => {
  const e = directorEngine();
  e.start(draft());
  assert.equal(e.toggleLock('art'), true);
  for (const node of ['art', 'direction', 'brief', 'product'])
    assert.throws(() => e.begin(node), /Unlock Illustration/);
  const job = e.begin('type');
  e.toggleLock('brand');
  assert.equal(e.isCurrent(job), true);
  e.commit(job, draft());
  assert.equal(e.toggleLock('art'), false);
  const generation = e.begin('direction');
  e.toggleLock('layout');
  assert.equal(e.isCurrent(generation), false);
  e.toggleLock('layout');
  assert.throws(() => e.commit(generation, draft()), /plan changed/);
  assert.equal(e.state().versions.length, 2);
  e.start(draft());
  assert.deepEqual(e.state().locks, []);
});

test('unknown names, malformed drafts and metadata mutations do not corrupt a valid job', () => {
  const e = directorEngine();
  e.start(draft());
  const job = e.begin('type');
  assert.throws(() => { job.affected.pop(); }, TypeError);
  const state = e.state();
  state.locks.push('type');
  state.pending.pop();
  state.versions[0].id = 20;
  for (const node of ['__proto__', 'constructor', 'url', ['type']]) {
    assert.throws(() => e.begin(node), /Unknown/);
    assert.throws(() => e.toggleLock(node), /Unknown/);
  }
  assert.throws(() => e.select(20), /existing/);
  assert.throws(() => e.start(null), /complete/);
  assert.throws(() => e.commit(job, null), /complete/);
  assert.deepEqual(e.state().pending, ['type', 'layout', 'proof']);
  assert.equal(e.commit(job, draft()).parent, 1);
});

test('cap prevents new work without dropping history and resets on start', () => {
  const e = directorEngine();
  e.start(draft());
  for (let i = 2; i <= 24; i++) assert.equal(e.commit(e.begin('type'), draft()).id, i);
  assert.throws(() => e.begin('art'), /24 versions/);
  assert.equal(e.state().versions.length, 24);
  assert.equal(e.select(1).id, 1);
  assert.equal(e.get(24).id, 24);
  e.start(draft());
  assert.equal(e.get(24), null);
  assert.equal(e.commit(e.begin('proof'), draft()).id, 2);
});
