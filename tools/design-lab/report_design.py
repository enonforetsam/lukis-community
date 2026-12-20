"""Portable comparison book for one Lukis composition study."""
from base64 import b64encode
from html import escape
import json
from pathlib import Path
import re


def render(d, summary):
    d = Path(d)
    data = {"styles": summary["styles"], "rows": []}
    for source in summary["rows"]:
        row = {key: source[key] for key in
               ("id", "style", "split", "title", "lang", "size", "goal", "verdict", "reasons", "cases")}
        if not re.fullmatch(r"[A-Za-z0-9_-]+", row["id"]):
            raise ValueError("Unexpected brief identifier")
        row["proofs"] = []
        for index in range(2):
            png = (d / f"{row['id']}-{index}.png").read_bytes()
            if not png.startswith(b"\x89PNG\r\n\x1a\n"):
                raise ValueError("Invalid comparison image")
            row["proofs"].append("data:image/png;base64," + b64encode(png).decode("ascii"))
        data["rows"].append(row)
    encoded = json.dumps(data, separators=(",", ":"), allow_nan=False).replace("<", "\\u003c")
    output = PAGE.replace("__DATE__", escape(str(summary["date"]))).replace("__DATA__", encoded)
    (d / "report.html").write_text(output, encoding="utf-8")


