// Notificaciones push desde la app: pide permiso, suscribe este dispositivo y avisa al servidor.
// El servidor guarda la suscripción y envía un push cuando llega un aviso nuevo (ver server/push.js).
import { api } from './api'

export const pushSupported = () => typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

// En desarrollo (sin service worker) `ready` nunca termina: se espera un momento y se avisa.
async function registration() {
  const ready = navigator.serviceWorker.ready
  const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('Abre la PWA compilada (npm run preview) para activar el service worker.')), 4000))
  return Promise.race([ready, timeout])
}

const toKey = (base64) => Uint8Array.from(atob(base64.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))

export async function currentSubscription() {
  if (!pushSupported()) return null
  try {
    return await (await registration()).pushManager.getSubscription()
  } catch {
    return null
  }
}

export async function enablePush() {
  if (!pushSupported()) throw new Error('Este navegador no permite notificaciones push.')
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('Activa las notificaciones en los permisos de este sitio.')
  const reg = await registration()
  const { publicKey } = await api('/push/key')
  const key = toKey(publicKey)
  let subscription = await reg.pushManager.getSubscription()
  // Si el servidor cambió de llave VAPID, la suscripción vieja ya no sirve.
  if (subscription && String(new Uint8Array(subscription.options.applicationServerKey)) !== String(key)) {
    await subscription.unsubscribe()
    subscription = null
  }
  subscription ||= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
  await api('/push/subscribe', { method: 'POST', body: subscription.toJSON() })
  return subscription
}

export async function disablePush() {
  const subscription = await currentSubscription()
  if (!subscription) return
  await api('/push/unsubscribe', { method: 'POST', body: { endpoint: subscription.endpoint } }).catch(() => {})
  await subscription.unsubscribe()
}

export async function sendTestPush() {
  const subscription = (await currentSubscription()) || (await enablePush())
  await api('/push/test', { method: 'POST', body: subscription.toJSON() })
}
