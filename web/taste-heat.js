function tasteHeat(ctx, heat) {
  const mobile = matchMedia('(max-width: 980px)').matches;
  const width = ctx.canvas.width;
  heat.forEach((v, i) => {
    if (mobile && v <= 153) return;
    ctx.fillStyle = mobile
      ? `rgba(255,${v},42,${(v - 153) / 204})`
      : `rgba(255,${v},42,${v / 510})`;
    ctx.fillRect(i % width, Math.floor(i / width), 1, 1);
  });
}
