const style=document.createElement('style');
style.textContent=vidCSS;
document.head.append(style);

// Rasterize a layer at its intrinsic coordinates. Changing the pose never
// reflows text or resamples the output of an earlier frame.
function poster(scene,canvas,film={}) {
  const ctx=canvas.getContext('2d',{alpha:false});
  const {title,art,price,button}=roles(scene);
  const ramp=(f,start,len)=>Math.max(0,Math.min(1,(f-start)/len));
  function star(x,y,r) {
    ctx.beginPath();
    for(let j=0;j<8;j++) {
      const a=j*Math.PI/4,d=j%2?r*.28:r;
      ctx.lineTo(x+Math.cos(a)*d,y+Math.sin(a)*d);
    }
    ctx.fill();
  }
  const images=new Map();
  const offset=(1920-SIZES[scene.size])/2;
  const hero=art&&price&&title&&button&&scene.layers.some(l=>l.kind==='checks');
  const anchors=new Map();
  if(hero) {
    const slot=(l,x,y,w,h)=>anchors.set(l.id,{l,x,y,scale:Math.min(w/l.w,h/l.h)});
    slot(title,540,306,992,344);
    slot(art,540,866,1000,690);
    slot(price,540,1480,616,176);
    slot(button,540,1710,660,164);
    for(const l of scene.layers) {
      if(l.kind==='checks') slot(l,540,1885,1080,70);
      else if(l.kind==='text'&&l!==title&&l!==price) slot(l,l.x+l.w/2,83,l.w,58);
      else if(l.kind==='rect'&&l.h<10) slot(l,540,135,960,6);
    }
  }
  function project(l,shrink) {
    const a=anchors.get(l.id);
    if(!a||!film.promo) return l;
    const tuck=l.id===art.id?shrink:0;
    return {...l,x:a.x-l.w/2+(l.x-a.l.x),y:a.y-175*tuck-offset-l.h/2+(l.y-a.l.y),scale:l.scale*a.scale*(1-.43*tuck)};
  }
  async function asset(l) {
    const old=images.get(l.id);
    if (old?.fill===l.fill && old.text===l.text) return old;
    const frame=exportFrame(scene,{...l,id:'sprite',opacity:100,rotation:0},true);
    const img=new Image();
    const url=URL.createObjectURL(new Blob([frame.svg],{type:'image/svg+xml'}));
    try {
      img.src=url;
      await img.decode();
      const item={img,fill:l.fill,text:l.text};
      if(l.id===title?.id) {
        const probe=document.createElement('canvas');
        probe.width=img.width;probe.height=img.height;
        const p=probe.getContext('2d');p.drawImage(img,0,0);
        const data=p.getImageData(0,0,img.width,img.height).data;
        const gaps=[];
        let last=-1;
        for(let x=0;x<img.width;x++) for(let i=x*4+3;i<data.length;i+=img.width*4) if(data[i]) {
          if(last>=0 && x-last>2) gaps.push({size:x-last,at:Math.floor((x+last)/2)});
          last=x;break;
        }
        const count=Math.min(5,l.text.trim().split(/\s+/).length);
        item.cuts=[0,...gaps.sort((a,b)=>b.size-a.size).slice(0,count-1).map(g=>g.at).sort((a,b)=>a-b),img.width];
      }
      images.set(l.id,item);
      return item;
    } finally {URL.revokeObjectURL(url)}
  }
  return async (tracks,f,poses=renderAt(scene,tracks,f))=>{
    const promo=film.promo;
    const shrink=hero&&['quote','hours','count'].includes(promo?.id)?mixWasm('in-out',(f-46)/16,0,1):0;
    const visible=poses.filter(l=>!l.hidden && l.opacity && l.scale).map(l=>project(l,shrink));
    const sprites=await Promise.all(visible.map(asset));
    ctx.fillStyle=scene.bg;
    ctx.fillRect(0,0,1080,1920);
    if(promo) {
      ctx.fillStyle=scene.accent;
      for(let j=0;j<6;j++) {
        const pulse=(1+Math.sin(Math.min(f,132)*.11+j*2))/2;
        star(j%2?991:82,hero?500+j*125:offset+365+j*109,10+pulse*20);
      }
    }
    let risk=false;
    visible.forEach((l,i)=>{
      const {img}=sprites[i];
      const x=l.x+l.w/2, y=offset+l.y+l.h/2;
      ctx.save();
      const elapsed=promo && l.id===art?.id?f-(tracks[l.id]?.scale?.[0]?.frame??0):-1;
      const ptr=wasm.motion_matrix(x,y,l.rotation,l.scale,elapsed,canvas.width/1080);
      const m=new Float64Array(wasm.memory.buffer,ptr,6);
      ctx.setTransform(m[0],m[1],m[2],m[3],m[4],m[5]);
      ctx.globalAlpha=l.opacity/100;
      if(promo && l.id===title?.id && f<60) {
        const cuts=sprites[i].cuts,n=cuts.length-1;
        const start=tracks[l.id]?.y?.[0]?.frame??0;
        for(let j=0;j<n;j++) {
          const t=ramp(f,start+j*4,12);
          const x0=cuts[j],w=cuts[j+1]-x0;
          ctx.save();ctx.globalAlpha*=t;
          ctx.drawImage(img,x0,0,w,img.height,x0-img.width/2,-img.height/2+80*(1-t)**3,w,img.height);
          ctx.restore();
        }
      } else ctx.drawImage(img,-img.width/2,-img.height/2);
      ctx.restore();
      if (l.kind==='text'||l.kind==='button') {
        const b=bounds(l), w=b.w*l.scale/2, h=b.h*l.scale/2;
        if(x+w>0 && y+h>0 && x-w<1080 && y-h<1920 && (x+w>920 || y+h>1600)) risk=true;
      }
    });
    if(promo?.id==='price' && price) {
      const x=hero?540:price.x+price.w/2,y=hero?1480:offset+price.y+price.h/2;
      if(promo.previous) {
        const old=await asset({...price,id:price.id+'@old',text:promo.previous});
        const move=mixWasm('in-out',(f-54)/10,0,1);
        ctx.save();ctx.translate(x,y-(hero?166:price.h*.89)*move);
        ctx.globalAlpha=ramp(f,22,10);
        const scale=(hero?anchors.get(price.id).scale:1)*(.85-.27*move);
        ctx.scale(scale,scale);ctx.drawImage(old.img,-old.img.width/2,-old.img.height/2);
        ctx.strokeStyle=scene.accent;ctx.lineWidth=10;ctx.lineCap='round';
        const strike=ramp(f,43,9);
        ctx.beginPath();ctx.moveTo(-price.w/2,33);ctx.lineTo(price.w*(strike-.5),33-66*strike);ctx.stroke();
        ctx.restore();
      }
      if(f>68&&f<92) {
        const t=ramp(f,68,24);
        ctx.fillStyle=scene.accent;
        for(let j=0;j<10;j++) {
          const a=j*Math.PI/5;
          star(x+(j%2?1:-1)*(225+90*t),y-180+Math.sin(a)*65,18*Math.sin(t*Math.PI));
        }
      }
    }
    return risk;
  };
}

