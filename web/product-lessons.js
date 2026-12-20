// Apply a reviewed subject only to an automatic illustration in a fresh product draft.
function applyProductLesson(brief,scene,policy){
  if(brief.asset_id||brief.kind!=='product')return null;
  const label=(' '+[brief.title].join(' ').toLowerCase()+' ').replace(/[^a-z]+/g,' ');
  const match=Object.keys(policy).filter(s=>policy[s].terms.some(t=>label.includes(' '+t+' ')));
  if(match.length!==1)return null;
  const key=match[0],rule=policy[key];
  const target=scene.layers.find(l=>l.kind==='icon'&&l.w>180&&!l.hidden&&!l.locked&&!l.brandLinks);
  if(!target)return null;
  const shape=parseVector(rule.svg);
  const d=target.w*rule.scale;
  const at={...target,kind:'vector',text:shape.text,fill:shape.fill,label:'Lukis Lab · '+key,
    x:target.x+(target.w-d)/2,y:target.y+(target.h-d)/2,w:d,h:d,rotation:rule.tilt};
  const box=bounds(at);
  if(box.x<0||box.y<0||box.x+box.w>1080||box.y+box.h>SIZES[scene.size]||
    scene.layers.some(l=>!l.hidden&&['button','text'].includes(l.kind)&&
      l.x<box.x+box.w&&box.x<l.x+l.w&&l.y<box.y+box.h&&box.y<l.y+l.h))return null;
  Object.assign(target,at);
  return key;
}
