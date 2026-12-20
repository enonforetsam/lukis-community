const taste = (() => {
  const copy = {
    intent: ['This may not catch the eye first. Try making it more prominent.', 'Bahagian ini mungkin tidak dilihat dahulu. Cuba tonjolkannya.'],
    sequence: ['The action may catch the eye before the price. Make the price text larger.', 'Arahan mungkin dilihat sebelum harga. Besarkan tulisan harga.'],
    small: ['The words may be hard to read on a phone. Try a larger size.', 'Tulisan ini mungkin sukar dibaca pada telefon. Cuba besarkan.'],
    contrast: ['The letters blend into the colour behind them. Try more contrast.', 'Tulisan kurang jelas pada latar ini. Cuba warna yang lebih berbeza.'],
    story: ['Story controls may cover these words. Move them towards the middle.', 'Butang Story mungkin menutup tulisan ini. Alihkan ke tengah.'],
    margin: ['These words may look cut off. Leave more room at the edge.', 'Tulisan ini nampak terpotong. Beri lebih ruang di tepi.'],
    edge: ['There’s a thin gap here. Extend the shape to the edge.', 'Ada ruang kecil di sini. Rapatkan bentuk ke tepi.'],
    align: ['These edges almost line up. Bring them together.', 'Tepi ini hampir sejajar. Selaraskan kedudukannya.'],
    step: ['The sizes look nearly the same. Make the difference clearer.', 'Saiz tulisan hampir sama. Bezakan saiz dengan lebih jelas.'],
    faces: ['Try two fonts so the heading stands out.', 'Cuba dua jenis tulisan supaya tajuk lebih menonjol.'],
    merge: ['Two colours look almost alike. Use one for both.', 'Dua warna hampir sama. Gunakan satu warna sahaja.'],
    palette: ['Several colours compete here. Reuse a colour from this page.', 'Terlalu banyak warna menarik perhatian. Guna semula warna di halaman ini.'],
    hero: ['What should readers notice first? Try making this larger.', 'Apa yang patut dilihat dahulu? Cuba besarkan tulisan ini.'],
    compete: ['Two headings stand out equally. Let one lead.', 'Dua tajuk sama menonjol. Utamakan satu.'],
    distract: ['This shape may catch the eye before the words. Try a quieter colour.', 'Bentuk ini lebih menonjol daripada tulisan. Cuba warna yang lebih lembut.'],
    fit: ['Try fewer words or a wider box.', 'Pendekkan ayat atau lebarkan kotak.'],
    review: ['Check the letters against the picture or colour by eye.', 'Semak sendiri kejelasan tulisan pada gambar atau warna ini.'],
  };
  let ms, showHeat = false, frame = 0;
  const t = (en, bm) => (ms ?? (lang === 'ms')) ? bm : en;
  let previous = [], lastView, lastReport;
  const fields = ['id','kind','text','x','y','w','h','fill','font','align','px','hidden','weight',
    'italic','underline','tracking','leading','rotation','opacity','locked','paint','role'];
  function request(scene, incremental, previous) {
    const reuse = [], layers = [], next = [];
    scene.layers.forEach((l,i)=>{
      const old = previous[i];
      if (incremental && old && fields.every(k=>old[k]===l[k])) {
        reuse.push(i);
        next.push(old);
      } else {
        const row = {};
        for (const key of fields) row[key] = l[key];
        layers.push(row);
        next.push(row);
      }
    });
    return [{op:'taste', incremental, scene:{size:scene.size,bg:scene.bg,intent:scene.intent || undefined,
      accent:scene.accent,bg_paint:scene.bg_paint,layers,reuse}}, next];
  }
  function check(scene, incremental = true) {
    const [req,next] = request(scene,incremental,previous);
    previous = [];
    const result = call(req);
    previous = next;
    return result;
  }
  let revision = 0, worker, slots = [], job = 0, expires, pending;
  function invalidate() {
    ++revision;
    lastView = null;
  }
  function dispose() {
    worker?.terminate();
    worker = null;
    slots = [];
    clearTimeout(expires);
    clearTimeout(pending);
  }
  let active, queued;
  // Incremental slots belong to the last dispatched request, not a skipped edit.
  function photoCheck(scene) {
    return new Promise(resolve => {
      queued?.resolve(null);
      const token = view, version = revision;
      queued = {scene,resolve,current:()=>token===view && version===revision && tab==='taste'};
      if (!active) dispatch();
    });
  }
  function dispatch() {
    const task = active = queued;
    queued = null;
    const ticket = ++job;
    clearTimeout(expires);
    function finish(result, failed = false) {
      if (active !== task) return;
      clearTimeout(pending);
      active = null;
      if (failed) dispose();
      else expires = setTimeout(dispose,60000);
      task.resolve(queued ? null : result);
      if (queued && !queued.current()) {
        queued.resolve(null);
        queued = null;
      }
      if (queued) dispatch();
    }
    function fallback() {
      if (active !== task) return;
      let result;
      try { if (!queued && task.current()) result = check(task.scene,false); }
      catch { result = undefined; }
      finish(result,true);
    }
    try {
      if (!worker) {
        const src = `let wasm; const enc=new TextEncoder(),dec=new TextDecoder();\n${call}\n
          onmessage=({data})=>{
            if(data.module) wasm=new WebAssembly.Instance(data.module,{}).exports;
            else postMessage({id:data.id,result:call(data.req)});
          };`;
        const url = URL.createObjectURL(new Blob([src],{type:'text/javascript'}));
        try { worker = new Worker(url); } finally { URL.revokeObjectURL(url); }
        worker.postMessage({module:wasmModule});
      }
      const [req,next] = request(task.scene,true,slots);
      worker.onmessage = ({data}) => {
        if (data.id===ticket) finish(data.result);
      };
      worker.onerror = e => {e.preventDefault(); fallback();};
      worker.onmessageerror = fallback;
      pending = setTimeout(()=>finish(undefined,true),15000);
      slots = next;
      worker.postMessage({id:ticket,req});
    } catch { fallback(); }
  }
  let view = 0;
  function retry() {
    lastView = lastReport = null;
    const message = t('Photo check timed out.','Semakan foto mengambil masa terlalu lama.');
    $('tasteStatus').textContent = message;
    $('panel').innerHTML = `<section class="taste">${message}<button id="tasteRetry">${t('Try again','Cuba lagi')}</button></section>`;
    $('tasteRetry').onclick = () => {
      $('tabTaste').focus({preventScroll:true});
      panelView();
    };
  }
  async function photoPanel(scene) {
    const token = view, version = revision, page = key();
    const retrying = !!$('tasteRetry');
    lastView = scene;
    lastReport = null;
    $('tasteOverlay').replaceChildren();
    $('tasteStatus').textContent = t('Checking photos…','Menyemak foto…');
    $('panel').innerHTML = `<p class="taste">${$('tasteStatus').textContent}</p>`;
    const result = await photoCheck(scene);
    if (tab!=='taste' || token!==view || version!==revision || page!==key() || result===null) return;
    if (!result) retry();
    else panelView(scene,result);
    if (retrying && document.activeElement === $('tabTaste')) {
      $(result ? 'tasteScore' : 'tasteRetry').focus();
    }
  }
  const editable = l => l && !l.locked && !l.flow && !l.component && !l.brandLinks && !l.group && !l.layerGroup && !l.paint;
  function plan(scene, report, single) {
    const steps = trials(scene,report,single);
    let step = steps.next();
    while (!step.done) step = steps.next(check(step.value));
    return step.value;
  }
  function* emphasis(scene, layer, order) {
    const first = scene.layers.find(l=>l.id===order[0]);
    if (layer.kind !== 'text') return;
    const frame = ({x,y,w,h,align,px}) => ({x,y,w,h,align,px});
    if (first?.kind === 'text' && editable(first) && !first.rotation && !layer.rotation) {
      yield {[layer.id]:frame(first), [first.id]:frame(layer)};
    }
    for (const scale of [1.3,1.6,2]) {
      yield {[layer.id]:{px:Math.round(layer.px*scale)}};
    }
  }
  function* trials(scene, report, single) {
    let after = scene;
    const applied = [];
    const identity = i => [i.code,i.id||i.layerId,i.otherId].join(':');
    const inspector = s => new Map(inspectScene(s, null).map(i => [identity(i),i.level]));
    let old = inspector(scene);
    for (const issue of single ? [single] : report.issues) {
      const match = i => identity(i) === identity(issue);
      const current = report.issues.find(match);
      const fix = current?.fix;
      const layer = after.layers.find(l => l.id === issue.id);
      if (!fix || !editable(layer)) continue;
      const patches = issue.code==='intent' ? emphasis(after,layer,report.order) : [...tasteFit(after,current),{[issue.id]:fix}];
      for (const patch of patches) {
        const next = { ...after, layers: after.layers.map(l =>
          Object.hasOwn(patch,l.id) ? {...l,...patch[l.id]} : l) };
        const trial = yield next;
        if (issue.code==='intent' && trial.order[0]!==issue.id) continue;
        if (trial.score < report.score || trial.issues.some(i => match(i) ||
            !report.issues.some(j => identity(i) === identity(j)))) continue;
        // A contrast warning costs the same at 2.9:1 and 1:1, even if ink disappears.
        const ratios = new Map(report.contrast_warnings);
        if (trial.contrast_warnings.some(([id,ratio]) => ratio < ratios.get(id))) continue;
        const problems = inspector(next);
        if ([...problems].some(([id,level]) => !old.has(id) ||
            (level === 'error' && old.get(id) !== 'error'))) continue;
        old = problems;
        applied.push(current);
        after = next;
        report = trial;
        break;
      }
    }
    return {after, report, applied};
  }
  function mark(scene, report, id) {
    const overlay = $('tasteOverlay');
    tasteBadges.observer?.disconnect();
    overlay.replaceChildren();
    if (showHeat) {
      const canvas = document.createElement('canvas');
      canvas.width = 27;
      canvas.height = report.heat.length / 27;
      const ctx = canvas.getContext('2d');
      tasteHeat(ctx,report.heat);
      overlay.append(canvas);
      tasteBadges(overlay,scene,report);
    }
    const layer = scene.layers.find(l => l.id === id);
    if (!layer) return;
    const box = document.createElement('div');
    const h = SIZES[scene.size];
    box.style.cssText = `left:${layer.x/10.8}%;top:${layer.y/h*100}%;width:${layer.w/10.8}%;height:${layer.h/h*100}%;transform:rotate(${layer.rotation||0}deg)`;
    overlay.append(box);
  }
  function panelView(scene = design(), report = null) {
    ++view;
    const goal = tasteIntent.get(scene,key());
    if (!report && lastView===scene) report = lastReport;
    const original = scene;
    if (goal && goal !== scene.intent) scene = {...scene,intent:goal};
    if (!report && scene.layers.some(l=>l.kind==='image' && !l.hidden)) return photoPanel(scene);
    report ??= check(scene);
    lastView = original;
    lastReport = report;
    $('tasteStatus').textContent = t(`Score ${report.score} out of 100. Suggestions: ${report.issues.length}.`,
      `Skor ${report.score} daripada 100. Cadangan: ${report.issues.length}.`);
    const p = $('panel');
    const name = id => esc(layerName(scene,id));
    const heatLabel = () => showHeat ? t('Heat map: On','Peta haba: Aktif') : t('Heat map','Peta haba');
    p.innerHTML = `<section class="taste">
      <header><strong>${t('Design check','Semak reka bentuk')}</strong><button id="tasteScore" aria-expanded="false" aria-controls="tasteHelp">${scene.layers.length ? report.score+' / 100' : '–'} ${icon('info')}</button></header>
      <p id="tasteHelp" hidden>${t('Start at 100. Each suggestion shows the points taken off.','Bermula dengan 100. Setiap cadangan menunjukkan mata yang ditolak.')}</p>
      <div id="tasteTop"></div>
      ${tasteIntent.picker(scene,t)}
      <button id="tasteAll" class="primary">${t('Polish this page','Kemaskan halaman ini')}</button>
      <div id="tastePreview" role="status"></div>
      <header><strong>${t('First glance','Pandangan pertama')}</strong><button id="tasteHeat" aria-pressed="${showHeat}">${heatLabel()}</button></header>
      <ol>${report.order.slice(0,3).map(id=>`<li>${name(id)}</li>`).join('')}</ol>
      <p>${t('Estimated from colour and edges on a phone, before effects.','Anggaran berdasarkan warna dan garisan pada telefon sebelum kesan digunakan.')}</p>
      ${report.issues.map((i,n)=>{
        const covered = i.code === 'review' && i.detail === 'covered';
        const reason = tasteReason(scene,{...i,order:report.order},t);
        return `<article><header><button data-mark="${n}">${name(i.id)}</button><b>${i.cost?'−'+i.cost:''}</b></header>
        <p>${covered ? t('Another layer may hide the letters. Check the layer order.', 'Lapisan lain mungkin menutup tulisan. Semak susunan lapisan.') : esc(reason || t(...copy[i.code]))}</p><footer><span>${covered || ['step','align','intent'].includes(i.code) ? '' : esc(i.detail)}</span>${i.fix && editable(scene.layers.find(l=>l.id===i.id)) ? `<button data-fix="${n}">${t('Try fix','Cuba baiki')}</button>`:''}</footer></article>`;
      }).join('') || `<p>${t('No suggestions here.','Tiada cadangan di sini.')}</p>`}
      <button id="tasteLang">${t('Bahasa Melayu','English')}</button>
    </section>`;
    const first = p.querySelector('article');
    if (first) $('tasteTop').replaceWith(first);
    else $('tasteTop').remove();
    $('tasteScore').onclick = () => {
      $('tasteHelp').hidden = !$('tasteHelp').hidden;
      $('tasteScore').setAttribute('aria-expanded',!$('tasteHelp').hidden);
    };
    tasteIntent.bind(scene, () => { lastView = null; panelView(); });
    const page = key(), source = doc.scenes[page], project = doc, version = revision;
    const stale = () => version!==revision || page!==key() || project!==doc || source!==doc.scenes[page];
    async function preview(issue) {
      if (stale()) return panelView();
      const token = ++view;
      const el = $('tastePreview');
      mark(scene,report,issue?.id);
      const steps = trials(scene,report,issue);
      const photos = scene.layers.some(l=>l.kind==='image' && !l.hidden);
      if (photos) el.textContent = t('Checking changes…','Menyemak perubahan…');
      let step = steps.next();
      while (!step.done) {
        const result = photos ? await photoCheck(step.value) : check(step.value);
        if (token!==view || stale() || !el.isConnected || result===null) return;
        if (!result) return retry();
        step = steps.next(result);
      }
      const {after,report:next,applied} = step.value;
      const returnToCheck = () => {
        panelView(scene,report);
        const target = issue ? p.querySelector(`[data-fix="${report.issues.indexOf(issue)}"]`) : $('tasteAll');
        (target || $('tabTaste')).focus();
      };
      if (!applied.length) {
        el.innerHTML = `<p id="tasteUnchanged">${t('No safe fix found. Nothing changed.', 'Tiada pembaikan yang selamat. Tiada perubahan dibuat.')}</p>
          <button id="tasteBack" aria-describedby="tasteUnchanged">${t('Back to suggestions','Kembali ke cadangan')}</button>`;
        $('tasteBack').onclick = returnToCheck;
      } else {
        const art = render(after);
        const contrast = applied.find(i=>i.code==='contrast');
        const reading = r => applied.some(i=>i.code==='intent') ? `<ol>${r.order.slice(0,3).map(id=>`<li>${name(id)}</li>`).join('')}</ol>` : contrast ? `${name(contrast.id)} · ${r.ratios.find(([id])=>id===contrast.id)?.[1]}:1` : '';
        el.innerHTML = `<strong>${[...new Set(applied.map(i=>name(i.id)))].join(', ')}</strong>
          <div class="tastePair">${[report,next].map((r,i)=>`<button aria-pressed="${i===1}">
            ${i ? t('After','Selepas') : t('Before','Sebelum')} · ${r.score}${i ? art : render(scene)}${reading(r)}</button>`).join('')}</div>
          <div class="tasteActions">
            <button id="tasteApply" class="primary">${t('Apply fixes','Gunakan pembaikan')} (${applied.length})</button>
            <button id="tasteCancel">${t('Cancel','Batal')}</button>
          </div>`;
        const overlay = $('tasteOverlay');
        overlay.innerHTML = art;
        const delta = document.createElement('b');
        delta.textContent = `${t('Preview','Pratonton')} · ${report.score} → ${next.score}`;
        delta.className = 'tasteDelta';
        overlay.append(delta);
        const versions = el.querySelectorAll('.tastePair button');
        versions.forEach((button,i) => button.onclick = () => {
          versions.forEach(b => b.setAttribute('aria-pressed', String(b === button)));
          overlay.querySelector('svg').replaceWith(button.querySelector('svg').cloneNode(true));
          delta.textContent = i ? `${t('After','Selepas')} · ${next.score}` : `${t('Before','Sebelum')} · ${report.score}`;
        });
        $('tasteCancel').onclick = returnToCheck;
        $('tasteApply').onclick = () => {
          if (stale()) return panelView();
          edit(()=>{const {intent,...updated}=after; doc.scenes[page]=updated; delete doc.approved[page];});
          $('tabTaste').focus({preventScroll:true});
        };
      }
      el.scrollIntoView({block:'nearest'});
      ($('tasteApply') || $('tasteBack')).focus({preventScroll:true});
    }
    $('tasteLang').onclick = () => {ms=t(true,false);panelView(scene,report);$('tasteLang').focus()};
    $('tasteHeat').onclick = () => {
      ++view;
      showHeat = !showHeat;
      $('tastePreview').replaceChildren();
      $('tasteHeat').setAttribute('aria-pressed',showHeat);
      $('tasteHeat').textContent = heatLabel();
      mark(scene,report);
      if (showHeat) p.querySelector('ol').nextElementSibling.scrollIntoView({block:'nearest'});
    };
    $('tasteAll').disabled = !p.querySelector('[data-fix]');
    $('tasteAll').onclick = () => preview();
    for (const b of p.querySelectorAll('[data-mark]')) b.onclick = () => {
      ++view;
      $('tastePreview').replaceChildren();
      mark(scene, report, report.issues[b.dataset.mark].id);
    };
    for (const b of p.querySelectorAll('[data-fix]')) b.onclick = () => preview(report.issues[b.dataset.fix]);
    mark(scene,report,report.issues[0]?.id);
  }
  function schedule() {
    if (tab !== 'taste') return;
    if (!frame) frame=requestAnimationFrame(()=>{
      frame=0;
      if(tab!=='taste') return;
      const scene=design();
      if (scene!==lastView) panelView(scene);
    });
  }
  function layerName(scene,id) {
    const l = scene.layers.find(l=>l.id===id);
    return (['text','button'].includes(l.kind) ? l.text : label(l)).slice(0,32);
  }
  function quickCheck(ids, language) {
    const version = revision, project = doc;
    const translate = language == null ? t : (en, bm) => language === 'ms' ? bm : en;
    return tasteQuick(ids,check,translate,()=>project!==doc || version!==revision);
  }
  return {check, quickCheck, plan, panelView, schedule, copy, layerName, invalidate};
})();
