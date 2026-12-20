async function encodeGif(draw, sourceCanvas, frames, fps, signal, progress) {
  signal.throwIfAborted();
  const {width, height} = sourceCanvas;
  if (!width || !height || !Number.isSafeInteger(frames) || frames < 1 || !Number.isFinite(fps) || fps <= 0) {
    throw new RangeError('GIF dimensions or timing');
  }
  const scale = Math.min(1, 432 / Math.max(width, height));
  const canvas = document.createElement('canvas');
  const w = canvas.width = Math.max(1, Math.round(width * scale));
  const h = canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext('2d', {alpha:false, willReadFrequently:true});
  ctx.imageSmoothingQuality = 'high';
  const input = wasm.vid_gif_begin(w, h);
  if (!input) throw new Error('GIF encoder unavailable');
  try {
    // GIF delays are centiseconds. Round only the endpoint, not each source frame.
    const duration = Math.max(2, Math.round(frames * 100 / fps));
    let yieldAt = performance.now() + 32;
    for (let t = 0; t < duration;) {
      signal.throwIfAborted();
      await draw(Math.min(frames - 1, Math.floor(t * fps / 100)));
      signal.throwIfAborted();
      ctx.drawImage(sourceCanvas, 0, 0, w, h);
      const pixels = ctx.getImageData(0, 0, w, h).data;
      // Editor renders and GIF compression can both grow wasm memory between samples.
      new Uint8Array(wasm.memory.buffer, input, pixels.length).set(pixels);
      // Browsers often stretch one-centisecond frames to 100 ms.
      const delay = duration - t === 11 ? 11 : Math.min(10, duration - t);
      wasm.vid_gif_frame(delay);
      t += delay;
      progress(t === duration ? frames : Math.min(frames, Math.floor(t * fps / 100)), 'gif');
      if (performance.now() >= yieldAt) {
        await new Promise(resolve => setTimeout(resolve, 0));
        yieldAt = performance.now() + 32;
      }
    }
    signal.throwIfAborted();
    const ptr = wasm.vid_gif_finish();
    return {ext:'gif', bytes:new Uint8Array(wasm.memory.buffer, ptr, wasm.vid_gif_len()).slice()};
  } finally {
    wasm.vid_gif_free();
  }
}
