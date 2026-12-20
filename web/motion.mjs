export const properties = ['x','y','scale','rotation','opacity','fill'];
export const curves = ['linear','in','out','in-out','back','spring'];
function mixWasm(curve,t,a,b) {
  return wasm.motion_mix(curves.indexOf(curve),t,a,b);
}
const clamp = (v,max) => Math.max(0,Math.min(max,v));
function interpolate(keys,frame,curve) {
  let lo = 0, hi = keys.length;
  while (lo < hi) {
    const mid = (lo+hi) >> 1;
    if (keys[mid].frame <= frame) lo = mid+1;
    else hi = mid;
  }
  const a = keys[lo-1], b = keys[lo];
  if (!a) return b.value;
  if (!b || a.frame === frame) return a.value;
  const t = (frame-a.frame)/(b.frame-a.frame);
  const mix = (x,y) => curve(b.ease,t,x,y);
  if (typeof a.value === 'number') return mix(a.value,b.value);
  const channel = (k,i) => parseInt(k.value.slice(i,i+2),16);
  return '#' + [1,3,5].map(i => Math.round(clamp(mix(channel(a,i),channel(b,i)),255))
    .toString(16).padStart(2,'0')).join('');
}
export function renderAt(board, tracks, frame, curve = mixWasm) {
  if (!Number.isSafeInteger(frame) || frame < 0) throw RangeError('Invalid frame');
  return board.layers.map(layer => {
    const pose = {scale:1, rotation:0, opacity:100, ...layer};
    for (const prop of properties) {
      const keys = tracks[layer.id]?.[prop];
      if (keys?.length) pose[prop] = interpolate(keys,frame,curve);
    }
    pose.opacity = clamp(pose.opacity,100);
    pose.scale = Math.max(0,pose.scale);
    return pose;
  });
}
export function timeline(board) {
  return {id:board+'-reel',surface:'tiktok-9x16',fps:30,frames:180,tracks:[
    {id:'g1',kind:'board',clips:[{id:'poster',board,at:0,len:180}]},
    {id:'c1',kind:'caption',clips:[]}, {id:'a1',kind:'audio',clips:[]}
  ]};
}
// The portable project stores side files inline so history and autosave are atomic.
export function paths(board) {
  return [`vid/${board}-reel.json`,`motion/${board}.json`];
}
export function readMovie(project,board) {
  const [vid,motion] = paths(board);
  const film = project.files?.[vid] ?? timeline(board);
  const tracks = project.files?.[motion] ?? {};
  const clip = film.tracks?.[0]?.clips?.[0];
  const valid = Number.isInteger(film.frames) && film.frames>=1 && film.frames<=5400 &&
    film.fps===30 && film.id===board+'-reel' && film.surface==='tiktok-9x16' &&
    clip?.board===board && clip.at===0 && clip.len===film.frames && film.tracks.length===3 &&
    ['board','caption','audio'].every((kind,i)=> film.tracks[i]?.kind===kind &&
      Array.isArray(film.tracks[i].clips)) &&
    film.tracks[0].clips.length===1 && film.tracks[2].clips.length<=1;
  if (!valid || typeof tracks !== 'object' || Array.isArray(tracks)) throw Error('timeline');
  let captionEnd=0;
  for (const caption of film.tracks[1].clips) {
    if (!caption || ![caption.id,caption.board,caption.layer].every(ref=>typeof ref==='string' && ref.trim()) ||
        !Number.isInteger(caption.at) || caption.at<captionEnd || !Number.isInteger(caption.len) ||
        caption.len<1 || caption.at+caption.len>film.frames) throw Error('caption');
    captionEnd=caption.at+caption.len;
  }
  const promo=film.promo;
  if(promo) {
    const {id,boards,copy,previous,asOf,date}=promo;
    const iso=v=>typeof v==='string' && /^\d{4}-\d{2}-\d{2}$/.test(v) &&
      Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0,10)===v;
    if(!['price','headline','end','show','menu','count','logo','quote','wipe','hours','pop','slide'].includes(id) ||
       [previous,copy,asOf,date].some(v=>v!=null&&(typeof v!=='string'||v.length>96)) ||
       (['quote','hours'].includes(id)&&!copy?.trim()) ||
       (id==='count'&&(!iso(date)||!iso(asOf)||date<asOf))) throw Error('promo');
    if(['wipe','menu','show'].includes(id) && (!Array.isArray(boards)||boards.length<2||boards.length>(id==='wipe'?2:3)||
       boards[0]!==board||new Set(boards).size!==boards.length||boards.some(b=>typeof b!=='string'||!b))) throw Error('boards');
  }
  const bed=film.tracks[2].clips[0];
  if (film.tracks[2].clips.length && (!bed || !/^asset:sha256:[a-f0-9]{64}$/.test(bed.asset) ||
      bed.at!==0 || bed.gain_db!==-8)) throw Error('audio');
  for (const channel of Object.values(tracks)) {
    for (const [prop,keys] of Object.entries(channel)) {
      if (!properties.includes(prop) || !Array.isArray(keys) || keys.length>film.frames ||
        !keys.every(({frame,value,ease},i)=> Number.isInteger(frame) && frame>=0 && frame<film.frames &&
          (!i || keys[i-1].frame<frame) && curves.includes(ease) &&
          (prop==='fill' ? typeof value==='string' && /^#[\da-f]{6}$/i.test(value) :
            Number.isFinite(value) && Math.abs(value)<=36000))) throw Error('tracks');
    }
  }
  return structuredClone({film,tracks});
}
export function storeMovie(project,{film,tracks}) {
  const [vid,motion] = paths(film.tracks[0].clips[0].board);
  const files = {...project.files,[vid]:film,[motion]:tracks};
  project.files = files;
}
export function preset(name,l,index=0) {
  const start = (name==='end'?75:0)+Math.min(index*3,24);
  const keys = (...points)=>points.map(([f,value,ease='out'])=>({frame:start+f,value,ease}));
  const opacity = keys([0,0],[8,l.opacity??100]);
  switch (name) {
    case 'price': return {opacity, y:keys([0,l.y-42],[5,l.y-57],[14,l.y+8,'in'],[24,l.y,'spring']),
      scale:keys([0,.94],[13,1],[16,.91],[31,1,'back'])};
    case 'headline': return {opacity,x:keys([0,l.x-Math.min(140,Math.max(0,l.x-12))],[17,l.x,'back']),
      rotation:keys([0,(l.rotation||0)-6],[22,l.rotation||0,'spring'])};
    case 'end': return {opacity:keys([0,0],[17,l.opacity??100,'in-out']),scale:keys([0,1.12],[29,1])};
    case 'pop': return {opacity,scale:keys([0,.55],[16,1,'back'])};
    case 'slide': return {opacity,y:keys([0,l.y+48],[20,l.y,'out'])};
    default: throw Error('preset');
  }
}
export function roles(scene) {
  const layers=scene.layers.filter(l=>!l.hidden&&!l.locked);
  const text=layers.filter(l=>l.kind==='text').sort((a,b)=>b.px-a.px);
  const price=text.find(l=>/^\s*(?:(?:RM|MYR|[$€£])\s*\d+(?:[.,]\d{2})?|\d+[.,]\d{2})\s*$/i.test(l.text))
    ?? text.find(l=>/(?:RM|MYR|[$€£])\s*\d/i.test(l.text));
  const title=text.find(l=>l!==price);
  const art=layers.filter(l=>['image','art','vector','icon','motif'].includes(l.kind))
    .sort((a,b)=>b.w*b.h-a.w*a.h)[0];
  const button=layers.find(l=>l.kind==='button');
  return {price,title,art,button};
}
function priceAccent({accent,bg}) {
  const solid=/^#[0-9a-f]{6}$/i;
  if(!solid.test(accent)) return;
  if(!solid.test(bg)||typeof wasm==='undefined'||!wasm?.motion_accent) {
    return accent===bg?undefined:accent;
  }
  const rgb=parseInt(accent.slice(1),16);
  const adjusted=wasm.motion_accent(rgb,parseInt(bg.slice(1),16));
  return adjusted===rgb?accent:'#'+adjusted.toString(16).padStart(6,'0');
}
export function choreography(scene,mode,chosen,frames=180) {
  const {title,art,price,button}=roles(scene);
  const tracks=Object.create(null);
  const key=(...points)=>points.map(([frame,value,ease='out'])=>({frame,value,ease}));
  let i=0;
  for(const l of scene.layers) {
    if(l.hidden||l.locked) continue;
    const primary=chosen.has(l.id), a=l.opacity??100;
    const delay=mode==='slide'?16:mode==='pop'?8:mode==='end'?25:mode==='headline'?0:4;
    const start=l===title?delay:l===art?(mode==='headline'?34:mode==='slide'?0:16):
      l===price?(mode==='price'?64:48):l===button?(mode==='end'?frames-90:74):4+(i++%5)*4;
    const shifted=(...points)=>key(...points.map(([f,...rest])=>[start+f,...rest]));
    let channel={opacity:shifted([0,0],[8,a])};
    if(mode==='logo' && (primary||(!chosen.size&&l===(art||title)))) {
      channel.scale=key([0,.4],[12,1.14],[20,1,'in-out'],[40,1],[48,.92,'in'],[64,1,'back']);
      channel.rotation=key([0,(l.rotation||0)-24],[17,(l.rotation||0)+4],[28,l.rotation||0,'spring']);
      channel.opacity=key([0,0],[7,a]);
    } else if(l===title) {
      channel.y=shifted([0,l.y+60],[14,l.y-6],[22,l.y,'in-out']);
      channel.scale=shifted([0,.93],[15,1.015],[25,1,'in-out']);
    } else if(l===art) {
      channel.scale=shifted([0,.44],[11,1.04],[21,1,'in-out']);
      channel.y=shifted([0,l.y+75],[12,l.y-20],[22,l.y+6,'in-out'],[30,l.y,'in-out']);
    } else if(l===button) {
      channel.scale=shifted([0,.76],[12,1,'back'],[24,1],[30,.95,'in-out'],[37,1.055],[46,1,'in-out']);
    } else if(l===price&&mode==='price') {
      channel.scale=shifted([0,.6],[7,1.18],[12,1.06,'in-out']);
      const fill=priceAccent(scene);
      if(fill) channel.fill=shifted([0,fill]);
      channel.y=shifted([0,l.y-110],[7,l.y+5,'in'],[12,l.y]);
    } else if(primary || l===price) {
      const entrance=['price','headline','end','pop','slide'].includes(mode)?mode:'slide';
      channel=Object.fromEntries(Object.entries(preset(entrance,l)).map(([p,keys])=>[p,keys.map(k=>({...k,frame:k.frame+start-(mode==='end'?75:0)}))]));
    }
    tracks[l.id]=channel;
  }
  return tracks;
}
