// PWA registration and cross-platform install controller (Android, Desktop, iOS Safari)

function isStandalone() {
  return window.matchMedia('(display-mode: standalone)').matches
    || window.matchMedia('(display-mode: fullscreen)').matches
    || window.navigator.standalone === true;
}

function isIosSafari() {
  return (/iPad|iPhone|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1))
    && !window.MSStream;
}

export function initPWA({
  installBtnEl,
  iosDialogEl,
  iosCloseBtnEl,
  onInteract,
} = {}) {
  // Standalone single-file HTML bundle embeds all assets inline
  if (window.__EMBEDDED_ASSETS__) return;

  // Register Service Worker on HTTPS or localhost
  const canUseSw = 'serviceWorker' in navigator
    && (location.protocol === 'https:'
      || location.hostname === 'localhost'
      || location.hostname === '127.0.0.1');

  if (canUseSw) {
    const hadController = Boolean(navigator.serviceWorker.controller);
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController && !reloading && !document.body.classList.contains('in-arena')) {
        reloading = true;
        window.location.reload();
      }
    });
    navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' }).catch((err) => {
      console.warn('Falha ao registrar Service Worker:', err);
    });
  }

  let deferredPrompt = null;

  const setInstallVisible = (visible) => {
    if (!installBtnEl) return;
    installBtnEl.classList.toggle('hidden', !visible || isStandalone());
  };

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    setInstallVisible(true);
  });

  if (isIosSafari() && !isStandalone()) {
    setInstallVisible(true);
  }

  if (installBtnEl) {
    installBtnEl.addEventListener('click', async () => {
      if (onInteract) onInteract();
      if (deferredPrompt) {
        const promptEv = deferredPrompt;
        deferredPrompt = null;
        try {
          await promptEv.prompt();
          const choice = await promptEv.userChoice;
          if (choice && choice.outcome === 'accepted') {
            setInstallVisible(false);
          }
        } catch (err) {
          console.warn('Install prompt falhou:', err);
        }
      } else if (isIosSafari() && iosDialogEl && typeof iosDialogEl.showModal === 'function') {
        iosDialogEl.showModal();
      }
    });
  }

  if (iosCloseBtnEl && iosDialogEl) {
    iosCloseBtnEl.addEventListener('click', () => iosDialogEl.close());
  }

  if (iosDialogEl) {
    iosDialogEl.addEventListener('click', (e) => {
      if (e.target === iosDialogEl) iosDialogEl.close();
    });
  }

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    setInstallVisible(false);
  });
}
