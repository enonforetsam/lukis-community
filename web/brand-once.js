const brandWords = (en, ms) => uiLanguage === 'ms' ? ms : en;
const brandRoleNames = () => ({
  paper: brandWords('Paper', 'Latar'), ink: brandWords('Ink', 'Teks'),
  accent: brandWords('Accent', 'Aksen'), heading: brandWords('Heading', 'Tajuk'),
  body: brandWords('Body', 'Isi'), logo: brandWords('Logo', 'Logo'),
});
const brandFieldLocked = (scene, layer, field) => !!(scene.locked || layer.locked || layer.inheritedLocked ||
  layer.component || layer.hidden || layer.assetKind === 'certificationMark' ||
  layer.lockedChannels?.[field] === true || layer.lockedChannels?.includes?.(field));
const brandKit = (() => {
  const colourRoles = ['paper', 'ink', 'accent'];
  const fontRoles = ['heading', 'body'];
  const fieldName = (channel, background) => channel === 'colour' ? background ? 'bg' : 'fill' : channel;
  const roleKey = (role) => role === 'heading' ? 'display' : role === 'logo' ? 'logoLight' : role;
  const plain = (value) => !!value && typeof value === 'object' && !Array.isArray(value);
  const sameField = (a, b) => typeof a === 'string' && kitHex(a) && kitHex(b)
    ? a.toUpperCase() === b.toUpperCase() : sameValues(a, b);
  const objectAt = (scene, id) => id === '$background' ? scene : scene.layers.find((l) => l.id === id);
  const logoValue = (l) => ({ kind: l.kind, text: l.text, fill: l.fill, x: l.x, y: l.y, w: l.w, h: l.h });
  const valueAt = (l, field) => field === 'logo' ? logoValue(l) : l[field];

  function roles(scene = design(), assignments = doc.brandV2?.assignments, project = doc) {
    const result = brandTemplateRoles(scene, { generatedCampaign: !project.scenes[key(scene, scene.lang, scene.size)] && !scene.template });
    for (const l of [scene, ...scene.layers]) {
      for (const [field, meta] of Object.entries(l.brandFields || {})) {
        const channel = ['bg', 'fill'].includes(field) ? 'colour' : field;
        const role = meta.role === 'display' ? 'heading' : meta.role === 'logoLight' ? 'logo' : meta.role;
        const target = l === scene ? (result.background ??= {}) : (result.layers[l.id] ??= {});
        target[channel] = role;
      }
    }
    const manual = assignments?.[key(scene, scene.lang, scene.size)] || {};
    for (const [id, channels] of Object.entries(manual)) {
      if (!objectAt(scene, id)) continue;
      const target = id === '$background' ? (result.background ??= {}) : (result.layers[id] ??= {});
      for (const [channel, role] of Object.entries(channels)) {
        if (role) target[channel] = role;
        else delete target[channel];
      }
    }
    return result;
  }

  function draft(includeSaved = true) {
    const result = {
      paper: '#FFF6DF', ink: '#271913', accent: '#A63419', heading: 'poster', body: 'sans',
      logo: null, assignments: structuredClone(doc.brandV2?.assignments || {}),
      colours: doc.brandV2?.channels?.colours ?? true,
      typography: doc.brandV2?.channels?.typography ?? false,
      logos: doc.brandV2?.channels?.logos ?? true,
    };
    for (const role of [...colourRoles, ...fontRoles, 'logo']) {
      const item = doc.brandKit?.find((x) => x.id === doc.brandV2?.roles?.[roleKey(role)]);
      if (item) result[role] = fontRoles.includes(role) ? item.value.font : structuredClone(item.value);
    }
    return Object.assign(result, structuredClone(includeSaved ? doc.brandV2?.draft || {} : {}));
  }

  function validateDraft(d) {
    if (!plain(d) || colourRoles.some((r) => !kitHex(d[r])) ||
        fontRoles.some((r) => !typefaces.some(([id]) => id === d[r])) || !plain(d.assignments))
      throw Error(brandWords('Check the brand colours, fonts and assignments.', 'Semak warna, fon dan peranan jenama.'));
    if (d.logo) validateKitItem({ id: 'ubrandlogo', kind: 'logo', name: 'Logo', value: d.logo }, design());
    for (const board of Object.values(d.assignments)) {
      if (!plain(board) || Object.keys(board).length > 101) throw Error(brandWords('Invalid brand assignments.', 'Tetapan peranan jenama tidak sah.'));
      for (const channels of Object.values(board)) {
        if (!plain(channels) || Object.entries(channels).some(([c, r]) =>
          !(c === 'colour' ? ['', ...colourRoles] : c === 'font' ? ['', ...fontRoles] : c === 'logo' ? ['', 'logo'] : []).includes(r)))
          throw Error(brandWords('Invalid brand role.', 'Peranan jenama tidak sah.'));
      }
    }
  }

  function materials(d) {
    validateDraft(d);
    const kit = structuredClone(doc.brandKit || []), refs = {};
    if (!d.logo && doc.brandV2?.roles?.logoLight) refs.logoLight = doc.brandV2.roles.logoLight;
    const names = brandRoleNames();
    for (const role of [...colourRoles, ...fontRoles, ...(d.logo ? ['logo'] : [])]) {
      const kind = colourRoles.includes(role) ? 'colour' : fontRoles.includes(role) ? 'type' : 'logo';
      const previous = kit.find((x) => x.id === doc.brandV2?.roles?.[roleKey(role)]);
      let id = previous?.id || 'ubrand' + role;
      while (!previous && kit.some((x) => x.id === id)) id = uid();
      const enabled = kind === 'colour' ? d.colours : kind === 'type' ? d.typography : d.logos;
      const value = previous && !enabled ? structuredClone(previous.value) : kind === 'type' ? kitType({ font: d[role], px: 48 }) :
        kind === 'colour' ? d[role].toUpperCase() : structuredClone(d.logo);
      let name = previous?.name || names[role];
      for (let n = 2; kit.some((x) => x.id !== id && x.kind === kind && x.name.toLowerCase() === name.toLowerCase()); n++)
        name = names[role] + ' ' + n;
      const entry = { id, kind, name, value };
      if (previous) kit[kit.indexOf(previous)] = entry;
      else kit.push(entry);
      refs[roleKey(role)] = id;
    }
    if (kit.length > 128) throw Error(brandWords('Remove a Brand Kit item before adding these roles (128 maximum).', 'Buang item Kit Jenama sebelum menambah peranan ini (maksimum 128).'));
    return { kit, refs };
  }

  const asyncReviews = new WeakMap();
  const stalePreview = () => Object.assign(Error(brandWords('The project changed. Review the brand again.', 'Projek telah berubah. Semak jenama semula.')), { name: 'StalePreviewError' });
  const checkAbort = (signal) => {
    if (signal?.aborted) throw new DOMException(brandWords('Brand review cancelled.', 'Semakan jenama dibatalkan.'), 'AbortError');
  };
  function* batches(items, count) {
    for (let at = 0; at < items.length; at += count) yield items.slice(at, at + count);
  }
  function snapshotValue(value) {
    // Project data is JSON-shaped. Keep immutable image strings shared while
    // copying every mutable container so stale checks never re-encode photos.
    if (Array.isArray(value)) return value.map(snapshotValue);
    if (plain(value)) return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, snapshotValue(v)]));
    return value;
  }

  function* previewSteps(scope, input, options, batchSize, capture) {
    if (!['this', 'all'].includes(scope)) throw Error(brandWords('Invalid brand scope.', 'Skop jenama tidak sah.'));
    validateProject(doc);
    if (options.reset && (!['bg', 'fill', 'font', 'logo'].includes(options.reset.field) || typeof options.reset.layerId !== 'string'))
      throw Error(brandWords('Invalid brand reset.', 'Tetapan semula jenama tidak sah.'));
    options = structuredClone(options);
    const snapshot = JSON.stringify(doc), project = capture ? snapshotValue(doc) : doc, focus = key(), d = structuredClone(options.reset ? draft(false) : input);
    const boardEntries = capture ? snapshotValue([...boardMap]) : [...boardMap];
    capture?.({ original: doc, project, focus, boardEntries });
    if (options.reset) {
      d.colours = ['fill', 'bg'].includes(options.reset.field);
      d.typography = options.reset.field === 'font';
      d.logos = options.reset.field === 'logo';
    }
    const { kit, refs } = options.reset ? { kit: structuredClone(doc.brandKit || []), refs: structuredClone(doc.brandV2?.roles || {}) } : materials(d);
    const protectedAssignments = [];
    if (!options.reset) {
      const boards = new Map(boardEntries);
      for (const id of new Set([...Object.keys(d.assignments), ...Object.keys(project.brandV2?.assignments || {})])) {
        const saved = project.brandV2?.assignments?.[id];
        if (sameValues(d.assignments[id], saved)) continue;
        const b = boards.get(id);
        if (!b) continue;
        const scene = project.scenes[id] ?? make(b.p, b.lang, b.size);
        const proposed = d.assignments[id] || {};
        for (const layerId of new Set([...Object.keys(proposed), ...Object.keys(saved || {})])) {
          const layer = objectAt(scene, layerId), prior = saved?.[layerId];
          if (!layer) continue;
          const channels = proposed[layerId] || {};
          for (const channel of new Set([...Object.keys(channels), ...Object.keys(prior || {})])) {
            const field = fieldName(channel, layerId === '$background');
            if (!brandFieldLocked(scene, layer, field)) continue;
            if (channels[channel] !== prior?.[channel] && (scope === 'all' || id === focus))
              protectedAssignments.push({ boardId: id, layerId, field, role: channels[channel] || prior?.[channel],
                reason: layer.component ? 'component' : layer.assetKind === 'certificationMark' ? 'controlledAsset' : layer.hidden ? 'hidden' : 'locked' });
            if (prior?.[channel] !== undefined) channels[channel] = prior[channel];
            else delete channels[channel];
          }
          if (Object.keys(channels).length) proposed[layerId] = channels;
          if (!Object.keys(channels).length && !prior) delete proposed[layerId];
        }
        if (Object.keys(proposed).length) d.assignments[id] = proposed;
        if (!Object.keys(proposed).length && !saved) delete d.assignments[id];
      }
    }
    const entries = (scope === 'this' ? boardEntries.filter(([id]) => id === focus) : boardEntries).map(([, b]) => b);
    const scenes = new Map(), assignments = [], assignmentsByBoard = new Map(), overrides = {}, extraLocked = [], extraPreserved = [];
    const logoAssignments = [];
    let completed = 0;
    for (const batch of batches(entries, batchSize)) {
      for (const b of batch) {
        const before = project.scenes[b.id] ?? make(b.p, b.lang, b.size), after = copyScene(before);
        if (before.brandFields) after.brandFields = structuredClone(before.brandFields);
        if (before.brandOverrides) after.brandOverrides = structuredClone(before.brandOverrides);
        scenes.set(b.id, { before, after });
        const mapping = roles(before, d.assignments, project), boardAssignments = [];
        assignmentsByBoard.set(b.id, boardAssignments);
        for (const [id, fields] of Object.entries(d.assignments[b.id] || {})) {
          const l = objectAt(after, id);
          if (!l || l.locked || l.inheritedLocked || l.component || l.hidden ||
              l.assetKind === 'certificationMark' || before.locked || options.reset) continue;
          for (const [channel, role] of Object.entries(fields)) {
            if (role !== '') continue;
            const field = fieldName(channel, id === '$background');
            if (l.lockedChannels?.[field] === true || l.lockedChannels?.includes?.(field)) continue;
            if (l.brandFields) { delete l.brandFields[field]; if (!Object.keys(l.brandFields).length) delete l.brandFields; }
            if (l.brandOverrides) { delete l.brandOverrides[field]; if (!Object.keys(l.brandOverrides).length) delete l.brandOverrides; }
            if (channel === 'colour') kitUnlink(l, 'colour');
          }
        }
        const slots = { ...(mapping.background ? { $background: mapping.background } : {}), ...mapping.layers };
        for (const [layerId, channels] of Object.entries(slots)) {
          const l = objectAt(before, layerId);
          if (!l) continue;
          for (const [channel, role] of Object.entries(channels)) {
            const field = fieldName(channel, layerId === '$background');
            if (options.reset && (b.id !== focus || layerId !== options.reset.layerId || field !== options.reset.field)) continue;
            if ((channel === 'colour' && !d.colours) || (channel === 'font' && !d.typography) || (channel === 'logo' && (!d.logos || !d.logo))) continue;
            const info = { boardId: b.id, layerId, role, field };
            if (before.locked || l.locked || l.component || l.assetKind === 'certificationMark' || l.hidden || l.inheritedLocked ||
                l.lockedChannels?.[field] === true || l.lockedChannels?.includes?.(field)) {
              extraLocked.push({ ...info, reason: l.component ? 'component' : l.assetKind === 'certificationMark' ? 'controlledAsset' : l.hidden ? 'hidden' : 'locked' });
              continue;
            }
            const prior = l.brandFields?.[field];
            const overridden = l.brandOverrides?.[field] || (prior && !sameField(valueAt(l, field), prior.value));
            if (overridden && !options.reset) {
              ((overrides[b.id] ??= {})[layerId] ??= {})[field] = true;
              if (channel === 'logo') extraPreserved.push({ ...info, reason: 'localOverride' });
            }
            if (channel === 'logo') { if (!overridden || options.reset) logoAssignments.push(info); continue; }
            const assignment = { boardId: b.id, layerId, role: roleKey(role), channels: [field], source: 'manual' };
            assignments.push(assignment); boardAssignments.push(assignment);
          }
        }
      }
      yield { phase: 'materialize', completed: completed += batch.length, total: entries.length };
    }
    const locked = new Map([...protectedAssignments, ...extraLocked].map(a => [JSON.stringify([a.boardId, a.layerId, a.field]), a]));
    const impact = { patches: [], unknown: [], locked: [...locked.values()], preserved: extraPreserved };
    const list = [...scenes];
    completed = 0;
    for (const batch of batches(list, batchSize)) {
      const result = call({ op: 'brand', v: 2, action: 'preview', kit, roles: refs,
        scenes: batch.map(([boardId, { before }]) => ({ ...before, boardId })),
        assignments: batch.flatMap(([id]) => assignmentsByBoard.get(id)),
        overrides: Object.fromEntries(batch.filter(([id]) => overrides[id]).map(([id]) => [id, overrides[id]])), resetOverrides: !!options.reset });
      for (const kind of ['patches', 'unknown', 'locked', 'preserved']) impact[kind].push(...result[kind]);
      yield { phase: 'plan', completed: completed += batch.length, total: list.length };
    }
    completed = 0;
    for (const batch of batches(impact.patches, batchSize * 64)) {
      for (const patch of batch) {
        const l = objectAt(scenes.get(patch.boardId).after, patch.layerId);
        Object.assign(l, patch.changes);
        if (patch.links.colour) {
          if (patch.layerId === '$background') l.brandBackground = patch.links.colour;
          else (l.brandLinks ??= {}).colour = patch.links.colour;
        }
      }
      yield { phase: 'patches', completed: completed += batch.length, total: impact.patches.length };
    }
    const blocked = new Set(), bindingKey = (a) => JSON.stringify([a.boardId, a.layerId, a.role]);
    const exclusions = [...impact.locked, ...impact.unknown, ...impact.preserved];
    completed = 0;
    for (const batch of batches(exclusions, batchSize * 64)) {
      for (const a of batch) blocked.add(bindingKey(a));
      yield { phase: 'blocked', completed: completed += batch.length, total: exclusions.length };
    }
    completed = 0;
    for (const batch of batches(assignments, batchSize * 64)) {
      for (const a of batch) {
        if (blocked.has(bindingKey(a))) continue;
        const l = objectAt(scenes.get(a.boardId).after, a.layerId), field = a.channels[0];
        (l.brandFields ??= {})[field] = { role: a.role, token: refs[a.role], value: l[field] };
        if (options.reset && l.brandOverrides) {
          delete l.brandOverrides[field];
          if (!Object.keys(l.brandOverrides).length) delete l.brandOverrides;
        }
        if (field === 'font' && l.brandLinks?.type) kitUnlink(l, 'type');
      }
      yield { phase: 'bindings', completed: completed += batch.length, total: assignments.length };
    }
    completed = 0;
    for (const batch of batches(logoAssignments, batchSize)) {
      for (const a of batch) {
        const l = objectAt(scenes.get(a.boardId).after, a.layerId), old = structuredClone(l);
        if (!['image', 'vector'].includes(l.kind) || l.rotation || l.crop || l.mask || l.cutout) {
          impact.unknown.push({ ...a, reason: 'unsupportedLogoSlot' }); continue;
        }
        const prior = l.brandFields?.logo;
        const moved = prior && ['x', 'y', 'w', 'h'].some((field) => l[field] !== prior.value[field]);
        const slot = !moved && prior?.slot || { x: l.x, y: l.y, w: l.w, h: l.h };
        const box = call({ op: 'brand', v: 2, action: 'logo', slot, width: d.logo.width, height: d.logo.height });
        Object.assign(l, box, { kind: d.logo.kind, text: d.logo.text, fill: d.logo.fill });
        delete l.original; delete l.adjustments;
        (l.brandFields ??= {}).logo = { role: 'logoLight', token: refs.logoLight, value: logoValue(l), slot };
        if (options.reset && l.brandOverrides) {
          delete l.brandOverrides.logo;
          if (!Object.keys(l.brandOverrides).length) delete l.brandOverrides;
        }
        if (!sameValues(old, l)) impact.patches.push({ ...a, changes: { logo: refs.logoLight }, links: {} });
      }
      yield { phase: 'logos', completed: completed += batch.length, total: logoAssignments.length };
    }
    const changed = [];
    completed = 0;
    for (const batch of batches(list, batchSize)) {
      for (const [id, pair] of batch) {
        if (sameValues(pair.before, pair.after)) continue;
        changed.push([id, pair]);
        if (options.reset) continue;
        const effective = roles(pair.before, d.assignments, project);
        const declared = { ...(effective.background ? { $background: effective.background } : {}), ...effective.layers };
        for (const [layerId, channels] of Object.entries(declared))
          (d.assignments[id] ??= {})[layerId] = { ...channels, ...d.assignments[id][layerId] };
      }
      yield { phase: 'changes', completed: completed += batch.length, total: list.length };
    }
    const issues = [];
    completed = 0;
    for (const batch of batches(changed, batchSize)) {
      const result = call({ op: 'brand', v: 2, action: 'audit',
        scenes: batch.map(([boardId, { after }]) => ({ ...after, boardId,
          brandBodyIds: Object.entries(roles(after, d.assignments, project).layers).filter(([, r]) => r.font === 'body').map(([id]) => id) })),
        beforeScenes: batch.map(([boardId, { before }]) => ({ ...before, boardId })) });
      issues.push(...result.issues);
      yield { phase: 'audit', completed: completed += batch.length, total: changed.length };
    }
    const metadataChanged = !options.reset && (!sameValues(project.brandKit, kit) || !sameValues(project.brandV2?.roles, refs) ||
      !sameValues(project.brandV2?.assignments || {}, d.assignments) ||
      !sameValues(project.brandV2?.channels, { colours: d.colours, typography: d.typography, logos: d.logos }));
    return { snapshot, focus, draft: d, scope, options: structuredClone(options), scenes, impact, issues, metadataChanged,
      changed: changed.map(([id]) => id), kit, refs };
  }

  function preview(scope = 'this', input = draft(), options = {}) {
    const steps = previewSteps(scope, input, options, 100);
    let result;
    do { result = steps.next(); } while (!result.done);
    return result.value;
  }

  async function previewAsync(scope = 'this', input = draft(), options = {}, { signal, onProgress } = {}) {
    let captured;
    const check = () => {
      checkAbort(signal);
      if (captured && (doc !== captured.original || key() !== captured.focus ||
          !sameValues(doc, captured.project) || !sameValues([...boardMap], captured.boardEntries))) throw stalePreview();
    };
    const steps = previewSteps(scope, input, options, 8, (value) => { captured = value; });
    try {
      while (true) {
        check();
        const result = steps.next();
        if (result.done) {
          check();
          asyncReviews.set(result.value, signal);
          return result.value;
        }
        onProgress?.(result.value);
        checkAbort(signal);
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    } finally { steps.return(); }
  }

  function commit(review) {
    checkAbort(asyncReviews.get(review));
    if (JSON.stringify(doc) !== review.snapshot || key() !== review.focus)
      throw Error(brandWords('The project changed. Review the brand again.', 'Projek telah berubah. Semak jenama semula.'));
    const checked = preview(review.scope, review.draft, review.options);
    if (checked.issues.length || checked.impact.unknown.some((x) => x.role === 'logo'))
      throw Error(brandWords('Resolve the contrast, text or logo warnings before applying.', 'Selesaikan amaran kontras, teks atau logo sebelum menggunakan jenama.'));
    const brandChanged = checked.metadataChanged;
    if (!checked.changed.length && !brandChanged) return false;
    const before = doc;
    edit(() => {
      if (!checked.options.reset) {
        doc.brandKit = checked.kit;
        doc.brandV2 = { ...(doc.brandV2 || {}), rev: (doc.brandV2?.rev || 0) + 1,
          roles: checked.refs, assignments: structuredClone(checked.draft.assignments),
          channels: { colours: checked.draft.colours, typography: checked.draft.typography, logos: checked.draft.logos } };
        delete doc.brandV2.draft;
      }
      for (const id of checked.changed) {
        const { before, after } = checked.scenes.get(id);
        const pixelsChanged = render(before) !== render(after);
        doc.scenes[id] = after;
        if (pixelsChanged) delete doc.approved[id];
      }
    });
    if (doc !== before) throw Error(brandWords('Brand application was rolled back.', 'Penggunaan jenama telah dibatalkan.'));
    return true;
  }

  function validateProject(project) {
    const v = project.brandV2 ?? {};
    if (project.brandV2 === null) throw Error(brandWords('Invalid brand roles.', 'Peranan jenama tidak sah.'));
    if (!plain(v) || !plain(v.roles || {}) || !plain(v.assignments || {}) ||
        (v.rev !== undefined && (!Number.isInteger(v.rev) || v.rev < 0))) throw Error(brandWords('Invalid brand roles.', 'Peranan jenama tidak sah.'));
    if (v.channels && (!plain(v.channels) || Object.entries(v.channels).some(([field, value]) =>
      !['colours', 'typography', 'logos'].includes(field) || typeof value !== 'boolean'))) throw Error(brandWords('Invalid brand channels.', 'Pilihan warna, fon atau logo jenama tidak sah.'));
    const kinds = { paper: 'colour', ink: 'colour', accent: 'colour', display: 'type', body: 'type', logoLight: 'logo' };
    const used = new Set();
    for (const [role, id] of Object.entries(v.roles || {})) {
      if (!kinds[role] || used.has(id) || !project.brandKit?.some((x) => x.id === id && x.kind === kinds[role]))
        throw Error(brandWords('A brand role is missing its matching Brand Kit item.', 'Peranan jenama tiada item Kit Jenama yang sepadan.'));
      used.add(id);
    }
    const defaults = { paper: '#FFFFFF', ink: '#000000', accent: '#000000', heading: 'sans', body: 'sans' };
    validateDraft({ ...defaults, assignments: v.assignments || {} });
    if (v.draft) validateDraft({ ...defaults, assignments: {}, ...v.draft });
    for (const scene of Object.values(project.scenes)) {
      for (const l of [scene, ...scene.layers]) {
        if (l.brandFields === undefined) continue;
        if (!plain(l.brandFields) || Object.entries(l.brandFields).some(([field, meta]) => {
          const kind = field === 'font' ? 'type' : field === 'logo' ? 'logo' : 'colour';
          const geometry = (box) => plain(box) && ['x', 'y', 'w', 'h'].every((f) => Number.isFinite(box[f])) && box.w > 0 && box.h > 0 && box.w <= 10000 && box.h <= 10000;
          return !['bg', 'fill', 'font', 'logo'].includes(field) || !plain(meta) || !kitId(meta.token) ||
            kinds[meta.role] !== kind || !project.brandKit?.some((x) => x.id === meta.token && x.kind === kind) ||
            (field === 'font' ? !typefaces.some(([id]) => id === meta.value) :
              field === 'logo' ? !geometry(meta.value) || !geometry(meta.slot) || !['image', 'vector'].includes(meta.value.kind) || typeof meta.value.text !== 'string' || !kitHex(meta.value.fill) : !kitHex(meta.value));
        }))
          throw Error(brandWords('Invalid brand field binding.', 'Pautan medan jenama tidak sah.'));
      }
    }
  }

  function pasted(source, target, provenance) {
    if (provenance?.sameProject !== true) {
      if (target.brandFields?.fill) kitUnlink(target, 'colour');
      delete target.brandFields; delete target.brandOverrides;
      return target;
    }
    if (!target.brandFields) return target;
    for (const [field, meta] of Object.entries(target.brandFields)) {
      const item = doc.brandKit?.find((x) => x.id === meta?.token);
      if (!item || item.kind !== (field === 'font' ? 'type' : field === 'logo' ? 'logo' : 'colour') ||
          doc.brandV2?.roles?.[meta.role] !== meta.token) {
        delete target.brandFields[field];
        if (field === 'fill') kitUnlink(target, 'colour');
        continue;
      }
      if (field === 'logo') {
        for (const box of [meta.slot, meta.value]) {
          box.x += target.x - source.x;
          box.y += target.y - source.y;
        }
      }
    }
    if (!Object.keys(target.brandFields).length) delete target.brandFields;
    return target;
  }

  return { roles, draft, preview, previewAsync, commit, validateProject, validateDraft, pasted,
    apply: (scope = 'this') => showBrandOnce(scope), show: (scope = 'this') => showBrandOnce(scope),
    reset: (layerId, field) => showBrandOnce('this', { reset: { layerId, field } }),
    objectAt, valueAt, sameField };
})();
window.brandKit = brandKit;

