'use strict';
// Usage: node tools/design-lab/render.cjs DATE FOLDER [editor.html] [knowledge.json] [verify]
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');
const briefs = require('./briefs.cjs');
const axes = ['layout','type','colour','space','hierarchy'];
function plan(knowledge,day) {
  const offset = Math.floor(Date.parse(day+'T00:00:00Z')/86400000);
  return Object.fromEntries(Object.entries(knowledge.styles).map(([style,{tuning}],i)=>{
    const axis = axes[(offset+i)%5];
    assert.ok([0,1].includes(tuning[axis]));
    return [style,{axis,original:tuning,proposal:{...tuning,[axis]:1-tuning[axis]}}];
  }));
}
async function draw({b,settings,verify}) {
  const product={sku:b.id,name_en:b.title,name_ms:b.title,cta_en:b.cta,cta_ms:b.cta,price_myr:b.price.replace('RM ','')};
  const focus=key(product,b.lang,b.size);
  const blank={sku:b.id,lang:b.lang,size:b.size,layers:[]};
  const out=[];
  for (const tuning of settings) {
    const s=composePoster(b,blank,b.style,tuning);
    const file={version:1,name:b.id+' '+b.title,products:[product],scenes:{[focus]:s},focus,approved:{}};
    validate(file);
    const checks=(await studioProof(s)).issues.map(a=>a.code+':'+a.layer);
    if(verify){
      const style='Lukis '+b.style[0].toUpperCase()+b.style.slice(1);
      const input={...b,style,asset_id:'icon:'+b.symbol};
      const first=(await studioDirections(input,blank))[0];
      if(first.name!==style || render(first.scene)!==render(s)) throw Error('Studio mismatch '+b.id+' '+first.name);
    }
    const text=s.layers.filter(l=>l.kind==='text');
    if(!s.layers.some(l=>l.kind==='icon' && l.text===b.symbol && Object.hasOwn(SYMBOLS,b.symbol))) checks.push('missing symbol '+b.symbol);
    for(const role of ['title','eyebrow','price','subtitle','cta']){
      if(text.filter(l=>l.role===role&&l.text===b[role]).length!==1) checks.push('copy:'+role);
    }
    const svg=render(s);
    const xml=new DOMParser().parseFromString(svg,'image/svg+xml');
    const sizes={};
    for(const l of text){
      const row=xml.querySelector('g[data-layer="'+l.id+'"] > g');
      if(!row) throw Error('Missing text path '+l.id);
      sizes[l.role]=row.transform.baseVal.getItem(1).matrix.a*(l.font==='condensed'?2048:1000);
    }
    const ratio=+(sizes.title/Math.max(sizes.subtitle,sizes.eyebrow)).toFixed(2);
    if(!(ratio>=1.15))checks.push('weak hierarchy');
    const luminance=hex=>hex.slice(1).match(/../g).map(v=>parseInt(v,16)/255)
      .map(x=>x<=0.04045?x/12.92:((x+0.055)/1.055)**2.4)
      .reduce((v,x,i)=>v+x*[0.2126,0.7152,0.0722][i],0);
    // The six generators use flat paper or a solid rectangular band under text.
    let contrast=Infinity, gap=Infinity;
    for(const [i,a] of text.entries()){
      const under=s.layers.slice(0,s.layers.indexOf(a)).findLast(l=>l.kind==='rect'&&
        l.x<=a.x&&l.y<=a.y&&l.x+l.w>=a.x+a.w&&l.y+l.h>=a.y+a.h);
      const [lo,hi]=[a.fill,under?.fill||s.bg].map(luminance).sort((x,y)=>x-y);
      contrast=Math.min(contrast,(hi+0.05)/(lo+0.05));
      for(const v of text.slice(i+1)) gap=Math.min(gap,Math.hypot(
        Math.max(0,v.x-a.x-a.w,a.x-v.x-v.w),Math.max(0,v.y-a.y-a.h,a.y-v.y-v.h)));
    }
    if(contrast<4.5)checks.push('contrast');
    if(gap<5)checks.push('text gap');
    const url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));
    try{
      const img=new Image(); img.src=url; await img.decode();
      const c=document.createElement('canvas'); c.width=240;c.height=Math.round(SIZES[s.size]*240/1080);
      c.getContext('2d').drawImage(img,0,0,c.width,c.height);
      out.push({file,checks,gap:Math.round(gap),ratio,contrast:+contrast.toFixed(2),png:c.toDataURL('image/png')});
    }finally{URL.revokeObjectURL(url)}
  }
  return out;
}
async function main(){
  const [day,folder,editor='dist/Lukis.html',source='tools/design-knowledge.json',mode]=process.argv.slice(2);
  const knowledge=JSON.parse(fs.readFileSync(source));
  const list=briefs(day), variants=plan(knowledge,day);
  const verify=mode==='verify';
  const file=name=>path.join(folder,name);
  fs.mkdirSync(folder,{recursive:true,mode:0o700});
  const browser=await chromium.launch();
  try{
    const page=await browser.newPage({offline:true,reducedMotion:'reduce'});
    const faults=[];
    page.on('pageerror',e=>faults.push(e.message));
    page.on('request',r=>{if(/^https?:/.test(r.url()))faults.push(r.url())});
    await page.goto(pathToFileURL(path.resolve(editor)).href);
    await page.waitForFunction(()=>!document.getElementById('boot'));
    if(verify) assert.deepEqual(await page.evaluate(()=>lukisKnowledge),knowledge);
    const rows=[];
    for(const b of list){
      const {original,proposal}=variants[b.style];
      const settings=verify?[original]:[original,proposal];
      const cases=await page.evaluate(draw,{b,settings,verify});
      for(const [i,c] of cases.entries()){
        const bytes=Buffer.from(c.png.split(',')[1],'base64');
        if(verify){
          const prev=JSON.parse(fs.readFileSync(file('rows.json'))).find(row=>row.id===b.id);
          const idx=JSON.stringify(prev.tuning[0])===JSON.stringify(original)?0:1;
          assert.deepEqual(original,prev.tuning[idx]);
          assert.ok(fs.readFileSync(file(b.id+'-'+idx+'.png')).equals(bytes),'Pixel drift '+b.id);
        }else{
          fs.writeFileSync(file(b.id+'-'+i+'.png'),bytes);
          fs.writeFileSync(file(b.id+'-'+i+'.lukis'),JSON.stringify(c.file));
        }
        delete c.png; delete c.file;
        if(c.checks.length)console.log(b.id,b.style,i,c.checks,c.ratio);
      }
      rows.push({...b,axis:variants[b.style].axis,tuning:settings,cases});
    }
    assert.deepEqual(faults,[]);
    if(!verify)fs.writeFileSync(file('rows.json'),JSON.stringify(rows));
    const flagged=rows.filter(r=>r.cases.some(c=>c.checks.length));
    console.log(rows.length+' pairs/briefs, '+flagged.length+' flagged');
    if(flagged.length) process.exitCode=1;
  }finally{await browser.close()}
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1});
module.exports={draw,plan};
