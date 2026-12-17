// A paired guest can only answer the one task routed to it by an open Director.
// The Worker relays bytes to this tab. Files, tasks and results never enter the URL.
const directorChannels = new WeakMap();

async function directorGuestCall(guest, name, args) {
  const channel = directorChannels.get(guest);
  const current = channel?.pending;
  if (name === 'director_poll') return { data: current?.task || { waiting: true } };
  if (!current || current.task.job !== args.job) throw Error('This task has ended or changed.');
  const { task, assets } = current;
  if (name === 'director_asset') {
    const { slot, image } = args;
    if (task.task !== 'turn' || !task.url || !['screen1', 'screen2', 'logo'].includes(slot))
      throw Error('That file was not requested.');
    if (
      assets[slot] ||
      current.busy ||
      typeof image !== 'string' ||
      image.length > 8500000 ||
      !/^data:image\/(png|jpeg|webp);base64,/.test(image)
    )
      throw Error('Check the requested file.');
    current.busy = true;
    try {
      const bitmap = await createImageBitmap(directorFile(image));
      const { width, height } = bitmap;
      bitmap.close();
      if (!width || !height || width > 6000 || height > 6000 || width * height > 16000000)
        throw Error('Check image dimensions.');
      if (channel.pending !== current) throw Error('Task cancelled.');
      assets[slot] = image;
    } finally {
      current.busy = false;
    }
    return { data: { received: slot } };
  }
  if (name !== 'director_reply') throw Error('Unknown task.');
  const references = task.url
    ? { url: task.url, frames: [assets.screen1, assets.screen2], mark: assets.logo }
    : channel.clarification;
  const complete = references?.mark && references.frames.every(Boolean);
  const result = directorProtocol.validateResult(JSON.stringify(args.result), {
    brief: task.brief,
    images: complete ? [1, 2, 3] : [],
    node: task.node,
  });
  channel.clarification = complete && result.action === 'ask' ? references : null;
  if (result.action === 'create') {
    if (!complete) throw Error('Send both product views and the original logo first.');
    result.reference = references;
  }
  current.done(result);
  return { data: { received: true } };
}

async function directorSmallPreview(src) {
  if (!src || src.length <= 180000) return src;
  const img = new Image();
  img.src = src;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = Math.min(img.naturalWidth, 800);
  c.height = Math.round((c.width * img.naturalHeight) / img.naturalWidth);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  for (const quality of [0.78, 0.58, 0.36]) {
    const small = c.toDataURL('image/jpeg', quality);
    if (small.length <= 180000) return small;
  }
  throw Error('The review image is too large. Try a smaller board.');
}

function directorGuest(guest, ended) {
  if (!canvasInvites.directorGuests().includes(guest)) throw Error('Approve this chat first.');
  const channel = {};
  const provider = guest.agent === 'codex' ? 'Codex' : 'Claude Code';
  function close() {
    if (directorChannels.get(guest) !== channel) return;
    directorChannels.delete(guest);
    guest.cancelDirector = null;
    channel.pending?.fail(Error('The chat disconnected.'));
    channel.clarification = null;
  }
  guest.cancelDirector?.();
  directorChannels.set(guest, channel);
  guest.cancelDirector = () => {
    close();
    ended();
  };
  async function request(op, params, signal) {
    if (op === 'close') {
      close();
      return {};
    }
    // Guests can direct and review, but never receive an image-generation job.
    if (op !== 'turn' || params.provider || params.prompt)
      throw Error('Invited chats can only return design decisions. Lukis draws the illustration.');
    const preview = await directorSmallPreview(params.preview);
    signal.throwIfAborted();
    if (directorChannels.get(guest) !== channel || !canvasInvites.directorGuests().includes(guest))
      throw Error('Reconnect your chat to continue.');
    if (channel.pending) throw Error('A request is already in progress.');
    if (params.url) channel.clarification = null;
    const instructions =
      lukisGuestRules +
      'Lukis draws all illustrations locally. The art action is a JSON plan only. ' +
      (params.url
        ? 'Inspect this public product visually. Upload only two original views and a matching original mark in slots screen1, screen2, logo before replying with create. If blocked use ask. '
        : '') +
      directorProtocol.system;
    const task = { ...params, preview, task: 'turn', policy: 'lukis-local-art-v1', job: crypto.randomUUID(), instructions };
    if (JSON.stringify(task).length > 230000) throw Error('Shorten the brief or your message.');
    return new Promise((resolve, reject) => {
      function finish(fn, value) {
        clearTimeout(timer);
        signal.removeEventListener('abort', cancel);
        if (channel.pending?.task === task) channel.pending = null;
        fn(value);
      }
      function cancel() {
        finish(reject, Error('Request cancelled.'));
      }
      const timer = setTimeout(
        () => finish(reject, Error('The invited chat did not reply. Ask it to resume checking for tasks.')),
        150000,
      );
      signal.addEventListener('abort', cancel, { once: true });
      channel.pending = {
        task,
        assets: {},
        done: (value) => finish(resolve, value),
        fail: (e) => finish(reject, e),
      };
    });
  }
  return { provider, session: crypto.randomUUID(), request, art: false, imageProvider: null, vision: true };
}

