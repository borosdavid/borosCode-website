const installButton = document.getElementById('install-app');
const offlineStatus = document.getElementById('offline-status');
const installHelp = document.getElementById('install-help');
let installPrompt;

const standalone = () => navigator.standalone || matchMedia('(display-mode: standalone)').matches;
if (/iPhone|iPad|iPod/.test(navigator.userAgent) && !standalone()) installHelp.hidden = false;

window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  installPrompt = event;
  installButton.hidden = false;
});
installButton.addEventListener('click', async () => {
  const prompt = installPrompt;
  if (!prompt) return;
  installPrompt = undefined;
  installButton.hidden = true;
  try {
    await prompt.prompt();
  } catch {
    offlineStatus.textContent = 'A telepítés a böngésző menüjéből is elindítható.';
  }
});
window.addEventListener('appinstalled', () => {
  installButton.hidden = true;
  installHelp.hidden = true;
});

async function enableOffline() {
  if (!('serviceWorker' in navigator)) {
    offlineStatus.textContent = 'Az offline indítás ebben a böngészőben nem érhető el.';
    return;
  }
  const offlineReady = () => {
    offlineStatus.textContent = 'Offline használatra kész.';
  };
  if (navigator.serviceWorker.controller) offlineReady();
  navigator.serviceWorker.addEventListener('controllerchange', offlineReady);
  try {
    const registration = await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });
    function watchInstall(worker) {
      worker?.addEventListener('statechange', () => {
        if (worker.state === 'redundant' && !navigator.serviceWorker.controller) {
          offlineStatus.textContent = 'Az offline előtöltés sikertelen. Próbáld újra online.';
        }
      });
    }
    watchInstall(registration.installing);
    registration.addEventListener('updatefound', () => watchInstall(registration.installing));
  } catch {
    if (!navigator.serviceWorker.controller) {
      offlineStatus.textContent = 'Az offline előtöltés sikertelen. Próbáld újra online.';
    }
  }
}

enableOffline();
