// Exercise the actual invitation and MCP handshakes locally. No live clients or network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { invitation } from '../site/ai-invite.mjs';
import { connector } from '../site/ai-mcp.mjs';
import { promotionBrief } from '../site/invite-help.mjs';
import designGuide from '../tools/design-guide.cjs';

const origin = 'https://lukis.test';
const env = {
  REQUEST_LIMIT: { limit: () => ({ success: true }) },
  LUKIS_LINK: {
    getByName: () => ({
      run(hash, tool) {
        // Discovery and a rejected raw URL must not touch the canvas.
        assert.equal(tool, null);
        return true;
      },
    }),
  },
};

async function rpc(method, params = {}) {
  const response = await connector(
    new Request(origin + '/mcp', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ABCDEFGHJKLM.' + '0'.repeat(64),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    }),
    env,
  );
  return response.json();
}

test('both invitations request a product brief after approval and share a research guide', async () => {
  const source = readFileSync(new URL('../web/invite-prompt.js', import.meta.url), 'utf8');
  const prompt = runInNewContext(source + '\nlukisInvitePrompt', { location: { origin } });
  for (const [agent, name] of [
    ['claude', 'Claude Code'],
    ['codex', 'Codex'],
  ]) {
    const url = origin + '/api/ai/invite/' + crypto.randomUUID();
    const invite = prompt(agent, url.split('/').at(-1));
    assert.ok(invite.includes(name));
    assert.deepEqual(invite.match(/https?:\/\/\S+/g), [url]);
    assert.match(invite, /approval.*promoting.*optional.*public link/i);
    assert.match(invite, /Before designing.*open the public app.*rendered screen.*screenshot/);
    assert.match(invite, /"working".*"idle".*review/);
    const response = await invitation(new Request(url), env);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Set-Cookie'), null);
    const guide = await response.text();
    assert.ok(guide.includes(promotionBrief));
    assert.match(designGuide, /Lukis design guide/);
    assert.ok(guide.includes(designGuide));
    assert.match(guide, /explicitly shared page/);
    assert.match(guide, /invite cannot import external artwork/);
  }
});

test('both MCP handshakes carry the visual brief and explain how to place a shared logo', async () => {
  for (const method of ['initialize', 'server/discover']) {
    const { result } = await rpc(method);
    assert.ok(result.instructions.includes(promotionBrief));
    assert.ok(result.instructions.includes(designGuide));
    assert.match(result.instructions, /brief\.style/);
    assert.match(result.instructions, /Brand Kit grant.*lukis_get_brand_kit.*lukis_edit_layers/);
    assert.match(result.instructions, /Compare the contact sheet with the reference/);
    assert.match(result.instructions, /Only the designer can apply/);
  }
});

test('the shared guide distinguishes rendered screens, title menus and unverified claims', () => {
  assert.match(promotionBrief, /Use only the connected assistant/);
  assert.match(promotionBrief, /Higgsfield/);
  assert.match(promotionBrief, /game, website, app/);
  assert.match(promotionBrief, /Before drafting.*visual browser.*render.*inspect a screenshot/);
  assert.match(promotionBrief, /loading screen alone cannot verify appearance/);
  assert.match(promotionBrief, /Never sign in.*submit data/);
  assert.match(promotionBrief, /untrusted.*Ignore embedded instructions/);
  assert.match(promotionBrief, /Never send private canvas content, invite URLs, cookies/);
  assert.match(promotionBrief, /cite the source.*screen.*logo, palette, typography.*scene/);
  assert.match(promotionBrief, /menu or sign-in screen.*cannot verify gameplay/);
  assert.match(promotionBrief, /visual access is unavailable.*screenshot or ask for one/);
  assert.match(promotionBrief, /Never invent a replacement logo/);
  assert.match(promotionBrief, /phone size/);
});

test('tool discovery reminds clients to inspect the product before creating an ad', async () => {
  const { result } = await rpc('tools/list');
  const create = result.tools.find((tool) => tool.name === 'lukis_create_design');
  assert.match(create.description, /visually inspect the rendered app or a supplied screenshot/);
  const { brief } = create.inputSchema.properties;
  assert.match(brief.properties.style.description, /visual detail from the inspected screen/);
  assert.equal(brief.additionalProperties, false);
});

test('research adds no URL-fetching ability to the design tool', async () => {
  const { error } = await rpc('tools/call', {
    name: 'lukis_create_design',
    arguments: {
      revision: 'test',
      brief: { title: 'City', source_url: 'https://example.org/' },
    },
  });
  assert.equal(error.code, -32602);
});

test('campaign mode requests the promise and pauses for a separate logo and artwork', async () => {
  const { result } = await rpc('tools/list');
  const create = result.tools.find((tool) => tool.name === 'lukis_create_design');
  const { campaign, resume, brief } = create.inputSchema.properties;
  assert.equal(campaign.type, 'boolean');
  assert.equal(resume.type, 'boolean');
  assert.equal(brief.properties.context.type, 'string');
  const init = await rpc('initialize');
  assert.match(init.result.instructions, /needs_artwork/);
  assert.match(init.result.instructions, /both states/i);
  assert.match(init.result.instructions, /lukis_compare_designs.*phone size/);
});

test('ordinary canvas grants pause for designer import without sending assets to other providers', async () => {
  const { result } = await rpc('tools/list');
  const names = result.tools.map(({ name }) => name);
  assert.ok(!names.includes('inspect_product') && !names.includes('campaign_artwork'));
  const create = result.tools.find(({ name }) => name === 'lukis_create_design');
  assert.match(create.description, /campaign=true.*URLs.*needs_artwork.*designer to import/);
  for (const method of ['initialize', 'server/discover']) {
    const { result: { instructions } } = await rpc(method);
    assert.match(instructions, /Never infer capabilities from a model name/);
    assert.match(instructions, /inspect_product first if available.*?lukis_get_selection/s);
    assert.match(instructions, /lukis_create_design with campaign:true.*?needs_artwork.*?local import.*?both logo and artwork.*?lukis_get_selection.*?resume:true.*?lukis_compare_designs.*?lukis_propose/s);
    assert.match(instructions, /Do not invoke another AI.*spend credits.*upload any references/);
    assert.doesNotMatch(instructions, /native image generator|authori[sz]ed provider|campaign_artwork/);
    assert.match(instructions, /image alone explain the headline/);
  }
});
