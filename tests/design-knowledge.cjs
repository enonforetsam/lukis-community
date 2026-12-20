'use strict';
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const source = require('../tools/design-knowledge.json');
const guide = require('../tools/design-guide.cjs');
const briefs = require('../tools/design-lab/briefs.cjs');
const {draw, plan} = require('../tools/design-lab/render.cjs');

async function test(){
  const day='2026-12-20';
  const rows=briefs(day);
  const variants=plan(source,day);
  const families = new Set(rows.filter(r=>r.split==='train').map(r=>r.family));
  assert.equal(rows.length,48);
  assert.ok(rows.filter(r=>r.split==='test').every(r=>!families.has(r.family)));
  assert.equal(new Set(Object.values(variants).map(v=>v.axis)).size,5);
  for(const style of Object.keys(source.styles)){
    const dates=[20,21,22,23,24].map(n=>plan(source,'2026-12-'+n)[style].axis);
    assert.equal(new Set(dates).size,5);
    const group=rows.filter(r=>r.style===style);
    for(const split of ['train','test']){
      const set=group.filter(r=>r.split===split);
      assert.equal(set.length,split==='train'?3:5);
      assert.equal(new Set(set.map(r=>r.lang)).size,2);
      assert.equal(new Set(set.map(r=>r.size)).size,3);
    }
    assert.ok(guide.includes(source.styles[style].description));
  }
  const browser=await chromium.launch();
  try {
    const page=await browser.newPage({offline:true,reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
    await page.goto(pathToFileURL(path.resolve('dist/Lukis.html')).href);
    await page.waitForFunction(()=>!document.getElementById('boot'));
    assert.deepEqual(await page.evaluate(()=>lukisKnowledge),source);
    assert.ok(await page.evaluate(text=>directorProtocol.system.includes(text),guide));
    const before=await page.evaluate(()=>serializeProject());
    for(const b of rows.filter(r=>r.split==='train')){
      const current=source.styles[b.style].tuning;
      const [base]=await page.evaluate(draw,{b,settings:[current],verify:true});
      assert.deepEqual(base.checks,[],b.id);
      const [other]=await page.evaluate(draw,{b,settings:[Object.fromEntries(Object.keys(current).map(k=>[k,1-current[k]]))]});
      assert.deepEqual(other.checks,[],b.id+' alternate');
      assert.notEqual(other.png,base.png);
    }
    const protectedCases=await page.evaluate(async()=>{
      const seed=make(doc.products[0],'en','square');
      const brief={title:'City Backpack',kind:'product',style:'Lukis Swiss',cta:'View bag'};
      const first=async(b,kit=[],reference=[])=> (await studioDirections(b,seed,kit,null,reference))[0];
      const styles=[];
      for (const style of studioPosterStyles) styles.push((await first({...brief,style})).name);
      const long=await first({...brief,title:'Backpacks for a long weekend'});
      const sampled=await first(brief,[],['#000000','#ffffff']);
      const automatic=await first({...brief,style:''});
      const fixed=await first({...brief,style:'',asset_id:'icon:train-fill'});
      const matched=[];
      for(const [key,rule] of Object.entries(lukisProducts)){
        for(const term of rule.terms){
          const product=await first({title:term,kind:'product',style:''});
          if(product.scene.layers.some(l=>l.kind==='vector'&&l.label==='Lukis Lab · '+key)) matched.push(term);
        }
      }
      return [styles.join('|')===studioPosterStyles.join('|'), long.name!=='Lukis Swiss',
        sampled.name!=='Lukis Swiss',automatic.scene.layers.some(l=>l.label==='Lukis Lab · backpack'),
        fixed.scene.layers.some(l=>l.kind==='icon'&&l.text==='train-fill'),matched.length];
    });
    assert.deepEqual(protectedCases,[true,true,true,true,true,12]);
    await page.click('#launchStudio');
    await page.waitForSelector('#galleryGrid');
    await page.selectOption('#galleryPreset',{label:'Lukis Swiss'});
    assert.equal(await page.inputValue('#galleryBrief [name="style"]'),'Lukis Swiss');
    await page.click('#galleryGenerate');
    await page.waitForFunction(()=>document.getElementById('galleryGrid')?.textContent.includes('Lukis Swiss'),null,{timeout:12000});
    assert.equal(await page.evaluate(()=>serializeProject()),before);
    assert.deepEqual(errors,[]);
    console.log('Passed shared guide, 6 styles, 36 editable proofs, 12 product terms, fallbacks and picker.');
  } finally {await browser.close()}
}
test().catch(e=>{ console.error(e); process.exitCode=1; });
