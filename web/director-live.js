// The assistant opens a single, bounded MCP call. Only Send releases a designer's
// note and this preview. Nothing is polled, saved or attached to a launch URL.
function directorLive({ port, graph, nodes, active, selected, ready, apply, record, render }) {
  const drafts = new Map();
  let wait = null,
    ticket = null,
    expired = false,
    closed = false,
    note = '',
    busy = false;
  const name = () => port.name;
  const checks = {
    product: [],
    brief: ['headline'],
    brand: [],
    direction: ['light', 'path', 'architecture', 'focal', 'accent'],
    art: ['light', 'path', 'architecture', 'focal', 'accent'],
    type: ['scale'],
    layout: ['layout'],
    proof: [],
  };
  const prompts = {
    product: 'What stands out about this product?',
    brief: 'Make the headline more playful.',
    brand: 'Does the logo stand out enough?',
    direction: 'Give the city a colder, alpine feel.',
    art: 'Change the lighting to blue hour.',
    type: 'Make the type 30% larger.',
    layout: 'Try the second composition.',
    proof: 'What would be hard to read on a phone?',
  };
  const closedResult = (status = 'closed') => ({
    data: { status, next: 'End this live edit session. Wait for a new explicit start.' },
  });
  const entitled = () => !closed && port.connected && ready();
  const now = () => Date.now();
  function allowed(node, p) {
    const snap = graph.state();
    if (!p || snap.locks.some((x) => graph.affected(node).includes(x))) return [];
    if (node === 'layout' && p.bases.length < 2) return [];
    if (node === 'direction' || node === 'art') {
      if (!p.plan || !p.art) return [];
      return checks[node].filter((k) => p.plan[k] !== undefined);
    }
    return checks[node] || [];
  }
  function doneWaiting(status) {
    const w = wait;
    if (!w) return;
    wait = null;
    clearTimeout(w.timer);
    w.resolve(closedResult(status));
  }
  function release(restore = false) {
    if (!ticket) return;
    if (restore && !drafts.has(ticket.node)) drafts.set(ticket.node, ticket.text);
    clearTimeout(ticket.timer);
    ticket = null;
  }
  function close(message = 'Live chat ended.', permanent = false) {
    if (permanent) closed = true;
    doneWaiting('closed');
    release(true);
    note = message;
    if (!closed) render();
  }
  function change() {
    if (ticket && !busy) close('Preview changed. Review your message and send it again.');
  }
  function same(t) {
    return (
      ticket === t &&
      t.revision === port.revision &&
      active() === t.preview &&
      t.version === graph.state().current &&
      entitled() &&
      t.until > now()
    );
  }
  function rejectStale() {
    return Error('This message is no longer active. End this live edit session.');
  }
  async function deliver() {
    const t = ticket,
      w = wait;
    if (!t || !w || t.sent || t.preparing) return;
    if (!same(t) || w.until <= now()) return close('The conversation paused. Send again to resume.');
    t.preparing = true;
    const p = t.preview;
    let png;
    if (p)
      try {
        png = await directorMcpPreview(p.proof, 90000);
      } catch {} // Text context is still usable.
    if (ticket !== t || wait !== w) return;
    if (!same(t) || w.until <= now()) return close('The preview changed. Send again to resume.');
    const data = {
      status: 'message',
      message_id: t.id,
      node: t.node,
      node_label: nodes[t.node],
      version: t.version,
      request: t.text,
      allowed: t.allowed,
      ...(p
        ? {
            design: {
              title: p.brief.title,
              headline: p.brief.subtitle,
              layout: p.layout,
              layout_count: p.bases.length,
              scale: p.scale,
              illustration: p.plan,
              checks: p.issues.slice(0, 4).map((i) => String(i.message).slice(0, 140)),
            },
          }
        : {}),
      next: 'Answer with lukis_live_chat and this message_id. Use only a listed edit for this step. Lukis renders locally. No other AI, tools, provider searches, quotes, credits or uploads. If unavailable, explain the limit without an edit.',
    };
    clearTimeout(w.timer);
    wait = null;
    clearTimeout(t.timer);
    t.sent = true;
    t.until = Math.min(port.expiry, now() + 120000);
    t.timer = setTimeout(() => {
      if (ticket === t) close('The reply timed out. Your draft is ready to retry.');
    }, t.until - now());
    record(t.text, 'user', nodes[t.node] + (t.version ? ' · V' + t.version : ''));
    w.resolve({ data, ...(png ? { png } : {}) });
    render();
  }
  function listen() {
    if (!entitled()) return closedResult();
    expired = false;
    note = '';
    const until = Math.min(port.expiry, now() + 90000);
    return new Promise((resolve) => {
      const w = (wait = { until, resolve });
      w.timer = setTimeout(
        () => {
          if (wait !== w) return;
          expired = true;
          doneWaiting('idle');
          release(true);
          render();
        },
        Math.max(0, until - now()),
      );
      refresh();
      void deliver();
    });
  }
  // Each new tool call either opens a listening window or consumes exactly one
  // live ticket. Its edit is resolved against the version at Send, not the focus.
  async function receive(args) {
    if (closed || !port.connected) return closedResult();
    if (busy || wait) throw Error('A live chat is already open. Do not start another.');
    if (!args.message_id) {
      if (ticket?.sent) throw rejectStale();
      return listen();
    }
    const t = ticket;
    if (!t?.sent || t.id !== args.message_id) throw rejectStale();
    if (!same(t)) {
      close('This preview changed. Send again to resume.');
      throw rejectStale();
    }
    const edit = Object.keys(args).filter((k) => !['reply', 'message_id', 'finish'].includes(k));
    if (edit.length > 1 || (edit.length && !t.allowed.includes(edit[0]))) {
      throw Error(
        'That edit is outside the selected step. Answer the same message with advice only or use one allowed edit.',
      );
    }
    if (typeof args.reply !== 'string' || !args.reply.trim() || args.reply.length > 900)
      throw Error('Please include a short design reply.');
    clearTimeout(t.timer);
    busy = true;
    try {
      if (edit.length) await apply(t.node, edit[0], args[edit[0]]);
      if (closed || !port.connected || t !== ticket) return closedResult();
      release();
      note = '';
      const version = graph.state().current;
      record(
        args.reply.trim(),
        'assistant',
        name() + ' · ' + nodes[t.node] + (version ? ' · V' + version : ''),
      );
    } catch (err) {
      release(true);
      note = 'The change could not be applied. Check the preview and retry.';
      throw err;
    } finally {
      busy = false;
      if (!closed) render();
    }
    if (args.finish) {
      close();
      return closedResult();
    }
    return listen();
  }
  function queue() {
    const node = selected(),
      text = ($('dirChatInput')?.value || '').trim();
    if (!text || text.length > 1200 || ticket || busy || !entitled()) return;
    drafts.delete(node);
    note = '';
    expired = false;
    const until = Math.min(port.expiry, now() + 180000);
    const t = (ticket = {
      node,
      text,
      preview: active(),
      revision: port.revision,
      version: graph.state().current,
      id: crypto.randomUUID(),
      allowed: allowed(node, active()),
      until,
    });
    t.timer = setTimeout(
      () => {
        if (ticket === t) close('Message expired before sending. Your draft is still here.');
      },
      Math.max(0, until - now()),
    );
    render();
    void deliver();
  }
  function html() {
    const node = selected(),
      title = nodes[node],
      canEdit = allowed(node, active()).length > 0;
    const draft = drafts.get(node) || '';
    const start =
      'Start live chat in Lukis. Call lukis_live_chat with {} now and reply to each design request in that same tool. Use the message_id and only the allowed change for the selected node. Continue until I end the session or the tool returns idle, closed or an error. Lukis renders locally. Do not use other tools, AI providers or agents, including Higgsfield. Never search for generators, request quotes, spend credits or upload references, even for a free service. If a change is unavailable, explain the limit and stop.';
    const launch =
      name() === 'Claude'
        ? '<a target="_blank" rel="noopener noreferrer" id="dirChatStart" href="https://claude.ai/code/new?q=' +
          encodeURIComponent(start) +
          '">Start in Claude ↗</a>'
        : '';
    return (
      '<div class="dirLive"><div class="dirChatTop"><span id="dirChatStatus" role="status"></span>' +
      '<button type="button" id="dirChatStop">End chat</button></div>' +
      '<div class="dirCompose"><textarea id="dirChatInput" rows="2" maxlength="1200" aria-label="Message ' +
      esc(name()) +
      ' about ' +
      esc(title) +
      '" placeholder="' +
      esc(
        canEdit
          ? prompts[node]
          : active()
            ? 'Ask about ' + title.toLowerCase() + '…'
            : 'Ask about your design brief…',
      ) +
      '"' +
      (ticket || busy ? ' disabled' : '') +
      '>' +
      esc(draft) +
      '</textarea>' +
      '<div><span>' +
      esc(title) +
      ' · ' +
      (canEdit ? 'Preview edit' : 'Advice') +
      '</span><button id="dirChatSend" type="button" class="dirPrimary">Send ↑</button></div></div>' +
      '<div id="dirChatHelp">' +
      launch +
      '<span>' +
      (launch
        ? 'Send the opening message once, then return here.'
        : 'In ' + esc(name()) + ', say “Start live chat in Lukis” once.') +
      '</span></div>' +
      '<small id="dirChatNote"></small></div>'
    );
  }
  function refresh() {
    const box = $('dirChatInput'),
      status = $('dirChatStatus');
    if (!box || !status || closed) return;
    const hot = !!wait || !!ticket?.sent;
    status.textContent = ticket
      ? ticket.sent
        ? name() + ' is responding…'
        : wait
          ? 'Sending preview…'
          : 'Message ready · start chat'
      : wait
        ? name() + ' is listening'
        : expired
          ? 'Chat paused'
          : 'Chat with ' + name();
    status.classList.toggle('listening', hot);
    $('dirChatHelp').hidden = hot;
    const cancel = $('dirChatStop');
    cancel.hidden = !wait && !ticket;
    cancel.textContent = ticket && !ticket.sent ? 'Cancel' : 'End chat';
    $('dirChatSend').disabled = !!ticket || busy || !box.value.trim();
    $('dirChatNote').textContent =
      note ||
      (ticket && !ticket.sent
        ? 'Waiting to send “' + ticket.text.slice(0, 84) + (ticket.text.length > 84 ? '…' : '') + '”'
        : wait
          ? 'Send shares the selected step and preview. Pauses after 90s idle.'
          : ticket
            ? 'Edits stay in preview.'
            : 'Only messages you send and their previews are shared.');
  }
  function bind() {
    const box = $('dirChatInput');
    if (!box) return;
    box.oninput = () => {
      drafts.set(selected(), box.value);
      refresh();
    };
    box.onkeydown = (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        queue();
      }
    };
    $('dirChatSend').onclick = queue;
    $('dirChatStop').onclick = () =>
      close(ticket && !ticket.sent ? 'Message cancelled.' : 'Live chat ended.');
    refresh();
  }
  return {
    receive,
    html,
    bind,
    change,
    detach: () => close('', true),
    active: () => !!(ticket || wait || busy),
  };
}