function showBrandOnce(scope = 'this', options = {}) {
  parkInline();
  const t = brandWords, names = brandRoleNames(), initial = JSON.stringify(doc);
  const reviewTitle = id => {
    const b = boardMap.get(id);
    if (!b) return id;
    const format = { square: t('Square', 'Segi empat sama'), portrait: t('Portrait', 'Potret'), story: t('Story', 'Cerita') }[b.size] || b.size;
    return boardTitle(b) + ' · ' + format;
  };
  const currentId = key(), current = design(), d = brandKit.draft(!options.reset);
  if (options.reset) {
    d.colours = ['fill', 'bg'].includes(options.reset.field);
    d.typography = options.reset.field === 'font';
    d.logos = options.reset.field === 'logo';
  }
  let review = null, busy = false, importing = false, logoRead = 0, paletteRead = 0, checking = null;
  const colour = (role) => {
    const id = 'brand' + cap(role);
    return `<div class="brandColourRow"><label for="${id}Hex">${names[role]}</label><input id="${id}" type="color" value="${d[role]}" aria-label="${names[role]}"><input id="${id}Hex" type="text" maxlength="7" value="${d[role]}" aria-label="${names[role]} · Hex" spellcheck="false"></div>`;
  };
  const font = (role) => `<label class="brandFontRow">${names[role]}<select id="brand${cap(role)}">${typefaces.map(([id, title]) => `<option value="${id}" ${id === d[role] ? 'selected' : ''}>${title}</option>`).join('')}</select></label>`;
  dialog(t('Brand', 'Jenama'), `<section id="brandOnce"><div class="brandScroll">
    <p class="brandIntro">${t('Set your shop’s colours, two fonts and logo. Review exact roles before applying. Your words, photos and locked layers stay yours.', 'Tetapkan warna, dua fon dan logo kedai. Semak peranan sebelum menggunakan jenama. Teks, foto dan lapisan terkunci dikekalkan.')}</p>
    <div class="brandLayout"><details id="brandSettingsPanel" open><summary>${t('Brand settings', 'Tetapan jenama')}</summary><div id="brandSettings">
      <fieldset><legend>${t('Colours by role', 'Warna mengikut peranan')}</legend>${['paper', 'ink', 'accent'].map(colour).join('')}</fieldset>
      <details id="brandImageTools"><summary>${t('Find colours in a logo or photo', 'Cari warna dalam logo atau foto')}</summary>
        <label>${t('Choose an image, kept on this device', 'Pilih imej, disimpan pada peranti ini')}<input id="brandPalette" type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml"></label>
        <div id="brandCandidates" role="group" aria-label="${t('Palette proposals', 'Cadangan palet')}"></div><p id="brandPaletteNote" role="status" aria-live="polite"></p>
      </details>
      <details id="brandFonts"><summary>${t('Two brand fonts', 'Dua fon jenama')}</summary>${font('heading')}${font('body')}
        <label>${t('Suggested pairing', 'Cadangan pasangan')}<select id="brandPair"><option value="">${t('Choose a pairing', 'Pilih pasangan')}</option><option value="poster,sans">Lilita One + DM Sans</option><option value="serif,sans">Playfair Display + DM Sans</option><option value="condensed,mono">Anton + JetBrains Mono</option></select></label>
        <div class="brandTypeSamples"><figure><figcaption>${t('Heading sample', 'Contoh tajuk')}</figcaption><div id="brandHeadingSample"></div></figure><figure><figcaption>${t('Body sample', 'Contoh isi')}</figcaption><div id="brandBodySample"></div></figure></div>
        <p id="brandFontCoverage" role="status"></p><p>${t('Whole text box. Only the font changes; size, spacing, weight and copy stay unchanged.', 'Seluruh kotak teks. Hanya fon berubah; saiz, jarak, ketebalan dan teks dikekalkan.')}</p>
      </details>
      <details id="brandLogoTools"><summary>${t('Brand logo', 'Logo jenama')}</summary>
        <label>${t('Choose your logo', 'Pilih logo anda')}<input id="brandLogo" type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml"></label>
        <img id="brandLogoPreview" alt="${t('Brand logo preview', 'Pratonton logo jenama')}" hidden>
        <button id="brandLogoRemove" type="button" class="border" hidden>${t('Remove logo from draft', 'Buang logo daripada draf')}</button>
        <p>${t('Removing a draft logo does not delete artwork or the saved kit logo.', 'Membuang logo draf tidak memadam karya atau logo kit yang disimpan.')}</p>
        <p>${t('Assign an existing image or vector as the logo slot below. Keep the supplied colours and proportions. Certification marks are not supported.', 'Tetapkan imej atau vektor sedia ada sebagai ruang logo di bawah. Warna dan nisbah asal dikekalkan. Logo pensijilan tidak disokong.')}</p>
      </details>
      <div class="brandChannels"><label><input id="brandColourEnabled" type="checkbox" ${d.colours ? 'checked' : ''}>${t('Colours', 'Warna')}</label><label><input id="brandTypeEnabled" type="checkbox" ${d.typography ? 'checked' : ''}>${t('Fonts', 'Fon')}</label><label><input id="brandLogoEnabled" type="checkbox" ${d.logos ? 'checked' : ''}>${t('Logo', 'Logo')}</label></div>
      <div class="brandSecondary"><button id="brandSave" type="button" class="border">${t('Save draft', 'Simpan draf')}</button><button id="brandLegacy" type="button" class="border">${t('Kit items', 'Item kit')}</button></div>
    </div></details><div id="brandPreview" tabindex="-1">
      <div id="brandScopeSlot"></div>
      <label>${t('Review design', 'Semak reka bentuk')}<select id="brandPage"><option value="${esc(currentId)}">${esc(reviewTitle(currentId))}</option></select></label>
      <div class="brandCompareTools"><p id="brandCompareContext"><span></span><span></span></p><div class="brandCompareNav" role="group" aria-label="${t('Compare artwork', 'Bandingkan karya')}"><button type="button" id="brandShowBefore" class="border" aria-pressed="true">${t('Before', 'Sebelum')}</button><button type="button" id="brandShowAfter" class="border" aria-pressed="false">${t('After', 'Selepas')}</button></div><button type="button" id="brandEnlarge" class="border" aria-expanded="false" aria-controls="brandPreview">${t('Enlarge', 'Besarkan')}</button><button type="button" id="brandScopeLink" class="border"></button></div>
      <div class="brandCompare" tabindex="0" aria-label="${t('Before and after. Scroll to compare.', 'Sebelum dan selepas. Tatal untuk membandingkan.')}" ><figure><figcaption>${t('Before', 'Sebelum')}</figcaption><div class="brandArtwork"><img id="brandBefore" alt="${t('Before applying brand', 'Sebelum menggunakan jenama')}"><svg id="brandBeforeMarks" aria-hidden="true"></svg></div></figure><figure><figcaption>${t('After', 'Selepas')}</figcaption><div class="brandArtwork"><img id="brandAfter" alt="${t('After applying brand', 'Selepas menggunakan jenama')}"><svg id="brandAfterMarks" aria-hidden="true"></svg></div></figure></div>
      <p id="brandOutlineNote" hidden>${t('Blue outlines show changed layers. They are not exported.', 'Garis biru menandakan lapisan yang berubah. Garis ini tidak dieksport.')}</p>
      <p id="brandChanges"></p>
      <p id="brandStatus" role="status">${t('Choose roles, then review. Nothing changes until you apply.', 'Pilih peranan, kemudian semak. Tiada perubahan sehingga anda menggunakan jenama.')}</p>
      <div id="brandRecovery" hidden><strong>${t('Cannot apply: some text is hard to read.', 'Tidak dapat digunakan: sesetengah teks sukar dibaca.')}</strong><p>${t('Choose a darker ink or a lighter paper colour, then review again. Check button colours too.', 'Pilih warna teks yang lebih gelap atau warna latar yang lebih cerah, kemudian semak semula. Semak warna butang juga.')}</p><button type="button" id="brandEditColours" class="border">${t('Edit colours', 'Ubah warna')}</button></div>
      <ul id="brandIssues" hidden></ul>
      <details id="brandAffected"><summary>${t('Affected layers and skipped items', 'Lapisan terlibat dan item dilangkau')}</summary><div></div></details>
    </div></div>
    <details id="brandMappings"><summary>${t('Assign roles on this design', 'Tetapkan peranan pada reka bentuk ini')}</summary><p>${t('Roles are explicit, never picked from matching colours. Unassigned artwork stays unchanged. Source fill and opacity are shown separately.', 'Peranan ditetapkan, bukan diteka daripada warna yang sama. Karya tanpa peranan dikekalkan. Warna isian asal dan kelegapan ditunjukkan berasingan.')}</p><div id="brandMappingList"></div></details>
    </div><div class="brandFooter"><label>${t('Apply to', 'Gunakan pada')}<select id="brandScope"><option value="this" ${scope === 'this' ? 'selected' : ''}>${t('This design', 'Reka bentuk ini')}</option><option value="all" ${scope === 'all' ? 'selected' : ''}>${t('All designs', 'Semua reka bentuk')} (${boardMap.size})</option></select></label><button id="brandCancel" type="button" class="border">${t('Cancel', 'Batal')}</button><button id="brandReview" type="button" class="border">${t('Review', 'Semak')}</button><button id="brandCommit" type="button" class="primary" disabled>${options.reset ? t('Reset this field', 'Tetapkan semula medan ini') : t('Apply brand', 'Gunakan jenama')}</button></div>
  </section>`);
  const root = $('brandOnce'), status = $('brandStatus'), issueList = $('brandIssues');
  function comparisonContext() {
    const id = $('brandPage').value, board = boardMap.get(id), caption = $('brandCompareContext');
    caption.title = reviewTitle(id);
    caption.children[0].textContent = board ? board.p['name_' + board.lang] || board.p.name_en : id;
    caption.children[1].textContent = board ? board.lang.toUpperCase() + ' · ' + ({ square: t('Square', 'Segi empat sama'), portrait: t('Portrait', 'Potret'), story: t('Story', 'Cerita') }[board.size] || board.size) : '';
  }
  comparisonContext();
  const previewUrls = new Set(), previewScenes = new Map();
  function releaseUnusedImages() {
    const used = new Set([...root.querySelectorAll('img[src]')].map(img => img.src));
    for (const url of previewUrls) if (!used.has(url)) {
      URL.revokeObjectURL(url); previewUrls.delete(url);
    }
  }
  function showImage(id, scene) {
    if (previewScenes.get(id) === scene) return;
    const url = URL.createObjectURL(new Blob([call({ op: 'brand', v: 2, action: 'renderPreview', scene })], { type: 'image/svg+xml' }));
    $(id).src = url;
    previewScenes.set(id, scene); previewUrls.add(url);
    releaseUnusedImages();
  }
  function disposeImages() {
    if (root.isConnected && $('modal').open) return;
    checking?.abort();
    for (const img of root.querySelectorAll('img')) img.removeAttribute('src');
    for (const url of previewUrls) URL.revokeObjectURL(url);
    previewUrls.clear(); previewScenes.clear();
    imagesObserver.disconnect();
    comparisonObserver.disconnect();
    shortScreen.removeEventListener('change', arrangeScope);
    $('modal').removeEventListener('close', disposeImages);
  }
  const imagesObserver = new MutationObserver(() => { if (!root.isConnected) disposeImages(); });
  imagesObserver.observe($('dialogBody'), { childList: true });
  $('modal').addEventListener('close', disposeImages);
  if (options.reset) {
    $('brandScope').value = 'this';
    $('brandScope').disabled = true;
    $('brandScope').previousSibling.textContent = t('Reset applies to', 'Tetapkan semula pada');
    $('brandScope').options[0].textContent = t('This field only', 'Medan ini sahaja');
  }
  const alive = () => root.isConnected && $('modal').open;
  function scopeText() {
    $('brandScopeLink').textContent = options.reset ? t('This field only', 'Medan ini sahaja') : $('brandScope').selectedOptions[0].textContent;
  }
  scopeText();
  const shortScreen = matchMedia('(max-height:500px)'), scopeLabel = $('brandScope').parentElement;
  function arrangeScope() {
    if (shortScreen.matches) $('brandScopeSlot').append(scopeLabel);
    else root.querySelector('.brandFooter').prepend(scopeLabel);
    fitComparison(document.activeElement === $('brandPreview'));
  }
  shortScreen.addEventListener('change', arrangeScope);
  arrangeScope();
  $('brandScopeLink').onclick = () => {
    scopeLabel.tabIndex = -1;
    (options.reset ? scopeLabel : $('brandScope')).focus({ preventScroll: true });
    const scroll = root.querySelector('.brandScroll');
    scroll.scrollTop += scopeLabel.getBoundingClientRect().top - scroll.getBoundingClientRect().top - 8;
  };
  let comparisonPosition = null;
  function enlargeComparison(expanded) {
    const scroll = root.querySelector('.brandScroll');
    if (expanded) comparisonPosition = scroll.scrollTop;
    root.classList.toggle('brandEnlarged', expanded);
    $('brandEnlarge').textContent = expanded ? t('Back', 'Kembali') : t('Enlarge', 'Besarkan');
    $('brandEnlarge').setAttribute('aria-expanded', String(expanded));
    fitComparison();
    scroll.scrollTop = expanded ? 0 : comparisonPosition ?? 0;
    $('brandEnlarge').focus({ preventScroll: true });
  }
  $('brandEnlarge').onclick = () => enlargeComparison(!root.classList.contains('brandEnlarged'));
  root.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && root.classList.contains('brandEnlarged')) {
      event.preventDefault(); event.stopPropagation(); enlargeComparison(false);
    }
  });
  function fitComparison(land = false) {
    if (!alive()) return;
    const scroll = root.querySelector('.brandScroll'), compare = root.querySelector('.brandCompare');
    if (root.classList.contains('brandEnlarged')) {
      for (const id of ['brandBefore', 'brandAfter']) $(id).style.removeProperty('height');
      padOutlines();
      return;
    }
    if (!root.classList.contains('brandReviewed')) return;
    const short = window.innerHeight < 500;
    const target = short || window.innerWidth <= 620 ? root.querySelector('.brandCompareTools') : $('brandPreview');
    const figure = compare.querySelector('figure'), img = $('brandBefore');
    const overhead = figure.getBoundingClientRect().height - img.getBoundingClientRect().height;
    const prefix = compare.getBoundingClientRect().top - target.getBoundingClientRect().top;
    const available = scroll.clientHeight - prefix - overhead - 16;
    const height = Math.max(180, Math.min(window.innerWidth > 620 ? 600 : 320, available));
    for (const id of ['brandBefore', 'brandAfter']) $(id).style.height = height + 'px';
    padOutlines();
    if (land) scroll.scrollTop += target.getBoundingClientRect().top - scroll.getBoundingClientRect().top - (short ? 0 : 8);
  }
  const comparisonObserver = new ResizeObserver(() => fitComparison(document.activeElement === $('brandPreview')));
  comparisonObserver.observe(root.querySelector('.brandScroll'));
  comparisonObserver.observe(root.querySelector('.brandFooter'));
  comparisonObserver.observe(root.querySelector('.brandCompare'));
  showImage('brandBefore', current);
  $('brandAfter').src = $('brandBefore').src;

  function invalidateReview() {
    checking?.abort();
    review = null;
    root.classList.remove('brandReviewed');
    for (const id of ['brandBeforeMarks', 'brandAfterMarks']) $(id).replaceChildren();
    $('brandOutlineNote').hidden = true;
    scopeText();
    $('brandCommit').disabled = true;
    status.textContent = t('Review your changes before applying.', 'Semak perubahan sebelum menggunakan jenama.');
    issueList.hidden = true;
    $('brandRecovery').hidden = true;
    previewScenes.delete('brandAfter');
    $('brandAfter').src = $('brandBefore').src;
    releaseUnusedImages();
  }
  function warn(error) {
    status.textContent = error.message || String(error);
    $('brandCommit').disabled = true;
  }
  function readSettings() {
    for (const role of ['paper', 'ink', 'accent']) d[role] = $('brand' + cap(role) + 'Hex').value.trim().toUpperCase();
    d.heading = $('brandHeading').value; d.body = $('brandBody').value;
    d.colours = $('brandColourEnabled').checked; d.typography = $('brandTypeEnabled').checked;
    d.logos = $('brandLogoEnabled').checked;
  }
  function syncSettings() {
    for (const role of ['paper', 'ink', 'accent']) $('brand' + cap(role)).value = $('brand' + cap(role) + 'Hex').value = d[role];
    $('brandHeading').value = d.heading; $('brandBody').value = d.body;
  }
  function coverage() {
    const sample = current.layers.filter((l) => ['text', 'button'].includes(l.kind)).map((l) => l.text).join('\n');
    const faces = call({ op: 'brand', v: 2, action: 'fonts', text: sample }).fonts.filter((f) => [d.heading, d.body].includes(f.font));
    $('brandFontCoverage').textContent = faces.map((f) => f.name + ': ' + (f.supported && f.malaySupported
      ? t('Malay diacritics and this design covered', 'Diakritik Melayu dan teks reka bentuk disokong')
      : t('Missing characters: ', 'Aksara tiada: ') + [...new Set([...f.missing, ...f.malayMissing])].join(' '))).join(' · ');
    const mapping = brandKit.roles(current, d.assignments);
    for (const role of ['heading', 'body']) {
      const candidates = current.layers.filter((l) => mapping.layers[l.id]?.font === role && l.text?.trim());
      const source = role === 'body' ? candidates.reduce((best, l) => !best || l.text.length > best.text.length ? l : best, null) : candidates[0];
      const words = source?.text.slice(0, 512) || (role === 'heading' ? t('Your shop', 'Kedai anda') : t('Fresh every day', 'Segar setiap hari'));
      const slot = $('brand' + cap(role) + 'Sample');
      try {
        const sample = { id: 'brand-type-sample', kind: 'text', text: words, x: 0, y: 0, w: 1080, h: 220,
          fill: '#000000', font: d[role], px: role === 'heading' ? 130 : 96, align: 'left', hidden: false };
        const parsed = new DOMParser().parseFromString(render({ ...current, dither: undefined, layers: [sample] }), 'image/svg+xml');
        const group = parsed.querySelector('[data-layer="brand-type-sample"]');
        if (!group) throw Error('Missing type sample.');
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('viewBox', '0 0 1080 220');
        svg.setAttribute('role', 'img');
        svg.setAttribute('aria-label', words);
        for (const paint of [group, ...group.querySelectorAll('[fill]')]) paint.setAttribute('fill', 'currentColor');
        svg.append(document.importNode(group, true));
        slot.replaceChildren(svg);
      } catch {
        slot.textContent = t('This font cannot draw the sample. Check the missing characters.', 'Fon ini tidak dapat memaparkan contoh. Semak aksara yang tiada.');
      }
    }
  }
  function logoPreview() {
    const img = $('brandLogoPreview');
    img.hidden = !d.logo;
    $('brandLogoRemove').hidden = !d.logo;
    if (d.logo) {
      const box = call({ op: 'brand', v: 2, action: 'logo', slot: { x: 40, y: 40, w: 1000, h: 1000 }, width: d.logo.width, height: d.logo.height });
      showImage('brandLogoPreview', { ...current, dither: undefined, bg: '#FFFFFF', size: 'square', layers: [{ ...kitLogoLayer({ value: d.logo, name: 'Logo' }), ...box }] });
    }
    else {
      img.removeAttribute('src'); previewScenes.delete('brandLogoPreview'); releaseUnusedImages();
    }
  }
  function mappingList() {
    const assigned = brandKit.roles(current, d.assignments);
    const list = [{ id: '$background', kind: 'background', fill: current.bg, opacity: 100 }, ...current.layers];
    const select = (l, field, choices) => {
      const val = (l.id === '$background' ? assigned.background : assigned.layers[l.id])?.[field] || '';
      const background = l.id === '$background', original = background ? current : l;
      const locked = brandFieldLocked(current, original, field === 'colour' ? background ? 'bg' : 'fill' : field);
      return `<label>${field === 'colour' ? t('Colour role', 'Peranan warna') : field === 'font' ? t('Font role', 'Peranan fon') : 'Logo'}<select ${locked ? 'disabled ' : ''}data-role-layer="${esc(l.id)}" data-role-field="${field}"><option value="">${t('Unassigned', 'Tiada peranan')}</option>${choices.map((r) => `<option value="${r}" ${val === r ? 'selected' : ''}>${names[r]}</option>`).join('')}</select></label>`;
    };
    $('brandMappingList').innerHTML = list.map((l) => {
      const background = l.id === '$background';
      const locked = current.locked || l.locked || l.inheritedLocked || l.component || l.assetKind === 'certificationMark' || l.hidden;
      const channels =
        (['background', 'text', 'rect', 'ellipse', 'button'].includes(l.kind) ? select(l, 'colour', ['paper', 'ink', 'accent']) : '') +
        (['text', 'button'].includes(l.kind) ? select(l, 'font', ['heading', 'body']) : '') +
        (['image', 'vector'].includes(l.kind) ? select(l, 'logo', ['logo']) : '');
      const original = background ? current : l;
      const fields = Object.entries(original.brandFields || {}).map(([field, meta]) => {
        const override = original.brandOverrides?.[field] || !brandKit.sameField(brandKit.valueAt(original, field), meta.value);
        const token = doc.brandKit?.find((entry) => entry.id === meta.token)?.name || meta.token;
        const fieldLabel = { fill: t('Colour', 'Warna'), bg: t('Background', 'Latar'), font: t('Font', 'Fon'), logo: 'Logo' }[field];
        return `<span class="brandBinding">${fieldLabel} · ${esc(token)} · ${override ? t('Local override', 'Perubahan setempat') : t('Brand value', 'Nilai jenama')}${override && !brandFieldLocked(current, original, field) ? `<button type="button" data-reset-layer="${esc(l.id)}" data-reset-field="${field}" class="border">${t('Reset to brand', 'Tetapkan semula kepada jenama')}</button>` : ''}</span>`;
      }).join('');
      return `<div class="brandMapping"><div><b>${esc(background ? t('Page background', 'Latar halaman') : label(l))}</b><small> ${kitHex(l.fill) ? esc(l.fill.toUpperCase()) : ''} · ${l.opacity ?? 100}% ${t('opacity', 'kelegapan')}${locked ? ' · ' + t('Skipped', 'Dilangkau') : ''}</small>${fields}</div>${channels || `<span>${t('Unchanged', 'Dikekalkan')}</span>`}</div>`;
    }).join('');
  }
  function issueText(issue) {
    const descriptions = {
      lowContrast: t('Text contrast is too low', 'Kontras teks terlalu rendah'),
      derivedButtonContrast: t('Button text colour is automatic. Choose a different button colour to keep the text readable.', 'Warna teks butang ditetapkan secara automatik. Pilih warna butang lain supaya teks mudah dibaca.'),
      unsupportedBackground: t('This backdrop needs manual contrast review', 'Latar ini memerlukan semakan kontras manual'),
      foregroundOverlap: t('An overlapping layer needs review', 'Lapisan bertindih perlu disemak'),
      textOverflow: t('Text does not fit its frame', 'Teks tidak muat dalam bingkai'),
      textShrunk: t('This font would shrink the lettering', 'Fon ini akan mengecilkan tulisan'),
      missingGlyphs: t('This font is missing characters', 'Fon ini tiada aksara yang diperlukan'),
      unsupportedFontStyle: t('This font cannot preserve the chosen style', 'Fon ini tidak dapat mengekalkan gaya yang dipilih'),
    };
    const scene = review?.scenes.get(issue.boardId)?.after;
    const l = scene?.layers.find((x) => x.id === issue.layerId);
    return (boardMap.get(issue.boardId) ? reviewTitle(issue.boardId) + ' · ' : '') +
      (l ? label(l) + ' · ' : '') + (descriptions[issue.reason] || t('Check this design', 'Semak reka bentuk ini')) +
      (Number.isFinite(issue.ratio) ? ` (${issue.ratio.toFixed(2)}:1 / ${issue.required}:1)` : '');
  }
  function padOutlines() {
    for (const id of ['brandBeforeMarks', 'brandAfterMarks']) {
      const overlay = $(id), view = overlay.viewBox.baseVal, box = overlay.getBoundingClientRect();
      const scale = Math.min(box.width / view.width, box.height / view.height);
      if (!Number.isFinite(scale) || scale <= 0) continue;
      for (const rect of overlay.children) {
        const padding = rect.dataset.brandLayer === '$background' ? 0 : 4 / scale;
        rect.setAttribute('x', -padding); rect.setAttribute('y', -padding);
        rect.setAttribute('width', Number(rect.dataset.width) + 2 * padding);
        rect.setAttribute('height', Number(rect.dataset.height) + 2 * padding);
      }
    }
  }
  $('brandEditColours').onclick = () => {
    $('brandSettingsPanel').open = true;
    const scroll = root.querySelector('.brandScroll');
    $('brandInkHex').focus({ preventScroll: true });
    scroll.scrollTop += $('brandInkHex').closest('.brandColourRow').getBoundingClientRect().top - scroll.getBoundingClientRect().top - 8;
  };
  function displayPage() {
    const pair = review?.scenes.get($('brandPage').value);
    if (!pair) return;
    comparisonContext();
    showImage('brandBefore', pair.before);
    showImage('brandAfter', pair.after);
    const changed = new Set(review.impact.patches.filter(p => p.boardId === $('brandPage').value).map(p => p.layerId));
    for (const [id, scene] of [['brandBeforeMarks', pair.before], ['brandAfterMarks', pair.after]]) {
      const overlay = $(id), h = SIZES[scene.size];
      overlay.setAttribute('viewBox', `0 0 1080 ${h}`);
      overlay.replaceChildren();
      for (const layerId of changed) {
        const layer = layerId === '$background' ? { x: 0, y: 0, w: 1080, h } : scene.layers.find(l => l.id === layerId);
        if (!layer || layer.hidden) continue;
        const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        for (const [name, value] of Object.entries({ x: 0, y: 0, width: layer.w, height: layer.h,
          transform: `translate(${layer.x} ${layer.y}) rotate(${layer.rotation || 0} ${layer.w / 2} ${layer.h / 2})`,
          'data-brand-layer': layerId, 'data-width': layer.w, 'data-height': layer.h, 'vector-effect': 'non-scaling-stroke' })) rect.setAttribute(name, value);
        overlay.append(rect);
      }
    }
    $('brandOutlineNote').hidden = !changed.size;
    padOutlines();
  }
  async function check() {
    if (busy || importing) return;
    readSettings(); busy = true; root.setAttribute('aria-busy', 'true');
    const controller = checking = new AbortController();
    $('brandSave').disabled = true;
    $('brandReview').disabled = true; $('brandCommit').disabled = true;
    busyText(status, t('Checking every affected design', 'Menyemak semua reka bentuk terlibat'));
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    try {
      if (!alive()) return;
      if (JSON.stringify(doc) !== initial || key() !== currentId)
        throw Error(t('The project changed. Reopen Brand to review the latest design.', 'Projek telah berubah. Buka Jenama semula untuk menyemak reka bentuk terkini.'));
      const checked = await brandKit.previewAsync($('brandScope').value, d, options, { signal: controller.signal });
      if (!alive() || controller.signal.aborted) return;
      review = checked;
      const ids = review.changed.length ? review.changed : [...review.scenes.keys()];
      $('brandPage').innerHTML = ids.map((id) => `<option value="${esc(id)}">${esc(reviewTitle(id))}</option>`).join('');
      displayPage();
      const count = (items) => new Set(items.map((x) => x.boardId + '/' + x.layerId)).size;
      const layerCount = count(review.impact.patches);
      status.textContent = `${review.changed.length} ${t(review.changed.length === 1 ? 'design' : 'designs', 'reka bentuk')} · ${layerCount} ${t(layerCount === 1 ? 'layer' : 'layers', 'lapisan')}`;
      if (count(review.impact.locked)) status.textContent += ` · ${count(review.impact.locked)} ${t('locked or protected, unchanged', 'terkunci atau dilindungi, dikekalkan')}`;
      if (count(review.impact.preserved)) status.textContent += ` · ${count(review.impact.preserved)} ${t('overrides kept', 'perubahan setempat dikekalkan')}`;
      const changedFields = new Set(review.impact.patches.flatMap((p) => Object.keys(p.changes)));
      $('brandChanges').textContent = [...changedFields].map((field) => field === 'bg' ? t('Paper colour', 'Warna latar') : field === 'fill' ? t('Assigned fills', 'Isian berperanan') : field === 'font' ? t('Assigned fonts', 'Fon berperanan') : t('Logo', 'Logo')).join(' · ') || t('Role links only; artwork stays the same.', 'Pautan peranan sahaja; karya dikekalkan.');
      issueList.innerHTML = review.issues.map((issue) => `<li>${esc(issueText(issue))}</li>`).join('');
      issueList.hidden = !review.issues.length;
      $('brandRecovery').hidden = !review.issues.some(issue => ['lowContrast', 'derivedButtonContrast'].includes(issue.reason));
      const reasons = { locked: t('Locked', 'Terkunci'), hidden: t('Hidden', 'Tersembunyi'), component: t('Linked component, apply at its source separately', 'Komponen terpaut, gunakan pada sumber secara berasingan'), localOverride: t('Local override kept', 'Perubahan setempat dikekalkan'), unsupportedLayer: t('Unassigned, unsupported colour channel', 'Tiada peranan, saluran warna tidak disokong'), unsupportedLogoSlot: t('Logo slot needs review', 'Ruang logo perlu disemak'), controlledAsset: t('Certification artwork is not supported', 'Logo pensijilan tidak disokong') };
      $('brandAffected').querySelector('div').innerHTML = [...review.impact.patches.map((x) => ({ ...x, reason: 'change' })), ...review.impact.locked, ...review.impact.preserved, ...review.impact.unknown].map((x) => {
        const l = brandKit.objectAt(review.scenes.get(x.boardId).before, x.layerId);
        return `<p>${esc(reviewTitle(x.boardId))} · ${esc(x.layerId === '$background' ? t('Background', 'Latar') : label(l))}: ${esc(reasons[x.reason] || (x.reason === 'change' ? t('Apply role', 'Gunakan peranan') : t('Unchanged', 'Dikekalkan')))}</p>`;
      }).join('') || `<p>${t('No changes to assigned layers.', 'Tiada perubahan pada lapisan yang diberi peranan.')}</p>`;
      $('brandCommit').disabled = !!review.issues.length || (!review.changed.length && !review.metadataChanged);
      if (review.impact.unknown.length) status.textContent += ' · ' + count(review.impact.unknown) + ' ' + t('unsupported assignments, unchanged', 'peranan tidak disokong, dikekalkan');
      if (review.impact.unknown.some((x) => x.role === 'logo')) {
        $('brandCommit').disabled = true;
        status.textContent += ' · ' + t('Choose a supported logo slot before applying.', 'Pilih ruang logo yang disokong sebelum menggunakan jenama.');
      }
      if (!$('brandCommit').disabled) status.textContent += ' · ' + t('Ready for your approval. One Undo restores this change.', 'Sedia untuk pengesahan anda. Satu Buat Asal memulihkan perubahan ini.');
      root.classList.add('brandReviewed');
      if (matchMedia('(max-width:760px)').matches) $('brandSettingsPanel').open = false;
      $('brandPreview').focus({ preventScroll: true });
      fitComparison(true);
    } catch (e) { review = null; if (alive() && e.name !== 'AbortError') warn(e); }
    finally { busy = false; if (alive()) { root.removeAttribute('aria-busy'); $('brandReview').disabled = !!importing; $('brandSave').disabled = !!importing; } }
  }
  root.oninput = (e) => {
    if (e.target.closest('.brandFooter') || ['brandPage', 'brandScope'].includes(e.target.id) || e.target.type === 'file') return;
    if (e.target.type === 'color') $(e.target.id + 'Hex').value = e.target.value.toUpperCase();
    if (/^brand(Paper|Ink|Accent)Hex$/.test(e.target.id) && kitHex(e.target.value)) $(e.target.id.slice(0, -3)).value = e.target.value;
    readSettings(); invalidateReview();
  };
  root.onchange = (e) => {
    if (e.target.dataset.roleLayer) {
      const { roleLayer, roleField } = e.target.dataset;
      ((d.assignments[currentId] ??= {})[roleLayer] ??= {})[roleField] = e.target.value;
      invalidateReview();
    }
    if (['brandHeading', 'brandBody'].includes(e.target.id)) { readSettings(); coverage(); }
  };
  $('brandScope').onchange = invalidateReview;
  $('brandPage').onchange = displayPage;
  function comparisonSelection() {
    const compare = root.querySelector('.brandCompare');
    const after = compare.scrollLeft > (compare.scrollWidth - compare.clientWidth) / 2;
    $('brandShowBefore').setAttribute('aria-pressed', String(!after));
    $('brandShowAfter').setAttribute('aria-pressed', String(after));
  }
  root.querySelector('.brandCompare').addEventListener('scroll', comparisonSelection, { passive: true });
  for (const [id, index] of [['brandShowBefore', 0], ['brandShowAfter', 1]]) {
    $(id).onclick = () => {
      const compare = root.querySelector('.brandCompare'), card = compare.children[index];
      compare.scrollTo({ left: index ? card.offsetLeft - compare.children[0].offsetLeft : 0, behavior: 'instant' });
      comparisonSelection();
      fitComparison(true);
    };
  }
  $('brandPair').onchange = () => {
    const pair = $('brandPair').value.split(',');
    if (pair.length === 2) { [d.heading, d.body] = pair; syncSettings(); coverage(); invalidateReview(); }
  };
  $('brandMappingList').onclick = (e) => {
    const b = e.target.closest('[data-reset-layer]');
    if (b) brandKit.reset(b.dataset.resetLayer, b.dataset.resetField);
  };
  $('brandPalette').onchange = async (e) => {
    const file = e.target.files[0]; if (!file) return;
    const generation = ++paletteRead;
    if (file.size > 10 * 1024 * 1024) {
      const message = t('Choose an image up to 10 MB.', 'Pilih imej sehingga 10 MB.');
      $('brandPaletteNote').textContent = message;
      return warn(Error(message));
    }
    busyText($('brandPaletteNote'), t('Finding three readable palettes', 'Mencari tiga palet yang mudah dibaca'));
    let bitmap, url;
    try {
      if (file.type === 'image/svg+xml' || /\.svg$/i.test(file.name)) {
        const asset = await readArtwork(file);
        const image = new Image();
        url = URL.createObjectURL(new Blob([render({ ...current, size: 'square', bg: '#FFFFFF', layers: [kitLogoLayer({ value: asset, name: 'Logo' })] })], { type: 'image/svg+xml' }));
        image.src = url; await image.decode(); bitmap = image;
      } else bitmap = await createImageBitmap(file);
      if (!alive() || generation !== paletteRead) return;
      const canvas = document.createElement('canvas'); canvas.width = canvas.height = 128;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(bitmap, 0, 0, 128, 128);
      const result = call({ op: 'brand', v: 2, action: 'palette', width: 128, height: 128, pixels: Array.from(ctx.getImageData(0, 0, 128, 128).data) });
      $('brandCandidates').innerHTML = result.candidates.map((candidate, i) => `<button type="button" class="brandCandidate" data-candidate="${i}" aria-pressed="false" aria-label="${t('Palette', 'Palet')} ${i + 1}: ${candidate.paper}, ${candidate.ink}, ${candidate.accent}">${['paper', 'ink', 'accent'].map((r) => `<span class="brandChip" style="background:${candidate[r]}"></span>`).join('')}<span>${i + 1}</span></button>`).join('');
      $('brandPaletteNote').textContent = t('Three role assignments. Paper and ink pass 4.5:1. Neutral colours are added when needed; the final artwork is checked separately.', 'Tiga cadangan peranan. Latar dan teks melepasi 4.5:1. Warna neutral ditambah jika perlu; karya akhir disemak berasingan.');
      $('brandCandidates').onclick = (event) => {
        const b = event.target.closest('[data-candidate]'); if (!b) return;
        Object.assign(d, Object.fromEntries(['paper', 'ink', 'accent'].map((r) => [r, result.candidates[Number(b.dataset.candidate)][r]])));
        for (const choice of $('brandCandidates').children) choice.setAttribute('aria-pressed', String(choice === b));
        syncSettings(); invalidateReview();
      };
    } catch (err) { if (alive() && generation === paletteRead) { $('brandPaletteNote').textContent = t('Could not read colours from this image. Choose another image.', 'Warna imej ini tidak dapat dibaca. Pilih imej lain.'); warn(err); } }
    finally { bitmap?.close?.(); if (url) URL.revokeObjectURL(url); }
  };
  $('brandLogo').onchange = async (e) => {
    const file = e.target.files[0]; if (!file) return;
    const generation = ++logoRead;
    invalidateReview(); importing = true; $('brandReview').disabled = true; $('brandSave').disabled = true;
    try { const asset = await readArtwork(file); if (!alive() || generation !== logoRead) return; d.logo = asset; logoPreview(); invalidateReview(); }
    catch (err) { if (alive() && generation === logoRead) warn(err); }
    finally {
      if (generation === logoRead) {
        importing = false;
        if (alive()) { $('brandReview').disabled = busy; $('brandSave').disabled = busy; }
      }
    }
  };
  $('brandLogoRemove').onclick = () => {
    logoRead++; importing = false; d.logo = null; $('brandLogo').value = '';
    logoPreview(); invalidateReview();
    $('brandReview').disabled = busy; $('brandSave').disabled = busy;
  };
  $('brandReview').onclick = check;
  $('brandCommit').onclick = () => {
    if (!review || busy || importing) return;
    try { if (brandKit.commit(review)) { closeDialog(); toast(t('Brand applied · Undo restores it', 'Jenama digunakan · Buat Asal memulihkannya')); } }
    catch (e) { warn(e); }
  };
  $('brandSave').onclick = () => {
    if (busy || importing) return;
    try {
      readSettings(); brandKit.validateDraft(d);
      if (JSON.stringify(doc) !== initial) throw Error(t('The project changed. Reopen Brand.', 'Projek telah berubah. Buka Jenama semula.'));
      edit(() => { doc.brandV2 = { ...(doc.brandV2 || {}), draft: structuredClone(d) }; });
      closeDialog(); toast(t('Brand draft saved in this project', 'Draf jenama disimpan dalam projek ini'));
    } catch (e) { warn(e); }
  };
  $('brandLegacy').onclick = () => brandKitDialog();
  $('brandCancel').onclick = closeDialog;
  mappingList(); coverage(); logoPreview();
  if (options.reset) check();
}
