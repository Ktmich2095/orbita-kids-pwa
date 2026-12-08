// Código propio del service worker de Órbita Kids. Workbox lo carga con importScripts (ver vite.config.js).
//
//  1. Push API ........ muestra las notificaciones que envía el servidor y abre la pantalla correcta al tocarlas.
//  2. Background Sync . si la app queda cerrada con cambios sin enviar, el navegador despierta este
//                       service worker cuando vuelve la red y la cola se envía sola.
//
// Los cambios pendientes viven cifrados en IndexedDB (ver src/state/vault.js). Aquí se leen con la misma
// llave no exportable que guarda la app, así que el contenido sigue sin salir en claro del equipo.

const SYNC_TAG = 'orbita-sync'
const DB_NAME = 'orbita-kids'
const encoder = new TextEncoder()
const decoder = new TextDecoder()

// ——— 1 · Notificaciones push ———

self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = { body: event.data ? event.data.text() : '' }
  }
  const title = data.title || 'Órbita Kids'
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || 'Tienes un aviso nuevo.',
      icon: '/pwa-192.png',
      badge: '/favicon.png',
      tag: data.tag || 'orbita',
      renotify: true,
      lang: 'es-MX',
      data: { url: data.url || '/app' },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = new URL(event.notification.data?.url || '/app', self.location.origin).href
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      const open = windows.find((w) => new URL(w.url).origin === self.location.origin)
      if (open) {
        await open.focus()
        if ('navigate' in open) await open.navigate(url).catch(() => {})
        return
      }
      await self.clients.openWindow(url)
    })(),
  )
})

// Si el navegador renueva la suscripción, se vuelve a registrar en el servidor sin que la persona haga nada.
self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(
    (async () => {
      const res = await fetch('/api/push/key', { credentials: 'same-origin', cache: 'no-store' })
      if (!res.ok) return
      const { publicKey } = await res.json()
      const key = Uint8Array.from(atob(publicKey.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
      const subscription = await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
      await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(subscription.toJSON()),
        credentials: 'same-origin',
      })
    })().catch(() => {}),
  )
})

// ——— 2 · Background Sync ———

self.addEventListener('sync', (event) => {
  if (event.tag === SYNC_TAG) event.waitUntil(runBackgroundSync())
})

async function runBackgroundSync() {
  // Si la app está abierta y a la vista, ella sincroniza (sabe mostrar avisos y actualizar la pantalla).
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
  const visible = windows.filter((w) => w.visibilityState === 'visible')
  if (visible.length) {
    visible.forEach((w) => w.postMessage({ type: 'orbita-sync' }))
    return
  }
  // Si no, se envía desde aquí. Cualquier error de red lanza una excepción: el navegador reintenta solo.
  const sent = await flushQueue()
  if (sent > 0) await tell(`Se enviaron ${sent === 1 ? 'tu cambio pendiente' : `tus ${sent} cambios pendientes`}.`)
}

async function tell(body) {
  try {
    await self.registration.showNotification('Órbita Kids', { body, icon: '/pwa-192.png', badge: '/favicon.png', tag: 'orbita-sync', lang: 'es-MX', data: { url: '/docente/sincronizacion' } })
  } catch {
    /* sin permiso de notificaciones: no pasa nada, los cambios ya se enviaron */
  }
}

async function flushQueue() {
  // Solo se envía la cola de la cuenta que tiene la sesión abierta: así nunca se mezclan cambios de dos personas.
  const me = await fetch('/api/auth/me', { credentials: 'same-origin', cache: 'no-store' })
  if (me.status === 401 || me.status === 403) return 0 // sesión terminada: la cola sigue cifrada hasta que vuelva a entrar
  if (!me.ok) throw new Error(`auth ${me.status}`)
  const account = (await me.json()).user.id

  const key = await idb('keys', 'readonly', (s) => s.get(account))
  if (!key) return 0
  const queue = (await load(key, account, 'queue')) || []
  if (!queue.length) return 0

  const res = await fetch('/api/sync', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ changes: queue.map(({ id, type, payload, title, icon, createdAt }) => ({ id, type, payload, title, icon, createdAt })) }),
    credentials: 'same-origin',
    cache: 'no-store',
  })
  if (res.status >= 500 || res.status === 0) throw new Error(`sync ${res.status}`)
  if (!res.ok) return 0
  const out = await res.json()
  const answered = new Set(out.results.map((r) => r.id))
  await save(key, account, 'queue', queue.filter((c) => !answered.has(c.id)))
  await save(key, account, 'data', out.data)
  await save(key, account, 'profile', out.data.user)
  await save(key, account, 'meta', { lastSyncAt: Date.now() })
  return out.results.filter((r) => r.status === 'applied').length
}

// Mismo formato que src/state/vault.js: AES-GCM con IV aleatorio y «cuenta:nombre» como dato autenticado.
function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME)
    request.onupgradeneeded = () => request.transaction.abort() // si no existe todavía, no se crea desde aquí
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function idb(store, mode, action) {
  let db
  try {
    db = await openDb()
  } catch {
    return undefined
  }
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(store, mode)
      const request = action(tx.objectStore(store))
      tx.oncomplete = () => resolve(request?.result)
      tx.onerror = () => reject(tx.error)
      tx.onabort = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}

async function load(key, account, name) {
  const record = await idb('vault', 'readonly', (s) => s.get(`${account}:${name}`))
  if (!record) return undefined
  try {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: record.iv, additionalData: encoder.encode(`${account}:${name}`) }, key, record.data)
    return JSON.parse(decoder.decode(plain))
  } catch {
    return undefined
  }
}

async function save(key, account, name, value) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: encoder.encode(`${account}:${name}`) }, key, encoder.encode(JSON.stringify(value)))
  await idb('vault', 'readwrite', (s) => s.put({ iv, data, savedAt: Date.now() }, `${account}:${name}`))
}
