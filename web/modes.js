const editorModes = {
  design: () => paint(),
  loadSite() {
    if (!editorModes.sitePanel) {
      const script = document.createElement('script');
      script.textContent = dec.decode(Uint8Array.from(atob($('sitePack').textContent), c => c.charCodeAt(0)));
      document.body.append(script);
    }
  },
  site() {
    editorModes.loadSite();
    editorModes.sitePanel();
  },
};
$('modes').onclick = event => {
  const mode = event.target.dataset.mode;
  if (!mode || !wasm) return;
  document.body.dataset.mode = mode;
  document.querySelector('main').inert = mode !== 'design';
  for (const b of $('modes').querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed', b.dataset.mode === mode);
  editorModes[mode]();
  if (mode === 'site') $('siteTools').querySelector('[data-width][aria-pressed=true]').focus();
  else if (mode === 'design') ($('makeSite') || $('project')).focus();
};
const modeModules = new Map();
function modeModule(id) {
  if (!modeModules.has(id)) modeModules.set(id,(async()=>{
    const source = dec.decode(await decodeWasm($(id+'-source').textContent));
    return new Promise((resolve,reject)=>{
      const script = document.createElement('script');
      script.type='module';
      const ready = id+'-ready';
      window.addEventListener(ready,e=>{resolve(e.detail);script.remove()},{once:true});
      script.textContent=source+'\nwindow.dispatchEvent(new CustomEvent('+JSON.stringify(ready)+',{detail:api}));';
      script.onerror=()=>reject(Error(id));
      document.head.append(script);
    });
  })());
  return modeModules.get(id);
}
async function openVid() {
  try { await (await modeModule('vid')).open(); }
  catch(e) { error(uiLanguage==='ms'?'Vid tidak dapat dibuka. Semak projek.':'Cannot open Vid. Check the project.'); }
}

window.vid={async makeReel(boardId=key(),options={}) {
  return (await modeModule('vid')).makeReel(boardId,options);
}};
document.querySelector('[data-vid-launch]')?.addEventListener('click', openVid);
