// Background Sync API: pide al navegador que despierte el service worker (public/sw-extras.js)
// cuando vuelva la red, aunque la app ya esté cerrada, para enviar la cola de cambios.
// Si el navegador no la ofrece (Safari, Firefox), la app sigue sincronizando mientras está abierta.

export const SYNC_TAG = 'orbita-sync'

export const supportsBackgroundSync = () =>
  typeof navigator !== 'undefined' && 'serviceWorker' in navigator && typeof ServiceWorkerRegistration !== 'undefined' && 'sync' in ServiceWorkerRegistration.prototype

export async function requestBackgroundSync() {
  if (!supportsBackgroundSync()) return false
  try {
    const registration = await navigator.serviceWorker.ready
    await registration.sync.register(SYNC_TAG)
    return true
  } catch {
    return false
  }
}

// El service worker avisa a la app abierta cuando el navegador dispara la sincronización.
export function onBackgroundSync(callback) {
  if (!('serviceWorker' in navigator)) return () => {}
  const handler = (event) => {
    if (event.data?.type === 'orbita-sync') callback()
  }
  navigator.serviceWorker.addEventListener('message', handler)
  return () => navigator.serviceWorker.removeEventListener('message', handler)
}
