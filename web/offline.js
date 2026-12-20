// Installable, offline app. Every feature here is a quiet no-op on file:// and in the portable
// dist/Lukis.html: only the hosted editor.html carries <link rel="manifest">.
const appHosted =
  /^https?:$/.test(location.protocol) &&
  isSecureContext &&
  'serviceWorker' in navigator &&
  !!document.querySelector('link[rel="manifest"]');
const appInstalled = () =>
  ['standalone', 'window-controls-overlay', 'minimal-ui'].some(
    (mode) => matchMedia('(display-mode: ' + mode + ')').matches,
  ) || navigator.standalone === true;
let installPrompt = null;
const offlineFlag = 'lukis.offlineReady';
const appQuiet = (fn) => {
  try {
    return Promise.resolve(fn()).catch(() => {});
  } catch {
    return Promise.resolve();
  }
};
const keepStorage = () => appQuiet(() => navigator.storage?.persist?.());

// Offline badge. It also works from a local file.
(() => {
  const badge = document.createElement('span');
  badge.id = 'netStatus';
  badge.hidden = true;
  badge.textContent = 'Offline';
  badge.title =
    'No internet. Editing, saving and exports still work. Connect AI, invites, sharing and brand import need a connection.';
  $('status').after(badge);
  const sync = () => (badge.hidden = navigator.onLine !== false);
  addEventListener('online', sync);
  addEventListener('offline', sync);
  sync();
})();

function installApp() {
  keepStorage();
  if (installPrompt) {
    const event = installPrompt;
    installPrompt = null;
    closeDialog();
    return appQuiet(async () => {
      await event.prompt();
      await event.userChoice;
    });
  }
  const ua = navigator.userAgent;
  const iOS =
    /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const safariMac = !iOS && /Macintosh/.test(ua) && /Safari\//.test(ua) && !/Chrome|Chromium|Edg|OPR|Firefox/.test(ua);
  const android = /Android/.test(ua);
  // Chrome and Edge offer their own prompt only after some use, so explain where to find it.
  const chromium = !iOS && !android && /Chrome\/|Chromium\/|Edg\//.test(ua);
  const steps = iOS
    ? 'Tap the Share button, then Add to Home Screen.'
    : safariMac
      ? 'In the menu bar, choose File › Add to Dock.'
      : android
        ? 'Open your browser menu and choose Install app or Add to Home screen.'
        : chromium
          ? 'Click the install icon at the right of the address bar, or open the browser menu and choose Install Lukis.'
          : "This browser can't install apps, but Lukis still works offline in this tab. To install it, open lukis.io/editor in Chrome, Edge or Safari.";
  dialog(
    'Install Lukis',
    '<p>' +
      steps +
      '</p>' +
      (navigator.serviceWorker?.controller
        ? '<p>Lukis is already saved on this device, so it opens without internet.</p>'
        : '') +
      button('installDone', 'Done', 'check'),
  );
  act('installDone', closeDialog);
}

if (appHosted) {
  const sw = navigator.serviceWorker;
  const hadController = !!sw.controller;
  let registration = null;
  let lastCheck = Date.now();
  const register = () =>
    appQuiet(async () => {
      registration = await sw.register('/sw.js', { scope: '/' });
    });
  if (document.readyState === 'complete') register();
  else addEventListener('load', register, { once: true });

  addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !registration) return;
    if (Date.now() - lastCheck < 60 * 60 * 1000) return;
    lastCheck = Date.now();
    appQuiet(() => registration.update());
  });

  // Tell people once that the editor is saved on this device.
  appQuiet(async () => {
    await sw.ready;
    let seen = true;
    try {
      seen = localStorage.getItem(offlineFlag) === '1';
      if (!seen) localStorage.setItem(offlineFlag, '1');
    } catch {}
    if (seen) return;
    setTimeout(
      () =>
        toast(
          'Lukis now works offline.' +
            (appInstalled() ? '' : ' Install it from the Project menu.'),
        ),
      4000,
    );
  });

  // A new editor takes over in the background. The open tab keeps running until Restart.
  sw.addEventListener('controllerchange', () => {
    if (!hadController || $('appUpdate')) return;
    const chip = document.createElement('div');
    chip.id = 'appUpdate';
    chip.setAttribute('role', 'status');
    chip.innerHTML = '<span>Lukis has been updated</span><button type="button">Restart</button>';
    const restart = chip.querySelector('button');
    restart.onclick = async () => {
      restart.disabled = true;
      try {
        if (await flushAutosave() && draftIsSaved()) {
          versionCheckSave();
          location.reload();
          return;
        }
      } catch {
        // A storage fault or a newer revision in another tab must not discard this canvas.
      }
      restart.disabled = false;
      toast(uxText('Restart paused. Save a project file, then reload manually.',
        'Mula semula dijeda. Simpan fail projek, kemudian muat semula secara manual.'));
    };
    document.body.append(chip);
  });

  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    installPrompt = e;
  });
  addEventListener('appinstalled', () => {
    installPrompt = null;
    toast('Lukis is installed.');
    keepStorage();
    if ($('installApp')) closeDialog();
  });
  if (appInstalled()) keepStorage();

  // Double-clicking a .lukis file opens it here, once the editor has started.
  if ('launchQueue' in window) {
    const started = async () => {
      for (let i = 0; i < 600 && document.getElementById('boot'); i++)
        await new Promise((r) => setTimeout(r, 100));
    };
    launchQueue.setConsumer(async (launch) => {
      const handle = launch.files?.[0];
      if (!handle) return;
      await started();
      try {
        const f = await handle.getFile();
        if (f.size > 60 * 1024 * 1024) throw Error('Choose a file under 60 MB.');
        await readProjectFile(f, /\.lukis$/i.test(f.name));
      } catch (err) {
        error(err);
      }
    });
  }
}
