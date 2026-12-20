// Draw through this frame inclusive. Only subsequent canvas draws can be skipped.
function vidHoldFrame(scene, {film, tracks}) {
  const {frames, promo} = film;
  const last = frames - 1;
  let hold = 0;
  for (const track of film.tracks) {
    if (track.kind !== 'caption') continue;
    for (const {at, len} of track.clips) {
      // The exclusive end needs a clean draw unless it falls outside the film.
      if (at < frames) hold = Math.max(hold, at);
      if (at + len < frames) hold = Math.max(hold, at + len);
    }
  }

  // Sequence cards bypass poster motion. The slideshow zooms through the last
  // frame; even a completed wipe can still change the backing board halfway.
  if (promo?.id === 'wipe') return Math.min(last, Math.max(hold, 62 + 42, Math.ceil(frames / 2)));
  if (promo?.id === 'menu') {
    const n = promo.boards.length;
    return Math.min(last, Math.max(hold, Math.ceil(frames * (n - 1) / n)));
  }

  if (promo) {
    if (!['price','headline','end','count','logo','quote','hours','pop','slide'].includes(promo.id)) return last;
    // The stars stop at 132, after the title, price, shrink and countdown.
    // motion_matrix squashes the artwork for 28 frames from its first scale key.
    const {art} = roles(scene);
    const start = art ? tracks[art.id]?.scale?.[0]?.frame ?? 0 : 0;
    hold = Math.max(hold, 132, start + 28);
    if (promo.id === 'end') hold = Math.max(hold, frames - 90 + 18);
  }
  // readMovie guarantees sorted keys; a single key applies even before its time.
  for (const layer of scene.layers) {
    if (layer.hidden) continue;
    for (const keys of Object.values(tracks[layer.id] ?? {})) {
      if (keys.length > 1) hold = Math.max(hold, keys[keys.length - 1].frame);
    }
  }
  return Math.min(last, hold);
}
