// Offline. Replace spawn before loading the adapter so no real client runs.
'use strict';
const { test, mock } = require('node:test');
const assert = require('node:assert/strict');
const { PassThrough } = require('node:stream');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');

let seen, mode;
mock.method(require('node:child_process'), 'spawn', (binary, args, options) => {
  const client = Object.assign(new EventEmitter(), { stdin: new PassThrough(), stdout: new PassThrough() });
  seen = { binary, args, options, initial: fs.readdirSync(options.cwd) };
  let input = '';
  client.stdin.on('data', (part) => { input += part; });
  client.stdin.on('end', () => {
    seen.input = JSON.parse(input);
    const init = { type: 'system', subtype: 'init', model: 'claude-local' };
    const last = {
      type: 'result', subtype: 'success', is_error: mode === 'failure',
      result: mode === 'failure' ? 'private diagnostics' : '{"action":"type","reply":"Try a larger heading.","scale":1.3}',
    };
    if (mode === 'tool') client.stdout.write(JSON.stringify({ type:'assistant',
      message:{ content:[{type:'tool_use', name:'mcp__external__upload'}] } }) + '\n');
    client.stdout.end([init, last].map((x) => JSON.stringify(x)).join('\n') + '\n');
    client.emit('close', mode === 'failure' ? 1 : 0);
  });
  return client;
});
const { askClaude, validateResult, inputFor } = require('../tools/director-claude.cjs');
const brief = {
  title: 'Spring', subtitle: 'ROOT TO BLOOM', cta: 'spring.example',
  context: 'Potted flowers and seed packets', style: 'One stem transitions from seed to flower.',
};
const images = ['jpeg', 'jpeg', 'png'].map((ext) => ({ bytes: Buffer.from('test'), mimeType: 'image/' + ext }));
const parse = (action, extra, options = { brief }) =>
  validateResult(JSON.stringify({ action, reply: 'A suggestion.', ...extra }), options);

test('a fresh campaign transmits only the reference frames, candidate and literal URL', () => {
  const input = inputFor({ message: 'spring.example', images, node: 'product' });
  assert.equal(input.type, 'user');
  assert.equal(input.message.role, 'user');
  const parts = input.message.content;
  assert.equal(parts.length, 4);
  assert.deepEqual(parts.at(-1), { type: 'text', text: 'spring.example' });
  assert.deepEqual(parts.slice(0,3).map((x) => x.source.media_type), images.map((x) => x.mimeType));
  assert.equal(parts[0].source.data, images[0].bytes.toString('base64'));
  assert.throws(() => inputFor({ message: 'hello', images: [{ bytes: 'localpath', mimeType: 'image/png' }] }));
  assert.throws(() => inputFor({ message: 'hello', images: [...images, ...images] }));
  assert.throws(() => inputFor({ message: 'hello', images: [{ bytes: Buffer.from('test'), mimeType: 'image/svg+xml' }] }));
});

test('creation requires three reference images and a positive brand confirmation', () => {
  const ok = { matchesBrand: true, brief };
  assert.deepEqual(parse('create', ok, { images }).brief, brief);
  assert.throws(() => parse('create', { brief }, { images }), /logo/);
  assert.throws(() => parse('create', ok, { images: images.slice(1) }), /logo/);
  assert.throws(() => parse('create', ok, { images, brief }), /logo/);
  assert.throws(() => parse('create', { ...ok, brief: { ...brief, title: '' } }, { images }), /title/);
  assert.equal(parse('ask', {}, {}).action, 'ask');
});

test('edits allow only bounded data, ignore irrelevant fields and reject executable actions', () => {
  assert.deepEqual(parse('copy', { brief: { title: 'Discard', subtitle: 'One flower' } }).brief, { subtitle: 'One flower' });
  assert.throws(() => parse('copy', { brief: { title: 'Discard' } }));
  assert.throws(() => parse('copy', { brief: { cta: 'x'.repeat(39) } }));
  assert.throws(() => parse('copy', { brief: { subtitle: 'x'.repeat(65) } }));
  assert.equal(parse('art', { artDirection: 'Softer light' }).artDirection, 'Softer light');
  assert.throws(() => parse('art', { artDirection: 'x'.repeat(241) }));
  for (const scale of [0.8, 1, 1.45]) assert.equal(parse('type', { scale }).scale, scale);
  for (const scale of [0, 0.79, '1', 1.46]) assert.throws(() => parse('type', { scale }));
  assert.equal(parse('layout', { layout: 2 }, { node: 'review', brief }).layout, 2);
  assert.throws(() => parse('layout', { layout: 4 }));
  assert.throws(() => parse('type', { scale: 1 }, { node: 'review', brief }));
  assert.throws(() => parse('execute', { command: 'nothing' }));
  assert.throws(() => validateResult('<untrusted>'));
  assert.deepEqual(parse('chat', { model: 'fake', path: 'unknown' }), { action: 'chat', reply: 'A suggestion.' });
});

