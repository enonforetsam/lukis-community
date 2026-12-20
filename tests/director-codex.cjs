// Uses a synthetic CLI on a private PATH. No real sign-in or provider request.
'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const { deflateSync, crc32 } = require('node:zlib');
const { askCodex, generateCodex } = require('../tools/director-codex.cjs');

let home;
const previous = { ...process.env };
const view = Buffer.concat([Buffer.from('ffd8ff', 'hex'), Buffer.alloc(16), Buffer.from('ffd9', 'hex')]);
const inputs = { size:'portrait', prompt:'A wooden hillside house', frames:[{bytes:view}, {bytes:view}] };

function image() {
  const chunk = (tag, payload) => {
    const data = Buffer.alloc(payload.length + 12);
    data.writeUInt32BE(payload.length);
    data.write(tag, 4);
    payload.copy(data, 8);
    data.writeUInt32BE(crc32(data.subarray(4, -4)), data.length - 4);
    return data;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(800);
  header.writeUInt32BE(1000, 4);
  header[8] = 8;
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.alloc(801 * 1000))), chunk('IEND', Buffer.alloc(0))]);
}

function fakeCli() {
  const fs = require('node:fs');
  const { join } = require('node:path');
  const { randomUUID } = require('node:crypto');
  const args = process.argv.slice(2), home = process.env.CODEX_HOME;
  const prompt = fs.readFileSync(0, 'utf8');
  const mode = prompt.trim().split('\n').at(-1);
  const event = value => console.log(JSON.stringify(value));
  const thread = mode === 'badID' ? '../../unrelated' : mode === 'old' ? '00000000-1111-2222-3333-444444444444' : randomUUID();
  const files = args.flatMap((arg, i) => arg === '-i' ? [args[i+1]] : []);
  const refs = files.map(f => [f, fs.readFileSync(f).toString('hex'), fs.statSync(f).mode & 0o777]);
  fs.writeFileSync(join(home,'trace.json'), JSON.stringify({
    cwd:process.cwd(), entries:fs.readdirSync('.'), args, prompt, refs,
    leak:!!(process.env.OPENAI_API_KEY || process.env.CODEX_API_KEY || process.env.CODEX_THREAD_ID),
  }));
  event({type:'thread.started', thread_id:thread, model:'test-model'});
  event({type:'turn.started'});
  if (mode === 'external') event({ type:'item.completed', item:{ type:'mcp_tool_call' } });
  if (mode === 'hang') return setTimeout(()=>{}, 60000);
  if (mode === 'duplicate') event({type:'thread.started', thread_id:thread});
  if (args.includes('--enable') && !['badID','missing','old'].includes(mode)) {
    const dir = join(home, 'generated_images', thread);
    const src = join(home, 'source.png');
    const dst = join(dir,'img-gen1.png');
    if (mode === 'linkedDir') fs.symlinkSync(join(home, 'other'), dir);
    else {
      fs.mkdirSync(dir);
      if (mode === 'link') fs.symlinkSync(src, dst);
      else if (mode === 'hardlink') fs.linkSync(src, dst);
      else if (mode === 'corrupt') fs.writeFileSync(dst, Buffer.alloc(100));
      else fs.copyFileSync(src, dst);
      if (mode === 'two') fs.copyFileSync(src, join(dir,'second.png'));
      if (mode === 'stale') fs.utimesSync(dst, 1, 1);
    }
  }
  const text = mode === 'invalid' ? '{"action":"shell","reply":"hello"}' :
    JSON.stringify({action:'chat',reply:'Ready', path:join(home,'source.png')});
  event({type:'item.completed',item:{type:'agent_message', text}});
  if (mode === 'failed') event({type:'turn.failed',message:'PRIVATE DIAGNOSTIC'});
  if (mode !== 'incomplete') event({type:'turn.completed'});
  if (mode === 'exit') process.exitCode=1;
}

