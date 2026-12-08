// Notificaciones push (Push API + VAPID). El navegador se suscribe, el servidor guarda la suscripción
// y envía un mensaje cifrado cuando ocurre algo que la persona debe saber (por ejemplo, un aviso nuevo).
//
// · Las llaves VAPID salen de las variables de entorno o, en modo demostración, se generan una vez
//   y se guardan en la base de datos (así las suscripciones siguen valiendo después de reiniciar).
// · Solo se aceptan endpoints de los servicios push de Google, Mozilla y Apple (evita SSRF).
import * as webPush from 'web-push'
import { json } from './db.js'

const ALLOWED_HOSTS = ['fcm.googleapis.com', 'updates.push.services.mozilla.com', 'web.push.apple.com']

function loadKeys(db, demo) {
  const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY } = process.env
  if (VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY) return { publicKey: VAPID_PUBLIC_KEY, privateKey: VAPID_PRIVATE_KEY }
  if (!demo) return null
  const saved = db.prepare("SELECT value FROM settings WHERE key = 'vapid'").get()
  const keys = json(saved?.value, null)
  if (keys?.publicKey && keys?.privateKey) return keys
  const fresh = webPush.generateVAPIDKeys()
  db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('vapid', ?)").run(JSON.stringify(fresh))
  return fresh
}

// Devuelve una suscripción válida o null.
export function parseSubscription(body) {
  const { endpoint, keys } = body || {}
  const url = typeof endpoint === 'string' && endpoint.length <= 2048 ? URL.parse(endpoint) : null
  if (!url || url.protocol !== 'https:' || url.port || url.username || url.password || !ALLOWED_HOSTS.includes(url.hostname)) return null
  if (!/^[A-Za-z0-9_-]{87}$/.test(keys?.p256dh ?? '') || !/^[A-Za-z0-9_-]{22}$/.test(keys?.auth ?? '')) return null
  return { endpoint: url.href, keys: { p256dh: keys.p256dh, auth: keys.auth } }
}

export function createPush(db, { demo, send = webPush.sendNotification } = {}) {
  const keys = loadKeys(db, demo)
  const subject = process.env.VAPID_SUBJECT || 'mailto:demo@example.com'
  const q = {
    save: db.prepare(
      `INSERT INTO push_subscriptions (endpoint, user_id, p256dh, auth, user_agent, created_at) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(endpoint) DO UPDATE SET user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, user_agent = excluded.user_agent`,
    ),
    remove: db.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?'),
    removeOwn: db.prepare('DELETE FROM push_subscriptions WHERE endpoint = ? AND user_id = ?'),
    byUser: db.prepare('SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = ?'),
    count: db.prepare('SELECT COUNT(*) AS n FROM push_subscriptions WHERE user_id = ?'),
    has: db.prepare('SELECT 1 AS ok FROM push_subscriptions WHERE endpoint = ? AND user_id = ?'),
  }

  // Envía a una suscripción. 404/410 = el navegador ya no la usa: se borra.
  async function deliver(sub, payload) {
    try {
      await send({ endpoint: sub.endpoint, keys: sub.keys }, JSON.stringify(payload), {
        TTL: 3600,
        timeout: 8000,
        vapidDetails: { subject, ...keys },
      })
      return true
    } catch (error) {
      if (error?.statusCode === 404 || error?.statusCode === 410) q.remove.run(sub.endpoint)
      return false
    }
  }

  return {
    enabled: !!keys,
    publicKey: keys?.publicKey,
    subscribe: (userId, subscription, userAgent = '') =>
      q.save.run(subscription.endpoint, userId, subscription.keys.p256dh, subscription.keys.auth, String(userAgent).slice(0, 200), Date.now()),
    unsubscribe: (userId, endpoint) => q.removeOwn.run(String(endpoint), userId).changes,
    countFor: (userId) => q.count.get(userId).n,
    hasEndpoint: (userId, endpoint) => !!q.has.get(String(endpoint), userId),
    sendTo: deliver,
    // Avisa a todos los dispositivos de cada persona. No espera: un push lento no debe retrasar la API.
    notifyUsers(notices) {
      if (!keys) return
      for (const n of notices) {
        const prefs = json(db.prepare('SELECT prefs FROM users WHERE id = ?').get(n.userId)?.prefs, {})
        if (prefs.notifyDesktop === false) continue
        const payload = { title: 'Órbita Kids', body: n.title, detail: n.body, url: n.url || '/app', tag: n.tag || 'aviso' }
        for (const row of q.byUser.all(n.userId)) {
          deliver({ endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } }, payload).catch(() => {})
        }
      }
    },
  }
}
