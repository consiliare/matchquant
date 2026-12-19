import { useCallback, useEffect, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';

let updateSW = null;
let needRefreshFlag = false;
let offlineReadyFlag = false;
const subs = new Set();
const emit = () => subs.forEach((fn) => fn());

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  updateSW = registerSW({
    immediate: true,
    onNeedRefresh() { needRefreshFlag = true; emit(); },
    onOfflineReady() { offlineReadyFlag = true; emit(); },
  });
}

/** Install prompt, update prompt and standalone detection for the PWA. */
export function usePwa() {
  const [, bump] = useState(0);
  const [installEvent, setInstallEvent] = useState(null);
  const [installed, setInstalled] = useState(() => typeof window !== 'undefined' && (window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true));

  useEffect(() => {
    const fn = () => bump((n) => n + 1);
    subs.add(fn);
    const onPrompt = (e) => { e.preventDefault(); setInstallEvent(e); };
    const onInstalled = () => { setInstalled(true); setInstallEvent(null); };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => { subs.delete(fn); window.removeEventListener('beforeinstallprompt', onPrompt); window.removeEventListener('appinstalled', onInstalled); };
  }, []);

  const install = useCallback(async () => {
    if (!installEvent) return false;
    installEvent.prompt();
    const { outcome } = await installEvent.userChoice;
    if (outcome === 'accepted') setInstallEvent(null);
    return outcome === 'accepted';
  }, [installEvent]);

  const update = useCallback(() => { if (updateSW) updateSW(true); else window.location.reload(); }, []);
  const dismissOffline = useCallback(() => { offlineReadyFlag = false; emit(); }, []);

  return { canInstall: !!installEvent, installed, install, needRefresh: needRefreshFlag, offlineReady: offlineReadyFlag, update, dismissOffline };
}