// Pair only with the local connector window this user just opened. The local
// user must approve a particular provider before the message port is returned.
function directorLocal(signal, ended) {
  const origin = 'http://127.0.0.1:18945';
  const popup = window.open(origin + '/pair', '_blank', 'popup,width=490,height=680');
  if (!popup) throw Error('Allow the connection window and try again.');
  return new Promise((resolve, reject) => {
    let port,
      mode,
      closed = false,
      pending = null;
    const timer = setTimeout(() => finish('Start Lukis Connect on this computer and try again.'), 90000);
    const poll = setInterval(() => {
      if (popup.closed) finish('The connector window closed.');
    }, 750);
    function cancel() {
      finish('Connection stopped.');
    }
    function finish(reason) {
      if (closed) return;
      closed = true;
      clearInterval(poll);
      clearTimeout(timer);
      window.removeEventListener('message', onmessage);
      signal.removeEventListener('abort', cancel);
      pending?.fail(Error(reason || 'Disconnected.'));
      port?.postMessage({ op: 'close' });
      port?.close();
      if (!popup.closed) popup.close();
      if (!port) reject(Error(reason || 'Connection cancelled.'));
      else if (reason) ended();
    }
    function request(op, params, abort) {
      if (op === 'close') {
        finish();
        return Promise.resolve({});
      }
      if (closed || pending) throw Error('Check your connection.');
      if (op === 'art' ? mode !== 'codex' || params.provider !== 'codex' : op !== 'turn' || params.provider)
        throw Error('Use only the approved assistant.');
      abort.throwIfAborted();
      const id = crypto.randomUUID();
      return new Promise((done, fail) => {
        function stop() {
          port.postMessage({ op: 'cancel', id });
          fail(Error('Stopped.'));
          pending = null;
        }
        abort.addEventListener('abort', stop, { once: true });
        pending = { id, done, fail, clear: () => abort.removeEventListener('abort', stop) };
        port.postMessage({ id, op, params });
      });
    }
    function onmessage(e) {
      if (e.origin === origin && e.source === popup && e.data?.type === 'lukis-ready') {
        popup.postMessage({ type: 'lukis-request' }, origin);
        return;
      }
      if (
        e.origin !== origin ||
        e.source !== popup ||
        e.data?.type !== 'lukis-connected' ||
        !e.ports[0]
      )
        return;
      port = e.ports[0];
      mode = e.data.mode;
      if (!['claude', 'codex'].includes(mode)) {
        port.postMessage({ op: 'close' });
        port.close();
        port = null;
        return finish('Choose one assistant in Lukis Connect to continue.');
      }
      signal.removeEventListener('abort', cancel);
      window.removeEventListener('message', onmessage);
      clearTimeout(timer);
      port.onmessage = (event) => {
        const result = event.data;
        if (result?.op === 'disconnect') return finish('Your local session ended.');
        if (!pending || result?.id !== pending.id) return;
        const job = pending;
        pending = null;
        job.clear();
        if (result.error) job.fail(Error(String(result.error).slice(0, 250)));
        else job.done(result.value);
      };
      resolve({
        provider: mode === 'codex' ? 'Codex' : 'Claude Code',
        session: crypto.randomUUID(),
        request,
        art: mode !== 'claude',
        imageProvider: mode === 'claude' ? null : 'codex',
        vision: true,
      });
    }
    signal.addEventListener('abort', cancel, { once: true });
    window.addEventListener('message', onmessage);
  });
}