// Keep the source out of project JSON. A reload requires reselecting the file.
const musicCache=new Map();
async function musicFile(file,seconds) {
  if(file.size>32*1024*1024) throw Error('audio size');
  const bytes=await file.arrayBuffer();
  const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
  const asset='asset:sha256:'+Array.from(digest,n=>n.toString(16).padStart(2,'0')).join('');
  const context=new OfflineAudioContext(2,seconds*48000,48000);
  const source=context.createBufferSource();
  source.buffer=await context.decodeAudioData(bytes);
  const gain=context.createGain();
  gain.gain.value=10**(-8/20);
  gain.gain.setValueAtTime(gain.gain.value,seconds-.025);
  gain.gain.linearRampToValueAtTime(0,seconds);
  source.connect(gain).connect(context.destination);
  source.start();
  const buffer=await context.startRendering();
  if(musicCache.size>=3) musicCache.delete(musicCache.keys().next().value);
  musicCache.set(asset+seconds,buffer);
  return {id:'music',asset,at:0,gain_db:-8};
}

const shows=[['show','Slideshow','Tayangan slaid'],['menu','Menu carousel','Karusel menu'],['count','Countdown','Kira detik'],['logo','Animated logo','Logo bergerak'],['quote','Testimonial','Testimoni'],['wipe','Before / after','Sebelum / selepas'],['hours','Opening hours','Waktu operasi']];
const sequences=new Set(['show','menu','wipe']);
function missingDesign(promo) {
  return sequences.has(promo?.id)?promo.boards.findIndex(id=>!boardMap.has(id)):-1;
}
function compositor(scene,canvas,film={},preview=false,menuOutput) {
  let lastCopy,layout;
  const draw=poster(scene,canvas,film);
  const ctx=canvas.getContext('2d');
  const cache=new Map();
  const ms=scene.lang==='ms';
  function boardImage(id,separateType) {
    const cacheKey=id+':'+separateType;
    if(!cache.has(cacheKey)) {
      const entry=boardMap.get(id);
      if(!entry) throw Error('board');
      const board=design(entry.p,entry.lang,entry.size);
      const decode=async svg=>{
        const img=new Image();
        img.src=thumbSvg(svg);
        await img.decode();
        return img;
      };
      const type=l=>['text','button'].includes(l.kind);
      const paper=separateType?{...board,layers:board.layers.filter(l=>!type(l))}:board;
      const overlay=separateType?exportFrame({...board,layers:board.layers.filter(type),dither:undefined},null,true).svg:null;
      cache.set(cacheKey,Promise.all([decode(render(paper)),overlay&&decode(overlay)])
        .then(([img,ink])=>({img,board,ink})));
    }
    return cache.get(cacheKey);
  }
  function text(s,x,y,width,px,color) {
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=color;
    ctx.font=`800 ${px}px DM,sans-serif`;
    ctx.fillText(s,x,y,width);
  }
  return async (tracks,f,poses)=>{
    const p=film.promo;
    if(!p||preview&&missingDesign(p)>=0) return draw(tracks,f,poses);
    const id=p.id;
    const ease=(start,duration)=>mixWasm('in-out',(f-start)/duration,0,1);
    if(sequences.has(id)) {
      const ids=p.boards, len=film.frames/ids.length;
      const cards=await Promise.all(ids.map(key=>boardImage(key,id!=='menu')));
      const index=Math.min(ids.length-1,Math.floor(f/len));
      const current=cards[index];
      ctx.fillStyle=current.board.bg;ctx.fillRect(0,0,1080,1920);
      const place=({img},x,scale=1)=>ctx.drawImage(img,x-img.width*scale/2,960-img.height*scale/2,img.width*scale,img.height*scale);
      if(id==='menu') {
        const cursor=cards.slice(1).reduce((n,_,i)=>n+ease(len*(i+1)-18,18),0);
        if(menuOutput) return menuOutput(cards,cursor);
        ctx.fillStyle='#161923';ctx.fillRect(0,0,1080,1920);
        drawVidMenu(ctx,cards,cursor,0,0,1080,1680);
        text(`${Math.round(cursor)+1} / ${cards.length}`,540,1770,500,54,'white');
      } else if(id==='wipe') {
        const t=ease(62,42);
        place(cards[0],540);
        ctx.save();ctx.beginPath();ctx.rect(0,0,1080*t,1920);ctx.clip();
        ctx.fillStyle=cards[1].board.bg;ctx.fillRect(0,0,1080,1920);
        place(cards[1],540);ctx.restore();
        if(t>0&&t<1) {ctx.fillStyle='white';ctx.fillRect(t*1080-5,0,10,1920)}
        place({img:cards[t<.5?0:1].ink},540);
        ctx.fillStyle='#161923';ctx.fillRect(330,65,420,112);
        text(t<.5?(ms?'Sebelum':'Before'):(ms?'Selepas':'After'),540,122,380,62,'white');
      } else {
        const scale=1-.035*ease(index*len,len);
        const next=cards[index+1];
        const t=next?ease(len*(index+1)-12,12):0;
        place(current,540,scale);
        if(t>0) {
          ctx.save();ctx.globalAlpha=t;
          ctx.fillStyle=next.board.bg;ctx.fillRect(0,0,1080,1920);place(next,540);ctx.restore();
        }
        // Swap the offer as a unit: never blend two prices or calls to action.
        place({img:t<.5?current.ink:next.ink},540,t<.5?scale:1);
      }
      return cards.some(({board})=>board.layers.some(l=>!l.hidden&&['text','button'].includes(l.kind)&&
        (l.x+l.w>920||l.y+l.h+(1920-SIZES[board.size])/2>1600)));
    }
    const risk=await draw(tracks,f,poses);
    if(['hours','quote','count','end'].includes(id)) {
      const start=id==='end'?film.frames-90:55;
      const t=ease(start,18);
      if(!t) return risk;
      const role=roles(scene);
      const heading={hours:ms?'Waktu operasi':'Opening hours',quote:ms?'Ulasan pelanggan':'Customer review',count:ms?'Kira detik':'Countdown',end:scene.name}[id];

      const lines=id==='count'?countdownLines(p.date,p.asOf,ms,f-start):
        id==='end'?[p.copy||role.button?.text||scene.cta||scene.name]:[id==='quote'?`“${p.copy}”`:p.copy];
      ctx.save();ctx.globalAlpha=t;ctx.translate(0,(id==='end'?100:24)*(1-t));
      if(id==='end') {
        ctx.fillStyle=scene.bg;ctx.fillRect(0,1540,1080,300);
        ctx.fillStyle='#161923';ctx.beginPath();ctx.roundRect(118,1600,844,190,95);ctx.fill();
        text(lines[0],540,1695,754,82,'white');
        ctx.restore();return risk;
      }
      ctx.fillStyle='#161923';ctx.beginPath();ctx.roundRect(65,917,950,420,52);ctx.fill();
      text(heading,540,987,830,75,'#cdff24');
      const copy=lines.join('\n');
      if(copy!==lastCopy) {
        layout=fitVidCopy(ctx,lines,830,250);
        lastCopy=copy;
      }
      const {rows,step,px}=layout;
      rows.forEach((line,i)=>text(line,540,1172+(i-(rows.length-1)/2)*step,830,px,'white'));
      ctx.restore();
    }
    return risk;
  };
}
const formats={portrait:[1080,1920,30,80,890,1520],square:[1080,1080,54,54,972,972],
  wide:[1920,1080,96,54,1728,972],ads:[1080,1920,65,269,950,979]};
