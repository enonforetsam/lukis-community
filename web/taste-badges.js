function tasteBadges(overlay, scene, report) {
  const anchors = new Map(report.anchors);
  const layers = new Map(scene.layers.filter(l => !l.hidden).map(l => [l.id, l]));
  const marks = [];
  report.order.slice(0, 3).forEach((id, i) => {
    if (!layers.has(id)) return;
    const line = document.createElement('span');
    line.style.cssText = 'position:absolute;height:2px;background:#1532db;box-shadow:0 0 0 1px white;transform-origin:left center';
    const badge = document.createElement('b');
    badge.textContent = i + 1;
    marks.push({id, line, badge});
  });
  if (!marks.length) return;
  overlay.append(...marks.map(m => m.line), ...marks.map(m => m.badge));

  let width, height;
  function layout() {
    const w = overlay.clientWidth, h = overlay.clientHeight;
    if (!w || !h || (width===w && height===h)) return;
    width = w;
    height = h;
    const boxes = new Map(), cells = new Map();
    const pitch = Math.max(48, Math.ceil(Math.max(w,h)/32));
    const cell = n => Math.floor(n/pitch);
    const columns = cell(w)+1;
    const scaleY = h/SIZES[scene.size];
    for (const [id, l] of layers) {
      const [a,b,c,d] = anchors.get(id) || [l.x,l.y,l.x+l.w,l.y+l.h];
      const box = [a*w/1080, b*scaleY, c*w/1080, d*scaleY];
      boxes.set(id, box);
      if (l.kind !== 'text' && l.kind !== 'button') continue;
      // Index the badge clearance as well as the ink, including across cell boundaries.
      const right = cell(Math.min(w,box[2]+16)), bottom = cell(Math.min(h,box[3]+16));
      for (let y=cell(Math.max(0,box[1]-16)); y<=bottom; y++) {
        for (let x=cell(Math.max(0,box[0]-16)); x<=right; x++) {
          const key = y*columns+x;
          if (!cells.has(key)) cells.set(key,[]);
          cells.get(key).push(box);
        }
      }
    }
    const placed = [];
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi));
    for (const {id, line, badge} of marks) {
      const target = boxes.get(id), [l,t,r,b] = target;
      const text = ['text','button'].includes(layers.get(id).kind);
      let best;
      function tryPoint(x, y, bias) {
        x = clamp(x, 16, w-16);
        y = clamp(y, 16, h-16);
        const dx = clamp(x,l,r)-x, dy = clamp(y,t,b)-y;
        const distance = Math.hypot(dx,dy);
        let cost = bias + Math.abs(distance-24);
        // Prefer a quiet edge inset, but keep narrow gutters available around type.
        cost += 3 * Math.max(0, 22 - Math.min(x,y,w-x,h-y));
        if (!text && distance < 16) cost += 60;
        for (const [a,b,c,d] of cells.get(cell(y)*columns+cell(x)) || []) {
          const depth = Math.min(x-a+16,c-x+16,y-b+16,d-y+16);
          if (depth > 0) cost += 10000 + depth;
          if (best && cost>=best.cost) return;
        }
        for (const p of placed) {
          if (Math.hypot(x-p.x,y-p.y) < 32) cost += 1000000;
        }
        if (!best || cost < best.cost) best = {x,y,dx,dy,distance,cost};
      }
      for (const f of [.5,.25,.75,0,1]) {
        const x = l+(r-l)*f, y = t+(b-t)*f, bias = Math.abs(.5-f)*12;
        tryPoint(x,t-24,bias+(text ? 0 : 12));
        tryPoint(l-24,y,bias+(text ? 5 : 0));
        tryPoint(r+24,y,bias+(text ? 5 : 0));
        tryPoint(x,b+24,bias+14);
      }
      // Dense layouts may have room only in a neighbouring gutter.
      if (best.cost >= 10000) {
        const {x,y} = best;
        for (let radius=12; radius<=72 && best.cost>=10000; radius+=12) {
          for (let d=-radius; d<radius; d+=12) {
            tryPoint(x+d,y-radius,16);
            tryPoint(x+radius,y+d,16);
            tryPoint(x-d,y+radius,16);
            tryPoint(x-radius,y-d,16);
          }
        }
      }
      placed.push(best);
      const {x,y,dx,dy,distance} = best;
      badge.style.left = line.style.left = `${x}px`;
      badge.style.top = `${y}px`;
      line.style.top = `${y-1}px`;
      line.style.width = `${Math.min(36,Math.max(0,distance-8))}px`;
      line.style.transform = `rotate(${Math.atan2(dy,dx)}rad)`;
    }
  }

  // The proof changes size independently of the scene when the sheet opens.
  tasteBadges.observer?.disconnect();
  const observer = new ResizeObserver(() => {
    if (marks[0].badge.parentNode !== overlay) observer.disconnect();
    else layout();
  });
  tasteBadges.observer = observer;
  observer.observe(overlay);
  layout();
}
