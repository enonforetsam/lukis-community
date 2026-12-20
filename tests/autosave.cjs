// Regression checks for the standalone editor with real storage and independent tabs.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const url = pathToFileURL(path.resolve(process.argv[2] || 'dist/Lukis.html')).href;

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const settled = async (p) => {
    await p.waitForFunction(
      () => !document.getElementById('boot') && !draftPending && !draftWriting,
    );
  };
  const open = async (ctx = context, fault = false) => {
    const p = await ctx.newPage();
    p.setDefaultTimeout(15000);
    p.on('pageerror', (e) => errors.push(e.message));
    if (fault)
      await p.addInitScript(() =>
        Object.defineProperty(window, 'indexedDB', {
          get() {
            throw new DOMException('IndexedDB unavailable', 'SecurityError');
          },
        }),
      );
    await p.goto(url);
    await settled(p);
    return p;
  };
  const persisted = (p) =>
    p.evaluate(async () => {
      const db = await draftDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(['drafts', 'photos']);
        const photos = tx.objectStore('photos').count();
        const entries = tx.objectStore('drafts').getAll();
        tx.oncomplete = () =>
          resolve({
            photos: photos.result,
            rows: entries.result.map((r) => ({
              name: JSON.parse(r.body).name,
              bytes: r.body.length,
              images: r.images.length,
            })),
          });
        tx.onabort = () => reject(tx.error);
      });
    });
  const photoProject = (pages) => {
    // Valid PNGs. The same immutable data appears in the layer and original.
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 320;
    const ctx = canvas.getContext('2d'),
      pixels = ctx.createImageData(320, 320);
    for (let i = 0; i < pixels.data.length; i += 32768)
      crypto.getRandomValues(pixels.data.subarray(i, i + 32768));
    ctx.putImageData(pixels, 0, 0);
    const png = canvas.toDataURL();
    const project = fresh(doc.products);
    project.name = 'Café photos';
    for (const row of project.products.slice(0, pages)) {
      const s = make(row, 'en', 'portrait');
      s.dither = { mode: 'mono', cell: 6, amount: 88, ink: '#10372e', paper: '#ffdb8f' };
      const l = s.layers.find((l) => l.id === 'art');
      Object.assign(l, { kind: 'image', text: png, original: png });
      project.scenes[key(row, 'en', 'portrait')] = s;
    }
    loadProject(project);
    return { chars: serializeProject().length, png: png.length };
  };
  try {
    const p = await open();
    assert.equal((await persisted(p)).rows.length, 1);
    const canLeave = () => dispatchEvent(new Event('beforeunload', { cancelable: true }));
    assert(await p.evaluate(() => {
      edit(() => (doc.name = 'Inline checkpoint'));
      return !!draftPending && dispatchEvent(new Event('beforeunload', { cancelable: true }));
    }), 'a pending mirror of an inline checkpoint should not prompt');
    await settled(p);
    // Simulate upgrading an existing browser-local draft and preserving its history.
    const legacy = await p.evaluate(() => {
      const previous = JSON.parse(localStorage.getItem('lukis.v3'));
      previous.name = 'Legacy portable draft';
      localStorage.setItem('lukis.v3', JSON.stringify(previous));
      return versionIdentity();
    });
    await p.reload();
    await settled(p);
    assert.deepEqual(await p.evaluate(() => versionIdentity()), legacy);
    assert.equal(await p.evaluate(() => doc.name), 'Legacy portable draft');
    const other = await open();
    await p.evaluate(() => {
      const put = IDBObjectStore.prototype.put;
      window.imageWrites = 0;
      IDBObjectStore.prototype.put = function (...args) {
        if (this.name === 'photos') window.imageWrites++;
        return put.apply(this, args);
      };
    });
    const size = await p.evaluate(photoProject, 7);
    assert(size.chars > 5 * 1024 * 1024);
    await settled(p);
    const first = await persisted(p);
    assert.equal(first.photos, 1);
    assert.equal(first.rows.length, 1);
    assert.equal(first.rows[0].images, 14);
    assert(first.rows[0].bytes < 100000);
    assert.equal(await p.evaluate(() => window.imageWrites), 1);
    const ref = await p.evaluate(() => versionIdentity());
    const marker = await p.evaluate(() => localStorage.getItem(versionsPointer));
    assert(JSON.parse(marker).indexed);
    await other.evaluate(() => edit(() => (doc.name = 'Stale tab')));
    assert(await other.evaluate(() => $('status').title.includes('Newer work')));
    assert.equal(await other.evaluate(() => localStorage.getItem(versionsPointer)), marker);
    await other.close();
    // Burst updates must collapse to the latest name, without copying the PNG into IndexedDB.
    await p.evaluate(() => {
      for (let i = 0; i < 8; i++) edit(() => (doc.name = 'Draft ' + i));
    });
    await settled(p);
    assert.equal(await p.evaluate(() => window.imageWrites), 1);
    assert.equal((await persisted(p)).rows[0].name, 'Draft 7');
    const checksum = async (p) =>
      p.evaluate(async () => {
        const bytes = new TextEncoder().encode(serializeProject());
        return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)));
      });
    const before = await checksum(p);
    await p.close();
    const q = await open();
    assert.deepEqual(await q.evaluate(() => versionIdentity()), ref);
    assert.deepEqual(await checksum(q), before, 'Project should round trip byte for byte');
    assert.deepEqual(
      await q.evaluate(() => {
        const image = design().layers.find((l) => l.id === 'art');
        return [doc.name, image.text === image.original, image.text.length];
      }),
      ['Draft 7', true, size.png],
    );
    // A failed read never publishes a demo or overwrites the last committed large draft.
    const blocked = await open(context, true);
    assert(await blocked.evaluate(() => $('status').classList.contains('unsaved')));
    const prior = await q.evaluate(() => localStorage.getItem(versionsPointer));
    await blocked.evaluate(() => edit(() => (doc.name = 'Must not overwrite')));
    assert.equal(await blocked.evaluate(() => localStorage.getItem(versionsPointer)), prior);
    await blocked.close();
    await q.reload();
    await settled(q);
    assert.equal(await q.evaluate(() => doc.name), 'Draft 7');
    // Hold a real photo project before its IndexedDB transaction. Leaving the
    // tab during that window must prompt, then preserve the edit if we stay.
    await q.click('#project');
    await q.click('#close');
    const dismissed = new Promise((resolve) => q.once('dialog', async (dialog) => {
      await dialog.dismiss();
      resolve(dialog.type());
    }));
    await q.evaluate(() => {
      const db = draftDB, gate = new Promise((release) => { window.finishPhotoSave = release; });
      draftDB = async () => { await gate; draftDB = db; return db(); };
      edit(() => (doc.name = 'Last photo edit'));
      location.reload();
    });
    await q.waitForFunction(() => !!draftWriting);
    assert.equal(await dismissed, 'beforeunload');
    assert.equal(await q.evaluate(canLeave), false);
    // Another save arrives while the first is still in flight. Both flush
    // calls must join it and wait for the superseding revision.
    assert.deepEqual(await q.evaluate(async () => {
      const a = flushAutosave();
      edit(() => (doc.name = 'Latest photo edit'));
      const b = flushAutosave();
      window.finishPhotoSave();
      return Promise.all([a, b]);
    }), [true, true]);
    assert(await q.evaluate(canLeave));
    await q.reload();
    await settled(q);
    assert.equal(await q.evaluate(() => doc.name), 'Latest photo edit');
    await q.evaluate(() => loadProject(fresh(doc.products)));
    await settled(q);
    const compact = await persisted(q);
    assert.equal(compact.photos, 0);
    assert.equal(compact.rows.length, 1);
    assert.equal(compact.rows[0].name, 'Kopi Club');
    // New and Restore café must leave real Design Git versions accessible
    // after a reload, when Undo no longer remembers the previous project.
    for (const [action, next] of [['new', 'Untitled'], ['sample', 'Kopi Club']]) {
      const prior = await q.evaluate((action) => {
        edit(() => (doc.name = 'Project before ' + action));
        return { id: versionIdentity().project, raw: serializeProject() };
      }, action);
      await q.click('#project');
      await q.click('#' + action);
      await q.waitForSelector('#modal', { state: 'hidden' });
      await settled(q);
      await q.reload();
      await settled(q);
      assert.equal(await q.evaluate(() => doc.name), next);
      const recovered = await q.evaluate(async (id) => {
        const repo = await versionRead('projects', id);
        return versionRead('files', [id, repo.branches[0].head]);
      }, prior.id);
      assert.equal(recovered, prior.raw);
    }
    // A checkpoint can finish after a slow database write. Closing the
    // dialog in the meantime cancels the switch, even if Project reopens.
    await q.evaluate(() => {
      const backup = versionBackup;
      const gate = new Promise((release) => { window.releaseBackup = release; });
      versionBackup = async (...args) => { await gate; versionBackup = backup; return backup(...args); };
    });
    await q.click('#project');
    await q.evaluate(() => { window.switchDone = $('new').onclick(); });
    await q.click('#close');
    await q.click('#project');
    await q.evaluate(() => { window.releaseBackup(); return window.switchDone; });
    assert.equal(await q.evaluate(() => doc.name), 'Kopi Club');
    assert(await q.isVisible('#new'));
    await q.click('#close');
    // No IDB support: the local checkpoint remains usable when the document fits.
    const privateMode = await browser.newContext();
    const fallback = await open(privateMode, true);
    await fallback.evaluate(photoProject, 1);
    await settled(fallback);
    assert.equal(
      await fallback.evaluate(() => JSON.parse(localStorage.getItem('lukis.v3')).name),
      'Café photos',
    );
    await fallback.reload();
    await settled(fallback);
    assert.equal(await fallback.evaluate(() => doc.name), 'Café photos');
    const protectedDraft = await fallback.evaluate(() => localStorage.getItem(versionsPointer));
    await fallback.evaluate(photoProject, 7);
    await settled(fallback);
    assert(await fallback.evaluate(() => $('status').classList.contains('unsaved')));
    assert.equal(
      await fallback.evaluate(() => localStorage.getItem(versionsPointer)),
      protectedDraft,
    );
    assert.equal(await fallback.evaluate(() => flushAutosave()), false);
    assert.equal(await fallback.evaluate(canLeave), false, 'save failure must still prompt');
    await fallback.click('#project');
    await fallback.click('#new');
    await fallback.waitForSelector('#saveBeforeReplace');
    const download = fallback.waitForEvent('download');
    await fallback.click('#saveBeforeReplace');
    const file = await download;
    assert.match(file.suggestedFilename(), /\.lukis$/);
    assert.equal(require('node:fs').readFileSync(await file.path(), 'utf8'),
      await fallback.evaluate(() => serializeProject()));
    await fallback.click('#cancelReplace');
    assert.equal(await fallback.evaluate(() => Object.keys(doc.scenes).length), 7);
    fallback.once('dialog', (dialog) => dialog.accept());
    await fallback.reload();
    await settled(fallback);
    assert.equal(await fallback.evaluate(() => Object.keys(doc.scenes).length), 1);
    assert.deepEqual(errors, []);
    console.log(
      'Autosave checks passed. Legacy drafts, large photos, deduplication, stale tabs, coalescing, reopen, storage faults, reload guards, project backups and cleanup.',
      size,
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
