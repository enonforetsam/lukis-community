function hitBuffer(length) {
  // Allocation may grow wasm memory and detach any earlier view.
  const ptr = wasm.hit_buffer(length);
  return new Float64Array(wasm.memory.buffer, ptr, length);
}

function hitStack(layers, x, y, includeLocked = false) {
  if (!layers.length) return [];
  const data = hitBuffer(layers.length * 6);
  let n = 0;
  for (let i = layers.length - 1; i >= 0; i--) {
    const l = layers[i];
    if (l.hidden || (!includeLocked && l.locked)) continue;
    data[n++] = l.x;
    data[n++] = l.y;
    data[n++] = l.w;
    data[n++] = l.h;
    data[n++] = l.rotation || 0;
    data[n++] = i;
  }
  const count = wasm.hit_stack(n / 6, x, y);
  const stack = new Array(count);
  for (let i = 0; i < count; i++) stack[i] = layers[data[i]];
  return stack;
}

function nearestSnap(points, refs, tolerance) {
  if (!points.length || !refs.length) return null;
  const data = hitBuffer(points.length + refs.length);
  data.set(points);
  data.set(refs, points.length);
  return wasm.hit_nearest(points.length, refs.length, tolerance)
    ? { target: data[0], delta: data[1] }
    : null;
}
