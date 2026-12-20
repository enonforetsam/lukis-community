const brandTemplateRoles = (() => {
  const templates = Object.create(null);

  function declare(template, background, groups) {
    const slots = [];
    for (const [ids, kind, colour, font] of groups) {
      for (const id of ids.split(' ')) {
        slots.push({ ids: id.split('|'), kind, channels: {
          ...(colour ? { colour } : {}),
          ...(font ? { font } : {}),
        } });
      }
    }
    templates[template] = { background, slots };
  }

  // Tint has no equivalent in the three-colour contract. Button roles address
  // the surface only; the final audit checks its renderer-owned cream lettering.
  declare('restaurant-menu', 'paper', [
    ['category city hours', 'text', 'ink', 'body'],
    ['restaurant-name', 'text', 'accent', 'heading'],
    ['dish-0 dish-1 dish-2', 'text', 'ink', 'heading'],
    ['amount-0 amount-1 amount-2', 'text', 'accent', 'heading'],
    ['description-0 description-1 description-2', 'text', 'ink', 'body'],
    ['line-0 line-1 line-2', 'rect', 'ink'],
    ['ribbon', 'button', 'accent', 'body'],
  ]);
  declare('restaurant-logo', null, [
    ['restaurant-name', 'text', 'ink', 'heading'],
    ['tagline', 'text', 'ink', 'body'],
  ]);
  declare('restaurant-box', 'accent', [
    ['restaurant-name', 'text', 'ink', 'heading'],
    ['tagline', 'text', 'ink', 'body'],
  ]);

  declare('barber-menu', 'ink', [
    ['keyline bottom-line', 'rect', 'paper'],
    ['sign', 'rect', 'ink'],
    ['banner', 'rect', 'accent'],
    ['year town', 'text', null, 'body'],
    ['restaurant-name cut-0 cut-1 cut-2 cut-3', 'text', 'paper', 'heading'],
    ['trade hours', 'text', 'paper', 'body'],
    ['rate-0 rate-1 rate-2 rate-3', 'text', null, 'heading'],
  ]);
  declare('barber-logo', null, [
    ['outer seal', 'ellipse', 'ink'],
    ['rim field', 'ellipse', 'paper'],
    ['inset', 'ellipse', 'accent'],
    ['ribbon-edge', 'rect', 'ink'],
    ['ribbon', 'rect', 'accent'],
    ['restaurant-name', 'text', 'paper', 'heading'],
    ['trade', 'text', 'ink', 'body'],
  ]);
  declare('barber-box', 'accent', [
    ['shadow header', 'rect', 'ink'],
    ['stock', 'rect', 'paper'],
    ['restaurant-name', 'text', 'paper', 'heading'],
    ['offer visit-3 visit-4 visit-5 loyalty', 'text', 'ink', 'body'],
    ['serial', 'text', 'accent', 'body'],
  ]);

  // Independent boards rename campaign bindings once; neither spelling is a
  // catch-all alias for user text or a template without its exact metadata.
  declare('kopi', 'paper', [
    ['brand origin', 'text', 'ink', 'body'],
    ['title|fixed-title price|fixed-price', 'text', 'ink', 'heading'],
    ['cta|fixed-cta', 'button', null, 'body'],
    ['rule', 'rect', 'ink'],
  ]);
  declare('roast', 'paper', [
    ['piece-0 piece-1', 'text', 'ink', 'body'],
    ['piece-2 piece-5 piece-6 piece-7 piece-9', 'rect', 'ink'],
    ['piece-3', 'ellipse', 'accent'],
    ['title|fixed-title', 'text', 'ink', 'heading'],
    ['price|fixed-price', 'text', 'accent', 'heading'],
    ['cta|fixed-cta', 'text', 'ink', 'body'],
  ]);
  declare('counter', 'ink', [
    ['piece-1', 'rect', 'paper'],
    ['piece-2', 'text', 'ink', 'body'],
    ['piece-5', 'rect', 'ink'],
    ['piece-8', 'rect', 'accent'],
    ['title|fixed-title', 'text', 'ink', 'heading'],
    ['price|fixed-price', 'text', 'ink', 'heading'],
    ['cta|fixed-cta', 'text', 'ink', 'body'],
  ]);

  // These backgrounds also cut holes in compound illustrations. Keep them
  // fixed until the illustration and its negative space can change together.
  declare('stereo', null, [
    ['piece-0 piece-1 piece-18 piece-19', 'text', 'paper', 'body'],
    ['piece-3 piece-16', 'text', 'paper', 'heading'],
    ['piece-17', 'rect', 'paper'],
  ]);
  declare('form', null, [
    ['piece-0 piece-1', 'text', 'ink', 'heading'],
    ['piece-2', 'rect', 'ink'],
    ['piece-23 piece-24', 'text', 'ink', 'body'],
  ]);
  declare('nusa', null, [
    ['piece-0 piece-13', 'text', 'paper', 'heading'],
    ['piece-1 piece-16', 'text', 'paper', 'body'],
    ['piece-14 piece-15', 'rect', 'accent'],
  ]);
  declare('tidal', null, [
    ['piece-0 piece-1 piece-17', 'text', 'accent', 'body'],
    ['piece-16', 'text', 'paper', 'heading'],
  ]);
  declare('orbit', null, [
    ['piece-0', 'text', 'ink', 'heading'],
    ['piece-1 piece-29', 'rect', 'ink'],
    ['piece-2 piece-3 piece-30 piece-31', 'text', 'ink', 'body'],
  ]);

  declare('flower-market', 'paper', [
    ['piece-0 piece-15 piece-16', 'text', 'ink', 'body'],
    ['piece-1 piece-2', 'text', 'ink', 'heading'],
    ['piece-14', 'rect', 'ink'],
  ]);
  declare('paper', 'paper', [
    ['piece-0 piece-1 piece-19 piece-20', 'text', 'ink', 'body'],
    ['piece-2 piece-17', 'text', 'ink', 'heading'],
    ['piece-3', 'text', 'accent', 'heading'],
    ['piece-18', 'rect', 'ink'],
  ]);
  declare('stride', 'paper', [
    ['piece-0', 'text', 'ink', 'heading'],
    ['piece-1 piece-4', 'rect', 'ink'],
    ['piece-2 piece-3 piece-13', 'text', 'ink', 'body'],
    ['piece-12', 'text', 'paper', 'heading'],
  ]);
  declare('vows', 'paper', [
    ['piece-8 piece-13 piece-14', 'text', 'ink', 'body'],
    ['piece-9 piece-11', 'text', 'ink', 'heading'],
    ['piece-10', 'text', null, 'heading'],
    ['piece-12', 'rect', 'accent'],
  ]);

  return function brandTemplateRoles(page, options = {}) {
    const result = { background: null, layers: {} };
    if (!page || !Array.isArray(page.layers)) return result;
    // Only the caller that actually used make() can supply this provenance;
    // imported scenes and unknown explicit templates must not acquire it.
    const template = page.template === undefined && options?.generatedCampaign === true
      ? 'kopi' : page.template;
    const declaration = typeof template === 'string' && templates[template];
    if (!declaration) return result;
    if (declaration.background) result.background = { colour: declaration.background };
    const layers = new Map();
    for (const layer of page.layers) {
      if (!layer || typeof layer.id !== 'string') continue;
      const entries = layers.get(layer.id) || [];
      entries.push(layer);
      layers.set(layer.id, entries);
    }
    for (const slot of declaration.slots) {
      const candidates = slot.ids.flatMap((id) => layers.get(id) || []);
      if (candidates.length !== 1) continue;
      const layer = candidates[0];
      if (layer.kind !== slot.kind || layer.assetKind === 'certificationMark') continue;
      result.layers[layer.id] = { ...slot.channels };
    }
    return result;
  };
})();