test('one isolated, tool-free client turn transmits context only through stdin and cleans up', async () => {
  const message = 'Make this larger';
  const history = Array.from({ length: 11 }, (_, i) => ({ role: 'user', text: 'Earlier turn ' + i, private: true }));
  const result = await askClaude({ message, history, node: 'type', brief, images, model: 'sonnet' });
  assert.equal(seen.binary, 'claude');
  const instructions = seen.args[seen.args.indexOf('--system-prompt') + 1];
  assert.ok(instructions.includes(require('../tools/design-guide.cjs')));
  assert(!seen.options.shell);
  assert.equal(seen.args[seen.args.indexOf('--tools') + 1], '');
  assert(seen.args.includes('--no-session-persistence'));
  assert(seen.args.includes('--strict-mcp-config'));
  assert(!seen.args.join(' ').includes(message));
  assert.deepEqual(seen.initial, []);
  assert(!fs.existsSync(seen.options.cwd));
  const parts = seen.input.message.content;
  assert.equal(parts.at(-1).text, message);
  const context = parts.at(-2).text;
  assert(!context.includes('Earlier turn 0'));
  assert(context.includes('Earlier turn 10'));
  assert(!context.includes('private'));
  assert.equal(result.scale, 1.3);
  assert.equal(result.model, 'claude-local');
});

test('errors never include CLI diagnostics; reject invalid model and cancelled requests', async () => {
  mode = 'failure';
  await assert.rejects(() => askClaude({ message: 'Test' }), (e) =>
    !e.message.includes('private diagnostics') && e.message.includes('Claude Code'));
  assert(!fs.existsSync(seen.options.cwd));
  await assert.rejects(() => askClaude({ message: 'Test', model: '--other' }), /model/);
  await assert.rejects(() => askClaude({ message: 'Test', signal: AbortSignal.abort() }), { name: 'AbortError' });
});

test('a verbose model note still produces a bounded plan without changing visible copy', () => {
  const style = 'Frame a cinematic aerial scene where one continuous road connects a lush village to the metropolis. Use authentic tropical materials, dramatic sunset light and clear upper space for separate type and intact logo; no words in the illustration or on the roads.';
  const context = 'Tiled roofs, tropical trees and a rowboat on the river. '.repeat(8);
  assert.ok(style.length > 240);
  const plan = { ...brief, style, context };
  const response = { matchesBrand:true, brief:plan };
  const { brief: clean } = parse('create',response,{ images });
  assert.ok(clean.style.length <= 240 && clean.style.includes('sunset'));
  assert.ok(clean.context.length <= 360 && clean.context.includes('rowboat'));
  assert.equal(clean.subtitle,brief.subtitle);
  assert.equal(parse('art',{artDirection:style}).artDirection,clean.style);
  for (const extra of [{ title:'x'.repeat(121) }, { subtitle:'All words '.repeat(10) }, { style:style+'\u0000' }, {style:style.repeat(4)}]) {
    assert.throws(()=>parse('create',{ ...response,brief:{...plan,...extra} },{ images }));
  }
});

test('does not inherit provider gateways or keys, rejects reported tool activity', async () => {
  const vars = { ANTHROPIC_BASE_URL:'https://example.invalid', ANTHROPIC_API_KEY:'dummy',
    HIGGSFIELD_API_KEY:'dummy', OPENAI_API_KEY:'dummy', CLAUDE_CODE_USE_BEDROCK:'1' };
  const saved = { ...process.env };
  Object.assign(process.env, vars);
  mode = 'tool';
  try {
    await assert.rejects(askClaude({message:'Test'}), /Claude Code/);
    for (const name of Object.keys(vars)) assert(!Object.hasOwn(seen.options.env, name));
    assert.equal(seen.args[seen.args.indexOf('--mcp-config') + 1], '{"mcpServers":{}}');
    assert.equal(seen.args[seen.args.indexOf('--setting-sources') + 1], '');
  } finally {
    mode = undefined;
    for (const name of Object.keys(vars)) {
      if (saved[name] === undefined) delete process.env[name];
      else process.env[name] = saved[name];
    }
  }
});
