const countdownDates = ['en-GB', 'ms-MY'].map(locale => new Intl.DateTimeFormat(locale, {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'
}));

function countdownLines(date, asOf, ms, frameSinceStart) {
  const event = Date.parse(date);
  const days = Math.max(0, Math.round((event - Date.parse(asOf)) / 86400000));
  const dateLabel = countdownDates[ms ? 1 : 0].format(event);
  if (!days) return [ms ? 'Hari ini' : 'Today', dateLabel];
  const count = days + Math.max(0, 3 - Math.floor(frameSinceStart / 10));
  return [`${count} ${ms ? 'hari' : count === 1 ? 'day' : 'days'}`, dateLabel];
}

function fitVidCopy(ctx, lines, width, height, maxSize = 96, preserve = false) {
  const words = preserve
    ? lines.flatMap(line => line.split(/\r\n?|\n/)).map(line => line.split(/([ \t]+)/).filter(Boolean))
    : lines.map(line => line.trim().split(/\s+/));
  const clusters = new Map();
  let segmenter;
  function wrap(px) {
    ctx.font = `800 ${px}px DM,sans-serif`;
    const fits = text => ctx.measureText(text).width <= width;
    const step = Math.ceil(px * 1.18);
    const rows = [];
    for (const line of words) {
      let row = '';
      for (const word of line) {
        const next = preserve ? row + word : row ? `${row} ${word}` : word;
        if (fits(next)) {
          row = next;
          continue;
        }
        if (row) rows.push(row);
        if (fits(word)) {
          row = word;
          continue;
        }
        if (!clusters.has(word)) {
          segmenter ??= new Intl.Segmenter(undefined, { granularity: 'grapheme' });
          clusters.set(word, Array.from(segmenter.segment(word), part => part.segment));
        }
        row = '';
        for (const part of clusters.get(word)) {
          if (row && !fits(row + part)) {
            rows.push(row);
            row = '';
          }
          row += part;
        }
      }
      rows.push(row);
    }
    return { rows, px, step };
  }

  const font = ctx.font;
  let low = 1, high = maxSize;
  while (low < high) {
    const px = Math.ceil((low + high) / 2);
    const { rows, step } = wrap(px);
    if (rows.length * step <= height && rows.every(row => ctx.measureText(row).width <= width)) low = px;
    else high = px - 1;
  }
  const layout = wrap(low);
  ctx.font = font;
  return layout;
}
