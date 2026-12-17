import { DurableObject } from 'cloudflare:workers';

// Display hints only. Self-reported MCP names never confer capabilities.
function clientLabel(name, kind) {
  if (kind === 'claude') return 'claude';
  const id = typeof name === 'string' && name.length <= 64 ? name.trim().toLowerCase() : '';
  if (['codex', 'codex-mcp-client', 'codex-app-server', 'codex_cli_rs', 'codex-cli', 'openai-codex'].includes(id))
    return 'codex';
  if (['claude', 'claude-ai', 'claude.ai', 'claude-code', 'claude code', 'claude-desktop'].includes(id))
    return 'claude';
  if (['cursor', 'cursor-vscode', 'cursor-composer'].includes(id)) return 'cursor';
  return 'mcp';
}

function sameHash(stored, supplied) {
  return (
    !!stored &&
    crypto.subtle.timingSafeEqual(
      new TextEncoder().encode(stored),
      new TextEncoder().encode(supplied),
    )
  );
}

// One short-lived object per editor connection. The hibernating socket holds only
// authentication metadata. Art and pending proposals live in the editor.
export class LukisLink extends DurableObject {
  pending = new Map();
  chatPending = false;
  socket() {
    const [ws] = this.ctx.getWebSockets();
    if (!ws || ws.readyState !== WebSocket.OPEN) return null;
    const state = ws.deserializeAttachment();
    if (!state || Date.now() >= state.expiresAt) return null;
    return { ws, state };
  }
  async fetch(request) {
    if (
      this.ctx.getWebSockets().length ||
      request.headers.get('Upgrade')?.toLowerCase() !== 'websocket'
    )
      return new Response('Try again.', { status: 409 });
    const { pathname, searchParams } = new URL(request.url);
    const invite = pathname.startsWith('/api/ai/invite/');
    const pair = request.headers.get('X-Lukis-Link');
    const kind = invite ? 'invite' : searchParams.get('kind');
    if (!invite && (!pair || !['native', 'claude', 'auto'].includes(kind)))
      return new Response(null, { status: 400 });
    const [client, ws] = Object.values(new WebSocketPair());
    const expiresAt = Date.now() + 300000;
    this.ctx.acceptWebSocket(ws);
    ws.serializeAttachment({ kind, expiresAt });
    await this.ctx.storage.setAlarm(expiresAt);
    const message = invite ? { type: 'waiting', expiresAt } : { type: 'pair', pair, expiresAt };
    ws.send(JSON.stringify(message));
    return new Response(null, { status: 101, webSocket: client });
  }
  // Only one chat may claim an invitation. Its cookie has no tool privileges
  // until the owner approves the matching check on the original editor socket.
  join(pendingHash) {
    const s = this.socket();
    if (s?.state.kind !== 'invite') return null;
    if (s.state.pendingHash || s.state.tokenHash) return { used: true };
    const check = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0');
    s.ws.serializeAttachment({ ...s.state, pendingHash, check });
    s.ws.send(JSON.stringify({ type: 'request', check }));
    return { status: 'awaiting_approval', check, expiresAt: s.state.expiresAt };
  }
  grant({ clientId, redirect, challenge, codeHash, kind }) {
    const s = this.socket();
    if (
      !s ||
      !['native', 'claude'].includes(kind) ||
      (s.state.kind !== 'auto' && s.state.kind !== kind) ||
      s.state.tokenHash ||
      s.state.codeHash
    )
      return false;
    s.ws.serializeAttachment({
      ...s.state,
      callbackKind: kind,
      clientId,
      redirect,
      challenge,
      codeHash,
      codeExpires: Math.min(Date.now() + 120000, s.state.expiresAt),
    });
    return true;
  }
  async redeem({ clientId, redirect, challenge, codeHash, tokenHash }) {
    const s = this.socket();
    if (
      !s ||
      !s.state.codeHash ||
      s.state.codeExpires <= Date.now() ||
      s.state.clientId !== clientId ||
      s.state.redirect !== redirect ||
      s.state.challenge !== challenge ||
      !sameHash(s.state.codeHash, codeHash)
    )
      return null;
    const expiresAt = Date.now() + 1800000;
    // Consume the grant synchronously so two overlapping exchanges cannot succeed.
    const { kind, callbackKind } = s.state;
    s.ws.serializeAttachment({ kind, callbackKind, tokenHash, expiresAt });
    await this.ctx.storage.setAlarm(expiresAt);
    s.ws.send(JSON.stringify({ type: 'authorized', kind: callbackKind || kind, expiresAt }));
    return { expiresAt };
  }
  identify(hash, name) {
    const s = this.socket();
    if (s?.state.kind !== 'auto' || !sameHash(s.state.tokenHash, hash)) return false;
    const client = clientLabel(name, s.state.callbackKind);
    if (!s.state.client || (s.state.client === 'mcp' && client !== 'mcp')) {
      s.ws.serializeAttachment({ ...s.state, client });
      s.ws.send(JSON.stringify({ type: 'client', client }));
    }
    return true;
  }
  async run(hash, job) {
    const s = this.socket();
    if (s?.state.kind === 'invite' && sameHash(s.state.pendingHash, hash))
      return { status: 'awaiting_approval', check: s.state.check, expiresAt: s.state.expiresAt };
    if (!sameHash(s?.state.tokenHash, hash)) return null;
    const director = s.state.kind === 'auto';
    if (!job) return director ? { ok: true, director: true } : { ok: true };
    const isDirection = job.name === 'lukis_art_director';
    const isChat = job.name === 'lukis_live_chat';
    if ((isDirection || isChat) && !director) return null;
    if (director && !isDirection && !isChat && job.name !== 'lukis_get_selection') return null;
    if (isChat && this.chatPending)
      return { error: 'A chat turn is already waiting. Leave it open and stop here.' };
    if (this.pending.size >= 3)
      return { error: 'Another preview is in progress. Try again shortly.' };
    const id = crypto.randomUUID();
    return new Promise((resolve) => {
      const finish = (reply) => {
        clearTimeout(timer);
        this.pending.delete(id);
        if (isChat) {
          this.chatPending = false;
          if (!reply || Date.now() >= s.state.expiresAt) reply = { data: { status: 'closed' } };
        }
        resolve(reply);
      };
      // A live turn waits in the editor for up to 90s. Leave room for a render
      // and network latency without extending the authenticated grant.
      const timer = isChat
        ? setTimeout(
            () => finish({ error: 'Live chat timed out. Stop here.' }),
            Math.min(110000, Math.max(0, s.state.expiresAt - Date.now())),
          )
        : setTimeout(
            () => finish({ error: 'Bring the Lukis tab to the front and retry.' }),
            isDirection ? 25000 : 14500,
          );
      if (isChat) this.chatPending = true;
      this.pending.set(id, finish);
      try {
        s.ws.send(JSON.stringify({ type: 'tool', id, ...job }));
      } catch {
        finish(null);
      }
    });
  }
  async webSocketMessage(ws, raw) {
    const current = this.socket();
    if (!current || current.ws !== ws || typeof raw !== 'string' || raw.length > 270000)
      return this.stop(ws);
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return this.stop(ws);
    }
    const { kind, pendingHash, check, tokenHash } = current.state;
    if (kind === 'invite' && pendingHash && msg?.type === 'allow' && msg.check === check) {
      const expiresAt = Date.now() + 1800000;
      ws.serializeAttachment({ kind, tokenHash: pendingHash, expiresAt });
      await this.ctx.storage.setAlarm(expiresAt);
      ws.send(JSON.stringify({ type: 'authorized', expiresAt }));
      return;
    }
    if (!tokenHash || typeof msg?.id !== 'string') return this.stop(ws);
    const done = this.pending.get(msg.id);
    if (!done) return;
    done(msg.error ? { error: String(msg.error).slice(0, 260) } : { data: msg.data, png: msg.png });
  }
  stop(ws) {
    for (const finish of this.pending.values()) finish(null);
    try {
      ws.serializeAttachment(null);
      ws.close(1000, 'Link closed');
    } catch {}
  }
  async webSocketClose(ws) {
    this.stop(ws);
    await this.ctx.storage.deleteAlarm();
  }
  async webSocketError(ws) {
    this.stop(ws);
    await this.ctx.storage.deleteAlarm();
  }
  async alarm() {
    const current = this.socket();
    if (current) return this.ctx.storage.setAlarm(current.state.expiresAt);
    for (const ws of this.ctx.getWebSockets()) this.stop(ws);
  }
}
