// Frame proposals only. The planner must remeasure the actual lettering and
// check the whole page after each proposal, not just the requested layer.
function tasteFit(scene, issue) {
  const layers = new Map(scene.layers.map(l => [l.id, l]));
  const target = layers.get(issue.id);
  const movable = l => l && !l.hidden && !l.locked && !l.rotation && !l.group && !l.flow &&
    !l.component && !l.brandLinks && !l.layerGroup && !l.paint;
  if (!movable(target) || !issue.fix) return [];
  const candidates = [];
  function propose(changes) {
    if (Object.keys(changes).every(id => movable(layers.get(id)))) candidates.push(changes);
  }

  if (issue.code === 'small' && target.kind === 'button') {
    // More nominal pixels won't help when the renderer fits a long action to
    // one line. Borrow horizontal space without crowding the price or making
    // the button the most prominent object on the page.
    const price = layers.get('price');
    const px = issue.fix.px;
    const centre = target.y + target.h / 2;
    const right = Math.min(1032, target.x + target.w + 14);
    for (const w of [464, 488, 512, 608, 704, 832, 984]) {
      if (w <= target.w) continue;
      const midpoint = target.x + target.w / 2;
      const x = Math.abs(midpoint - 540) <= 1 ? 540 - w / 2 : Math.max(48, right - w);
      const row = {};
      if (price?.kind === 'text' && centre >= price.y && centre <= price.y + price.h && price.x < x) {
        const left = Math.min(price.x, x - 20 - price.w);
        if (left < 48) continue;
        if (left !== price.x) row.price = { x:left };
      }
      for (const h of new Set(w > 512 ? [target.h, 96] : [96, 84, target.h])) {
        propose({ ...row, [target.id]: { x, y:centre - h / 2, w, h, px } });
      }
    }
  }

  if (issue.code === 'story' && scene.size === 'story') {
    const { brand, origin, title, rule, art, price, cta } = Object.fromEntries(layers);
    // Only reflow the café stack while its original anchors are intact. Keep
    // the separator below both labels and the entire action inside 240–1600.
    if (brand?.y === 102 && origin?.y === 106 && rule?.y === 169 && title?.y === 206 &&
        art?.kind === 'art' && art.w === 1020 && art.y === 736 && price?.y === 1530 &&
        cta?.kind === 'button' && ['brand','origin','title','price','cta'].includes(issue.id)) {
      for (const h of [380, 448]) {
        const width = h === 380 ? 900 : 840;
        propose({
          brand:{ y:240 }, origin:{ y:244 }, rule:{ y:307 }, title:{ y:328, h },
          art:{ x:(1080 - width) / 2, y:h === 380 ? 740 : 788, w:width, h:width * art.h / art.w },
          price:{ y:1400 }, cta:{ y:1500 - cta.h / 2 },
        });
      }
    }
  }
  return candidates;
}