function captionSource(id) {
  const b=boardMap.get(id);
  return b&&design(b.p,b.lang,b.size);
}
function sceneCaptions(film) {
  const {frames,promo}=film;
  const ids=sequences.has(promo?.id)?promo.boards:[film.tracks[0].clips[0].board];
  const starts=ids.map((_,i)=>!i?0:promo.id==='wipe'?Math.min(83,frames):Math.max(0,Math.ceil(frames*i/ids.length)-(promo.id==='show'?6:9)));
  starts.push(frames);
  return ids.flatMap((board,i)=>{
    const source=captionSource(board);
    if(!source) return [];
    const {title,price,button}=roles(source);
    const layer=title||price||button,at=Math.max(0,starts[i]),len=starts[i+1]-at;
    return layer?.text?.trim()&&len>0?[{id:'caption-'+i,board,layer:layer.id,at,len}]:[];
  });
}
function outputRenderer(scene,canvas,film,format,preview=false) {
  const [width,height,x,y,w,h]=formats[format];
  const density=preview?(innerWidth<=700?.3:.5):1;
  canvas.width=width*density;canvas.height=height*density;
  const target=canvas.getContext('2d',{alpha:false});
  target.setTransform(density,0,0,density,0,0);
  const master=document.createElement('canvas');
  master.width=1080*density;master.height=1920*density;
  master.getContext('2d',{alpha:false}).setTransform(density,0,0,density,0,0);
  const draw=compositor(scene,master,film,preview,(cards,cursor)=>{
    const available=h-space;
    target.save();
    target.fillStyle='#161923';target.fillRect(0,0,width,height);
    target.beginPath();target.rect(x,y,w,available);target.clip();
    drawVidMenu(target,cards,cursor,x,y,w,available-88,format==='wide');
    target.fillStyle='white';target.font='800 54px DM,sans-serif';
    target.textAlign='center';target.textBaseline='middle';
    target.fillText(`${Math.round(cursor)+1} / ${cards.length}`,x+w/2,y+available-44);
    target.restore();
    return null;
  });
  let previous,space,invalid;
  const lines=new Map();
  function checkCaptions() {
    const clips=film.tracks[1].clips;
    if(previous===clips) return invalid;
    previous=clips;invalid=false;space=0;lines.clear();
    for(const clip of clips) {
      const l=captionSource(clip.board)?.layers.find(l=>l.id===clip.layer&&!l.hidden);
      const text=l?.text;
      if(!text?.trim()) {invalid='missing';break}
      const layout=fitVidCopy(target,[text],w-48,172,54,true);
      if(layout.px<36) {invalid=true;continue}
      lines.set(clip,layout);
      // Reserve the same band across scenes so the artwork never jumps.
      space=Math.max(space,layout.rows.length*layout.step+46);
    }
    return invalid;
  }
  const render=async (tracks,f,poses)=>{
    if(checkCaptions()&&!preview) throw Error('Caption does not fit');
    const risk=await draw(tracks,f,poses);
    const clips=film.tracks[1].clips;
    const clip=clips.find(c=>c.at<=f&&f<c.at+c.len);
    if(risk!==null) {
      target.fillStyle=scene.bg;target.fillRect(0,0,width,height);
      const scale=Math.min(w/1080,(h-space)/1920);
      const dw=1080*scale,dh=1920*scale;
      target.drawImage(master,x+(w-dw)/2,y+(h-space-dh)/2,dw,dh);
    }
    if(lines.has(clip)) {
        const {rows,px,step}=lines.get(clip);
        const band=rows.length*step+32;
        target.save();target.fillStyle='#161923';target.beginPath();
        target.roundRect(x,y+h-band,w,band,24);target.fill();
        target.fillStyle='white';target.font=`800 ${px}px DM,sans-serif`;
        target.textAlign='center';target.textBaseline='middle';
        rows.forEach((line,i)=>target.fillText(line,x+w/2,y+h-band+16+(i+.5)*step));
        target.restore();
    }
    return risk;
  };
  render.checkCaptions=checkCaptions;
  return render;
}

