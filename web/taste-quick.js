async function tasteQuick(ids, check, t, stale) {
  const requested = new Set(ids);
  const generated = new Map();
  for (const product of doc.products) {
    for (const language of langs) for (const format of Object.keys(SIZES)) {
      const id = key(product, language, format);
      if (requested.has(id)) generated.set(id, [product, language, format]);
    }
  }

  const boards = [];
  let count = 0;
  for (const id of requested) {
    let scene = Object.hasOwn(doc.scenes, id) ? doc.scenes[id] : null;
    if (!scene && generated.has(id)) scene = make(...generated.get(id));
    if (!scene) continue;
    const intent = tasteIntent.get(scene, id);
    const report = check(intent ? {...scene, intent} : scene, false);
    boards.push({id, count:report.issues.length});
    count += report.issues.length;
    if (boards.length % 4 === 0) {
      await new Promise(resolve => setTimeout(resolve, 0));
      if (stale()) throw new DOMException('Stale check', 'AbortError');
    }
  }
  const label = t(`Check: ${count} ${count === 1 ? 'suggestion' : 'suggestions'}`, `Semak: ${count} cadangan`);
  return {count, label, boards};
}