PAGE = r"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>Design from scratch · Lukis Lab · __DATE__</title>
<style>
*{box-sizing:border-box}
:root{--ink:#122f29;--soft:#50635d;--line:#c8d1c9;--green:#06654d;--mint:#d8ecdf;--paper:#f7f8f3}
body{background:var(--paper);color:var(--ink);font:15px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif;margin:0}
main{width:min(1224px,100%);padding:0 32px;margin:auto}
button,select{color:inherit;font:inherit;background:#fff;border:1px solid #afbeb5;cursor:pointer;border-radius:7px}
button:hover,select:hover{border-color:var(--green)}
:focus-visible{outline:3px solid #c55018;outline-offset:3px}
.row,header,.title,.tools,.identity{display:flex;flex-wrap:wrap;align-items:center;gap:12px}
.row,header,.title{justify-content:space-between}
header{padding:22px 0;border-bottom:2px solid var(--ink)}
.identity{font-weight:650;font-size:18px;letter-spacing:-.035em}
.wordmark{width:96px;border-right:1px solid var(--line);padding-right:14px}
.mono,.eyebrow,figcaption{font:600 12px/1.4 ui-monospace,SFMono-Regular,Consolas,monospace;letter-spacing:.025em}
.eyebrow{letter-spacing:.12em;text-transform:uppercase;color:var(--green)}
.title{padding:34px 0 25px;align-items:flex-end}
h1,h2,h3,p,figure,dl,dd{margin:0}
h1,h2,h3{line-height:1.07;letter-spacing:-.047em}
h1{font-size:clamp(34px,4.8vw,59px);margin:9px 0 0}
h2{font-size:clamp(24px,3vw,33px)}
h3{font-size:22px;margin-top:8px}
p,dt,.mono,figcaption{color:var(--soft)}
dl{display:flex;margin-bottom:3px}
dl div{padding:0 18px;border-left:1px solid var(--line)}
dl div:last-child{padding-right:0}
dt{font-size:13px}
dd{font-size:28px;font-weight:650;letter-spacing:-.055em;line-height:1.05;margin-bottom:4px;font-variant-numeric:tabular-nums}
.hint{margin:0 0 13px}
nav{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:12px}
nav button{display:block;text-align:left;overflow:hidden;padding:0;min-width:0;border-color:var(--line)}
nav button[aria-pressed=true]{border-color:var(--green);box-shadow:0 0 0 2px var(--green)}
nav button[aria-pressed=true] .caption{background:var(--green);color:white}
nav button[aria-pressed=true] .caption small{color:#dcf8eb}
.thumb,.canvas{display:flex;align-items:center;justify-content:center;background:#e7ece6}
.thumb{height:160px;padding:13px;background:var(--tint)}
img{display:block;max-width:100%;height:auto;width:auto;box-shadow:0 2px 5px #13362c25}
.thumb img{height:100%;object-fit:contain;max-width:100%}
.caption{padding:10px 12px 11px;display:block}
.caption b{font-size:16px;letter-spacing:-.02em}
.caption small{display:block;color:var(--soft);font-size:12px;margin-top:1px}
.section{border-top:1px solid var(--line);margin-top:28px;padding:23px 0 18px}
.tools{gap:6px;max-width:100%}
.tools button{font-size:22px;line-height:1;padding:0;width:42px;height:42px}
select{padding:8px;max-width:100%;height:42px;font-size:14px;font-weight:600}
.evidence{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:28px;align-items:start}
.proofs{display:grid;grid-template-columns:1fr 1fr;gap:15px;background:#e6ebe5;padding:16px 17px 20px;border-radius:9px}
figcaption{text-align:center;margin-bottom:11px;text-transform:uppercase;letter-spacing:.095em;color:#24453e}
figure{min-width:0}
.canvas{background:none}
.canvas img{max-height:427px}
.flag{display:inline-block;font-size:13px;font-weight:650;padding:4px 9px;color:#81430d;background:#fbe6cd;border-radius:4px}
.yes{background:var(--mint);color:#064a39}
.notes{min-width:0}
.notes p{margin-top:9px}
.notes .goal{color:var(--ink);font-size:16px}
.ballot{margin-top:16px;border-left:3px solid var(--green);padding-left:14px}
.ballot p{font-size:14px;margin-top:5px}
.metrics{width:100%;border-collapse:collapse;font-size:14px;margin-top:15px;font-variant-numeric:tabular-nums}
td,th{padding:7px 0;border-bottom:1px solid var(--line);text-align:right}
td:first-child,th:first-child{text-align:left}
td:first-child{color:var(--soft)}
.decision{display:grid;grid-template-columns:1fr 1fr;gap:18px;border-top:1px solid var(--line);padding-top:20px;margin-top:22px}
.decision>div{background:white;border:1px solid var(--line);border-radius:8px;padding:18px 20px}
.decision p{margin-top:8px;font-size:14px}
.decision b{font-size:17px;letter-spacing:-.02em}
footer{padding:24px 0 38px;color:var(--soft);font-size:13px}
@media(max-width:940px){
 nav{grid-template-columns:repeat(3,minmax(0,1fr))}
 .thumb{height:141px}
 .evidence{grid-template-columns:1fr}
 .title{gap:21px}
 dl div:first-child{padding-left:0;border:none}
}
@media(max-width:620px){
 main{padding-inline:16px}
 header{padding:15px 0}
 header .mono{font-size:11px}
 .identity{gap:8px;font-size:15px}
 .wordmark{width:77px;padding-right:9px}
 .title{padding:22px 0 17px}
 dd{font-size:24px}
 dt{font-size:12px}
 dl div{padding:0 11px}
 .hint{font-size:14px}
 nav{gap:8px}
 .thumb{height:99px;padding:9px}
 .caption{padding:8px}
 .caption b{font-size:14px}
 .caption small{font-size:11px}
 .decision{grid-template-columns:1fr}
 .tools{flex-wrap:nowrap;width:100%}
 select{min-width:0;flex:1}
 .tools button{flex:none}
 .proofs{gap:10px;padding:12px 9px}
 .section{margin-top:22px;padding-top:17px}
 .evidence{gap:19px}
}
</style></head>
<body><main>
<header><div class="identity">
<svg class="wordmark" role="img" aria-label="Lukis" viewBox="0 0 320 98"><path fill="currentColor" fill-rule="evenodd" stroke="none" d="M23 56C28 30 45 4 65 4C80 4 85 17 78 32C71 47 55 58 41 64C51 71 62 79 76 67C84 60 89 47 94 39C99 31 114 33 110 45C106 56 97 75 102 76C109 78 121 53 126 41C131 30 146 34 142 46C138 59 129 77 135 77C139 77 147 66 154 51C161 27 173 4 192 4C217 4 208 30 191 43C217 26 229 57 188 68C201 92 214 64 226 41C232 30 247 34 242 47C236 61 226 77 234 77C242 77 256 57 265 42C274 27 292 34 285 45C279 55 298 64 288 78C295 76 300 68 304 63C310 56 321 63 315 72C303 90 285 94 268 93C260 93 253 90 250 85C239 95 222 96 217 84C200 99 182 95 170 70L164 86C160 97 145 93 147 84C138 94 121 98 116 83C105 96 87 96 83 83C68 96 50 95 32 81C26 89 20 93 13 92C-5 90 0 61 23 56ZM43 48C56 39 68 23 63 20C58 17 46 32 43 48ZM22 68C10 71 9 82 14 80Q19 79 22 68ZM174 42C188 32 198 18 191 17C186 16 178 30 174 42ZM172 62C181 60 199 54 196 50C193 46 180 53 172 62ZM257 77Q275 86 271 70L268 62Q264 70 257 77ZM236 20C238 7 260 3 257 17C255 31 233 35 236 20Z"/></svg>
Training Lab</div><span class="mono">__DATE__ · MYT</span></header>
<section class="title"><div><div class="eyebrow">Daily design study</div><h1>Design from scratch</h1></div>
<dl id="numbers" aria-label="Run summary"></dl></section>
<p class="hint">Choose a style to see what changed and how the AI reviewers voted.</p>
<nav id="styles" aria-label="Design styles"></nav>
<section id="compare" aria-label="Compare proofs">
<div class="row section"><h2 id="heading"></h2><div class="tools">
<button type="button" id="prev" aria-label="Previous brief">←</button>
<select id="brief" aria-label="Choose a brief"></select>
<button type="button" id="next" aria-label="Next brief">→</button>
</div></div>
<div class="evidence"><div class="proofs" id="proofs"></div><div class="notes" id="notes" aria-live="polite"></div></div>
</section>
<section class="decision"><div><b id="decision"></b><p id="score"></p><p id="votes"></p></div>
<div><b>How a change qualifies</b><p>Each style starts with three training briefs. A change needs two training wins and at least four wins on five reserved briefs. A loss or a rejection of both drafts on the reserved set blocks adoption. All technical checks must pass.</p>
<p>The same AI can repeat a bias. These comparisons estimate AI preference for a limited set of styles and copy lengths. Verify important changes with people before a wider release.</p></div></section>
<footer>Synthetic briefs · English and Bahasa Melayu · The gallery shows the resulting design for each style. The comparison always includes the proposed version, even if it was held.</footer>
</main>
<script id="evidence" type="application/json">__DATA__</script>
<script>
'use strict';
const {styles,rows}=JSON.parse(document.getElementById('evidence').textContent);
const by=id=>document.getElementById(id);
function el(tag,txt,cls){
 const n=document.createElement(tag);
 if(txt!=null)n.textContent=txt;
 if(cls)n.className=cls;
 return n;
}
const names={swiss:'Swiss',editorial:'Editorial',gig:'Gig',playful:'Playful',minimal:'Minimal',deco:'Art Deco'};
const axes={layout:'Composition',type:'Typography',colour:'Colour',space:'Spacing',hierarchy:'Visual hierarchy'};
const tones={swiss:'#d7e1df',editorial:'#e7ded1',gig:'#d9d5ea',playful:'#f1dfbe',minimal:'#e1e6d8',deco:'#d2e3dd'};
const outcomes={win:'Proposal preferred',loss:'Current preferred',tie:'Tie',split:'Reviewers disagreed',neither:'Neither worked'};
const groups=Object.keys(names).filter(k=>styles[k]);
const examples=k=>rows.filter(r=>r.style===k).sort((a,b)=>(a.split==='train')-(b.split==='train'));
const summary=[[rows.filter(r=>r.split==='train').length,'Training briefs'],[rows.filter(r=>r.split==='test').length,'Reserved briefs'],[groups.filter(k=>styles[k].accepted).length+' / '+groups.length,'Changes adopted']];
for(const [num,label] of summary){
 const col=el('div');col.append(el('dd',num),el('dt',label));by('numbers').append(col);
}
let key,items;
const buttons=new Map;
function image(src,alt){
 const img=el('img');img.alt=alt;img.src=src;return img;
}
for(const k of groups){
 const g=styles[k],list=examples(k),r=list.find(x=>x.size==='square')||list[0];
 const b=el('button'),frame=el('span',null,'thumb'),cap=el('span',null,'caption');
 frame.style.setProperty('--tint',tones[k]);frame.append(image(r.proofs[g.accepted?1:0],''));
 cap.append(el('b',names[k]),el('small',axes[g.axis]));
 b.append(frame,cap);b.type='button';b.setAttribute('aria-controls','compare');
 b.onclick=()=>activate(k);buttons.set(k,b);by('styles').append(b);
}
function activate(k){
 key=k;items=examples(k);
 for(const [s,b] of buttons)b.setAttribute('aria-pressed',String(k===s));
 const g=styles[k],sel=by('brief');
 by('heading').textContent=names[k]+' · '+axes[g.axis];
 sel.replaceChildren();
 items.forEach((r,i)=>sel.add(new Option((r.split==='train'?'Train':'Test')+' · '+r.id+' · '+r.title,i)));
 by('decision').textContent=names[k]+' · '+(g.accepted?'Change adopted':'Current design retained');
 by('score').textContent=(g.train.win||0)+' of 3 training wins and '+(g.test.win||0)+' of 5 reserved wins.';
 by('votes').textContent='Reserved set · '+[['loss','losses'],['tie','ties'],['split','split decisions'],['neither','rejected pairs']].map(([v,t])=>(g.test[v]||0)+' '+t).join(' · ')+'.';
 show(0);
}
function show(index){
 const n=(index+items.length)%items.length,r=items[n],g=styles[key];by('brief').selectedIndex=n;
 const box=by('proofs'),notes=by('notes');
 box.replaceChildren();notes.replaceChildren();
 ['Current','Proposed'].forEach((caption,i)=>{
   const fig=el('figure'),paper=el('div',null,'canvas');paper.append(image(r.proofs[i],caption+' poster for '+r.title));
   fig.append(el('figcaption',caption),paper);box.append(fig);
 });
 const top=el('div',null,'row');
 top.append(el('span',r.id+' · '+(r.split==='test'?'Reserved':'Training')+' · '+(r.lang==='ms'?'BM':'EN')+' · '+r.size,'mono'),
   el('span',g.accepted?'Style change adopted':'Style change held',g.accepted?'flag yes':'flag'));
 notes.append(top,el('h3',r.title),el('p',r.goal,'goal'));
 const vote=el('div',null,'ballot');vote.append(el('b',outcomes[r.verdict]||r.verdict||'Unscored'));
 for(const reason of r.reasons||[])vote.append(el('p',reason));
 notes.append(vote);
 const t=el('table',null,'metrics'),head=el('tr');
 for(const txt of ['Measured','Current','Proposed'])head.append(el('th',txt));t.append(head);
 const fmt=(v,s)=>Number.isFinite(v)?Number(v.toFixed(2))+s:'—';
 for(const [k,label,unit] of [['contrast','Contrast',':1'],['gap','Gap',' px'],['ratio','Type ratio','×'],['checks','Technical checks','']]){
   const line=el('tr');line.append(el('td',label));
   for(const c of r.cases)line.append(el('td',k==='checks'?(Array.isArray(c.checks)?(c.checks.length?c.checks.length+' flagged':'Pass'):'—'):fmt(c[k],unit)));
   t.append(line);
 }
 notes.append(t);
 for(const [i,c] of r.cases.entries())if(c.checks?.length)notes.append(el('p',(i?'Proposed':'Current')+' · '+c.checks.join(' · ')));
}
by('brief').onchange=e=>show(e.target.selectedIndex);
by('prev').onclick=()=>show(by('brief').selectedIndex-1);
by('next').onclick=()=>show(by('brief').selectedIndex+1);
activate(groups[0]);
</script></body></html>"""
