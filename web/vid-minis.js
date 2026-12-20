function vidMini(button,id,scene) {
  if(id==='clear') return;
  const color=(value,fallback)=>/^#[0-9a-f]{6}$/i.test(value)?value:fallback;
  const bg=color(scene.bg,'#fff6df'),paint=color(scene.accent,'#d23712');
  const accent=paint.toLowerCase()===bg.toLowerCase()?contrast(bg):paint;
  function contrast(hex) {
    const [r,g,b]=hex.slice(1).match(/../g).map(c=>parseInt(c,16)/255);
    return .213*r+.715*g+.072*b>.58?'#161923':'#fffdf5';
  }
  const ink=contrast(bg),onAccent=contrast(accent);
  function node(parent,tag,attrs={}) {
    const el=document.createElementNS('http://www.w3.org/2000/svg',tag);
    for(const [key,value] of Object.entries(attrs)) el.setAttribute(key,value);
    if(parent) parent.append(el);
    return el;
  }
  const svg=node(null,'svg',{class:'vidMini',width:72,height:54,viewBox:'0 0 72 54',
    'aria-hidden':true,focusable:false,style:'display:block;flex:none;overflow:hidden;border-radius:5px;pointer-events:none'});
  const rect=(parent,x,y,width,height,fill,rx=2)=>node(parent,'rect',{x,y,width,height,fill,rx});
  const path=(parent,d,fill)=>node(parent,'path',{d,fill});
  function type(parent,x,y,size,words,fill=ink) {
    const label=node(parent,'text',{x,y,fill,'text-anchor':'middle','font-family':'DM,sans-serif','font-weight':900,'font-size':size});
    label.textContent=words;
    return label;
  }
  const effects=[];
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  function motion(el,frames) {
    el.style.transformBox='fill-box';
    el.style.transformOrigin='center';
    effects.push([el,frames]);
  }
  function enter(el,from,over,start=0) {
    motion(el,[{offset:0,transform:from,opacity:0},{offset:start,transform:from,opacity:0,easing:'ease-out'},
      {offset:start+.18,transform:over,opacity:1,easing:'ease-in-out'},
      {offset:start+.26,transform:'none'},{offset:.91,opacity:1},{opacity:0}]);
  }
  function sparkle(x,y) {
    const g=node(svg,'g',{transform:`translate(${x} ${y})`});
    enter(path(g,'M0 -6 Q1 -1 6 0 Q1 1 0 6 Q-1 1 -6 0 Q-1 -1 0 -6',accent),'scale(0)','scale(1.18)',.3);
  }
  function card(parent,x,paper,mark) {
    rect(parent,x,6,30,42,paper,3);
    rect(parent,x+5,11,20,3,mark);
    node(parent,'circle',{cx:x+15,cy:26,r:8,fill:mark});
    rect(parent,x+8,39,14,4,mark);
  }
  rect(svg,0,0,72,54,bg,0);
  const group=node(svg,'g');
  switch(id) {
    case 'price':
      type(svg,36,16,12,'8.90');
      enter(path(svg,'M19 17 L52 7 L53 10 L20 20Z',accent),'scaleX(0)','scaleX(1)',.06);
      enter(type(svg,36,43,23,'5.90'),'translateY(-12px) scale(.6)','scale(1.1)',.26);
      sparkle(7,25);sparkle(65,21);
      break;
    case 'headline':
      ['P','R','O','M','O'].forEach((letter,i)=>enter(type(group,12+i*12,34,16,letter),'translateY(20px)','translateY(-2px)',i*.05));
      enter(rect(group,12,39,48,3,accent),'scaleX(0)','scaleX(1)',.29);
      break;
    case 'end':
      rect(group,6,8,60,38,ink,5);
      rect(group,19,15,34,4,bg);
      rect(group,16,25,40,14,accent,7);
      path(group,'M29 31H40L37 28H40L44 32L40 36H37L40 33H29Z',onAccent);
      enter(group,'translateY(28px)','translateY(-1px)',.15);
      break;
    case 'show': {
      card(group,15,ink,bg);
      const next=node(svg,'g');
      card(next,27,accent,onAccent);
      motion(next,[{opacity:0},{offset:.24,opacity:0},{offset:.47,opacity:1},{offset:.88,opacity:1},{opacity:0}]);
      break;
    }
    case 'menu':
      for(let i=-1;i<=2;i++) card(group,21+i*36,i%2?ink:accent,i%2?bg:onAccent);
      motion(group,[{offset:.23,transform:'none',easing:'ease-in-out'},{offset:.48,transform:'translateX(-36px)'},
        {offset:.75,transform:'translateX(-36px)',easing:'ease-in-out'},{transform:'none'}]);
      break;
    case 'count':
      node(svg,'circle',{cx:36,cy:27,r:21,fill:accent});
      for(const n of [3,2,1]) {
        const start=(3-n)*.22;
        const digit=type(svg,36,37,28,String(n),onAccent);
        if(n!==1) digit.style.opacity='0';
        motion(digit,[{opacity:0},{offset:start,opacity:0,transform:'scale(.7)'},
          {offset:start+.05,opacity:1,transform:'scale(1)'},{offset:n===1?.93:start+.19,opacity:1},
          {offset:n===1?1:start+.22,opacity:0},{opacity:0}]);
      }
      break;
    case 'logo':
      node(group,'circle',{cx:36,cy:27,r:18,fill:ink});
      path(group,'M29 16H36V31H45V38H29Z',bg);
      enter(group,'rotate(-80deg) scale(.2)','rotate(8deg) scale(1.08)');
      sparkle(13,14);sparkle(59,39);
      break;
    case 'quote':
      rect(group,8,7,56,34,ink,7);
      path(group,'M18 40V49L30 40Z',ink);
      type(group,24,37,29,'“',bg);
      rect(group,33,19,22,3,bg);rect(group,33,26,15,3,bg);
      enter(group,'translateY(9px) scale(.7)','scale(1.05)');
      break;
    case 'wipe':
      node(svg,'circle',{cx:36,cy:27,r:17,fill:ink});
      // A nested viewport clips the reveal without document-wide clip IDs.
      const reveal=node(svg,'svg',{width:36,height:54,overflow:'hidden'});
      rect(reveal,0,0,72,54,accent,0);
      node(reveal,'circle',{cx:36,cy:27,r:17,fill:onAccent});
      motion(reveal,[{width:'0px'},{offset:.2,width:'0px',easing:'ease-in-out'},
        {offset:.6,width:'72px'},{offset:.85,width:'72px',easing:'ease-in-out'},{width:'0px'}]);
      break;
    case 'hours':
      node(svg,'circle',{cx:36,cy:27,r:21,fill:ink});
      rect(svg,34,13,4,16,bg);
      svg.append(group);
      rect(group,23,14,26,26,'none');
      rect(group,34,25,15,4,bg);
      motion(group,[{transform:'rotate(-90deg)',easing:'ease-in-out'},{offset:.55,transform:'rotate(360deg)'},
        {offset:.86,transform:'rotate(360deg)'},{transform:'rotate(270deg)'}]);
      break;
    case 'pop':
      path(group,'M36 4L42 14L54 10L53 22L65 27L53 33L55 44L42 41L36 51L30 41L17 44L19 33L7 27L19 22L18 10L30 14Z',accent);
      type(group,36,35,22,'!',onAccent);
      enter(group,'scale(.1)','scale(1.12)');
      break;
    case 'slide':
      path(group,'M21 23L36 8L51 23L46 28L39 21V35H33V21L26 28Z',ink);
      rect(group,15,40,42,5,accent);
      enter(group,'translateY(48px)','translateY(-2px)');
      break;
    default:return;
  }
  button.prepend(svg);
  const stop=()=>svg.getAnimations({subtree:true}).forEach(a=>a.cancel());
  const play=()=>{
    if(reduced.matches||svg.getAnimations({subtree:true}).length) return;
    for(const [el,frames] of effects) el.animate(frames,{duration:2400});
  };
  button.onpointerenter=play;
  button.onpointerleave=stop;
  button.onfocus=()=>{if(button.matches(':focus-visible')) play()};
  button.onblur=stop;
  reduced.addEventListener('change',stop);
  button.closest('dialog')?.addEventListener('close',()=>reduced.removeEventListener('change',stop),{once:true});
}
