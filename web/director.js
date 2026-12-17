// The graph owns previews. Only an explicit Add to canvas reaches the document.
async function directorRaster(scenes, width) {
  const c = document.createElement('canvas');
  c.width = width * scenes.length;
  c.height = Math.round((width * SIZES[scenes[0].size]) / 1080);
  const ctx = c.getContext('2d');
  for (const [i, scene] of scenes.entries()) {
    const src = URL.createObjectURL(new Blob([exportFrame(scene).svg], { type: 'image/svg+xml' }));
    try {
      const img = new Image();
      img.src = src;
      await img.decode();
      ctx.drawImage(img, i * width, 0, width, c.height);
    } finally {
      URL.revokeObjectURL(src);
    }
  }
  return c.toDataURL('image/jpeg', 0.93);
}

function directorFile(data) {
  const [head, body] = data.split(',');
  const bytes = Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
  return new File([bytes], 'reference', { type: head.slice(5, -7) });
}

let directorSession;
function directorOpen(approved) {
  const online =
    location.protocol === 'https:' ||
    (['127.0.0.1', 'localhost'].includes(location.hostname) && location.protocol === 'http:');
  const local = location.origin === 'https://lukis.io';
  let automatic = true,
    preferLukis = true;
  const token = document.querySelector('meta[name="lukis-director"]')?.content;
  if (!directorSession?.guard())
    directorSession = {
      guard: studioGuard(),
      graph: directorEngine(),
      messages: [],
      selected: 'product',
      draft: null,
    };
  const state = directorSession;
  const { guard, graph, messages } = state;
  const nodes = {
    product: 'Product',
    brief: 'Brief',
    brand: 'Brand kit',
    direction: 'Art direction',
    art: 'Illustration',
    type: 'Typography',
    layout: 'Layout',
    proof: 'Phone proof',
  };
  const hints = {
    product: 'Paste a public product link on its own.',
    brief: 'Change the headline or call to action.',
    brand: 'Review the source logo or lock this step.',
    direction: 'Describe the story, setting or mood.',
    art: 'Describe what to change in the illustration.',
    type: 'Try “Make the type 25% larger.”',
    layout: 'Compare the compositions or choose one.',
    proof: 'Ask for a critique at phone size.',
  };
  const pos = [
    [0, 0],
    [0, 1],
    [1, 0],
    [0, 2],
    [0, 3],
    [1, 2],
    [1, 3],
    [1, 4],
  ];
  let remote = online && !token ? connectAI.director() : null;
  let browserInput = '';
  let connection,
    running,
    errorText = '',
    status = '',
    typed = '';
  let focusPreview = false,
    comparing = '',
    phase = '';
  // Browser and invited connections are planning channels only. A native image
  // can be requested only from a local, explicitly selected Codex connection.
  const nativeImages = () =>
    !!(
      connection?.request &&
      connection.provider === 'Codex' &&
      connection.art === true &&
      connection.imageProvider === 'codex'
    );
  const draftsByStep = new Map();
  const active = () => graph.get()?.payload;
  const workspace =
    '<div id="dirBar"></div><div id="dirGraph" aria-label="Plan"></div>' +
    '<div id="dirStage"></div><section id="dirPanel"><div id="dirHead"></div><div id="dirLog"></div>' +
    '<div id="dirFoot"></div></section><input id="dirProjects" type="file" accept=".lukis" multiple hidden><input id="dirFile" type="file" hidden accept="image/png,image/jpeg,image/webp">';
  dialog('Art Director', '<div id="director"></div>');
  $('dialogTitle').insertAdjacentHTML('afterbegin', icon('studioSpark'));
  const root = $('director');
  const modal = $('modal');
  function check(signal) {
    signal.throwIfAborted();
    if (remote && !remote.connected) throw Error('Reconnect your assistant to continue.');
    if (!root.isConnected || !modal.open || !guard()) throw Error('Canvas changed. Reopen Art Director.');
  }
  function lost() {
    stop();
    connection = null;
    preferLukis = true;
    if (root.isConnected && modal.open) {
      errorText = '';
      draw();
    }
  }
  async function request(op, params, signal) {
    if (
      op === 'art' &&
      (!nativeImages() ||
        preferLukis ||
        params.provider !== 'codex' ||
        state.draft?.session !== connection.session)
    )
      throw Error('Draw this illustration in Lukis.');
    if (connection?.request) {
      const answer = await connection.request(op, params, signal);
      if (signal) check(signal);

      return answer;
    }
    const response = await fetch('/api/director', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-lukis-director': token },
      body: JSON.stringify({ op, session: connection?.session, ...params }),
      signal,
    });
    const result = await response.json();
    if (response.status === 401) connection = null;
    if (!response.ok) throw Error(result.error || 'Check the local Claude connection.');
    if (signal) check(signal);

    return result;
  }
  function stop() {
    running?.abort();
    graph.cancel();
    running = null;
    status = '';
    comparing = '';
    phase = '';
  }
  function disconnect() {
    if (connection) request('close', {}).catch(() => {});
    connection = null;
    preferLukis = true;
  }
  function dismissed() {
    if (modal.open && root.isConnected) return;
    detach();
    removed.disconnect();
    window.removeEventListener('pagehide', dismissedPage);
    modal.removeEventListener('close', dismissed);
    stop();
    disconnect();
  }
  modal.addEventListener('close', dismissed);
  const removed = new MutationObserver(() => {
    if (!root.isConnected) dismissed();
  });
  removed.observe($('dialogBody'), { childList: true });
  window.addEventListener('pagehide', dismissedPage);
  function dismissedPage() {
    detach();
    stop();
    disconnect();
  }
  if (online && canvasInvites.directorGuests().includes(approved)) connection = directorGuest(approved, lost);
  async function run(label, task, fromAssistant = false) {
    if (running) return;
    const job = (running = new AbortController());
    phase = state.selected;
    status = label;
    errorText = '';
    draw();
    try {
      check(job.signal);
      return await task(job.signal);
    } catch (err) {
      if (!job.signal.aborted) errorText = err.message;
      if (fromAssistant) throw err;
    } finally {
      if (running === job) {
        stop();
        if (root.isConnected && modal.open) draw();
      }
    }
  }
  const say = (text, role = 'assistant') => messages.push({ role, text });
  const image = (src, alt) => (src ? '<img src="' + esc(src) + '" alt="' + esc(alt) + '">' : '');
  const role = (s, key) => s.layers.find((l) => (l.role || l.id) === key && !l.hidden);
  async function finish(signal, ticket, info, bases, layout) {
    const item = bases[layout - 1];
    if (!item) throw Error('Choose an available layout.');
    const proof = await directorRaster([item.scene], 720);
    check(signal);
    const payload = { ...info, bases, layout, proof, scene: item.scene, issues: item.issues };
    if (ticket) payload.reviewed = false;
    if (ticket) graph.commit(ticket, payload);
    else graph.start(payload);
    remote?.invalidate();
    state.draft = null;
  }
  async function base(item, original = item.scene) {
    return {
      name: item.name,
      scene: item.scene,
      original,
      issues: item.issues,
      thumb: await directorRaster([item.scene], 240),
    };
  }
  async function usePage(signal, source = design(), ticket = null) {
    const scene = copyScene(source);
    if (!scene.layers.length) throw Error('Choose a board with visible content.');
    const mark = role(scene, 'title');
    const hero = scene.layers.find((l) => l.kind === 'image' && l !== mark && !l.hidden);
    const title = scene.name || 'Untitled';
    const brief = {
      title,
      subtitle: role(scene, 'subtitle')?.text || title,
      cta: role(scene, 'cta')?.text || scene.cta || title,
      context: 'Current editable canvas for ' + title,
      style: 'Preserve the existing visual identity.',
    };
    const item = await studioItem({ scene, name: title }, false);
    const logo = mark?.kind === 'image' ? mark.text : null;
    const plan = hero?.lukisIllustration ? directorPlan(hero.lukisIllustration, brief) : null;
    if (plan) preferLukis = true;
    await finish(
      signal,
      ticket,
      { brief, logo, art: hero?.text, scale: 1, plan, method: plan ? 'Lukis' : 'Imported' },
      [await base(item)],
      1,
    );
    state.selected = 'proof';
  }

  async function revise(result, signal) {
    const p = active();
    const node = { type: 'type', copy: 'brief', layout: 'layout' }[result.action];
    if (!node || !p) throw Error('Preview a design first.');
    if (result.action === 'layout' && p.layout === result.layout) return;
    const ticket = graph.begin(node);
    if (node === 'layout') return finish(signal, ticket, p, p.bases, result.layout);
    const scale = node === 'type' ? result.scale : p.scale;
    if (node === 'type' && scale === p.scale) throw Error('That size is already selected.');
    const brief = { ...p.brief, ...result.brief };
    const bases = [];
    for (const b of p.bases) {
      check(signal);
      let original = b.original;
      if (node === 'brief') original = (await directorRevise(original, result)).scene;
      const item =
        scale === 1
          ? await studioItem({ scene: copyScene(original) }, false)
          : await directorRevise(original, { action: 'type', scale });
      bases.push(await base({ ...item, name: b.name }, original));
    }
    await finish(signal, ticket, { ...p, brief, scale }, bases, p.layout);
  }
  async function replaceArt(p, art, signal, plan) {
    const bases = [];
    function swap(source) {
      const s = copyScene(source);
      const matches = s.layers.filter((l) => l.kind === 'image' && l.text === p.art);
      if (matches.length !== 1 || p.art === p.logo) throw Error('Choose a single, separate campaign image.');
      const l = matches[0];
      if (l.locked || l.component || l.group || l.photoId || l.original || l.brandLinks)
        throw Error('Unlock and detach the illustration first.');
      if (Math.abs(art.width / art.height / (l.w / l.h) - 1) > 0.01)
        throw Error('Match the proportions of the original image.');
      l.text = art.text;
      if (plan) l.lukisIllustration = plan;
      else delete l.lukisIllustration;
      return s;
    }
    for (const b of p.bases) {
      check(signal);
      const scene = swap(b.scene);
      bases.push(await base(await studioItem({ scene, name: b.name }, false), swap(b.original)));
    }
    return bases;
  }
  async function paint(signal, file, builtin = false) {
    const p = active();
    const draft = state.draft || p;
    const { brief, ref } = draft;
    const format = p?.scene.size || 'portrait';
    const ticket = p && graph.begin(draft.node === 'direction' ? 'direction' : 'art');
    const plan = builtin ? directorPlan(draft.plan, brief) : null;
    const method = plan ? 'Lukis' : file ? 'Imported' : 'Codex';
    phase = 'art';
    if (plan) {
      status = 'Drawing the illustration in this tab…';
      draw();
      file = await directorIllustrate(plan, format);
      check(signal);
    }
    if (!file) {
      if (!nativeImages() || preferLukis || draft.session !== connection.session)
        throw Error('This connection uses Lukis illustration.');
      status = 'Drawing with Codex…';
      draw();
      const prompt = studioArtPrompt(brief, format);
      const answer = await request(
        'art',
        { prompt, size: format, provider: connection.imageProvider },
        signal,
      );
      file = directorFile(answer.image);
      const bitmap = await createImageBitmap(file);
      try {
        const ratio = 1080 / SIZES[format];
        const mismatch = bitmap.width / bitmap.height / ratio;
        if (Math.abs(mismatch - 1) > 0.01) {
          if (mismatch < 0.8 || mismatch > 1.25 || bitmap.width < 720)
            throw Error('The generated proportions differ too much. Request a new illustration.');
          const c = document.createElement('canvas');
          c.width = Math.round(Math.min(bitmap.width, bitmap.height * ratio));
          c.height = Math.round(c.width / ratio);
          c.getContext('2d').drawImage(bitmap, (c.width - bitmap.width) / 2, (c.height - bitmap.height) / 2);
          const blob = await new Promise((resolve) => c.toBlob(resolve, 'image/png'));
          if (!blob) throw Error('Could not fit this illustration.');
          file = new File([blob], 'campaign.png', { type: 'image/png' });
          say('The illustration was centre-cropped to fit this board. Check the framing.', 'system');
        }
      } finally {
        bitmap.close();
      }
    }
    const art = await readArtwork(file);
    check(signal);
    if (art.kind !== 'image' || art.width < 720 || art.text === p?.logo)
      throw Error('Choose separate campaign artwork at least 720 pixels wide.');
    if (p) {
      const bases = await replaceArt(p, art, signal, plan);
      await finish(
        signal,
        ticket,
        {
          ...p,
          art: art.text,
          brief,
          plan,
          method,
          browserPlan: !!(p.browserPlan && builtin && draft.browserPlan),
        },
        bases,
        p.layout,
      );
      say('Illustration replaced. The logo, wording and layout are unchanged.', 'system');
      return;
    }
    phase = 'layout';
    status = 'Composing three layouts…';
    draw();
    const logo = {
      id: uid(),
      kind: 'logo',
      name: brief.title,
      value: await readArtwork(directorFile(ref.mark)),
    };
    const upload = shape('image', art.text, art.fill, 0, 0, art.width, art.height);
    const source = { ...design(), size: format };
    const { items } = await studioCampaignPlan({ brief, upload, logo, current: guard, source });
    const bases = [];
    for (const item of items) {
      if (plan)
        item.scene.layers.find((l) => l.kind === 'image' && l.text === art.text).lukisIllustration = plan;
      bases.push(await base(item));
    }
    check(signal);
    const passing = items.findIndex((i) => !i.issues.length);
    let layout = passing < 0 ? 1 : passing + 1,
      reviewed = false;
    if (connection) {
      phase = 'proof';
      comparing = bases[layout - 1].thumb;
      status = connection.provider + ' is comparing the layouts…';
      draw();
      const preview = await directorRaster(
        items.map((i) => i.scene),
        320,
      );
      try {
        const review = await request(
          'turn',
          {
            node: 'review',
            brief,
            preview,
            message: 'Compare these three compositions at phone size. Choose the strongest ad.',
          },
          signal,
        );
        if (review.action === 'layout') {
          layout = review.layout;
          reviewed = true;
        }
        say(review.reply);
      } catch (err) {
        check(signal);
        say('Review unavailable. ' + err.message + ' Compare the three layouts below.', 'system');
      }
    }
    await finish(
      signal,
      null,
      {
        brief,
        logo: logo.value.text,
        ref,
        art: art.text,
        scale: 1,
        session: draft.session,
        browserPlan: !!draft.browserPlan,
        plan,
        method,
        reviewed,
      },
      bases,
      layout,
    );
    state.selected = 'layout';
  }

  // The assistant may revise only a campaign created during this exact grant.
  // Previously opened files, saved drafts and uploads are never exposed here.
  const live =
    remote && !connection
      ? directorLive({
          port: remote,
          graph,
          nodes,
          active,
          selected: () => state.selected,
          ready: () => !running && !state.draft && guard() && modal.open && root.isConnected && !connection,
          apply: (node, key, value) =>
            run(
              remote.name + ' is updating ' + nodes[node].toLowerCase() + '…',
              (signal) => editStep(node, key, value, signal),
              true,
            ),
          record: (text, role, label) => messages.push({ text, role, label }),
          render: () => {
            if (root.isConnected && modal.open && !running) draw();
          },
        })
      : null;
  function detach() {
    if (remote?.execute !== assistantTurn) return;
    live?.detach();
    delete remote.chat;
    delete remote.changed;
    delete remote.execute;
    delete remote.lost;
    delete remote.version;
    delete remote.refresh;
  }
  if (remote) {
    remote.execute = assistantTurn;
    if (live) {
      remote.chat = live.receive;
      remote.changed = live.change;
    }
    remote.version = () =>
      state.sharedWith === remote && active()?.browserPlan ? graph.state().current : null;
    remote.refresh = () => {
      if (!running && root.isConnected && !$('dirUrl')?.matches(':focus')) draw();
      else {
        for (const badge of root.querySelectorAll('.dirConnected'))
          badge.textContent = remote.name + ' connected';
        if ($('dirRequest')) $('dirRequest').textContent = 'Copy prompt for ' + remote.name;
      }
    };
    remote.lost = () => {
      detach();
      remote = null;
      stop();
      if (root.isConnected && modal.open) {
        errorText = '';
        draw();
      }
    };
  }
  async function browserPlan(input, choices, signal) {
    if (!remote?.connected) throw Error('Reconnect your assistant to start a campaign.');
    if (active() || state.draft) throw Error('Choose New plan to start a different campaign.');
    const refUrl = studioReference(input);
    const link = remote;
    const draft = await directorReadLink(refUrl.href, choices, signal);
    check(signal);
    if (link !== remote || !link.connected) throw Error('Reconnect your assistant to continue.');
    state.draft = { ...draft, browserPlan: true };
    state.selected = 'direction';
    state.sharedWith = remote;
    try {
      await paint(signal, null, true);
      browserInput = '';
      say(
        'Read the public page and original mark from ' +
          refUrl.hostname +
          '. Lukis drew the illustration. Check the logo and headline before publishing.',
        'system',
      );
    } catch (err) {
      if (state.draft?.ref === draft.ref) state.draft = null;
      throw err;
    }
  }
  async function editStep(node, key, value, signal) {
    const original = active();
    if (!original) throw Error('Start with a product link or select a design first.');
    if (key === 'scale') {
      if (original.scale !== value) await revise({ action: 'type', scale: value }, signal);
    } else if (key === 'headline') {
      if (original.brief.subtitle !== value)
        await revise({ action: 'copy', brief: { subtitle: value } }, signal);
    } else if (key === 'layout') {
      await revise({ action: 'layout', layout: value }, signal);
    } else if (['light', 'architecture', 'accent', 'focal', 'path'].includes(key) && original.plan) {
      if (original.plan[key] === value) return;
      const plan = { ...original.plan, [key]: value };
      const style =
        'Preserve the composition. ' +
        (plan.path ? plan.architecture + ' landscape with a ' + plan.path : plan.subject) +
        ' in ' +
        (plan.light === 'blue' ? 'blue hour' : plan.light) +
        ' light.';
      const draft = (state.draft = { ...original, plan, node, brief: { ...original.brief, style } });
      try {
        await paint(signal, null, true);
      } finally {
        if (state.draft === draft) state.draft = null;
      }
    } else throw Error('Choose an editable setting for this step.');
  }
  async function assistantTurn(args) {
    if (live?.active()) throw Error('Use lukis_live_chat to answer the current design request.');
    const link = remote;
    if (
      !link?.connected ||
      connection ||
      running ||
      state.draft ||
      !guard() ||
      !root.isConnected ||
      !modal.open
    )
      throw Error('Wait for Art Director to be ready in your paired tab.');
    const original = active();
    if (original && (!original.browserPlan || state.sharedWith !== link))
      throw Error('Ask the designer to start a new plan for this connection.');
    return run(
      link.name + ' is preparing a preview…',
      async (signal) => {
        if (args.url) await browserPlan(args.url, args, signal);
        else {
          const key = ['light', 'scale', 'layout', 'headline'].find((k) => Object.hasOwn(args, k));
          if (!key) throw Error('Choose a light, scale, layout or headline.');
          const node = (state.selected = { light: 'art', scale: 'type', layout: 'layout', headline: 'brief' }[
            key
          ]);
          await editStep(node, key, args[key], signal);
        }
        check(signal);
        const now = active(),
          v = graph.state().current;
        if (link !== remote || !link.connected || !now.browserPlan || state.sharedWith !== link)
          throw Error('Connection ended.');
        const png = await directorMcpPreview(now.proof);
        check(signal);
        if (link !== remote || !link.connected || now !== active()) throw Error('Preview changed.');
        say(link.name + ' proposed V' + v + '. Review it here before adding it to the canvas.', 'system');
        return {
          png,
          data: {
            status: 'preview',
            version: v,
            source: now.ref.url,
            source_type: 'public page and source mark',
            headline: now.brief.subtitle,
            layout: now.layout,
            light: now.plan?.light,
            scale: now.scale,
            layer_count: now.scene.layers.length,
            issues: now.issues.map((i) => String(i.message).slice(0, 100)).slice(0, 6),
            next: 'Review the preview. Only the designer can add it to the canvas.',
          },
        };
      },
      true,
    );
  }

  async function send(message, signal) {
    const p = active();
    const brief = state.draft?.brief || p?.brief;
    let url;
    if (!brief && /^(?:https?:\/\/|[^\s/]+\.[a-z]{2,}(?:\/|$))/i.test(message))
      url = studioReference(message).href;
    if (brief && /^(?:https?:\/\/|[^\s/]+\.[a-z]{2,}(?:\/|$))/i.test(message) && state.selected === 'product')
      throw Error('Start a new plan to change products.');
    const history = messages.filter((m) => m.role !== 'system').slice(-8);
    say(message, 'user');
    if (url) {
      phase = 'product';
      status = 'Opening the product and checking its logo…';
    }
    draw();
    const result = await request(
      'turn',
      { node: url ? 'product' : state.selected, message, history, brief, url, preview: p?.proof },
      signal,
    );
    say(result.reply);
    if (result.action === 'create' && result.reference) {
      state.draft = {
        ref: result.reference,
        plan: directorPlan(result.plan, result.brief),
        brief: result.brief,
        node: 'product',
        session: connection.session,
      };
      state.selected = 'direction';
    } else if (result.action === 'art' && brief) {
      if (p && !p.art) throw Error('This board has no separate illustration.');
      const node = state.selected === 'direction' ? 'direction' : 'art';
      state.draft = {
        ...(p ? { ref: p.ref, session: p.session } : state.draft),
        brief: { ...brief, style: result.artDirection },
        plan: directorPlan(
          result.plan,
          { ...brief, style: result.artDirection },
          p?.plan,
          !!result.plan?.relight ||
            /blue.hour|sunset|sunrise|night|lighting|moonlit|dusk|twilight|siang|malam/i.test(message),
        ),
        node,
      };
      state.selected = node;
    } else if (result.action === 'copy' && !p && brief) {
      Object.assign(state.draft.brief, result.brief);
    } else if (['layout', 'type', 'copy'].includes(result.action)) {
      if (state.draft)
        throw Error('Generate or discard the pending illustration before editing the layout or text.');
      await revise(result, signal);
    }
    if (automatic && ['create', 'art'].includes(result.action) && state.draft && connection) {
      if (!nativeImages() || preferLukis) await paint(signal, null, true);
      else if (connection.request && state.draft.session === connection.session) await paint(signal);
    }
  }

  function draw() {
    const p = active(),
      draft = state.draft,
      data = draft || p,
      snap = graph.state();
    const selected = state.selected,
      locked = snap.locks.includes(selected);
    const off = running ? ' disabled' : '';
    const ref = data?.ref,
      brief = data?.brief;
    const browser = online && !token && !connection && !!remote?.connected;
    const guests = online ? canvasInvites.directorGuests() : [];
    const ready = nativeImages() && !preferLukis && draft?.session === connection.session;
    const button = (id, label, primary = false, disabled = false) =>
      '<button id="' +
      id +
      '"' +
      (primary ? ' class="dirPrimary"' : '') +
      (disabled ? ' disabled' : id === 'dirStop' ? '' : off) +
      '>' +
      label +
      '</button>';
    const bind = (id, fn) => {
      if ($(id)) $(id).onclick = fn;
    };
    const saveVersion = () => {
      const s = p.scene,
        focus = key(s, s.lang, s.size);
      const project = {
        ...fresh([
          {
            sku: s.sku,
            name_en: s.name,
            name_ms: s.name,
            price_myr: s.price || '0.00',
            cta_en: s.cta,
            cta_ms: s.cta,
          },
        ]),
        name: brief.title.slice(0, 64),
        scenes: { [focus]: s },
        focus,
      };
      try {
        validate(JSON.parse(JSON.stringify(project)));
        download('Lukis-V' + snap.current + '.lukis', JSON.stringify(project), 'application/json');
      } catch (err) {
        errorText = err.message;
        draw();
      }
    };
    if (online && !connection && !remote?.connected) {
      root.classList.remove('dirFocus', 'dirFlow');
      focusPreview = false;
      root.innerHTML = directorEntry({
        button,
        preview: p,
        version: snap.current,
        title: p?.brief?.title,
        local,
        token,
        guests,
        status,
        working: !!running,
        error: errorText,
      });
      bind('dirQuick', connectAI.quick);
      bind('dirStop', () => {
        stop();
        draw();
      });
      bind('dirSave', saveVersion);
      bind('dirLocal', () =>
        run(
          'Approve the connector window. If it did not open, start Lukis Connect first.',
          async (signal) => {
            connection = await directorLocal(signal, lost);
          },
        ),
      );
      for (const [i, g] of guests.entries())
        bind('dirGuest' + i, () => {
          connection = directorGuest(g, lost);
          errorText = '';
          draw();
        });
      for (const [id, agent] of [
        ['dirInviteCodex', 'codex'],
        ['dirInviteClaude', 'claude'],
      ])
        bind(id, () => canvasInvites.startDirector(agent));
      bind('dirConnect', () =>
        run('Connecting…', async (signal) => {
          connection = await request('open', {}, signal);
        }),
      );

      return;
    }
    if (!$('dirBar')) root.innerHTML = workspace;
    if (!p || running) focusPreview = false;
    root.classList.toggle('dirFocus', focusPreview);
    root.classList.toggle('dirFlow', !!state.flow);
    const assistant = remote?.name || connection?.provider;
    const renderer = nativeImages() && !preferLukis ? 'Codex' : 'Lukis';
    const policy = assistant
      ? '<details class="dirPolicyInfo"><summary class="dirPolicy">' +
        icon('lock') +
        '<span>' +
        esc(assistant) +
        ' only</span><i></i><span>' +
        renderer +
        ' illustration</span>' +
        icon('info') +
        '</summary><p>Lukis uses one assistant and never requests a second AI. ' +
        (renderer === 'Codex'
          ? 'Native Codex images use your Codex allowance. '
          : 'Illustrations are drawn in this tab. ') +
        'To block independent calls, disable other connectors in ' +
        esc(assistant) +
        '.</p></details>'
      : '';

    const update = (edit) => run('Checking your changes…', (signal) => revise(edit, signal));
    const detail = {
      product: brief?.title || 'Public link',
      brand: ref?.mark || p?.logo ? 'Source logo' : 'Verify logo',
      brief: brief?.subtitle || 'Message',
      direction: brief?.style || 'Visual concept',
      art: p?.art ? p.method || 'Original art' : 'Hero image',
      type: p ? Math.round(p.scale * 100) + '% · Live text' : 'Editable copy',
      layout: p ? p.bases[p.layout - 1].name : 'Compositions',
      proof: p ? (p.issues.length ? 'Needs attention' : 'Checked') : 'Legibility',
    };
    $('dirBar').innerHTML =
      '<strong>' +
      esc(brief?.title || 'New campaign') +
      '</strong>' +
      '<span>' +
      (p ? '1080 × ' + SIZES[p.scene.size] : '4:5 · Social ad') +
      '</span>' +
      (p
        ? '<div id="dirVersions">' +
          snap.versions
            .map(
              (v) =>
                '<button data-version="' +
                v.id +
                '" aria-pressed="' +
                (v.id === snap.current) +
                '" title="' +
                (v.parent ? 'From V' + v.parent + ' · ' + nodes[v.node] : 'Original') +
                '"' +
                off +
                '>V' +
                v.id +
                '</button>',
            )
            .join('') +
          '</div>'
        : '') +
      '<i></i>' +
      (p
        ? button('dirNew', icon('plus') + 'New plan') +
          button('dirSave', icon('download') + 'Save .lukis') +
          button('dirApply', 'Add to canvas ' + icon('next'), true, !!p.issues.length || !!draft)
        : '');
    const shortPreview = p?.bases[p.layout - 1].thumb;
    const previews = {
      product: ref?.frames?.[0],
      brand: p?.logo || ref?.mark,
      art: p?.art,
      layout: shortPreview,
    };
    // Wires use grid coordinates, with the final check spanning both columns.
    const wires = [
      'M41 45H59',
      'M21 45V135',
      'M21 135V225',
      'M78 45V225',
      'M21 135C53 135 42 225 78 225',
      'M21 225V315',
      'M21 315H78',
      'M78 225V315',
      'M78 45H98V315H78',
      'M78 315V405',
    ];
    const glyphs = ['link', 'left', 'paletteKit', 'studioSpark', 'photo', 'text', 'grid', 'checkScan'];
    const chosen = Object.keys(nodes).indexOf(selected);
    const stepNumber = (i) => String(i + 1).padStart(2, '0');
    const currentPhase = running ? phase : '';
    const doneCount = p ? (p.issues.length ? 7 : 8) : comparing ? 7 : brief ? 4 : 0;
    $('dirGraph').innerHTML =
      '<div class="dirPlanTitle"><strong>Creative plan</strong><span>' +
      doneCount +
      ' / 8</span>' +
      '<button type="button" id="dirToggle" aria-pressed="' +
      !!state.flow +
      '" title="' +
      (state.flow ? 'Show step list' : 'Show node graph') +
      '" aria-label="Show node graph">' +
      icon(state.flow ? 'list' : 'historyTree') +
      '</button></div>' +
      '<div class="dirMap ' +
      (state.flow ? 'dirNodes' : 'dirList') +
      '">' +
      (state.flow
        ? '<svg viewBox="0 0 100 450" preserveAspectRatio="none" aria-hidden="true">' +
          wires.map((d) => '<path d="' + d + '" vector-effect="non-scaling-stroke"/>').join('') +
          '</svg>'
        : '') +
      Object.entries(nodes)
        .map(([id, label], i) => {
          const pending = currentPhase === id;
          const done = i < doneCount;
          const locked = snap.locks.includes(id);
          const subtitle = pending ? 'In progress' : detail[id] || hints[id];
          const badge = locked
            ? icon('lock')
            : pending
              ? '<i class="dirSpin"></i>'
              : done
                ? icon('check')
                : stepNumber(i);
          return (
            '<button data-node="' +
            id +
            '"' +
            (state.flow ? ' style="grid-area:' + (pos[i][1] + 1) + ' / ' + (pos[i][0] + 1) + '"' : '') +
            ' aria-pressed="' +
            (selected === id) +
            '" aria-label="' +
            esc(label + (locked ? ', locked' : pending ? ', in progress' : done ? ', complete' : '')) +
            '" class="' +
            (pending ? 'working' : done ? 'complete' : '') +
            '"' +
            off +
            '>' +
            '<span class="dirStep">' +
            badge +
            '</span><span class="dirLabel"><strong>' +
            label +
            '</strong><small>' +
            esc(subtitle) +
            '</small></span>' +
            (previews[id] ? image(previews[id], label) : icon(glyphs[i])) +
            '</button>'
          );
        })
        .join('') +
      '</div>' +
      '<div class="dirHint">' +
      (running
        ? 'Working on ' + esc(nodes[currentPhase] || 'your design') + '…'
        : p
          ? 'Choose a step to edit V' + snap.current + '.'
          : 'Choose a step to see its details.') +
      '</div>';
    bind('dirToggle', () => {
      state.flow = !state.flow;
      draw();
      $('dirToggle')?.focus({ preventScroll: true });
    });
    const rail = $('dirGraph').querySelector('.dirMap');
    const activeStep = rail.querySelector('[aria-pressed="true"]');
    if (activeStep) {
      if (rail.scrollWidth > rail.clientWidth)
        rail.scrollLeft = activeStep.offsetLeft - (rail.clientWidth - activeStep.offsetWidth) / 2;
      if (rail.scrollHeight > rail.clientHeight)
        rail.scrollTop = activeStep.offsetTop - (rail.clientHeight - activeStep.offsetHeight) / 2;
    }
    const buttons = p
      ? '<div class="dirLayouts">' +
        p.bases
          .map(
            (b, i) =>
              '<button data-layout="' +
              (i + 1) +
              '" aria-pressed="' +
              (i + 1 === p.layout) +
              '"' +
              (draft ? ' disabled' : off) +
              '>' +
              image(b.thumb, b.name) +
              '<span>' +
              esc(b.name) +
              '</span></button>',
          )
          .join('') +
        '</div>'
      : '';
    const bigButton =
      '<button id="dirZoom" aria-pressed="' +
      focusPreview +
      '" aria-label="' +
      (focusPreview ? 'Show tools' : 'Expand preview') +
      '" title="' +
      (focusPreview ? 'Show tools' : 'Expand preview') +
      '">' +
      icon(focusPreview ? 'collapse' : 'expand') +
      '</button>';
    const phaseBar = '<div class="dirProgress"><i class="dirSpin"></i>' + esc(status) + '</div>';
    $('dirStage').innerHTML = p
      ? '<div class="dirTitle">Preview · V' +
        snap.current +
        '<span>' +
        (p.issues.length ? 'Check proof' : p.scene.layers.length + ' editable layers') +
        '</span>' +
        bigButton +
        '</div>' +
        '<div class="dirPicture">' +
        image(p.proof, 'Current ad preview') +
        '</div>' +
        (running ? phaseBar : buttons)
      : comparing
        ? '<div class="dirTitle">Layout review<span>3 compositions</span></div><div class="dirPicture">' +
          image(comparing, 'Draft layout') +
          '</div>' +
          phaseBar
        : data
          ? '<div class="dirTitle">Product reference<span>' +
            esc(brief.title) +
            '</span></div>' +
            '<div class="dirRefs"><div class="dirSite">' +
            image(ref.frames[0], ref.publicPage ? 'Public brand reference' : 'Public product screen') +
            '</div><div class="dirSources">' +
            image(ref.frames[1], 'Second product screen') +
            '<div class="dirMark">' +
            image(ref.mark, 'Source logo') +
            '</div></div>' +
            '<h3>' +
            esc(brief.subtitle) +
            '</h3><p>' +
            esc(brief.context) +
            '</p></div>' +
            (running ? phaseBar : '')
          : '<div class="dirEmpty">' +
            (browser || connection
              ? directorExamplesHTML() +
                '<h3>Turn a link into an ad</h3><p>' +
                'Start with a public website. Review the design here before adding it to your canvas.' +
                '</p>' +
                '<form id="dirBrowser"><input id="dirUrl" aria-label="Public product URL" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="yourbrand.com" maxlength="2048" value="' +
                esc(browserInput) +
                '"' +
                off +
                ' required><button id="dirBuild" class="dirPrimary"' +
                off +
                '>Design ad ↗</button></form>' +
                (remote
                  ? '<div id="dirReady" hidden>' +
                    button('dirRequest', 'Copy prompt for ' + esc(remote.name)) +
                    '<div id="dirCopyFeedback" role="status"></div></div>'
                  : '')
              : icon('studioSpark') +
                '<h3>Open a design</h3><p>Work with a saved version or your current canvas.</p>') +
            button('dirPage', 'Use current design') +
            button('dirLoad', 'Open versions') +
            '</div>';
    bind('dirZoom', () => {
      focusPreview = !focusPreview;
      draw();
      $('dirZoom')?.focus({ preventScroll: true });
    });
    const info = {
      product: ref?.publicPage ? 'Public page · ' + ref.url : ref?.url || detail.product,
      brief: brief?.subtitle,
      brand: detail.brand,
      direction: brief?.style,
      art: brief?.style,
      type: detail.type,
      layout: detail.layout,
      proof: p
        ? (p.issues[0]?.message || 'Layout checks passed.') +
          (p.reviewed ? ' AI compared three phone previews.' : ' This version still needs visual review.')
        : detail.proof,
    };
    $('dirHead').innerHTML =
      '<div class="dirTitle">' +
      (remote
        ? '<span class="dirConnected" id="dirClient" role="status">' + esc(remote.name) + ' connected</span>'
        : connection
          ? '<span class="dirConnected" id="dirClient" role="status">' +
            esc(connection.provider) +
            ' connected</span>'
          : 'Offline') +
      (connection || remote ? button('dirDisconnect', 'Disconnect') : '') +
      '</div>' +
      policy +
      '<div class="dirStepTitle">Step ' +
      stepNumber(chosen) +
      '</div><div class="dirSection"><strong>' +
      nodes[selected] +
      '</strong>' +
      (p ? button('dirLock', locked ? 'Unlock' : 'Lock step') : '') +
      '</div>' +
      '<p>' +
      esc(
        data
          ? info[selected]
          : browser && selected === 'product'
            ? 'Lukis will check the original logo and page copy. Select a step to refine your ad.'
            : hints[selected],
      ) +
      (ref?.publicPage && selected === 'product'
        ? '<div class="dirEvidence">' +
          image(ref.frames[0], 'Public brand reference') +
          '<a href="' +
          esc(ref.url) +
          '" target="_blank" rel="noopener noreferrer">View source ↗</a></div>'
        : '') +
      (ref?.publicPage && selected === 'brand'
        ? '<a class="dirMarkLink" href="' +
          esc(ref.markUrl) +
          '" target="_blank" rel="noopener noreferrer">Original logo ↗</a>'
        : '') +
      '</p>' +
      (p && !draft && selected === 'type'
        ? '<div class="dirSizes">' +
          [1, 1.15, 1.3]
            .map((n, i) => button('dirScale' + i, Math.round(n * 100) + '%', n === p.scale))
            .join('') +
          '</div>'
        : '') +
      (p && !draft && selected === 'brief'
        ? '<div class="dirCopy"><input aria-label="Headline" id="dirHeadline" maxlength="64" value="' +
          esc(brief.subtitle) +
          '"><input aria-label="Action" id="dirAction" maxlength="38" value="' +
          esc(brief.cta) +
          '">' +
          button('dirCopy', 'Update') +
          '</div>'
        : '') +
      (p && !draft && p.art && ['art', 'direction'].includes(selected)
        ? (p.plan
            ? '<div class="dirSizes">' +
              ['day', 'sunset', 'blue']
                .map((n, i) => button('dirLight' + i, ['Day', 'Sunset', 'Blue hour'][i], n === p.plan.light))
                .join('') +
              '</div>'
            : '') +
          '<p>' +
          esc(p.method || 'Original art') +
          (p.plan ? ' · ' + esc(p.plan.subject || p.plan.path) + ' · ' + esc(p.plan.light) : '') +
          '</p>' +
          button('dirReplace', 'Replace illustration')
        : '') +
      (p && selected === 'brand' && p.logo
        ? '<div class="dirMark">' + image(p.logo, 'Campaign wordmark') + '</div>'
        : '');
    // Pick a proof surface from the actual mark. White-on-transparent brand
    // artwork should stay visible in every editor palette.
    for (const logo of root.querySelectorAll('.dirMark img, .dirMap [data-node="brand"] img')) {
      const checkInk = () => {
        if (!logo.isConnected || !logo.naturalWidth) return;
        const canvas = document.createElement('canvas');
        canvas.width = 72;
        canvas.height = 32;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(logo, 0, 0, 72, 32);
        const bytes = ctx.getImageData(0, 0, 72, 32).data;
        let weight = 0,
          brightness = 0;
        for (let i = 0; i < bytes.length; i += 4) {
          const a = bytes[i + 3];
          weight += a;
          brightness += a * (bytes[i] * 0.21 + bytes[i + 1] * 0.72 + bytes[i + 2] * 0.07);
        }
        logo.classList.toggle('dirLightInk', weight > 0 && brightness / weight > 155);
      };
      if (logo.complete) checkInk();
      else logo.onload = checkInk;
    }
    $('dirLog').innerHTML =
      messages
        .map(
          (m) =>
            '<div class="dirMsg ' +
            m.role +
            '">' +
            (m.label ? '<small class="dirLiveLabel">' + esc(m.label) + '</small>' : '') +
            esc(m.text) +
            '</div>',
        )
        .join('') +
      (draft && !running
        ? '<div class="dirDraft"><b>' +
          (p ? 'New direction' : 'Proposed campaign') +
          '</b><p>' +
          esc(brief.style) +
          '</p>' +
          (ready
            ? button('dirRun', 'Generate with Codex', true)
            : '<p>Render the plan here or import a matching ' +
              (p ? p.scene.size : '4:5') +
              ' illustration.</p>') +
          button('dirRender', 'Render in Lukis', !ready) +
          button('dirPrompt', 'Save art brief') +
          button('dirUpload', 'Import art') +
          button('dirDiscard', p ? 'Keep current' : 'Start over') +
          '</div>'
        : '');
    const options = browser && !running && remote ? live?.html() || '' : '';
    $('dirFoot').innerHTML =
      (errorText ? '<div id="dirError" role="alert">' + esc(errorText) + '</div>' : '') +
      (running
        ? '<div id="dirWorking" role="status">' + esc(status) + '<button id="dirStop">Stop</button></div>'
        : options ||
          (!connection
            ? '<p>' +
              (token
                ? 'Claude Code receives your message, recent chat, brief and design preview. A link also shares public product screenshots and the logo.'
                : 'Open the local Lukis companion for Claude chat. You can still revise this design here.') +
              '</p>' +
              (token ? button('dirConnect', 'Connect Claude', true) : '')
            : (nativeImages()
                ? '<div class="dirSource">' +
                  button('dirBuilt', 'Draw in Lukis', preferLukis) +
                  button('dirOwn', 'Codex images', !preferLukis) +
                  '</div>'
                : '') +
              '<label class="dirAuto"><input type="checkbox" id="dirAuto" ' +
              (automatic ? 'checked' : '') +
              '>Auto-render with ' +
              renderer +
              '</label>' +
              '<div class="dirCompose"><textarea rows="3" maxlength="1600" id="dirInput" aria-label="Message your AI" placeholder="' +
              esc(!data ? 'Paste a link or ask your AI…' : hints[selected]) +
              '">' +
              esc(typed) +
              '</textarea>' +
              '<div><span>' +
              esc(nodes[selected]) +
              '</span>' +
              button('dirSend', 'Send ↑', true) +
              '</div></div>'));
    if (browser && remote && !running) live?.bind();
    // Suggestions are editable drafts, never actions. Use the same input event
    // as typing so switching steps keeps drafts separate.
    const composer = $('dirChatInput') || $('dirInput');
    if (composer && !composer.disabled && p && !draft) {
      const ideas = {
        product: ['What makes this product stand out?'],
        brief: ['Make the headline shorter.', 'Try a warmer tone.'],
        brand: ['Does the logo stand out enough?'],
        direction: ['Try a cooler palette.', 'Shift the focus left.'],
        art: ['Use warmer lighting.', 'Move the focus right.'],
        type: ['Make the headline 15% larger.'],
        layout: ['Which layout works best?', 'Try the next layout.'],
        proof: ['Check readability on a phone.'],
      }[selected];
      const suggestions = document.createElement('div');
      suggestions.className = 'dirIdeas';
      for (const idea of ideas) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.textContent = idea;
        chip.onclick = () => {
          if (composer.value.trim()) return;
          composer.value = idea;
          composer.dispatchEvent(new Event('input', { bubbles: true }));
          composer.focus({ preventScroll: true });
        };
        suggestions.append(chip);
      }
      const showIdeas = () => {
        suggestions.hidden = !!composer.value.trim();
      };
      showIdeas();
      composer.addEventListener('input', showIdeas);
      composer.closest('.dirCompose').before(suggestions);
    }

    if ($('dirBrowser')) {
      const readyPanel = $('dirReady'),
        feedback = $('dirCopyFeedback'),
        field = $('dirUrl');
      const updateRequest = () => {
        browserInput = field.value;
        if (!readyPanel) return;
        feedback.textContent = '';
        try {
          studioReference(browserInput);
          readyPanel.hidden = false;
        } catch {
          readyPanel.hidden = true;
        }
      };
      field.oninput = updateRequest;
      updateRequest();
      bind('dirRequest', async () => {
        if (!remote?.connected || !feedback) return;
        const value = field.value.trim();
        let site;
        try {
          site = studioReference(value).href;
        } catch {
          return;
        }
        const text =
          'Make an ad in Lukis for ' +
          site +
          ' using the Lukis Art Director tool. Use only this assistant and Lukis. No other tools, providers, uploads or credits. Show me the editable preview in my connected tab.';
        const assistant = remote.name;
        try {
          await navigator.clipboard.writeText(text);
          if (field.value.trim() === value)
            feedback.textContent = 'Copied. Paste in ' + assistant + ' to start.';
        } catch {
          if (field.value.trim() === value) feedback.textContent = text;
        }
      });
      $('dirBrowser').onsubmit = (e) => {
        e.preventDefault();
        const value = $('dirUrl').value.trim();
        browserInput = value;
        if (!value || running) return;
        if (connection) {
          try {
            studioReference(value);
          } catch (err) {
            errorText = err.message;
            draw();
            return;
          }
          state.selected = 'product';
          return run('Reading the public page…', (signal) => send(value, signal));
        }
        run('Reading the public page and locating the original mark…', (signal) =>
          browserPlan(value, {}, signal),
        );
      };
    }
    bind('dirOwn', () => {
      if (!nativeImages()) return;
      preferLukis = false;
      draw();
    });
    bind('dirBuilt', () => {
      preferLukis = true;
      draw();
    });
    bind('dirRender', () =>
      run('Drawing in Lukis…', async (signal) => {
        await paint(signal, null, true);
        preferLukis = true;
      }),
    );
    ['day', 'sunset', 'blue'].forEach((light, i) =>
      bind('dirLight' + i, () => {
        if (p.plan.light === light) return;
        state.draft = {
          ...p,
          node: 'art',
          plan: { ...p.plan, light },
          brief: {
            ...p.brief,
            style: 'Keep the existing composition in ' + (light === 'blue' ? 'blue hour' : light) + ' light.',
          },
        };
        run('Updating light…', (signal) => paint(signal, null, true));
      }),
    );
    if ($('dirAuto'))
      $('dirAuto').onchange = (e) => {
        automatic = e.target.checked;
      };
    $('dirLog').scrollTop = $('dirLog').scrollHeight;
    bind('dirDisconnect', () => {
      if (remote) {
        remote.disconnect();
        return;
      }
      disconnect();
      draw();
    });
    bind('dirPage', () => run('Reading the current board…', usePage));
    bind('dirLoad', () => $('dirProjects').click());
    $('dirProjects').onchange = () => {
      const files = Array.from($('dirProjects').files);
      $('dirProjects').value = '';
      if (files.length) importVersions(files);
    };
    bind('dirStop', () => {
      stop();
      draw();
    });
    bind('dirDiscard', () => {
      state.draft = null;
      if (!p) {
        state.selected = 'product';
        messages.length = 0;
      }
      draw();
    });
    bind('dirRun', () => run('Creating original campaign artwork…', (signal) => paint(signal)));
    bind('dirPrompt', () =>
      download('art-brief.txt', studioArtPrompt(brief, p?.scene.size || 'portrait'), 'text/plain'),
    );
    for (const id of ['dirReplace', 'dirUpload']) bind(id, () => $('dirFile').click());
    $('dirFile').onchange = () => {
      const file = $('dirFile').files[0];
      $('dirFile').value = '';
      if (file) run('Preparing artwork…', (signal) => paint(signal, file));
    };
    bind('dirLock', () => {
      graph.toggleLock(selected);
      remote?.invalidate();
      errorText = '';
      draw();
    });
    bind('dirCopy', () =>
      update({ action: 'copy', brief: { subtitle: $('dirHeadline').value, cta: $('dirAction').value } }),
    );
    [1, 1.15, 1.3].forEach((scale, i) => bind('dirScale' + i, () => update({ action: 'type', scale })));
    for (const b of root.querySelectorAll('[data-version]'))
      b.onclick = () => {
        graph.select(Number(b.dataset.version));
        remote?.invalidate();
        state.draft = null;
        errorText = '';
        draw();
      };
    for (const b of root.querySelectorAll('[data-node]'))
      b.onclick = () => {
        if ($('dirInput')) draftsByStep.set(state.selected, $('dirInput').value);
        state.selected = b.dataset.node;
        typed = draftsByStep.get(state.selected) || '';
        errorText = '';
        draw();
        if (matchMedia('(max-width:940px)').matches) $('dirPanel').scrollIntoView({ block: 'nearest' });
        else ($('dirChatInput') || $('dirInput'))?.focus({ preventScroll: true });
      };
    for (const b of root.querySelectorAll('[data-layout]'))
      b.onclick = () => update({ action: 'layout', layout: Number(b.dataset.layout) });
    bind('dirSend', () => {
      const message = $('dirInput').value.trim();
      if (!message) return;
      if (running) return;
      typed = '';
      draftsByStep.delete(state.selected);
      run(connection.provider + ' is reviewing ' + nodes[selected].toLowerCase() + '…', (signal) =>
        send(message, signal),
      );
    });
    if ($('dirInput')) {
      $('dirInput').oninput = (e) => {
        typed = e.target.value;
      };
      $('dirInput').onkeydown = (e) => {
        if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
          e.preventDefault();
          $('dirSend').click();
        }
      };
    }
    bind('dirNew', () => {
      if (!confirm('Start a new plan? Save any versions you need first. This clears the preview history.'))
        return;
      dismissedAfterReset();
    });
    function dismissedAfterReset() {
      remote?.invalidate();
      detach();
      removed.disconnect();
      window.removeEventListener('pagehide', dismissedPage);
      modal.removeEventListener('close', dismissed);
      stop();
      disconnect();
      directorSession = null;
      directorOpen();
    }
    bind('dirSave', saveVersion);
    bind('dirApply', () => {
      try {
        studioPlan([{ scene: p.scene, name: p.brief.title + ' · V' + snap.current }], {
          current: guard,
        }).apply([0]);
        closeDialog();
      } catch (err) {
        errorText = err.message;
        draw();
      }
    });
  }
  function importVersions(files) {
    if (online && !remote?.connected && !connection) return;
    return run('Opening saved versions…', async (signal) => {
      if (active() || state.draft) throw Error('Start a new plan first.');
      if (!files.length || files.length > 24 || files.reduce((n, f) => n + f.size, 0) > 64000000)
        throw Error('Choose up to 24 Lukis files totalling 64 MB or less.');
      const scenes = [];
      for (const file of files) {
        const project = validate(JSON.parse(await file.text()));
        const scene = project.scenes[project.focus];
        if (!scene || !scene.layers.length) throw Error('Save a version with an active board first.');
        scenes.push(scene);
      }
      check(signal);
      for (const scene of scenes) {
        await usePage(signal, scene, active() ? graph.begin('product') : null);
      }
      say('Loaded saved artboards in file order. Select any version to branch from it.', 'system');
    });
  }
  draw();
  return importVersions;
}
