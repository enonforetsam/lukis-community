function tasteReason(scene, issue, t) {
  const {code, id, detail} = issue;
  if (!['step', 'intent', 'align'].includes(code)) return null;
  const visible = scene.layers.filter(l => !l.hidden && l.opacity !== 0 && l.text?.trim());
  const layer = visible.find(l => l.id === id);
  if (!layer) return null;
  const others = visible.filter(l => l.id !== id);
  let peer = others.find(l => l.id === detail);

  // Older reports give measurements or a rank instead of the other layer's ID.
  if (!peer && code === 'step') {
    const sizes = /^(\d+) \/ (\d+) px$/.exec(detail);
    if (sizes) peer = others.find(l => Math.round(l.px) === Number(sizes[2]));
  }
  if (!peer && code === 'align' && /^[+-]\d+ px$/.test(detail)) {
    const edge = l => l.x + (l.align === 'left' ? 0 : l.align === 'right' ? l.w : l.w / 2);
    const target = edge(layer) + parseInt(detail, 10);
    peer = others.filter(l => !l.rotation && l.align === layer.align &&
      Math.abs(edge(l) - edge(layer)) <= 6 && Math.abs(edge(l) - target) <= 6 &&
      l.px >= layer.px * 0.625 && l.px <= layer.px * 1.6)
      .sort((a, b) => Math.abs(edge(a) - target) - Math.abs(edge(b) - target))[0];
  }
  if (!peer && code === 'intent') peer = others.find(l => l.id === issue.order?.[0]);
  if (!peer) return null;

  const words = l => l.text.trim().replace(/\s+/g, ' ');
  const a = words(layer), b = words(peer);
  if (code === 'step') return t(
    `${a} and ${b} are almost the same size. Enlarge the text you want people to notice first.`,
    `Saiz tulisan ${a} dan ${b} hampir sama. Besarkan tulisan yang ingin anda tonjolkan.`);
  if (code === 'intent') return t(
    `People may notice ${b} before ${a}. Try making the text for ${a} larger or bolder.`,
    `Orang mungkin nampak ${b} sebelum ${a}. Cuba besarkan atau tebalkan tulisan ${a}.`);
  return t(
    `${a} and ${b} almost line up. Move ${a} slightly to line up with ${b}.`,
    `${a} dan ${b} hampir sejajar. Alihkan ${a} sedikit supaya sejajar dengan ${b}.`);
}