before(()=>{
  home = fs.mkdtempSync(join(tmpdir(),'lukis-codex-mock-'));
  const cli = '#!'+process.execPath+'\n('+fakeCli.toString()+')()\n';
  fs.writeFileSync(join(home,'codex'),cli,{mode:0o700});
  fs.writeFileSync(join(home,'source.png'),image());
  fs.mkdirSync(join(home,'generated_images'));
  const old = join(home,'generated_images','00000000-1111-2222-3333-444444444444');
  fs.mkdirSync(old);
  fs.copyFileSync(join(home,'source.png'),join(old,'older.png'));
  fs.mkdirSync(join(home,'other'));
  fs.copyFileSync(join(home,'source.png'),join(home,'other','other.png'));
  Object.assign(process.env,{CODEX_HOME:home,PATH:home,OPENAI_API_KEY:'fake-key',CODEX_API_KEY:'fake-key',CODEX_THREAD_ID:'other'});
});
after(()=>{
  for (const key of ['CODEX_HOME','PATH','OPENAI_API_KEY','CODEX_API_KEY','CODEX_THREAD_ID']) {
    if (previous[key] === undefined) delete process.env[key]; else process.env[key] = previous[key];
  }
  if (home) fs.rmSync(home,{recursive:true,force:true});
});

function trace(render) {
  const {cwd,entries,args,prompt,refs,leak} = JSON.parse(fs.readFileSync(join(home,'trace.json'),'utf8'));
  assert.deepEqual(entries,[]);
  assert.equal(fs.existsSync(cwd),false);
  assert.equal(leak,false);
  for(const [path,hex,mode] of refs){
    assert.equal(fs.existsSync(path),false);
    assert.equal(hex,view.toString('hex'));
    assert.equal(mode,0o600);
  }
  for (const key of ['--ephemeral','--ignore-user-config','--skip-git-repo-check','--json',
    'web_search="disabled"','project_doc_max_bytes=0','skills.include_instructions=false']) assert.ok(args.includes(key));
  for (const key of ['shell_tool','multi_agent','plugins','hooks','apps','browser_use','computer_use','view_image','memories'])
    assert.equal(args[args.indexOf(key)-1],'--disable');
  assert.equal(args[args.indexOf('image_generation')-1],render?'--enable':'--disable');
  assert.equal(args[args.indexOf('--sandbox')+1],'read-only');
  assert.deepEqual(args.slice(-2),['--','-']);
  assert.ok(!args.some(s=>s.includes('bypass') || s.includes('approve-for-me') || s.includes('mcp_servers')));
  return {args,prompt,refs};
}

test('sends only product frames, validates the native PNG for this turn and removes scratch files',async()=>{
  assert.ok((await generateCodex(inputs)).equals(image()));
  const {args, prompt, refs} = trace(true);
  assert.equal(refs.length,2);
  assert.match(prompt,/4:5/);
  assert.ok(prompt.includes(inputs.prompt));
  assert.ok(!args.join(' ').includes(inputs.prompt));
});

test('isolates model turn, accepts only validated fields and no image generation',async()=>{
  const answer = await askCodex({message:'review this panel',model:'chosen',node:'proof',
    history:[{role:'user',text:'an earlier question'}],images:[{bytes:view,mimeType:'image/jpeg'}]});
  assert.deepEqual(answer,{action:'chat',reply:'Ready',model:'test-model'});
  const {args, prompt, refs} = trace(false);
  const setting = args.find(arg => arg.startsWith('developer_instructions='));
  const instructions = JSON.parse(setting.slice('developer_instructions='.length));
  assert.ok(instructions.includes(require('../tools/design-guide.cjs')));
  assert.equal(refs.length,1);
  assert.match(prompt,/an earlier question/);
  assert.equal(args[args.indexOf('--model')+1],'chosen');
  assert.ok(!args.join(' ').includes('review this panel'));
  await assert.rejects(askCodex({message:'invalid'}),/valid design decision/);
  await assert.rejects(askCodex({message:'external'}),/could not complete/);
});

test('no prior, incomplete, corrupt, linked or ambiguous files are accepted',async()=>{
  for (const prompt of ['external','badID','old','missing','stale','corrupt','link','linkedDir','hardlink','two','failed','incomplete','exit','duplicate'])
    await assert.rejects(generateCodex({...inputs,prompt}),/^Error: No verified new PNG/,prompt);
});

test('rejects unsupported requests and honors cancellation',async()=>{
  await assert.rejects(generateCodex({...inputs,model:'--help'}),/Unsupported Codex/);
  await assert.rejects(generateCodex({...inputs,frames:[]}),/Two public product/);
  await assert.rejects(generateCodex({...inputs,frames:[{},{}]}),/Expected two JPEG/);
  await assert.rejects(generateCodex({...inputs,size:'sample'}),/format/);
  await assert.rejects(askCodex({message:'review',signal:AbortSignal.abort()}),{name:'AbortError'});
  await assert.rejects(generateCodex({...inputs,prompt:'hang',signal:AbortSignal.timeout(150)}),{name:'TimeoutError'});
});