function suggestReel(scene,boards=[]) {
  const {price,title,art}=roles(scene);
  const hours=scene.layers.find(l=>!l.hidden&&['text','button'].includes(l.kind)&&l.text?.length<=78&&
    /\b\d{1,2}(?:[:.]\d\d)?\s*(?:am|pm|pagi|petang|malam)?\s*(?:[-–—]|to|hingga)\s*\d{1,2}(?:[:.]\d\d|\s*(?:am|pm|pagi|petang|malam))\b/i.test(l.text));
  if(boards.length>1) return {preset:'show'};
  if(hours) return {preset:'hours',copy:hours.text};
  return {preset:price?'price':title?'headline':art?'pop':'slide'};
}
async function makeReel(boardId,{preset,format='portrait',boards=[boardId]}={}) {
  if($('vidEditor')||!boardMap.has(boardId)) throw Error('board');
  const ratio=new Map([['9:16','portrait'],['1:1','square'],['16:9','wide']]).get(format)??format;
  if(!Object.hasOwn(formats,ratio)) throw Error('format');
  if(!Array.isArray(boards)||boards[0]!==boardId||boards.length>3||new Set(boards).size!==boards.length||boards.some(id=>!boardMap.has(id))) throw Error('boards');
  if(preset&&!['price','headline','end','pop','slide',...shows.map(([id])=>id)].includes(preset)) throw Error('preset');
  if(boardId!==key()) go(boardId);
  return openVid({preset,ratio,boards});
}
async function openVid(request) {
  if($('vidEditor')) return;
  const t=(en,ms)=>uiLanguage==='ms'?ms:en;
  const board=key(), scene=design(), movie=readMovie(doc,board);
  const {film}=movie, last=film.frames-1;
  const layers=scene.layers.filter(l=>!l.hidden && !l.locked).reverse();
  const chosen=new Set(layers.filter(l=>selection.has(l.id)||selected===l.id).map(l=>l.id));
  if (!chosen.size && layers.length) chosen.add((layers.find(l=>l.kind==='text')||layers[0]).id);
  const dialog=document.createElement('dialog');
  dialog.id='vidEditor';dialog.dataset.fullScreen='';
  dialog.setAttribute('aria-label','Vid');
  const returnLabel = document.body.dataset.mode === 'site' ? t('Site','Laman web') : t('Design','Reka bentuk');
  dialog.innerHTML=`<div class="bar"><button id="vidClose">${returnLabel}</button><strong>Vid</strong>
    <span class="spec">30 fps · ${film.frames/30} s</span><span class="spacer"></span>
    <button id="vidFormat" aria-expanded="false">Format</button><div id="vidFormats">
    <select id="vidRatio" aria-label="${t('Format','Format')}"><option value="portrait">9:16</option><option value="square">1:1</option><option value="wide">16:9</option><option value="ads">Reels Ads</option></select>
    <select id="vidType" aria-label="${t('File','Fail')}"><option value="video">Video</option><option value="gif">GIF</option></select>
    <button id="vidFormatsDone">${t('Done','Siap')}</button></div>
    <button id="vidUndo">${t('Undo','Buat asal')}</button><button id="vidExport" class="primary">${t('Export','Eksport')}</button></div>
    <div class="stage"><canvas id="vidCanvas" width="1080" height="1920"></canvas>
    <div id="vidCaptionError"></div>
    <div class="controls"><strong id="vidSelection"></strong>
    <button id="vidMulti" aria-pressed="false">${t('Select several','Pilih banyak')}</button>
    <details id="vidDetails"><summary>${t('Promo details','Butiran promosi')}</summary>
    <label class="captionToggle"><input id="vidCaption" type="checkbox">${t('Caption from design','Kapsyen daripada reka bentuk')}</label>
    <label>${t('Previous price (optional)','Harga lama (pilihan)')}<input id="vidPrevious" maxlength="20" placeholder="RM 12.90"></label>
    <label>${t('Review, hours or action','Ulasan, waktu atau tindakan')}<input id="vidCopy" maxlength="78"></label>
    <label>${t('Event date','Tarikh acara')}<input id="vidDate" type="date"></label>
    <label>${t('Next design','Reka bentuk seterusnya')}<select id="vidNext"></select></label>
    <label>${t('Third design','Reka bentuk ketiga')}<select id="vidThird"></select></label>
    <button id="vidApply">${t('Update promo','Kemas kini promosi')}</button></details>
    <div id="vidWarning" role="status"></div>
    <label>${t('Motion points','Titik gerakan')}<select id="vidPoints"></select></label>
    <div class="pair"><label>${t('Property','Ciri')}<select id="vidProp"></select></label>
    <label>${t('Value','Nilai')}<input id="vidValue" type="number" step="any"></label></div>
    <label>${t('Motion','Gerakan')}<select id="vidEase"></select></label>
    <div class="pair"><button id="vidSet" class="primary">${t('Set point','Tetapkan titik')}</button>
    <button id="vidRemove">${t('Delete point','Padam titik')}</button></div>
    <small>${t('Choose layers below.','Pilih lapisan di bawah.')}</small>
    <div class="pair"><button id="vidMusic"></button><button id="vidMute">${t('Remove audio','Buang audio')}</button></div>
    <input type="file" id="vidAudio" accept="audio/*" hidden><small id="vidAudioNote" role="status"></small></div></div>
    <div class="presetBar"><div id="vidResult" role="status"></div><div id="vidPresets" role="toolbar" aria-label="${t('Motion presets','Gaya gerakan')}"></div></div>
    <div class="bar"><button id="vidPlay"></button><input type="range" id="vidScrub" min="0" max="${last}" aria-label="${t('Frame','Bingkai')}"><span id="vidCount"></span><button id="vidOptions" aria-expanded="false">${t('Edit','Sunting')}</button></div>
    <div class="strip" id="vidTracks"></div>`;
  document.body.append(dialog);
  function toggleFormats(show) {
    dialog.classList.toggle('formatOpen',show);
    $('vidFormat').setAttribute('aria-expanded',show);
    if(show) {pause();$('vidRatio').focus()}
    else $('vidFormat').focus();
  }
  $('vidFormat').onclick=()=>toggleFormats(!dialog.classList.contains('formatOpen'));
  $('vidFormatsDone').onclick=()=>toggleFormats(false);
  dialog.addEventListener('pointerdown',e=>{
    if(dialog.classList.contains('formatOpen')&&!e.target.closest('#vidFormats,#vidFormat,[role=listbox]')) toggleFormats(false);
  });
  dialog.addEventListener('focusin',e=>{
    if(dialog.classList.contains('formatOpen')&&!e.target.closest('#vidFormats,#vidFormat,[role=listbox]')) {
      dialog.classList.remove('formatOpen');
      $('vidFormat').setAttribute('aria-expanded','false');
    }
  });
  $('vidOptions').onclick=()=>{
    if(dialog.classList.contains('editing')&&(requestedPreset||missingDesign(film.promo)>=0)) return $('vidApply').click();
    const editing=dialog.classList.toggle('editing');
    $('vidOptions').setAttribute('aria-expanded',editing);
    $('vidOptions').textContent=editing?t('Done','Siap'):t('Edit','Sunting');
    if(editing&&$('vidCaptionError').textContent) {
      $('vidDetails').open=true;
      $('vidCaption').focus();
    }
  };
  let frame=0, playing=false, tick, revision=0, pending=Promise.resolve();
  const history=[];
  const bed=()=>film.tracks[2].clips[0];
  const music=()=>musicCache.get(bed()?.asset+film.frames/film.fps);
  let audioContext,sound,loadingMusic=false;
  function musicStatus() {
    const missing=bed()&&!music();
    $('vidMusic').textContent=missing?t('Choose file','Pilih fail'):t('Music','Muzik');
    $('vidAudioNote').textContent=missing?t('Choose the original music file or remove audio.','Pilih fail muzik asal atau buang audio.'):
      bed()?t('Music · −8 dB. Choose the file again when you reopen the project.','Muzik · −8 dB. Pilih semula fail ini apabila projek dibuka semula.'):'';
    $('vidMute').disabled=loadingMusic||!bed();
    const issue=draw.checkCaptions();
    $('vidCaptionError').textContent=issue==='missing'?t('Caption text missing. Restore the design text or turn off captions.','Teks kapsyen tiada. Pulihkan teks reka bentuk atau matikan kapsyen.'):
      issue?t('Caption does not fit. Shorten the design title or turn off captions.','Kapsyen tidak muat. Pendekkan tajuk reka bentuk atau matikan kapsyen.'):'';
    for(const id of ['vidExport','vidCaption']) {
      if(issue) $(id).setAttribute('aria-describedby','vidCaptionError');
      else $(id).removeAttribute('aria-describedby');
    }
    $('vidExport').disabled=!!issue||missingDesign(film.promo)>=0||loadingMusic||!!missing&&$('vidType').value!=='gif';
    $('vidUndo').disabled=loadingMusic||!history.length;
  }
  $('vidMusic').onclick=()=>$('vidAudio').click();
  $('vidAudio').onchange=async e=>{
    const file=e.target.files[0];
    if(!file) return;
    e.target.value='';
    pause();
    const expected=bed()&&!music()?bed().asset:null;
    loadingMusic=true;musicStatus();
    $('vidMusic').disabled=true;
    let failure='';
    try {
      const clip=await musicFile(file,film.frames/film.fps);
      if(!dialog.open || job) return;
      if(expected&&expected!==clip.asset) {
        failure=t('Different file. Remove audio to replace.','Fail berbeza. Buang audio untuk ganti.');
      } else if(clip.asset!==bed()?.asset) setMusic([clip]);
      else musicStatus();
    } catch {
      failure=t('Choose an audio file under 32 MB.','Pilih fail audio bawah 32 MB.');
    } finally {
      loadingMusic=false;
      if(dialog.open) {
        $('vidMusic').disabled=false;
        musicStatus();
        if(failure) $('vidAudioNote').textContent=failure;
      }
    }
  };
  function setMusic(clips) {
    pause();checkpoint();
    film.tracks[2].clips=clips;
    saveMotion();
  }
  $('vidMute').onclick=()=>setMusic([]);
  $('vidRatio').value=request?.ratio||'portrait';
  let draw=outputRenderer(scene,$('vidCanvas'),film,$('vidRatio').value,true);
  $('vidRatio').onchange=()=>{
    pause();draw=outputRenderer(scene,$('vidCanvas'),film,$('vidRatio').value,true);musicStatus();seek(frame);
  };
  $('vidType').onchange=()=>{
    musicStatus();
    $('vidResult').textContent=$('vidType').value==='gif'?t('GIF · no audio','GIF · tanpa audio'):'';
  };
  const choices=[...boardMap.values()].filter(b=>b.id!==board).sort((a,b)=>Number(b.size===size&&b.lang===lang)-Number(a.size===size&&a.lang===lang));
  for(const [i,field] of [$('vidNext'),$('vidThird')].entries()) {
    field.add(new Option(t('None','Tiada'),''));
    for(const b of choices) field.add(new Option(b.id,b.id));
  }
  function syncPromo() {
    $('vidCaption').checked=film.tracks[1].clips.length>0;
    const p=film.promo;
    $('vidPrevious').value=p?.previous||'';
    $('vidCopy').value=p?.copy||'';
    $('vidDate').value=p?.date||'';
    for(const [i,field] of [$('vidNext'),$('vidThird')].entries()) {
      field.value=(p?.boards?p.boards[i+1]:choices[i]?.id)||'';
    }
  }
  let requestedPreset;
  function recoverDesign() {
    const index=missingDesign(film.promo);
    if(index<0) return;
    $('vidDetails').open=true;
    if(!dialog.classList.contains('editing')&&$('vidOptions').offsetWidth) $('vidOptions').click();
    $(index===2?'vidThird':'vidNext').focus();
  }
  syncPromo();
  $('vidApply').onclick=()=>{
    const preset=tray.querySelector(`[data-preset="${requestedPreset||film.promo?.id||'price'}"]`);
    applyPreset(preset.dataset.preset,!requestedPreset&&!!film.promo);
    if(!requestedPreset) {
      if(dialog.classList.contains('editing')) $('vidOptions').click();
      preset?.focus();
    }
  };
  const prop=$('vidProp'), value=$('vidValue'), easing=$('vidEase');
  const active=()=>chosen.values().next().value;
  const multi=$('vidMulti'), picker=$('vidPoints');
  multi.onclick=()=>multi.setAttribute('aria-pressed',multi.getAttribute('aria-pressed')!=='true');
  picker.onchange=()=>{
    if(!picker.value) return;
    pause();
    const [p,f]=picker.value.split(':');
    prop.value=p;seek(+f);
  };
  properties.forEach((p,i)=>prop.add(new Option(t(['X','Y','Scale','Rotation','Opacity %','Fill'][i],['X','Y','Skala','Putaran','Kelegapan %','Warna'][i]),p)));
  curves.forEach((p,i)=>easing.add(new Option(t(['Linear','Speed up','Slow down','Smooth','Overshoot','Spring'][i],['Sekata','Pecut','Perlahan','Lancar','Terlebih','Anjal'][i]),p)));
  function fields(poses=renderAt(scene,movie.tracks,frame)) {
    const pose=poses.find(l=>l.id===active());
    const at=movie.tracks[active()]?.[prop.value]?.find(k=>k.frame===frame);
    value.type=prop.value==='fill'?'color':'number';
    value.value=pose?.[prop.value]??'';
    easing.value=at?.ease??'out';
    picker.value=at?prop.value+':'+frame:'';
    $('vidRemove').disabled=!at;
    $('vidSet').disabled=!pose;
  }
  prop.onchange=()=>fields();
  function seek(f) {
    frame=f;
    $('vidCount').textContent=`${f} / ${last}`;
    $('vidScrub').value=f;
    dialog.style.setProperty('--head-position',100*f/Math.max(1,last)+'%');
    const token=++revision;
    pending=pending.then(async()=>{
      if(token!==revision) return;
      const poses=renderAt(scene,movie.tracks,f);
      if(!playing||f===last) fields(poses);
      const warn=await draw(movie.tracks,f,poses);
      if(!dialog.open) return;
      dialog.dispatchEvent(new CustomEvent('vidframe',{detail:f}));
      const note=missingDesign(film.promo)>=0?t('Design missing. Choose a replacement and update the promo.','Reka bentuk tiada. Pilih pengganti dan kemas kini promosi.'):
        $('vidCaptionError').textContent||(
        warn&&$('vidRatio').value==='portrait'?t('Text fitted away from TikTok captions and buttons.','Teks dijauhkan daripada kapsyen dan butang TikTok.'):'');
      if(token===revision && $('vidWarning').textContent!==note) $('vidWarning').textContent=note;
    }).catch(()=>{if(dialog.open) $('vidWarning').textContent=t('Cannot render frame.','Bingkai gagal dipaparkan.')});
    return pending;
  }
  function pause() {
    sound?.stop();sound=null;
    if(playing&&dialog.open) fields();
    playing=false;
    cancelAnimationFrame(tick);
    $('vidPlay').setAttribute('aria-label',t('Play','Main'));
    $('vidPlay').textContent='▶';
  }
  function play() {
    if(playing) return pause();
    if(frame===last) seek(0);
    playing=true;
    if(music()) {
      audioContext??=new AudioContext();
      sound=audioContext.createBufferSource();
      sound.buffer=music();
      sound.connect(audioContext.destination);
      sound.start(0,frame/film.fps);
    }
    $('vidPlay').setAttribute('aria-label',t('Pause','Jeda'));
    $('vidPlay').textContent='Ⅱ';
    const origin=performance.now()-frame*1000/film.fps;
    function next(now) {
      const f=Math.min(last,Math.max(0,Math.floor((now-origin)*film.fps/1000)));
      if(f!==frame) seek(f);
      if(now-origin>=film.frames*1000/film.fps) pause(); else tick=requestAnimationFrame(next);
    }
    tick=requestAnimationFrame(next);
  }
  function rows() {
    for(const item of $('vidPresets').children) {
      if(item.dataset.preset!=='clear') item.setAttribute('aria-pressed',item.dataset.preset===film.promo?.id);
    }
    musicStatus();
    const strip=$('vidTracks'), top=strip.scrollTop;
    strip.replaceChildren();
    $('vidSelection').textContent=t('Selected: ','Dipilih: ')+chosen.size;
    picker.replaceChildren(new Option(t('Go to point','Ke titik'),''));
    const name=p=>prop.options[properties.indexOf(p)].text;
    const entries=Object.entries(movie.tracks[active()]||{}).flatMap(([p,keys])=>keys.map(k=>[p,k.frame]));
    for(const [p,f] of entries.sort((a,b)=>a[1]-b[1])) picker.add(new Option(f+' · '+name(p),p+':'+f));
    picker.disabled=!entries.length;
    const {price,title,art,button:cta}=roles(scene);
    for(const [index,l] of layers.entries()) {
      const row=document.createElement('div'), button=document.createElement('button'), rail=document.createElement('div');
      row.className='track'; rail.className='rail';
      button.textContent=l.label || label(l) || l.id;
      button.title=button.textContent;
      if(innerWidth<=700) {
        button.textContent=l===price?t('Price (RM)','Harga (RM)'):l===title?t('Title','Tajuk'):
          l===art?t('Art','Seni'):l===cta?t('Button','Butang'):l.kind==='checks'?t('Pattern','Corak'):
          l.kind==='text'?'T '+l.text.slice(0,6):'◈ '+(index+1);
        button.setAttribute('aria-label',`${button.textContent}, ${button.title}, ${index+1} / ${layers.length}`);
      }
      button.setAttribute('aria-pressed',chosen.has(l.id));
      button.onclick=e=>{
        pause();
        if(!e.shiftKey && multi.getAttribute('aria-pressed')!=='true') chosen.clear();
        if(chosen.has(l.id)&&chosen.size>1) chosen.delete(l.id); else chosen.add(l.id);
        rows();fields();
        strip.children[index].firstChild.focus();
      };
      rail.onclick=e=>{pause();seek(Math.round(last*e.offsetX/rail.clientWidth))};
      const points=new Map();
      for(const [p,keys] of Object.entries(movie.tracks[l.id]||{})) for(const k of keys) {
        if(!points.has(k.frame)) points.set(k.frame,[]);
        points.get(k.frame).push(p);
      }
      for(const [f,props] of [...points].sort(([a],[b])=>a-b)) {
        const diamond=document.createElement('button');
        diamond.dataset.frame=f;
        diamond.textContent='◆'; diamond.title=button.textContent+' · '+f+' · '+props.map(name).join(', ');
        diamond.setAttribute('aria-label',diamond.title);
        diamond.style.left=100*f/Math.max(1,last)+'%';
        diamond.onclick=e=>{
          e.stopPropagation();pause();chosen.clear();chosen.add(l.id);
          prop.value=props.includes(prop.value)?prop.value:props[0];rows();seek(f);
          strip.children[index].querySelector(`[data-frame="${f}"]`).focus({preventScroll:true});
        };
        rail.append(diamond);
      }
      row.append(button,rail);strip.append(row);
    }
    strip.scrollTop=top;
  }
  function checkpoint() {
    history.push({tracks:movie.tracks,clips:film.tracks[2].clips,captions:film.tracks[1].clips,promo:film.promo});
    if(history.length>40) history.shift();
  }
  $('vidCaption').onchange=()=>{
    const clips=$('vidCaption').checked?sceneCaptions(film):[];
    if($('vidCaption').checked&&!clips.length) {
      $('vidCaption').checked=false;
      $('vidResult').textContent=t('Add text to your design first.','Tambah teks pada reka bentuk dahulu.');
      return;
    }
    pause();checkpoint();film.tracks[1].clips=clips;saveMotion();
  };
  function saveMotion() {
    edit(()=>storeMovie(doc,{film:structuredClone(film),tracks:movie.tracks}));
    rows();seek(frame);
  }
  function change(fn) {
    pause();checkpoint();
    movie.tracks=structuredClone(movie.tracks);
    [...chosen].forEach((id,i)=>fn(layers.find(l=>l.id===id),i));
    saveMotion();
  }
  for(const [id,en,ms] of [['price','Price drop','Harga jatuh'],['headline','Moving title','Tajuk bergerak'],['end','End card','Kad akhir'],...shows,['pop','Pop in','Muncul'],['slide','Slide up','Naik'],['clear','Clear','Kosongkan']]) {
    const b=document.createElement('button');b.textContent=t(en,ms); b.dataset.preset=id;
    b.tabIndex=id===(film.promo?.id||'price')?0:-1;
    b.onclick=()=>applyPreset(id,false);
    $('vidPresets').append(b);
    vidMini(b,id,scene);
  }
  function applyPreset(id,keepPoints) {
      const next=$('vidNext').value;
      const boards=[...new Set([board,next,id==='wipe'?'':$('vidThird').value].filter(Boolean))];
      const copy=$('vidCopy').value.trim(),date=$('vidDate').value;
      const asOf=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Kuala_Lumpur'});
      const missing=sequences.has(id)&&!next?'vidNext':
        keepPoints&&missingDesign(film.promo)===2&&boards.length<3?'vidThird':
        (['quote','hours'].includes(id)||id==='end'&&!roles(scene).button?.text&&!scene.cta)&&!copy?'vidCopy':id==='count'&&(!date||date<asOf)?'vidDate':null;
      if(missing) {
        pause();
        requestedPreset=id;
        $('vidDetails').open=true;
        if(!dialog.classList.contains('editing') && $('vidOptions').offsetWidth) $('vidOptions').click();
        $(missing).focus();
        $('vidWarning').textContent=t('Complete this field, then choose Update promo.','Lengkapkan ruang ini, kemudian pilih Kemas kini promosi.');
        return;
      }
      requestedPreset=null;
      frame=0;
      if(matchMedia('(prefers-reduced-motion: reduce)').matches) frame=last;
      pause();checkpoint();
      film.promo=id==='clear'?undefined:{id,previous:$('vidPrevious').value.trim(),copy,date,asOf,boards};
      if($('vidCaption').checked) film.tracks[1].clips=sceneCaptions(film);
      if(id==='wipe') $('vidThird').value='';
      if(!keepPoints) movie.tracks=id==='clear'?{}:choreography(scene,id,chosen,film.frames);
      saveMotion();
      if(id!=='clear'&&!matchMedia('(prefers-reduced-motion: reduce)').matches) play();
  }
  $('vidSet').onclick=()=>{
    const v=prop.value==='fill'?value.value:value.valueAsNumber;
    if(typeof v==='number'&&(!Number.isFinite(v)||Math.abs(v)>36000||prop.value==='scale'&&v<0||prop.value==='opacity'&&(v<0||v>100))) {
      value.focus();return;
    }
    change(l=>{
      if(!Object.hasOwn(movie.tracks,l.id)) Object.defineProperty(movie.tracks,l.id,{value:{},enumerable:true,configurable:true,writable:true});
      const channel=movie.tracks[l.id];
      const keys=(channel[prop.value]||[]).filter(k=>k.frame!==frame);
      keys.push({frame,value:v,ease:easing.value});
      channel[prop.value]=keys.sort((a,b)=>a.frame-b.frame);
    });
  };
  $('vidRemove').onclick=()=>change(l=>{
    const channel=movie.tracks[l.id];
    if(channel?.[prop.value]) channel[prop.value]=channel[prop.value].filter(k=>k.frame!==frame);
  });
  $('vidUndo').onclick=()=>{
    pause();
    const before=history.pop();
    movie.tracks=before.tracks;
    film.promo=before.promo;
    film.tracks[1].clips=before.captions;
    requestedPreset=null;
    syncPromo();
    film.tracks[2].clips=before.clips;
    saveMotion();
    recoverDesign();
    const selected=tray.querySelector('[aria-pressed=true]')||tray.firstElementChild;
    tray.scrollLeft=selected.offsetLeft-tray.firstElementChild.offsetLeft;
  };
  let scrub;
  $('vidScrub').oninput=e=>{
    pause();cancelAnimationFrame(scrub);
    scrub=requestAnimationFrame(()=>{if(dialog.open) seek(+e.target.value)});
  };
  $('vidPlay').onclick=play;
  $('vidClose').onclick=()=>dialog.close();
  let job;
  const output=$('vidExport');
  output.onclick=async()=>{
    if(job) return job.abort();
    pause();
    job=new AbortController();
    const controls=dialog.querySelectorAll('.controls,.strip,#vidPresets,#vidRatio,#vidType,#vidUndo,#vidScrub,#vidPlay');
    controls.forEach(el=>el.inert=true);
    const cancel=t('Cancel','Batal');
    output.textContent=cancel+' 0%';
    try {
      const {ext,bytes}=await encodeMovie(scene,movie,job.signal,(n,format)=>{
        output.textContent=cancel+' '+format.toUpperCase()+' '+Math.floor(n/film.frames*100)+'%';
      },music(),$('vidRatio').value,$('vidType').value);
      download(film.id+'.'+ext,bytes,ext==='gif'?'image/gif':'video/'+ext);
      $('vidResult').textContent=t('Download started','Muat turun bermula');
    } catch(e) {
      if(job.signal.aborted && dialog.open) $('vidResult').textContent=t('Export cancelled','Eksport dibatalkan');
      if(!job.signal.aborted) $('vidResult').textContent=e.message==='codec'?
        t('This browser cannot export this video. Try Chrome or choose GIF without sound.','Pelayar ini tidak dapat mengeksport video ini. Cuba Chrome atau pilih GIF tanpa bunyi.'):
        t('Export failed. Try the latest Chrome version.','Eksport gagal. Cuba versi terkini Chrome.');
    } finally {
      controls.forEach(el=>el.inert=false);
      job=null;output.textContent=t('Export','Eksport');
    }
  };
  dialog.onkeydown=e=>{
    e.stopPropagation();
    if(e.key==='Escape'&&dialog.classList.contains('formatOpen')) {e.preventDefault();toggleFormats(false);return}
    if(e.code==='Space'&&e.target===dialog){e.preventDefault();play()}
  };
  const tray=$('vidPresets');
  tray.addEventListener('focusin',e=>{
    for(const b of tray.children) b.tabIndex=b===e.target?0:-1;
  });
  tray.onkeydown=e=>{
    const items=[...tray.children],i=items.indexOf(e.target);
    const to={ArrowLeft:i-1,ArrowRight:i+1,Home:0,End:items.length-1}[e.key];
    if(!Number.isInteger(to)) return;
    e.preventDefault();
    const next=items[(to+items.length)%items.length];
    next.focus({preventScroll:true});next.scrollIntoView({inline:'nearest',block:'nearest'});
  };
  const visibility=new IntersectionObserver(entries=>{
    for(const entry of entries) for(const a of entry.target.getAnimations({subtree:true})) {
      if(!entry.isIntersecting) a.cancel();
    }
  },{root:tray});
  for(const item of tray.children) visibility.observe(item);
  dialog.onclose=()=>{visibility.disconnect();cancelAnimationFrame(scrub);job?.abort();pause();audioContext?.close();revision++;dialog.remove()};
  dialog.showModal();pause();rows();recoverDesign();
  if(request&&(request.preset||!film.promo&&!Object.keys(movie.tracks).length)) {
    const suggestion=suggestReel(scene,request.boards);
    const id=request.preset||suggestion.preset;
    if(id==='hours'&&suggestion.copy) $('vidCopy').value=suggestion.copy;
    if(request.boards.length>1) {
      $('vidNext').value=request.boards[1];
      $('vidThird').value=request.boards[2]||'';
    }
    applyPreset(id,false);
    if(!requestedPreset) {
      await pending;
      return $('vidCanvas');
    }
  }
  await seek(request?last:0);
  return $('vidCanvas');
}
async function encodeMovie(scene,movie,signal,progress,music,format='portrait',type='video') {
  const {fps,frames}=movie.film;
  const canvas=document.createElement('canvas');
  const draw=outputRenderer(scene,canvas,movie.film,format);
  if(type==='gif') return encodeGif(f=>draw(movie.tracks,f),canvas,frames,fps,signal,progress);
  const MB=await modeModule('mux');
  const {video:codec,sound,mp4,hardwareAcceleration}=await chooseVidCodecs(MB,canvas.width,canvas.height,fps,music);
  const ext=mp4?'mp4':'webm';
  const target=new MB.BufferTarget();
  const container=mp4?new MB.Mp4OutputFormat({fastStart:'in-memory'}):new MB.WebMOutputFormat();
  const output=new MB.Output({target,format:container});
  const source=new MB.CanvasSource(canvas,{codec,bitrate:vidVideoBitrate,keyFrameInterval:1,latencyMode:'realtime',hardwareAcceleration});
  output.addVideoTrack(source,{frameRate:fps});
  const audio=music && new MB.AudioBufferSource({codec:sound,bitrate:vidAudioBitrate});
  if(audio) output.addAudioTrack(audio);
  try {
    await output.start();
    if(audio) {
      signal.throwIfAborted();
      await audio.add(music);
      audio.close();
    }
    const hold=vidHoldFrame(scene,movie);
    for(let f=0;f<frames;f++) {
      signal.throwIfAborted();
      if(f<=hold) await draw(movie.tracks,f);
      await source.add(f/fps,1/fps);
      progress(f+1,ext);
    }
    source.close();
    await output.finalize();
    signal.throwIfAborted();
    return {ext,bytes:target.buffer};
  } catch(e) {
    if(output.state==='started') await output.cancel();
    throw e;
  }
}
const api={open:openVid,makeReel,suggestReel,renderAt,compositor,outputRenderer,encodeMovie};
